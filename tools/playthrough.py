"""Campaign playthrough: a scripted player plays from a new game to the ending through the JSON API.

Usage (from the repo root):

    uv run python tools/playthrough.py                              # all classes, seeds 1 to 10
    uv run python tools/playthrough.py --classes Fighter,Wizard --seeds 1,2,3
    uv run python tools/playthrough.py --classes Fighter --seeds 1 --json

The player sends what a person could send and nothing else: it levels in the most dangerous
area of the location of the next boss until it has the boss's level (one more per loss against
it), fights that boss, and walks home to Rivermeet to rest, hand in and take quests and buy
potions when it is below half its hit points or out of potions. In a fight it drinks a potion or
heals below half its hit points and otherwise uses its most expensive damage ability. It never
defends and never flees. Playthrough (class, seed) seeds `random` once, after the new game, so
the same command prints the same report.

Without --json: one line per playthrough and one line per class. With --json: one JSON object
`{"runs": [...]}`. The exit status is 1 when a run got stuck (a request that the views said was
possible was refused, or no action was left) or the server answered 5xx; not finishing within
the request budget does not change it.
"""

import argparse
import json
import random
import statistics
import sys
import tempfile
import warnings
from collections import deque
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))
warnings.filterwarnings("ignore")

from fastapi.testclient import TestClient  # noqa: E402

import web.game_session as gs  # noqa: E402
from balance_sim import KIT  # noqa: E402
from engine.campaign import highest_unlocked_act  # noqa: E402
from web import save_manager  # noqa: E402
from web.app import app  # noqa: E402

DEFAULT_BUDGET = 30000
HOME = "Rivermeet Town"
REST_AREA = "tavern"
SHOP_AREA = "market"
POTIONS_WANTED = 3
GOLD_FOR_A_TRIP = 50


class Finished(Exception):
    """The ending was answered."""


class OutOfBudget(Exception):
    """The request budget is used up."""


class Stuck(Exception):
    """A request that had to succeed was refused, or no action is left."""


class ServerError(Exception):
    """The server answered 5xx."""


class Player:
    """The scripted player on one test client. `play()` returns the run as the report shows it."""

    def __init__(self, client, class_name, seed, budget=DEFAULT_BUDGET):
        self.client = client
        self.class_name = class_name
        self.seed = seed
        self.budget = budget
        self.campaign = gs.get_campaign()
        self.boss_data = gs.get_bosses()
        self.abilities = gs.get_abilities()
        self.state = None
        self.defeated = []
        self.losses = {}
        self.potions = 0
        self.home = True
        self.rested = False
        self.won_since_home = False
        self.requests = 0
        self.server_errors = 0
        self.deaths = 0
        self.fights = 0
        self.rounds = 0
        self.bosses = {}
        self.finished = False
        self.stuck = False
        self.stuck_reason = None

    # -- requests -----------------------------------------------------------------------------

    def send(self, method, path, body=None, tolerate=()):
        """Send one request. A refusal whose status is not in `tolerate` means the player is stuck."""
        if self.requests >= self.budget:
            raise OutOfBudget()
        self.requests += 1
        if method == "GET":
            response = self.client.get(path)
        else:
            response = self.client.post(path, json=body if body is not None else {})
        status = response.status_code
        if status >= 500:
            self.server_errors += 1
            raise ServerError(f"{method} {path} {body}: {status}")
        if status != 200:
            if status in tolerate:
                return None
            raise Stuck(f"{method} {path} {body}: {status} {response.text[:200]}")
        data = response.json()
        if isinstance(data, dict) and isinstance(data.get("state"), dict):
            self.state = data["state"]
        elif isinstance(data, dict) and "has_character" in data:
            self.state = data   # enter, move and search answer the state itself
        return data

    def get(self, path, **kw):
        return self.send("GET", path, **kw)

    def post(self, path, body=None, **kw):
        return self.send("POST", path, body, **kw)

    # -- the run ------------------------------------------------------------------------------

    def new_game(self):
        weapon, armor = KIT[self.class_name]
        answer = self.post("/api/new-game", {"race": "Human", "class_name": self.class_name, "name": "Bot",
                                             "weapon": weapon, "armor": armor or None})
        random.seed(self.seed)
        return answer

    def play(self):
        try:
            self.new_game()
            while True:
                self.step()
        except Finished:
            self.finished = True
        except OutOfBudget:
            pass
        except Stuck as reason:
            self.stuck = True
            self.stuck_reason = str(reason)
        except ServerError as reason:
            self.stuck_reason = str(reason)
        return self.report()

    def report(self):
        character = (self.state or {}).get("character") or {}
        return {
            "class_name": self.class_name, "seed": self.seed, "finished": self.finished,
            "stuck": self.stuck, "server_errors": self.server_errors, "requests": self.requests,
            "level": character.get("level", 0), "deaths": self.deaths, "fights": self.fights,
            "rounds": self.rounds,
            "bosses": [{"id": boss_id, **entry} for boss_id, entry in self.bosses.items()],
        }

    # -- one step -----------------------------------------------------------------------------

    def step(self):
        state = self.state
        pending = state.get("pending")
        if pending and pending["kind"] in ("battle", "defeat"):
            return self.fight(self.get("/api/battle")["battle"])
        if pending and pending["kind"] == "event":
            return self.event()
        if state.get("contents") is None:
            return self.post("/api/enter")
        character = state["character"]
        if not self.home and (
                character["current_hit_points"] * 2 < character["max_hit_points"]
                or (self.potions == 0 and character["gold"] >= GOLD_FOR_A_TRIP and self.won_since_home)):
            self.home = True
            self.rested = False
            return None
        if self.home:
            return self.go_home()
        return self.hunt()

    def go_home(self):
        if self.state["location"]["name"] != HOME:
            answer = self.post("/api/travel", {"location": HOME})
            if answer.get("battle"):
                self.fight(answer["battle"])
            return
        here = self.state["area"]["id"]
        if not self.rested:
            if here != REST_AREA:
                return self.move_towards(REST_AREA)
            self.post("/api/rest")
            self.rested = True
            return
        if here != SHOP_AREA:
            return self.move_towards(SHOP_AREA)
        self.shop()
        self.home = False
        self.rested = False
        self.won_since_home = False

    def shop(self):
        shop = self.get("/api/shop")["shop"]
        for quest in [q for q in shop["quests"]["active"] if q["status"] == "ready"]:
            shop = self.post("/api/shop/quest/turn-in", {"quest_id": quest["id"]})["shop"]
        for quest in list(shop["quests"]["available"]):
            if shop["quests"]["slots_full"]:
                break
            answer = self.post("/api/shop/quest/accept", {"quest_id": quest["id"]},
                               tolerate=range(400, 500))
            if answer:
                shop = answer["shop"]
        self.upkeep()
        while self.potions < POTIONS_WANTED:
            wares = [w for w in shop["wares"]
                     if w.get("healing") and w["quantity"] > 0 and w["effective_price"] <= shop["gold"]]
            if not wares:
                break
            best = max(wares, key=lambda w: w["healing"])
            shop = self.post("/api/shop/buy", {"item_index": best["index"]})["shop"]
            self.potions += 1

    def target(self):
        """The next boss to go for and where it stands: (boss id, location, area), or None."""
        unlocked = highest_unlocked_act(self.campaign, self.defeated)
        best = None
        for act in self.campaign["acts"]:
            if act["number"] > unlocked:
                continue
            for location in act["locations"]:
                for area in location["areas"]:
                    boss_id = area.get("boss")
                    boss = self.boss_data.get(boss_id)
                    if not boss or boss_id in self.defeated:
                        continue
                    if any(needed not in self.defeated for needed in boss.get("requires", [])):
                        continue
                    if best is None or boss["level"] < self.boss_data[best[0]]["level"]:
                        best = (boss_id, location, area)
        return best

    def hunt(self):
        target = self.target()
        if target is None:
            raise Stuck("no boss left to go for and no ending")
        boss_id, location, boss_area = target
        need = self.boss_data[boss_id]["level"] + self.losses.get(boss_id, 0)
        state = self.state
        if state["location"]["name"] != location["name"]:
            answer = self.post("/api/travel", {"location": location["name"]})
            if answer.get("battle"):
                self.fight(answer["battle"])
            return
        contents = state["contents"]
        if contents.get("monster"):
            return self.fight(self.post("/api/engage", {"id": contents["monster"]["id"]})["battle"])
        if contents.get("event"):
            self.post("/api/engage", {"id": contents["event"]["id"]})
            return self.event()
        here = state["area"]["id"]
        if state["character"]["level"] >= need:
            if here != boss_area["id"]:
                return self.move_towards(boss_area["id"])
            boss = contents.get("boss")
            if not boss or boss.get("locked"):
                raise Stuck(f"{boss_id} cannot be fought in {here}: {boss}")
            return self.fight(self.post("/api/engage", {"id": boss["id"]})["battle"])
        ground = None
        for area in location["areas"]:
            if area.get("boss") or not area.get("monster_types"):
                continue
            if ground is None or area.get("encounters", 0) > ground.get("encounters", 0):
                ground = area
        if ground is None:
            raise Stuck(f"no area to level in at {location['name']}")
        if here != ground["id"]:
            return self.move_towards(ground["id"])
        self.post("/api/search")

    def move_towards(self, goal):
        """One step of a shortest path over the connections of the location the character is in."""
        name = self.state["location"]["name"]
        location = next(loc for act in self.campaign["acts"] for loc in act["locations"]
                        if loc["name"] == name)
        links = {area["id"]: area.get("connections", []) for area in location["areas"]}
        start = self.state["area"]["id"]
        first = {start: None}
        queue = deque([start])
        while queue:
            at = queue.popleft()
            if at == goal:
                break
            for nxt in links.get(at, []):
                if nxt in links and nxt not in first:
                    first[nxt] = first[at] or nxt
                    queue.append(nxt)
        if not first.get(goal):
            raise Stuck(f"{goal} cannot be reached from {start} in {name}")
        self.post("/api/move", {"area_id": first[goal]})

    def upkeep(self):
        """Spend ability points and put on better gear; this also counts the potions."""
        sheet = None
        while self.state["asi_points"] > 0:
            if sheet is None:
                sheet = self.get("/api/character")["sheet"]
            improvable = sheet["improvable"]
            if not improvable:
                break
            if sheet["primary_ability"] in improvable:
                ability = sheet["primary_ability"]
            elif "constitution" in improvable:
                ability = "constitution"
            else:
                ability = improvable[0]
            sheet = self.post("/api/character/improve", {"ability": ability})["sheet"]
        inventory = self.get("/api/character")["inventory"]
        while True:
            better = next((item for item in inventory["items"]
                           if item["type"] in ("weapon", "armor") and item.get("can_equip")
                           and (item.get("compare") or {}).get("cls") == "better"), None)
            if better is None:
                break
            route = "equip-weapon" if better["type"] == "weapon" else "equip-armor"
            inventory = self.post(f"/api/inventory/{route}", {"item_index": better["index"]})["inventory"]
        self.potions = sum(item.get("count", 1) for item in inventory["items"] if item["type"] == "potion")

    # -- fights and events --------------------------------------------------------------------

    def fight(self, battle):
        self.fights += 1
        monster = battle.get("monster") or {}
        boss_id = monster.get("boss_id") if monster.get("is_boss") else None
        if boss_id:
            entry = self.bosses.setdefault(
                boss_id, {"level": self.state["character"]["level"], "attempts": 0})
            entry["attempts"] += 1
        rounds = battle.get("round") or 0
        while True:
            phase = battle["phase"]
            rounds = battle.get("round") or rounds
            if phase == "victory":
                self.rounds += rounds
                if boss_id and boss_id not in self.defeated:
                    self.defeated.append(boss_id)
                self.won_since_home = True
                self.post("/api/battle/continue")
                self.upkeep()
                if boss_id and self.get("/api/ending", tolerate=(409,)):
                    raise Finished()
                return
            if phase == "defeat":
                self.rounds += rounds
                self.deaths += 1
                if boss_id:
                    self.losses[boss_id] = self.losses.get(boss_id, 0) + 1
                self.post("/api/battle/revive")
                return
            if phase != "fight":
                self.rounds += rounds
                return
            if not battle["player_turn"]:
                raise Stuck("a fight is on and it is not the player's turn")
            battle = self.act(battle)["battle"]

    def act(self, battle):
        player = battle["player"]
        usable = [a for a in battle["abilities"] if a["usable"]]
        if player["hp"] * 2 < player["max_hp"]:
            if battle["items"]:
                return self.post("/api/battle/item", {"item_index": battle["items"][0]["index"]})
            heal = self.dearest(a for a in usable if self.abilities[a["id"]].get("heal")
                                and self.abilities[a["id"]].get("target") == "self")
            if heal:
                return self.post("/api/battle/ability", {"ability_id": heal["id"]})
        strike = self.dearest(a for a in usable if self.abilities[a["id"]].get("damage")
                              and self.abilities[a["id"]].get("target") == "enemy")
        if strike:
            return self.post("/api/battle/ability", {"ability_id": strike["id"]})
        return self.post("/api/battle/attack")

    @staticmethod
    def dearest(abilities):
        """The ability of the highest cost, the later one in a tie; None without any."""
        best = None
        for ability in abilities:
            if best is None or ability["cost"] >= best["cost"]:
                best = ability
        return best

    def event(self):
        view = self.get("/api/event")
        event = view.get("event")
        if event:
            checks = [c for c in event["choices"] if c.get("skill")]
            if checks:
                choice = max(checks, key=lambda c: (c["modifier"] - c["dc"], -c["index"]))["index"]
            else:
                choice = 0
            self.post("/api/event/choose", {"choice": choice})
        answer = self.post("/api/event/continue")
        if answer.get("battle"):
            self.fight(answer["battle"])
        self.upkeep()


def play(client, class_name, seed, budget=DEFAULT_BUDGET):
    """Play one campaign on a fresh test client and return the run and the player."""
    player = Player(client, class_name, seed, budget)
    return player.play(), player


def run_all(classes, seeds, budget, progress=None):
    """Every playthrough, with sessions and saves in a temporary folder that is removed afterwards."""
    runs = []
    kept = gs.SESSIONS_DIR, save_manager.SAVES_DIR
    try:
        for class_name in classes:
            for seed in seeds:
                with tempfile.TemporaryDirectory(prefix="aiv-playthrough-") as folder:
                    gs.SESSIONS_DIR = Path(folder) / "sessions"
                    save_manager.SAVES_DIR = Path(folder) / "saves"
                    with TestClient(app) as client:
                        run, player = play(client, class_name, seed, budget)
                runs.append(run)
                if progress:
                    progress(run, player)
    finally:
        gs.SESSIONS_DIR, save_manager.SAVES_DIR = kept
    return runs


def run_line(run):
    outcome = "stuck" if run["stuck"] else "server error" if run["server_errors"] else \
        "finished" if run["finished"] else "not finished"
    bosses = " ".join(f"{b['level']}" + (f"x{b['attempts']}" if b["attempts"] > 1 else "")
                      for b in run["bosses"])
    return (f"{run['class_name']:10s} seed {run['seed']:<3d} {outcome:12s} L{run['level']:<2d} "
            f"deaths {run['deaths']:<3d} fights {run['fights']:<4d} rounds {run['rounds']:<5d} "
            f"requests {run['requests']:<6d} bosses at {bosses}")


def class_line(class_name, runs):
    done = [r for r in runs if r["finished"]]
    line = f"{class_name:10s} finished {len(done)} of {len(runs)}"
    if done:
        line += (f", deaths {statistics.mean(r['deaths'] for r in done):.1f}"
                 f", fights {statistics.mean(r['fights'] for r in done):.0f}"
                 f", rounds {statistics.mean(r['rounds'] for r in done):.0f}"
                 f", most requests {max(r['requests'] for r in done)}")
    return line


def main():
    parser = argparse.ArgumentParser(
        description=__doc__.split("\n")[0],
        epilog="'bosses at' lists the level at which each boss was first fought, in the order met; "
               "'x2' means two fights against it.")
    parser.add_argument("--classes", default="all", help="all, or names separated by commas (default: all)")
    parser.add_argument("--seeds", default="1,2,3,4,5,6,7,8,9,10", help="seeds separated by commas")
    parser.add_argument("--budget", type=int, default=DEFAULT_BUDGET,
                        help=f"requests a playthrough may send (default: {DEFAULT_BUDGET})")
    parser.add_argument("--json", action="store_true", help="print one JSON object instead of the lines")
    args = parser.parse_args()

    classes = list(KIT) if args.classes == "all" else [c for c in args.classes.split(",") if c]
    unknown = [c for c in classes if c not in KIT]
    if unknown:
        parser.error(f"unknown class: {', '.join(unknown)}")
    seeds = [int(s) for s in args.seeds.split(",") if s]

    def progress(run, player):
        if args.json:
            return
        print(run_line(run), flush=True)
        if player.stuck_reason:
            print(f"    {player.stuck_reason}", flush=True)

    runs = run_all(classes, seeds, args.budget, progress)
    if args.json:
        print(json.dumps({"runs": runs}))
    else:
        for class_name in classes:
            print(class_line(class_name, [r for r in runs if r["class_name"] == class_name]))
    return 1 if any(r["stuck"] or r["server_errors"] for r in runs) else 0


if __name__ == "__main__":
    sys.exit(main())
