"""The Abandoned Watchtower, one room per campaign area: "once a border outpost, now home to monsters".
Run: blender -b --factory-startup --python tools/world_pictures/watchtower.py -- OUT.glb AREA     (also writes OUT.json, see aivroom.py)
AREA: approach, courtyard, stable, ground_floor, basement, upper_floor, tower_top (the ids of json/campaign.json).
Three are open to the night sky (approach, courtyard, tower_top), the stable has half a roof left."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivroom import *

args = sys.argv[sys.argv.index("--") + 1:]
out, area = args[0], args[1]
reset()
flame = glow_material("flame", "#ffb040", 2.0); ember = glow_material("ember", "#ff5a1e", 2.0)
void = glow_material("void", GLOW["void"], 2.0); night = glow_material("night", "#3f5aa8", 0.9)
GREENS = ["#4f7a3a", "#5d8a42", "#446b33", "#6a9a4a"]; MOSS = "#5f8046"; BONE = "#d9d2bd"; STRAW = "#c9a94e"
DAMP = ["#6f6d6c", "#636160", "#7a7672", "#5a5857", "#55524f"]
R = None


def put(*obs):
    return R.add(*obs)


def torch(wall, along, lit=True, z=2.1):
    R.on(wall, (0.1, 0.3, 0.08), along, z, -0.15, IRON)
    x, y = R.spot(wall, along, -0.3)
    put(prism("torch", 0.035, 0.055, 0.45, WOOD2, n=5, loc=(x, y, z)))
    if lit:
        put(prism("torch_flame", 0.07, 0.05, 0.04, "#000000", n=5, tip=0.24, loc=(x, y, z + 0.45), material=flame))
        lx, ly = R.spot(wall, along, -0.7); R.light(lx, ly, z + 0.5, "#ff9a3c", 30, "torch", reach=13)
    else:
        put(prism("torch_char", 0.05, 0.03, 0.08, "#1c1614", n=5, loc=(x, y, z + 0.45)))


def barrel(x, y, lying=False, broken=False, solid=True):
    rnd = R.rnd
    if lying:
        put(prism("barrel", 0.36, 0.36, 0.95, WOOD2, n=10, loc=(x, y - 0.47, 0.36), rot=(-90, 0, rnd.uniform(-20, 20)), vary=0.1))
    else:
        put(prism("barrel", 0.36, 0.36, 0.5 if broken else 0.95, WOOD2, n=10, loc=(x, y, 0), vary=0.1))
        for h in ((0.14,) if broken else (0.14, 0.8)):
            put(prism("hoop", 0.385, 0.385, 0.05, IRON, n=10, loc=(x, y, h)))
    if solid:
        R.solid(x, y, 0.4, 0.5 if lying else 0.4, "barrel", 0.95)


def crate(x, y, s=0.8, z=0.0, solid=True, yaw=None):
    yaw = R.rnd.uniform(-20, 20) if yaw is None else yaw
    put(box("crate", (s, s, s), R.rnd.choice([WOOD, WOOD2, "#7d5f40"]), loc=(x, y, z + s / 2), rot=(0, 0, yaw), vary=0.08, seed=int(x * 7 + y * 13)))
    for e in (-1, 1):
        put(box("crate_band", (s + 0.03, 0.07, s + 0.03), BEAM, loc=(x, y, z + s / 2), rot=(0, 0, yaw + (0 if e > 0 else 90))))
    if solid and z == 0:
        R.solid(x, y, s * 0.6, s * 0.6, "crate", s)


def rubble(x, y, r=0.9, n=7, solid=True, cols=None):
    rnd = R.rnd; cols = cols or STONES
    for k in range(n):
        a, d, s = rnd.uniform(0, math.tau), rnd.uniform(0, r) ** 1.3 / max(r, 0.01) ** 0.3, rnd.uniform(0.25, 0.6)
        put(rock("rubble", (s, s * rnd.uniform(0.7, 1.0), s * 0.7), rnd.choice(cols), seed=rnd.randint(0, 9999), cuts=6,
                 loc=(x + math.cos(a) * d, y + math.sin(a) * d, s * 0.22 + (r - d) * 0.25), rot=(rnd.uniform(0, 40), 0, rnd.uniform(0, 360))))
    if solid:
        R.solid(x, y, r * 0.8, r * 0.8, "rubble", 0.6)


def weeds(x, y, n=6, h=0.5, spread=0.25):
    rnd = R.rnd
    for k in range(n):
        a = rnd.uniform(0, 360); hh = h * rnd.uniform(0.6, 1.2)
        put(prism("weed", 0.035, 0.004, hh, rnd.choice(GREENS), n=3, loc=(x + rnd.uniform(-spread, spread), y + rnd.uniform(-spread, spread), 0),
                  rot=(rnd.uniform(8, 35), 0, a), vary=0.12, seed=k))


def vine(wall, along, height):
    rnd = R.rnd; a = along; z = 0.0
    while z < height:
        seg = rnd.uniform(0.5, 0.9); lean = rnd.uniform(-25, 25)
        R.on(wall, (0.07, 0.05, seg + 0.08), a, z + seg / 2, -0.12, "#3f5a30", vary=0.1)
        for k in range(2):
            x, y = R.spot(wall, a + rnd.uniform(-0.25, 0.25), -0.16)
            put(prism("leaf", 0.19, 0.06, 0.08, rnd.choice(GREENS), n=5, tip=0.1, loc=(x, y, z + rnd.uniform(0, seg)), rot=(rnd.uniform(-40, 40), rnd.uniform(-40, 40), rnd.uniform(0, 70)), vary=0.12))
        a += math.sin(math.radians(lean)) * 0.3; z += seg


def bones(x, y, n=6, skull=True):
    rnd = R.rnd
    for k in range(n):
        ln = rnd.uniform(0.25, 0.5)
        put(prism("bone", 0.03, 0.03, ln, BONE, n=5, loc=(x + rnd.uniform(-0.4, 0.4), y + rnd.uniform(-0.4, 0.4), 0.04), rot=(90, 0, rnd.uniform(0, 360)), vary=0.05))
    if skull:
        put(rock("skull", (0.22, 0.26, 0.2), BONE, seed=3, cuts=5, loc=(x + 0.2, y - 0.1, 0.1)))


def table(x, y, w=2.4, d=1.0, tipped=False):
    if tipped:
        put(box("table_top", (w, 0.08, d), WOOD, loc=(x, y, d / 2), rot=(12, 0, R.rnd.uniform(-15, 15)), vary=0.06))
        R.solid(x, y, w / 2, 0.3, "tipped table", d)
        return
    put(box("table_top", (w, d, 0.08), WOOD, loc=(x, y, 0.78), vary=0.06, bevel=0.01))
    for sx in (-1, 1):
        for sy in (-1, 1):
            put(box("table_leg", (0.1, 0.1, 0.74), BEAM, loc=(x + sx * (w / 2 - 0.12), y + sy * (d / 2 - 0.12), 0.37)))
    R.solid(x, y, w / 2, d / 2, "table", 0.85)


def bench(x, y, w=2.0, tipped=False, yaw=0):
    if tipped:
        put(box("bench", (w, 0.3, 0.06), WOOD2, loc=(x, y, 0.16), rot=(80, 0, yaw), vary=0.06))
    else:
        put(box("bench", (w, 0.32, 0.06), WOOD2, loc=(x, y, 0.45), rot=(0, 0, yaw), vary=0.06))
        c, s_ = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        for e in (-1, 1):
            put(box("bench_leg", (0.08, 0.28, 0.45), BEAM, loc=(x + e * c * (w / 2 - 0.15), y + e * s_ * (w / 2 - 0.15), 0.225), rot=(0, 0, yaw)))


def bunk(x, y, collapsed=False):
    """A two-tier bunk, 2 m long along x, its head towards -x."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            put(box("bunk_post", (0.1, 0.1, 1.0 if collapsed else 1.9), BEAM, loc=(x + sx * 0.98, y + sy * 0.45, 0.5 if collapsed else 0.95)))
    put(box("bunk_low", (2.0, 0.9, 0.1), WOOD2, loc=(x, y, 0.4), vary=0.06), box("bunk_straw", (1.9, 0.82, 0.1), "#b8a46a", loc=(x, y, 0.5), vary=0.08),
        box("bunk_blanket", (1.1, 0.86, 0.05), R.rnd.choice(["#5a3038", "#3a4a5a", "#4a4a3a"]), loc=(x + 0.3, y, 0.57), vary=0.08))
    if collapsed:
        put(box("bunk_fallen", (2.0, 0.9, 0.1), WOOD2, loc=(x + 0.1, y + 0.1, 0.95), rot=(0, 22, 4), vary=0.06))
    else:
        put(box("bunk_high", (2.0, 0.9, 0.1), WOOD2, loc=(x, y, 1.45), vary=0.06), box("bunk_straw", (1.9, 0.82, 0.08), "#b8a46a", loc=(x, y, 1.54), vary=0.08))
    R.solid(x, y, 1.05, 0.5, "bunk", 1.9)


def rack(wall, along, spears=4):
    """A weapon rack against a wall with spears and a shield."""
    for z in (0.5, 1.5):
        R.on(wall, (1.6, 0.1, 0.1), along, z, -0.22, WOOD2)
    for e in (-1, 1):
        R.on(wall, (0.1, 0.3, 1.7), along + e * 0.8, 0.85, -0.2, BEAM)
    for k in range(spears):
        a = along - 0.55 + k * 1.1 / max(1, spears - 1)
        R.on(wall, (0.045, 0.045, 2.2), a, 1.1, -0.3, WOOD)
        x, y = R.spot(wall, a, -0.3); put(prism("spear_tip", 0.05, 0.01, 0.0, "#9aa0a8", n=4, tip=0.25, loc=(x, y, 2.2)))
    x, y = R.spot(wall, along, -0.45); R.solid(x, y, 0.85 if wall in ("north", "south") else 0.3, 0.3 if wall in ("north", "south") else 0.85, "weapon rack", 1.7)


def shield(wall, along, z=2.2, col="#6a3038"):
    x, y = R.spot(wall, along, -0.1)
    put(prism("shield", 0.38, 0.38, 0.06, col, n=8, loc=(x, y, z), rot=(90, 0, YAW[wall]), vary=0.08), prism("boss", 0.1, 0.06, 0.1, "#9aa0a8", n=6, loc=(x, y, z), rot=(90, 0, YAW[wall])))


def banner(wall, along, z=3.0, col="#5a2a30", length=1.8):
    R.on(wall, (1.0, 0.06, 0.06), along, z, -0.14, BEAM)
    for k in range(4):              # tattered: strips of different lengths
        ln = length * R.rnd.uniform(0.45, 1.0)
        R.on(wall, (0.23, 0.03, ln), along - 0.36 + k * 0.24, z - ln / 2, -0.12, col, vary=0.1, seed=k)


def chest(x, y, yaw=0):
    put(box("chest", (0.9, 0.55, 0.45), WOOD, loc=(x, y, 0.225), rot=(0, 0, yaw), vary=0.08), box("chest_lid", (0.94, 0.59, 0.14), WOOD2, loc=(x, y, 0.52), rot=(0, 0, yaw), bevel=0.04),
        box("chest_band", (0.1, 0.61, 0.6), "#b59a52", loc=(x, y, 0.3), rot=(0, 0, yaw)))
    R.solid(x, y, 0.5, 0.5, "chest", 0.6)


def pine(x, y, h=8.0, seed=0):
    rnd = random.Random(seed)
    put(prism("trunk", 0.2, 0.09, h * 0.5, "#4a3a2e", n=5, loc=(x, y, 0), vary=0.1))
    z, r = h * 0.22, h * 0.24
    for i in range(4):
        th = h * 0.28
        put(prism("tier", r, r * 0.25, th * 0.75, rnd.choice(["#2f4a36", "#27402f", "#365540"]), n=6, tip=th * 0.25, loc=(x, y, z), rot=(0, 0, rnd.uniform(0, 50)), vary=0.12, seed=seed + i))
        z += th * 0.6; r *= 0.74


def dead_tree(x, y, h=5.0, seed=0):
    rnd = random.Random(seed); top = (x + rnd.uniform(-0.3, 0.3), y + rnd.uniform(-0.3, 0.3), h * 0.6)
    put(limb("dead_trunk", (x, y, 0), top, 0.3, 0.14, "#4a4038", n=6, vary=0.1, seed=seed))
    for i in range(4):
        a = rnd.uniform(0, math.tau); ln = rnd.uniform(1.0, 2.0)
        put(limb("dead_branch", top if i < 2 else (x, y, h * 0.4), (top[0] + math.cos(a) * ln, top[1] + math.sin(a) * ln, h * rnd.uniform(0.7, 1.0)), 0.09, 0.02, "#40362f", n=4, seed=i))
    R.solid(x, y, 0.35, 0.35, "dead tree", h)


def forest_outside(count, near=1.5, far=16.0, sides=("east", "west", "south", "north"), seed=1):
    """Pines beyond the walls, so there is a wood around the place."""
    rnd = random.Random(seed)
    for k in range(count):
        wall = rnd.choice(sides); L = R.length[wall]
        x, y = R.spot(wall, rnd.uniform(-L / 2 - far, L / 2 + far), rnd.uniform(near + 0.6, far))
        pine(x, y, rnd.uniform(6, 12), seed=k)


def moonlit(strength=0.9):
    R.sky("watchtower", moon_strength=strength); R.ambient("#8f9cc8", 0.6)


# -------------------------------------------------------------------------------------------------------------------
if area == "approach":                # "A crumbling stone path leads to the abandoned structure."
    W, D = 16.0, 24.0
    R = Room("watchtower_approach", W, D, 6.5, seed=31, style="stone", roof=False, floor="earth", heights=dict(north=6.5, east=2.2, west=2.4, south=1.6), earth="#5a5040")
    rnd = R.rnd; moonlit()
    R.flags(-1.6, 1.6, -D / 2, D / 2, missing=0.38)                      # the path, half gone
    R.door("north", 0, to="courtyard", width=2.6, height=3.0, kind="gate"); R.battlements("north")
    for s in (-1, 1):                                                    # the gate towers
        put(prism("gate_tower", 2.3, 2.1, 8.5, STONES[1], n=8, loc=(s * 4.2, D / 2 + 1.0, 0), vary=0.08, seed=s))
        for k in range(8):
            a = k / 8 * math.tau
            put(box("tower_merlon", (0.8, 0.5, 0.8), STONES[k % 5], loc=(s * 4.2 + math.cos(a) * 1.9, D / 2 + 1.0 + math.sin(a) * 1.9, 8.9), rot=(0, 0, math.degrees(a) + 90)))
        put(box("slit", (0.16, 0.1, 1.1), "#0b0a0c", loc=(s * 4.2, D / 2 - 1.12, 5.0), vary=0))
        torch("north", -s * 1.9, lit=True, z=2.4)
    put(box("keep", (8, 8, 26), STONES[3], loc=(1.5, D / 2 + 24, 13), vary=0.06), box("keep_top", (9, 9, 1.2), STONES[4], loc=(1.5, D / 2 + 24, 26.4), vary=0.06))
    for k in range(10):
        a = k / 10 * math.tau
        put(box("keep_merlon", (1.2, 0.9, 1.2), STONES[k % 5], loc=(1.5 + math.cos(a) * 4.2, D / 2 + 24 + math.sin(a) * 4.2, 27.6)))
    put(box("keep_glint", (0.5, 0.2, 1.0), "#000000", loc=(1.5, D / 2 + 19.9, 22), material=void))
    for wall, n in (("east", 5), ("west", 5), ("north", 3)):
        for k in range(n):
            vine(wall, rnd.uniform(-R.length[wall] / 2 + 1, R.length[wall] / 2 - 1), rnd.uniform(1.2, 2.2) if wall != "north" else rnd.uniform(2.5, 5))
    rubble(W / 2 - 1.2, 3.5, 1.3, 12); rubble(-W / 2 + 1.1, -5.5, 1.1, 10); rubble(2.6, 9.5, 0.8, 6, solid=False)
    for k in range(3):                                                   # stones fallen from the west wall top
        put(box("fallen_block", (0.7, 0.45, 0.4), STONES[k], loc=(-W / 2 + 1.6 + k * 0.5, 2 + k * 0.9, 0.2), rot=(rnd.uniform(-15, 15), rnd.uniform(-15, 15), rnd.uniform(0, 90))))
    # a cart left on the path side, one wheel off
    cx, cy = 4.4, -3.5
    put(box("cart_bed", (1.5, 2.6, 0.12), WOOD2, loc=(cx, cy, 0.62), rot=(0, 9, 12), vary=0.08), box("cart_side", (0.08, 2.6, 0.5), WOOD, loc=(cx - 0.72, cy + 0.15, 0.95), rot=(0, 9, 12)),
        box("cart_side", (0.08, 2.6, 0.5), WOOD, loc=(cx + 0.72, cy - 0.15, 0.72), rot=(0, 9, 12)), box("cart_shaft", (0.09, 2.2, 0.09), BEAM, loc=(cx - 0.5, cy - 2.1, 0.3), rot=(-12, 0, 12)),
        prism("cart_wheel", 0.62, 0.62, 0.1, BEAM, n=10, loc=(cx - 0.95, cy + 0.2, 0.62), rot=(0, 90, 12)), prism("cart_wheel_off", 0.62, 0.62, 0.1, BEAM, n=10, loc=(cx + 1.6, cy + 1.2, 0.05), rot=(6, 0, 0)))
    R.solid(cx, cy, 1.1, 1.5, "broken cart", 1.2)
    # a goblin camp: dead fire, bones, a crate
    fx, fy = -4.3, 4.5
    for k in range(7):
        a = k / 7 * math.tau; put(rock("fire_stone", (0.3, 0.3, 0.24), STONES[k % 5], seed=k, cuts=5, loc=(fx + math.cos(a) * 0.55, fy + math.sin(a) * 0.55, 0.1)))
    for k in range(3):
        put(prism("charred_log", 0.07, 0.06, 0.8, "#1c1614", n=5, loc=(fx - 0.35, fy + (k - 1) * 0.12, 0.1), rot=(0, 90, k * 50)))
    put(box("fire_glow", (0.3, 0.3, 0.03), "#000000", loc=(fx, fy, 0.06), material=ember)); R.light(fx, fy, 0.6, "#ff7a30", 10, "dying camp fire", reach=7)
    R.solid(fx, fy, 0.7, 0.7, "camp fire", 0.3); bones(fx + 1.4, fy - 0.6); crate(fx - 1.6, fy + 0.9, 0.7); barrel(fx - 1.2, fy - 1.3, broken=True)
    # a leaning signpost and a dead tree
    put(box("sign_post", (0.12, 0.12, 2.2), BEAM, loc=(-2.4, -8, 1.05), rot=(0, -12, 0)), box("sign_board", (1.1, 0.06, 0.3), WOOD, loc=(-2.7, -8.05, 1.9), rot=(0, -12, 8), vary=0.08))
    R.solid(-2.4, -8, 0.2, 0.2, "signpost", 2.0); dead_tree(5.6, 5.5, 5.5, seed=4); dead_tree(-5.8, -9.5, 4.5, seed=9)
    for k in range(70):
        x, y = rnd.uniform(-W / 2 + 0.4, W / 2 - 0.4), rnd.uniform(-D / 2 + 0.4, D / 2 - 0.4)
        weeds(x, y, rnd.randint(3, 6), 0.3 if abs(x) < 1.6 else rnd.uniform(0.4, 0.8))
    forest_outside(70, sides=("east", "west", "south"), seed=5)
    R.spawn(0, -D / 2 + 2.5); R.slot("monster", 0.4, 3.0); R.slot("event", -4.6, -1.5); R.slot("search", 5.2, -6.8)

elif area == "courtyard":             # "Weeds and vines have overtaken what was once a well-maintained training ground."
    W, D = 20.0, 18.0
    R = Room("watchtower_courtyard", W, D, 5.0, seed=32, style="stone", roof=False, missing=0.28, heights=dict(north=13.0, east=5.0, west=5.0, south=5.0), earth="#55503c")
    rnd = R.rnd; moonlit()
    R.door("south", 0, to="approach", width=2.6, height=3.0, kind="gate"); R.door("north", 0, to="ground_floor", width=1.6, height=2.6); R.door("east", 2.0, to="stable", width=1.8, height=2.4)
    for wall in ("south", "east", "west", "north"):
        R.battlements(wall)
    put(box("keep_upper", (10.5, 9, 13), STONES[3], loc=(0, D / 2 + 4.7, 19.5), vary=0.06))
    for a in (-6, -3, 3, 6):                                            # arrow slits in the keep
        for z in (5.0, 9.0):
            R.on("north", (0.18, 0.08, 1.2), a, z, -0.03, "#0b0a0c", vary=0)
    R.on("north", (0.5, 0.08, 1.0), 0, 10.5, -0.03, "#000000", material=void)
    torch("north", -1.6, True, 2.6); torch("north", 1.6, True, 2.6); torch("south", 2.2, False); torch("south", -2.2, False)
    for sx in (-1, 1):                                                   # a wall-walk on wooden posts along the side walls
        put(box("wall_walk", (1.3, D, 0.12), WOOD2, loc=(sx * (W / 2 - 0.65), 0, 3.6), vary=0.08))
        for k in range(5):
            put(box("walk_post", (0.16, 0.16, 3.6), BEAM, loc=(sx * (W / 2 - 1.2), -D / 2 + 1.5 + k * 3.75, 1.8)))
            R.solid(sx * (W / 2 - 1.2), -D / 2 + 1.5 + k * 3.75, 0.12, 0.12, "post", 3.6)
    put(box("walk_fallen", (1.3, 3.2, 0.12), WOOD2, loc=(-W / 2 + 1.6, -5.5, 1.2), rot=(0, 50, 8), vary=0.08))
    for k, (x, y) in enumerate(((-6.0, 2.5), (-6.0, -0.5), (-3.5, 1.0))):  # training dummies
        lean = (0, 0, 0) if k != 1 else (0, 14, 0)
        put(box("dummy_post", (0.14, 0.14, 1.8), BEAM, loc=(x, y, 0.9), rot=lean), box("dummy_arms", (1.2, 0.1, 0.1), BEAM, loc=(x, y, 1.4), rot=lean),
            prism("dummy_body", 0.26, 0.22, 0.7, STRAW, n=7, loc=(x, y, 0.8), rot=lean, vary=0.1), rock("dummy_head", (0.3, 0.3, 0.32), STRAW, seed=k, cuts=5, loc=(x, y, 1.72)),
            prism("dummy_foot", 0.3, 0.3, 0.1, WOOD2, n=6, loc=(x, y, 0)))
        R.solid(x, y, 0.3, 0.3, "training dummy", 1.9)
    for k, a in enumerate((6.5, 4.5)):                                   # archery butts against the keep wall
        x, y = R.spot("north", a, -0.6)
        put(prism("butt", 0.6, 0.6, 0.25, STRAW, n=10, loc=(x, y, 1.2), rot=(90, 0, 0), vary=0.08), prism("butt_ring", 0.38, 0.38, 0.02, "#a03030", n=10, loc=(x, y - 0.26, 1.2), rot=(90, 0, 0)),
            prism("butt_eye", 0.14, 0.14, 0.02, "#e8e0c8", n=8, loc=(x, y - 0.28, 1.2), rot=(90, 0, 0)), box("butt_leg", (0.1, 0.5, 1.3), BEAM, loc=(x - 0.35, y + 0.1, 0.6), rot=(14, 0, 0)),
            box("butt_leg", (0.1, 0.5, 1.3), BEAM, loc=(x + 0.35, y + 0.1, 0.6), rot=(14, 0, 0)))
        R.solid(x, y, 0.65, 0.4, "archery butt", 1.8)
    rack("west", 5.5); rack("west", -3.0, spears=2)
    wx, wy = 5.5, -3.5                                                   # the well, overgrown
    put(prism("well_ring", 1.0, 1.0, 0.8, STONES[0], n=10, loc=(wx, wy, 0), vary=0.12), prism("well_dark", 0.78, 0.78, 0.02, "#0b0a0c", n=10, loc=(wx, wy, 0.74), vary=0),
        box("well_post", (0.14, 0.14, 2.1), BEAM, loc=(wx - 0.9, wy, 1.05)), box("well_post", (0.14, 0.14, 1.4), BEAM, loc=(wx + 0.9, wy, 0.7), rot=(0, 10, 0)),
        box("well_beam", (2.0, 0.12, 0.12), BEAM, loc=(wx + 0.2, wy + 0.2, 0.5), rot=(0, 30, 12)))
    tint_up(R.P[-5], MOSS, amount=0.7, seed=2, chance=0.6); R.solid(wx, wy, 1.05, 1.05, "well", 0.9)
    tx, ty = -5.5, -5.0                                                  # a young tree has come up through the flags
    put(limb("tree_trunk", (tx, ty, 0), (tx + 0.3, ty + 0.2, 3.0), 0.22, 0.12, "#5a4636", n=6, vary=0.1))
    for k in range(5):
        a = rnd.uniform(0, math.tau); put(rock("tree_crown", (2.0, 2.0, 1.6), rnd.choice(GREENS), seed=40 + k, cuts=9, loc=(tx + 0.3 + math.cos(a) * 0.9, ty + 0.2 + math.sin(a) * 0.9, 3.4 + rnd.uniform(-0.3, 0.7)), vary=0.12))
    R.solid(tx, ty, 0.3, 0.3, "tree", 3.0)
    put(prism("column_base", 0.5, 0.45, 0.5, STONES[2], n=8, loc=(3.0, 4.5, 0), vary=0.1), prism("column_fallen", 0.38, 0.34, 2.6, STONES[0], n=8, loc=(3.4, 4.2, 0.36), rot=(0, 90, -25), vary=0.1))
    R.solid(3.0, 4.5, 0.5, 0.5, "column base", 0.5); R.solid(4.4, 3.6, 1.2, 0.6, "fallen column", 0.7)
    rubble(-W / 2 + 2.6, -6.5, 1.0, 9); rubble(7.5, 6.5, 0.9, 8); bones(1.5, -5.5, 8); crate(8.4, -6.8, 0.8); crate(7.5, -7.2, 0.6); barrel(8.6, -5.6, broken=True)
    banner("north", -3.6, z=6.5, length=2.6); banner("north", 3.6, z=6.5, length=2.6)
    for wall, n in (("east", 7), ("west", 7), ("south", 6), ("north", 6)):
        for k in range(n):
            vine(wall, rnd.uniform(-R.length[wall] / 2 + 0.8, R.length[wall] / 2 - 0.8), rnd.uniform(2, 4.6) if wall != "north" else rnd.uniform(3, 8))
    for k in range(150):
        weeds(rnd.uniform(-W / 2 + 0.4, W / 2 - 0.4), rnd.uniform(-D / 2 + 0.4, D / 2 - 0.4), rnd.randint(3, 7), rnd.uniform(0.3, 0.75))
    forest_outside(34, near=3, sides=("east", "west", "south"), seed=6)
    R.spawn(0, -D / 2 + 2.2); R.slot("monster", 0.5, 1.5); R.slot("event", -2.5, -4.2); R.slot("search", 8.0, 0.8)

elif area == "stable":                # "The collapsed remains of horse stables, now home to scavenging creatures."
    W, D, H = 14.0, 10.0, 3.6
    R = Room("watchtower_stable", W, D, H, seed=33, style="stone", roof=False, floor="earth", earth="#5e4e38")
    rnd = R.rnd; R.sky("watchtower", moon_strength=0.9); R.ambient("#8f9cc8", 0.6)
    R.door("west", 0, to="courtyard", width=1.8, height=2.4)
    for k in range(60):                                                  # straw on the floor
        put(box("straw", (rnd.uniform(0.4, 1.1), rnd.uniform(0.3, 0.8), 0.02), STRAW, loc=(rnd.uniform(-W / 2 + 0.6, W / 2 - 0.6), rnd.uniform(-D / 2 + 0.6, D / 2 - 0.6), 0.012 + k * 0.0003), rot=(0, 0, rnd.uniform(0, 180)), vary=0.12, seed=k))
    for k in range(10):                                                  # rafters; the roof is left over the west half only
        x = -W / 2 + 0.7 + k * 1.4
        if x < 1.0 or k == 8:
            put(box("rafter", (0.2, D + 0.6, 0.24), BEAM, loc=(x, 0, H + 0.1), vary=0.08, seed=k))
    put(box("roof_left", (W / 2 + 1.2, D + 0.8, 0.1), "#5a4a3c", loc=(-W / 4 - 0.1, 0, H + 0.28), vary=0.08), box("roof_ridge", (0.24, D + 0.6, 0.3), BEAM, loc=(1.1, 0, H + 0.1)))
    for k in range(9):                                                   # broken ends of roof boards hanging over the gap
        put(box("roof_board", (rnd.uniform(0.5, 1.4), 0.5, 0.06), "#5a4a3c", loc=(1.5, -D / 2 + 0.6 + k * 1.1, H + 0.2 - rnd.uniform(0, 0.25)), rot=(0, rnd.uniform(8, 30), 0), vary=0.1, seed=k))
    put(box("fallen_rafter", (0.2, 5.2, 0.24), BEAM, loc=(4.2, -0.8, 1.5), rot=(34, 0, 20), vary=0.08), box("fallen_rafter", (0.2, 4.4, 0.24), BEAM, loc=(5.4, 2.0, 0.9), rot=(-22, 0, -50), vary=0.08),
        box("fallen_rafter", (0.2, 3.6, 0.24), BEAM, loc=(2.6, 1.8, 0.14), rot=(0, 0, 70), vary=0.08))
    R.solid(4.2, -0.8, 0.7, 1.6, "fallen rafter", 2.5); R.solid(5.4, 2.0, 1.3, 0.9, "fallen rafter", 1.6)
    rubble(5.6, -3.2, 1.2, 12); rubble(3.2, 3.6, 0.7, 6, solid=False)
    for k in range(5):                                                   # stalls along the far wall
        x = -W / 2 + 0.1 + k * 2.4
        if k:
            put(box("stall_wall", (0.12, 2.6, 1.4 if k < 4 else 0.7), WOOD2, loc=(x, D / 2 - 1.3, 0.7 if k < 4 else 0.35), vary=0.08, seed=k), box("stall_post", (0.18, 0.18, 2.0 if k < 4 else 1.0), BEAM, loc=(x, D / 2 - 2.6, 1.0 if k < 4 else 0.5)))
            R.solid(x, D / 2 - 1.3, 0.12, 1.35, "stall", 1.4)
        if k < 4:
            cx = x + 1.2
            put(rock("hay", (1.6, 1.3, 0.9), STRAW, seed=70 + k, cuts=8, loc=(cx + rnd.uniform(-0.2, 0.2), D / 2 - 0.9, 0.28), vary=0.12))
            put(box("trough", (1.4, 0.4, 0.3), WOOD, loc=(cx, D / 2 - 2.4, 0.4), vary=0.08), box("trough_leg", (0.1, 0.36, 0.3), BEAM, loc=(cx - 0.55, D / 2 - 2.4, 0.15)), box("trough_leg", (0.1, 0.36, 0.3), BEAM, loc=(cx + 0.55, D / 2 - 2.4, 0.15)))
            R.solid(cx, D / 2 - 2.4, 0.72, 0.22, "trough", 0.6)
            if k % 2 == 0:
                put(box("stall_gate", (1.0, 0.08, 1.0), WOOD, loc=(cx - 0.6, D / 2 - 2.9, 0.6), rot=(0, 0, 35), vary=0.08))
    bones(-2.2, D / 2 - 1.4, 9)                                           # a horse that never got out
    put(rock("horse_skull", (0.3, 0.55, 0.26), BONE, seed=5, cuts=6, loc=(-1.5, D / 2 - 1.9, 0.14)))
    for k in range(3):                                                   # saddle rail and tack on the near wall
        a = -4.0 + k * 1.6
        R.on("south", (0.1, 0.5, 0.1), a, 1.2, -0.3, BEAM)
        x, y = R.spot("south", a, -0.45); put(rock("saddle", (0.5, 0.6, 0.3), "#5a3d2a", seed=k, cuts=6, loc=(x, y, 1.32), vary=0.1))
    R.on("south", (5.2, 0.08, 0.08), -4.0 + 1.6, 2.0, -0.12, BEAM)
    for k in range(6):
        R.on("south", (0.04, 0.04, rnd.uniform(0.4, 0.9)), -6.0 + k * 0.9, 1.65, -0.14, "#3a2a1e")
    put(prism("wheel", 0.62, 0.62, 0.1, BEAM, n=10, loc=(-W / 2 + 0.5, -D / 2 + 1.6, 0.62), rot=(0, 78, 0)), prism("wheel_hub", 0.12, 0.12, 0.16, IRON, n=6, loc=(-W / 2 + 0.56, -D / 2 + 1.6, 0.62), rot=(0, 78, 0)))
    R.solid(-W / 2 + 0.4, -D / 2 + 1.6, 0.3, 0.65, "cart wheel", 1.2)
    barrel(-W / 2 + 0.7, -D / 2 + 3.2); barrel(1.0, -D / 2 + 0.7, lying=True); crate(-1.2, -D / 2 + 0.8, 0.7); crate(-2.1, -D / 2 + 0.75, 0.55)
    put(prism("bucket", 0.16, 0.2, 0.3, WOOD, n=7, loc=(-3.4, 0.6, 0)), box("pitchfork", (0.05, 0.05, 1.9), WOOD, loc=(W / 2 - 0.35, 3.6, 0.95), rot=(0, -10, 0)))
    lx, ly = -W / 2 + 0.6, 2.4                                            # the goblins' lantern by the door
    put(prism("lantern", 0.12, 0.12, 0.26, IRON, n=6, loc=(lx, ly, 1.7)), prism("lantern_light", 0.08, 0.08, 0.16, "#000000", n=6, loc=(lx, ly, 1.75), material=flame), box("lantern_hook", (0.5, 0.05, 0.05), IRON, loc=(lx - 0.2, ly, 2.02)))
    R.light(lx + 0.5, ly, 1.8, "#ffb060", 26, "lantern", reach=12)
    for k in range(4):
        vine(rnd.choice(("east", "north", "south")), rnd.uniform(1, 5), rnd.uniform(1.5, 3.2))
    for k in range(30):
        weeds(rnd.uniform(0.5, W / 2 - 0.4), rnd.uniform(-D / 2 + 0.4, D / 2 - 0.4), rnd.randint(3, 6), rnd.uniform(0.3, 0.7))
    R.spawn(-W / 2 + 2.0, 0); R.slot("monster", 0.6, -1.2); R.slot("event", -3.0, -2.6); R.slot("search", 2.2, D / 2 - 3.6)

elif area == "ground_floor":          # Guard Barracks: "where guards once lived, now filled with debris and shadows."
    W, D, H = 16.0, 12.0, 4.0
    R = Room("watchtower_ground_floor", W, D, H, seed=34, style="stone", missing=0.04)
    rnd = R.rnd; R.ambient("#ffd2a0", 0.42)
    R.door("south", 0, to="courtyard", width=1.6, height=2.6); R.door("north", 6.0, to="upper_floor", width=1.5, height=2.5, kind="stairs_up"); R.door("east", -3.0, to="basement", width=1.5, height=2.3, kind="stairs_down")
    for k, y in enumerate((-4.2, -1.9, 0.4, 2.7)):                       # bunks along the west wall
        bunk(-W / 2 + 1.3, y, collapsed=(k == 2))
        if k != 2:
            put(box("footlocker", (0.5, 0.8, 0.4), WOOD, loc=(-W / 2 + 2.75, y, 0.2), vary=0.08, seed=k)); R.solid(-W / 2 + 2.75, y, 0.28, 0.42, "footlocker", 0.4)
    table(0.8, -0.6, 3.4, 1.1); bench(0.8, -1.5, 3.0); bench(1.4, 0.7, 3.0, tipped=True, yaw=14)
    for k in range(5):                                                   # what was left on the table
        x = -0.6 + k * 0.7
        put(prism("mug", 0.055, 0.05, 0.13, "#7a5a40", n=7, loc=(x, -0.6 + rnd.uniform(-0.3, 0.3), 0.82), rot=(90 if k == 3 else 0, 0, 0)), prism("plate", 0.14, 0.12, 0.02, "#9aa0a8", n=8, loc=(x + 0.25, -0.75, 0.82)))
    put(prism("candle", 0.035, 0.03, 0.16, "#d9cfae", n=6, loc=(0.9, -0.5, 0.82)), prism("candle_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.06, loc=(0.9, -0.5, 0.98), material=flame))
    fx, fy = -2.0, D / 2 - 0.45                                           # the hearth: a few embers
    put(box("hearth", (3.0, 1.2, 0.2), STONES[2], loc=(fx, fy - 0.1, 0.1), vary=0.1), box("fire_back", (2.0, 0.2, 1.5), "#141214", loc=(fx, fy + 0.25, 0.95), vary=0.03),
        box("mantel", (3.2, 0.9, 0.24), STONES[4], loc=(fx, fy, 1.84), vary=0.08), box("flue", (2.2, 0.8, H - 1.95), STONES[1], loc=(fx, fy + 0.05, (H + 1.95) / 2), taper=0.7, vary=0.1))
    for s in (-1, 1):
        put(box("jamb", (0.6, 0.9, 1.72), STONES[0], loc=(fx + s * 1.25, fy, 0.86), vary=0.12, seed=s))
    for k in range(3):
        put(prism("charred_log", 0.1, 0.09, 0.8, "#1c1614", n=6, loc=(fx - 0.4, fy + (k - 1) * 0.1, 0.3), rot=(0, 90, k * 30 - 20)))
    put(box("embers", (0.9, 0.4, 0.05), "#000000", loc=(fx, fy, 0.26), material=ember), prism("cauldron", 0.3, 0.36, 0.4, "#2a2a2e", n=9, loc=(fx + 0.5, fy - 0.9, 0.2)))
    R.solid(fx, fy - 0.1, 1.6, 0.65, "hearth", H); R.light(fx, fy - 1.3, 0.8, "#ff7a30", 34, "hearth embers", reach=13)
    rack("south", 5.0); rack("south", -5.2, spears=3); shield("south", 3.2); shield("south", -3.2, col="#3a4a6a"); shield("north", 2.0, z=2.4); banner("north", 3.6, z=3.4, length=2.0)
    torch("east", 1.5, True); torch("west", -0.75, True); torch("south", 2.0, False); torch("north", -5.5, False)
    put(box("fallen_beam", (0.3, 4.6, 0.3), BEAM, loc=(4.8, -2.4, 1.2), rot=(28, 0, 38), vary=0.08)); R.solid(4.8, -2.4, 1.2, 1.3, "fallen beam", 2.4); rubble(3.0, -4.9, 0.8, 9)
    crate(W / 2 - 0.8, -D / 2 + 0.8, 0.9); crate(W / 2 - 1.75, -D / 2 + 0.7, 0.7); crate(W / 2 - 0.85, -D / 2 + 0.85, 0.6, z=0.9); barrel(W / 2 - 0.7, -D / 2 + 2.0); barrel(W / 2 - 0.7, -D / 2 + 2.9, broken=True)
    put(box("rug", (3.0, 1.8, 0.02), "#4a2a30", loc=(-2.0, 2.6, 0.012), rot=(0, 0, 4), vary=0.08))
    bones(5.6, 1.6, 7); rubble(-3.6, -4.6, 0.6, 5, solid=False)
    for k in range(14):                                                  # debris: splinters and shards
        put(box("splinter", (rnd.uniform(0.3, 0.9), 0.08, 0.04), rnd.choice([WOOD, WOOD2, BEAM]), loc=(rnd.uniform(-3, 7), rnd.uniform(-5, 5), 0.03), rot=(0, 0, rnd.uniform(0, 180)), vary=0.1, seed=k))
    R.spawn(0, -D / 2 + 2.0); R.slot("monster", 3.2, 1.2); R.slot("event", -3.4, -3.2); R.slot("search", 6.4, 0.4)

elif area == "basement":              # Storage Cellar: "a dank cellar ... now harboring darker secrets." Hidden treasure.
    W, D, H = 14.0, 12.0, 3.4
    R = Room("watchtower_basement", W, D, H, seed=35, style="stone", stone=DAMP, beams=False, earth="#3a3630")
    rnd = R.rnd; R.ambient("#b8c0d8", 0.45)
    R.door("south", -5.2, to="ground_floor", width=1.5, height=2.4, kind="stairs_up"); torch("south", -3.4, True); torch("west", 3.0, False); torch("east", 0.0, True)
    for sx in (-1, 1):                                                   # pillars carrying stone ribs
        for sy in (-1, 1):
            x, y = sx * 3.0, sy * 2.6
            put(box("pillar", (0.7, 0.7, H), DAMP[0], loc=(x, y, H / 2), vary=0.08, seed=sx + sy), box("pillar_foot", (0.95, 0.95, 0.3), DAMP[4], loc=(x, y, 0.15)), box("pillar_head", (1.0, 1.0, 0.3), DAMP[2], loc=(x, y, H - 0.15)))
            R.solid(x, y, 0.48, 0.48, "pillar", H)
    for sy in (-1, 1):
        put(box("rib", (W, 0.5, 0.35), DAMP[1], loc=(0, sy * 2.6, H - 0.18), vary=0.06))
    for sx in (-1, 1):
        put(box("rib", (0.5, D, 0.35), DAMP[3], loc=(sx * 3.0, 0, H - 0.2), vary=0.06))
    for k in range(6):                                                   # barrels along the far wall, a second row lying on top
        barrel(-6.0 + k * 0.95, D / 2 - 0.75, solid=False)
        if k < 4:
            put(prism("barrel_top", 0.34, 0.34, 0.9, WOOD2, n=10, loc=(-5.5 + k * 0.95, D / 2 - 0.3, 1.3), rot=(90, 0, 0), vary=0.1))
    R.solid(-3.6, D / 2 - 0.75, 2.9, 0.5, "barrels", 1.7)
    for k in range(3):                                                   # a wine rack on the west wall
        R.on("west", (4.0, 0.4, 0.06), -2.5, 0.5 + k * 0.6, -0.25, BEAM)
        for j in range(10):
            x, y = R.spot("west", -4.3 + j * 0.4, -0.25)
            if rnd.random() < 0.75:
                put(prism("bottle", 0.06, 0.04, 0.3, rnd.choice(["#2f4a36", "#3a2a1e", "#4a5a3a"]), n=6, loc=(x - 0.15, y, 0.6 + k * 0.6), rot=(0, 90, 0), vary=0.06))
    for e in (-1, 0, 1):
        R.on("west", (0.1, 0.42, 2.0), -2.5 + e * 2.0, 1.0, -0.25, BEAM)
    x, y = R.spot("west", -2.5, -0.3); R.solid(x, y, 0.35, 2.1, "wine rack", 2.0)
    # crates stacked in the far east corner hide the alcove with the chest
    for (cx, cy, s, z) in ((4.2, 3.2, 0.9, 0), (5.1, 2.9, 0.8, 0), (4.3, 3.3, 0.7, 0.9), (3.3, 3.6, 0.8, 0), (3.4, 2.6, 0.7, 0)):
        crate(cx, cy, s, z=z, solid=False)
    R.solid(4.2, 3.1, 1.4, 0.75, "stacked crates", 1.6)
    chest(5.6, D / 2 - 0.8, yaw=-12); R.slot("landmark", 6.25, D / 2 - 2.1)
    put(prism("coin_pile", 0.25, 0.05, 0.08, "#d8b040", n=7, loc=(5.0, D / 2 - 0.7, 0)), box("gold_glint", (0.08, 0.08, 0.02), "#f2d060", loc=(5.1, D / 2 - 0.8, 0.07)))
    for k in range(5):                                                   # sacks, some split
        put(rock("sack", (0.6, 0.5, 0.5), "#a89a78", seed=90 + k, cuts=7, loc=(1.5 + k * 0.55 + rnd.uniform(-0.1, 0.1), -D / 2 + 0.6 + (k % 2) * 0.3, 0.2 + (0.35 if k == 2 else 0)), vary=0.08))
    R.solid(2.6, -D / 2 + 0.7, 1.5, 0.5, "sacks", 0.8)
    put(box("puddle", (2.6, 1.8, 0.01), "#1c2a38", loc=(-0.6, -0.6, 0.006), rot=(0, 0, 20), vary=0.02), box("puddle", (1.2, 0.9, 0.01), "#1c2a38", loc=(1.0, 0.4, 0.007), rot=(0, 0, -30), vary=0.02))
    # the darker secret: a crack in the far wall that glows with Malachar's violet
    pts = [(2.4, 0.2), (2.6, 0.7), (2.3, 1.2), (2.7, 1.7), (2.5, 2.2), (2.9, 2.6), (2.2, 1.5), (1.9, 1.9), (3.0, 1.4)]
    for k in range(len(pts) - 1):
        (a0, z0), (a1, z1) = pts[k], pts[k + 1]
        if k == 5:
            continue
        ln = math.hypot(a1 - a0, z1 - z0)
        x, y = R.spot("north", (a0 + a1) / 2, -0.1)
        put(box("crack", (0.07, 0.05, ln + 0.05), "#000000", loc=(x, y, (z0 + z1) / 2), rot=(0, math.degrees(math.atan2(a1 - a0, z1 - z0)), 0), material=void))
    x, y = R.spot("north", 2.5, -1.0); R.light(x, y, 1.4, GLOW["void"], 12, "the crack in the wall", reach=8, flicker=False)
    for k in range(9):                                                   # pale mushrooms where it is wet
        mx, my = rnd.choice(((-1.6, -1.8), (0.4, 1.2), (-5.6, -3.8), (2.2, 4.6))); mx += rnd.uniform(-0.4, 0.4); my += rnd.uniform(-0.4, 0.4); h = rnd.uniform(0.08, 0.2)
        put(prism("mushroom_stem", 0.02, 0.025, h, "#d8d2c0", n=5, loc=(mx, my, 0)), prism("mushroom_cap", 0.08, 0.02, 0.05, "#c8bfa8", n=6, loc=(mx, my, h)))
    for k, (cx, cy) in enumerate(((-W / 2, D / 2), (W / 2, -D / 2), (-W / 2, -D / 2))):   # cobwebs in the corners
        sx, sy = (1 if cx < 0 else -1), (1 if cy < 0 else -1)
        for j in range(4):
            put(box("cobweb", (1.4 - j * 0.25, 0.01, 0.01), "#c8c8d0", loc=(cx + sx * 0.6, cy + sy * 0.6, H - 0.3 - j * 0.22), rot=(0, 0, 45 * sx * sy * -1), vary=0))
    bones(-5.6, -1.2, 6); rubble(-5.8, 0.6, 0.6, 5, solid=False, cols=DAMP); crate(-1.2, -D / 2 + 0.8, 0.8); barrel(-2.3, -D / 2 + 0.7, broken=True)
    R.spawn(5.2, -D / 2 + 2.0); R.slot("monster", 0.2, 0.4); R.slot("event", -4.6, 1.6); R.slot("search", 0.0, -4.4)

elif area == "upper_floor":           # Watch Room: "The observation deck with commanding views of the surrounding area."
    W, D, H = 12.0, 12.0, 3.8
    R = Room("watchtower_upper_floor", W, D, H, seed=36, style="stone", missing=0.02)
    rnd = R.rnd; R.ambient("#c8c8e0", 0.42)
    R.door("south", 4.0, to="ground_floor", width=1.5, height=2.3, kind="stairs_down"); R.door("north", 4.2, to="tower_top", width=1.1, height=2.2, kind="ladder")
    put(box("hatch", (1.2, 1.0, 0.06), "#0b0a0c", loc=(4.2 * 1, D / 2 - 0.6, H - 0.03), vary=0))
    for wall, spots in (("north", (-3.6, -1.2, 1.2)), ("east", (-3.6, -1.2, 1.2, 3.6)), ("west", (-3.6, -1.2, 1.2, 3.6)), ("south", (-1.4, 0.8, 3.0))):
        for a in spots:                                                  # tall windows onto the night
            R.on(wall, (0.5, 0.06, 1.7), a, 1.95, -0.02, "#000000", material=night)
            R.on(wall, (0.8, 0.16, 0.14), a, 2.88, -0.08, STONES[4]); R.on(wall, (0.8, 0.2, 0.12), a, 1.04, -0.1, STONES[2])
            for e in (-1, 1):
                R.on(wall, (0.14, 0.16, 1.7), a + e * 0.32, 1.95, -0.08, STONES[0])
    table(0.2, 0.0, 2.6, 1.6)                                            # the map table
    put(box("map", (1.9, 1.2, 0.012), "#d8c89a", loc=(0.2, 0.0, 0.826), rot=(0, 0, 4), vary=0.04), box("map_river", (1.5, 0.05, 0.004), "#5a7a9a", loc=(0.2, 0.1, 0.836), rot=(0, 0, 24)),
        box("map_wood", (0.5, 0.4, 0.004), "#6a8a52", loc=(-0.3, -0.25, 0.836), rot=(0, 0, 10)), prism("marker", 0.04, 0.02, 0.1, "#a03030", n=5, loc=(0.6, 0.2, 0.83)),
        prism("marker", 0.04, 0.02, 0.1, "#3a4a6a", n=5, loc=(-0.1, 0.35, 0.83)), prism("candle", 0.035, 0.03, 0.2, "#d9cfae", n=6, loc=(1.2, -0.5, 0.82)),
        prism("candle_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.07, loc=(1.2, -0.5, 1.02), material=flame), box("dagger", (0.04, 0.3, 0.02), "#9aa0a8", loc=(-0.6, 0.3, 0.84), rot=(0, 0, 40)))
    R.light(1.2, -0.5, 1.5, "#ffc27a", 18, "candle on the map table", reach=9)
    for k, (x, y, yaw) in enumerate(((0.2, -1.4, 0), (-1.7, 0.2, 90), (1.0, 1.5, 200))):  # chairs, one on its side
        tipped = k == 2
        put(box("chair_seat", (0.5, 0.5, 0.06), WOOD, loc=(x, y, 0.25 if tipped else 0.46), rot=(80 if tipped else 0, 0, yaw)), box("chair_back", (0.5, 0.06, 0.6), WOOD2, loc=(x - 0.24 * math.sin(math.radians(yaw)), y - 0.24 * math.cos(math.radians(yaw)) * (1 if not tipped else 0.2), 0.78 if not tipped else 0.1), rot=(0 if not tipped else 90, 0, yaw)))
        if not tipped:
            for sx in (-1, 1):
                for sy in (-1, 1):
                    put(box("chair_leg", (0.06, 0.06, 0.46), BEAM, loc=(x + sx * 0.2, y + sy * 0.2, 0.23)))
    bx, by = -3.4, 3.2                                                   # the brazier that keeps the watch warm
    put(prism("brazier_bowl", 0.5, 0.3, 0.3, "#2a2a2e", n=9, loc=(bx, by, 0.7)), prism("brazier_coals", 0.42, 0.4, 0.04, "#000000", n=9, loc=(bx, by, 0.98), material=ember))
    for k in range(3):
        a = k / 3 * math.tau; put(box("brazier_leg", (0.06, 0.06, 0.8), IRON, loc=(bx + math.cos(a) * 0.3, by + math.sin(a) * 0.3, 0.38), rot=(math.degrees(math.sin(a)) * 0.2, -math.degrees(math.cos(a)) * 0.2, 0)))
    for k in range(3):
        put(prism("brazier_flame", 0.1, 0.07, 0.04, "#000000", n=5, tip=0.25 + k * 0.08, loc=(bx - 0.12 + k * 0.12, by + (k % 2) * 0.1, 1.0), material=flame))
    R.solid(bx, by, 0.5, 0.5, "brazier", 1.1); R.light(bx, by, 1.5, "#ff8a3c", 46, "brazier", reach=14)
    sx_, sy_ = W / 2 - 1.1, 1.2                                           # a spyglass on a tripod at an east window
    for k in range(3):
        a = k / 3 * math.tau; put(limb("tripod", (sx_, sy_, 1.3), (sx_ + math.cos(a) * 0.45, sy_ + math.sin(a) * 0.45, 0), 0.03, 0.03, WOOD2, n=4))
    put(prism("spyglass", 0.05, 0.08, 0.9, "#b59a52", n=8, loc=(sx_ - 0.45, sy_, 1.32), rot=(0, 80, 0))); R.solid(sx_, sy_, 0.4, 0.4, "spyglass", 1.4)
    for k in range(3):                                                   # shelves of scrolls and ledgers on the west wall
        R.on("west", (2.6, 0.36, 0.06), -2.4 if False else 2.4, 0.6 + k * 0.6, -0.22, BEAM)
        for j in range(7):
            x, y = R.spot("west", 1.3 + j * 0.36, -0.22)
            if rnd.random() < 0.5:
                put(prism("scroll", 0.045, 0.045, 0.3, "#d8c89a", n=6, loc=(x - 0.15, y, 0.68 + k * 0.6), rot=(0, 90, rnd.uniform(-10, 10))))
            else:
                put(box("ledger", (0.22, 0.08, rnd.uniform(0.24, 0.32)), rnd.choice(["#5a2a30", "#2f4a36", "#3a3a5a"]), loc=(x, y, 0.78 + k * 0.6), vary=0.08))
    for e in (-1, 1):
        R.on("west", (0.1, 0.38, 2.0), 2.4 + e * 1.3, 1.0, -0.22, BEAM)
    x, y = R.spot("west", 2.4, -0.3); R.solid(x, y, 0.32, 1.4, "shelves", 2.0)
    dx, dy = 3.4, -4.9                                                   # the captain's desk with the watch log
    put(box("desk", (1.6, 0.8, 0.08), WOOD, loc=(dx, dy, 0.78)), box("desk_side", (0.08, 0.8, 0.78), WOOD2, loc=(dx - 0.76, dy, 0.39)), box("desk_side", (0.08, 0.8, 0.78), WOOD2, loc=(dx + 0.76, dy, 0.39)),
        box("log_book", (0.5, 0.36, 0.06), "#5a2a30", loc=(dx - 0.2, dy, 0.85), rot=(0, 0, 8)), box("log_page", (0.44, 0.3, 0.01), "#e8e0c8", loc=(dx - 0.2, dy, 0.885), rot=(0, 0, 8)),
        prism("inkwell", 0.04, 0.05, 0.07, "#1c1c22", n=6, loc=(dx + 0.4, dy + 0.15, 0.82)), prism("horn", 0.09, 0.02, 0.5, "#d9cfae", n=7, loc=(dx + 0.45, dy - 0.2, 0.9), rot=(0, 75, 30)))
    R.solid(dx, dy, 0.85, 0.45, "desk", 0.9)
    rack("east", -4.6, spears=3); shield("north", -0.0, z=2.9, col="#3a4a6a"); banner("south", -1.0 + 0.9, z=3.5, length=0.5)
    torch("north", 2.4, False); torch("south", 1.9, False)
    put(box("rug", (3.6, 2.6, 0.02), "#3a3048", loc=(0.2, 0.0, 0.012), vary=0.06), box("rug_border", (3.9, 2.9, 0.014), "#8a7a52", loc=(0.2, 0.0, 0.006), vary=0.04))
    bones(-4.6, -4.4, 7); put(box("fallen_helm", (0.3, 0.3, 0.24), "#9aa0a8", loc=(-4.0, -4.8, 0.12), rot=(20, 0, 30), bevel=0.06)); crate(-4.8, 0.4, 0.7); crate(1.5, 5.2, 0.8)
    R.spawn(-4.0, -D / 2 + 2.0); R.slot("monster", 2.6, 2.6); R.slot("event", -2.0, -3.0); R.slot("search", 2.2, -2.8)

elif area == "tower_top":             # Tower Peak: "The highest point of the watchtower, where the beacon once burned." Boss: Captain Aldric.
    W, D = 14.0, 14.0
    R = Room("watchtower_tower_top", W, D, 1.15, seed=37, style="stone", roof=False, missing=0.03)
    rnd = R.rnd; R.sky("watchtower_peak", moon_strength=1.0); R.ambient("#8f9cc8", 0.65)
    for wall in YAW:
        R.battlements(wall, merlon=1.0, gap=0.8, height=0.95)
    # the stair turret in the south-west corner holds the way down
    tx, ty = R.spot("south", 4.6, 0.75)
    put(box("turret", (2.4, 1.5, 2.9), STONES[1], loc=(tx, ty, 1.45), vary=0.08), prism("turret_roof", 1.9, 0.1, 0.2, "#4a4038", n=4, tip=1.4, loc=(tx, ty, 2.9), rot=(0, 0, 45), vary=0.08))
    R.door("south", 4.6, to="upper_floor", width=1.1, height=2.1)
    # the beacon: a stone dais, an iron basket, charred wood, and what burns there now
    bx, by = 0.0, 1.6
    put(prism("dais", 2.4, 2.3, 0.3, STONES[2], n=12, loc=(bx, by, 0), vary=0.1), prism("dais_step", 1.7, 1.6, 0.25, STONES[0], n=12, loc=(bx, by, 0.3), vary=0.1))
    for k in range(10):
        a = k / 10 * math.tau
        put(limb("basket_bar", (bx + math.cos(a) * 0.55, by + math.sin(a) * 0.55, 0.55), (bx + math.cos(a) * 1.05, by + math.sin(a) * 1.05, 1.9), 0.035, 0.03, IRON, n=4))
    for z, r in ((0.95, 0.72), (1.45, 0.9), (1.9, 1.07)):
        put(prism("basket_ring", r, r, 0.06, IRON, n=12, loc=(bx, by, z)))
    for k in range(4):
        a = k / 4 * math.tau; put(limb("basket_leg", (bx + math.cos(a) * 0.6, by + math.sin(a) * 0.6, 0.55), (bx + math.cos(a) * 0.9, by + math.sin(a) * 0.9, 0.55 - 0.02), 0.04, 0.04, IRON, n=4))
    put(prism("basket_floor", 0.6, 0.6, 0.06, "#2a2a2e", n=12, loc=(bx, by, 0.55)))
    for k in range(7):
        a = rnd.uniform(0, math.tau); put(prism("charred_log", 0.09, 0.07, rnd.uniform(0.7, 1.2), "#1c1614", n=6, loc=(bx + math.cos(a) * 0.3, by + math.sin(a) * 0.3, 0.62), rot=(rnd.uniform(15, 50), 0, math.degrees(a)), vary=0.08))
    for k in range(5):
        put(prism("void_flame", 0.1, 0.06, 0.05, "#000000", n=5, tip=rnd.uniform(0.25, 0.6), loc=(bx + rnd.uniform(-0.35, 0.35), by + rnd.uniform(-0.35, 0.35), 0.75), material=void))
    put(prism("void_coals", 0.5, 0.45, 0.04, "#000000", n=10, loc=(bx, by, 0.62), material=void))
    R.solid(bx, by, 2.0, 2.0, "beacon", 2.0); R.light(bx, by, 2.3, GLOW["void"], 36, "the dead beacon", reach=16, flicker=True)
    # a broken ballista at the west parapet
    qx, qy = -W / 2 + 1.5, -1.0
    put(box("ballista_bed", (2.4, 0.3, 0.2), WOOD2, loc=(qx, qy, 0.9), rot=(0, -8, 12), vary=0.08), box("ballista_bow", (0.14, 2.6, 0.12), WOOD, loc=(qx - 0.9, qy - 0.2, 1.05), rot=(0, 0, 12)),
        box("ballista_bow_broken", (0.14, 1.0, 0.12), WOOD, loc=(qx - 0.7, qy + 1.5, 0.3), rot=(30, 0, 50)))
    for k in range(3):
        a = k / 3 * math.tau; put(limb("ballista_leg", (qx, qy, 0.85), (qx + math.cos(a) * 0.7, qy + math.sin(a) * 0.7, 0), 0.05, 0.05, BEAM, n=4))
    for k in range(3):
        put(box("bolt", (1.4, 0.05, 0.05), WOOD, loc=(qx + 0.6 + k * 0.1, qy - 1.3 - k * 0.14, 0.04), rot=(0, 0, 10 + k * 6)))
    R.solid(qx, qy, 1.3, 1.2, "ballista", 1.2)
    # the flagpole with what is left of the banner
    fx, fy = W / 2 - 0.9, D / 2 - 0.9
    put(prism("flagpole", 0.07, 0.04, 6.5, BEAM, n=6, loc=(fx, fy, 0)), prism("pole_foot", 0.3, 0.2, 0.3, STONES[4], n=6, loc=(fx, fy, 0)))
    for k in range(4):
        ln = rnd.uniform(0.7, 1.8); put(box("flag_strip", (ln, 0.03, 0.26), "#5a2a30", loc=(fx - ln / 2, fy, 6.2 - k * 0.27), rot=(0, rnd.uniform(-6, 10), 0), vary=0.1, seed=k))
    R.solid(fx, fy, 0.3, 0.3, "flagpole", 6.5)
    crate(-W / 2 + 0.9, D / 2 - 0.9, 0.8); crate(-W / 2 + 1.8, D / 2 - 0.8, 0.6); barrel(-W / 2 + 0.8, D / 2 - 2.0); barrel(W / 2 - 0.8, -3.5, broken=True)
    put(box("wood_stack", (1.6, 0.7, 0.5), "#6b5240", loc=(W / 2 - 0.9, 1.5, 0.25), vary=0.12)); R.solid(W / 2 - 0.9, 1.5, 0.8, 0.4, "firewood", 0.5)
    for k in range(6):
        put(prism("firewood", 0.08, 0.08, 0.7, "#6b5240", n=6, loc=(W / 2 - 1.2, 1.2 + k * 0.12, 0.54), rot=(0, 90, 0), vary=0.12, seed=k))
    bones(-2.6, -3.6, 7); bones(3.0, 4.6, 5, skull=False); rubble(-W / 2 + 1.0, 4.0, 0.6, 5, solid=False)
    for k in range(3):                                                   # merlons that have fallen inwards
        put(box("fallen_merlon", (1.0, 0.5, 0.9), STONES[k], loc=(-1.5 + k * 2.3, -D / 2 + 0.9 + (k % 2) * 0.3, 0.26), rot=(rnd.uniform(70, 95), rnd.uniform(-10, 10), rnd.uniform(0, 60))))
    for k in range(18):
        weeds(rnd.uniform(-W / 2 + 0.3, W / 2 - 0.3), rnd.choice((-1, 1)) * (D / 2 - rnd.uniform(0.2, 0.6)), 3, 0.25)
    R.spawn(-4.6, -D / 2 + 2.0); R.slot("boss", 0.0, -2.2); R.slot("monster", -3.2, -3.0); R.slot("landmark", 0.0, D / 2 - 1.3); R.slot("event", 4.2, -2.2); R.slot("search", -4.6, 3.6)
else:
    raise SystemExit("unknown area " + area)

R.save(out)
