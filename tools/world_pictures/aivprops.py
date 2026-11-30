"""Props shared by the room scripts (tools/world_pictures/watchtower.py, tools/world_pictures/temple.py): torches, barrels, crates, rubble, weeds, bones,
furniture, trees. Importing this module empties the Blender scene and makes the glow materials, so import it once, first.
Each helper adds to the room chosen with use():   R = use(Room(...)); torch("north", 1.5); barrel(2, 3)"""
from aivroom import *

reset()
flame = glow_material("flame", "#ffb040", 2.0); ember = glow_material("ember", "#ff5a1e", 2.0)
void = glow_material("void", GLOW["void"], 2.0); night = glow_material("night", "#3f5aa8", 0.9)
GREENS = ["#4f7a3a", "#5d8a42", "#446b33", "#6a9a4a"]; MOSS = "#5f8046"; BONE = "#d9d2bd"; STRAW = "#c9a94e"
DAMP = ["#6f6d6c", "#636160", "#7a7672", "#5a5857", "#55524f"]
R = None


def use(room):
    """Choose the room the helpers add to; returns it."""
    global R
    R = room
    return room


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

