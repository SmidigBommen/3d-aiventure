"""The campaign can be finished: the scripted player of tools/playthrough.py plays it through the JSON API.

Fighter, Wizard and Paladin on seeds 1 to 5, each from POST /api/new-game to GET /api/ending.
"""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tools"))

pytest.importorskip("httpx")
from fastapi.testclient import TestClient

import playthrough
import web.game_session as game_session
from web import save_manager
from web.app import app

CLASSES = ("Fighter", "Wizard", "Paladin")
SEEDS = (1, 2, 3, 4, 5)
BOSS_IDS = set(game_session.get_bosses())
RUN_KEYS = {"class_name", "seed", "finished", "stuck", "server_errors", "requests", "level", "deaths",
            "fights", "rounds", "bosses"}


@pytest.fixture(scope="module")
def runs(tmp_path_factory):
    """The 15 playthroughs, each with what the server holds at its end."""
    patcher = pytest.MonkeyPatch()
    played = {}
    for class_name in CLASSES:
        for seed in SEEDS:
            folder = tmp_path_factory.mktemp(f"{class_name}-{seed}")
            sessions = folder / "sessions"
            sessions.mkdir()
            patcher.setattr(game_session, "SESSIONS_DIR", sessions)
            patcher.setattr(save_manager, "SAVES_DIR", folder / "saves")
            with TestClient(app) as client:
                run, player = playthrough.play(client, class_name, seed)
                files = list(sessions.glob("*.json"))
                assert len(files) == 1
                played[class_name, seed] = {
                    "run": run, "reason": player.stuck_reason,
                    "session": json.loads(files[0].read_text(encoding="utf-8")),
                    "ending": client.get("/api/ending"),
                    "journal": client.get("/api/journal").json()["journal"],
                }
    patcher.undo()
    return played


def test_every_class_finishes_on_most_seeds(runs):
    for class_name in CLASSES:
        finished = [seed for seed in SEEDS if runs[class_name, seed]["run"]["finished"]]
        assert len(finished) >= 3, f"{class_name} finished on seeds {finished}"


def test_no_server_error_and_never_stuck(runs):
    for key, played in runs.items():
        assert played["run"]["server_errors"] == 0, (key, played["reason"])
        assert not played["run"]["stuck"], (key, played["reason"])
        assert played["run"]["requests"] <= playthrough.DEFAULT_BUDGET


def test_a_finished_run_has_the_ending_and_every_boss(runs):
    for key, played in runs.items():
        if not played["run"]["finished"]:
            continue
        assert played["ending"].status_code == 200, key
        ending = played["ending"].json()["ending"]
        assert ending["title"] == "The Crown Restored"
        assert len(ending["paragraphs"]) == 3
        assert set(played["session"]["defeated_bosses"]) == BOSS_IDS, key
        assert played["journal"]["campaign_complete"] is True
        assert {boss["id"] for boss in played["run"]["bosses"]} == BOSS_IDS


def test_the_report_counts_what_happened(runs):
    for played in runs.values():
        run = played["run"]
        assert set(run) == RUN_KEYS
        assert run["fights"] >= len(run["bosses"]) and run["rounds"] >= run["fights"] - run["deaths"]
        for boss in run["bosses"]:
            assert boss["id"] in BOSS_IDS and boss["level"] >= 1 and boss["attempts"] >= 1
        assert run["deaths"] >= sum(boss["attempts"] - 1 for boss in run["bosses"])


def test_the_same_seed_plays_the_same_game(tmp_path, monkeypatch, runs):
    sessions = tmp_path / "sessions"
    sessions.mkdir()
    monkeypatch.setattr(game_session, "SESSIONS_DIR", sessions)
    monkeypatch.setattr(save_manager, "SAVES_DIR", tmp_path / "saves")
    with TestClient(app) as client:
        run, _ = playthrough.play(client, "Wizard", 2)
    assert run == runs["Wizard", 2]["run"]


def test_the_budget_ends_a_run_without_calling_it_stuck(tmp_path, monkeypatch):
    sessions = tmp_path / "sessions"
    sessions.mkdir()
    monkeypatch.setattr(game_session, "SESSIONS_DIR", sessions)
    monkeypatch.setattr(save_manager, "SAVES_DIR", tmp_path / "saves")
    with TestClient(app) as client:
        run, _ = playthrough.play(client, "Fighter", 1, budget=60)
    assert run["requests"] == 60 and not run["finished"] and not run["stuck"] and run["server_errors"] == 0


def _tool(*args, data):
    env = {**os.environ, "AIVENTURE_DATA": str(data)}
    return subprocess.run([sys.executable, "tools/playthrough.py", *args], cwd=ROOT, env=env,
                          capture_output=True, text=True, timeout=600)


def test_the_command_line(tmp_path):
    data = tmp_path / "data"
    data.mkdir()
    done = _tool("--classes", "Fighter", "--seeds", "1", "--json", data=data)
    assert done.returncode == 0, done.stderr
    report = json.loads(done.stdout)
    assert list(report) == ["runs"] and len(report["runs"]) == 1
    run = report["runs"][0]
    assert set(run) == RUN_KEYS
    assert (run["class_name"], run["seed"], run["stuck"], run["server_errors"]) == ("Fighter", 1, False, 0)
    assert run["requests"] <= 30000
    assert not [path for path in data.rglob("*") if path.is_file()]

    lines = _tool("--classes", "Wizard", "--seeds", "2", "--budget", "40", data=data)
    assert lines.returncode == 0, lines.stderr
    assert "Wizard" in lines.stdout and "not finished" in lines.stdout and "finished 0 of 1" in lines.stdout

    assert _tool("--help", data=data).returncode == 0
    assert not list(data.iterdir())
