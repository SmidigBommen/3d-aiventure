"""The Sunken Temple of Dariel, one room per campaign area: "an ancient temple dedicated to the sea god, now partially
submerged and home to the water shard".
Run: blender -b --factory-startup --python tools/world_pictures/temple.py -- OUT.glb AREA     (also writes OUT.json, see aivroom.py)
AREA: coastal_approach, temple_entrance, side_chamber, prayer_hall, underwater_passage, treasure_chamber, inner_sanctum
(the ids of json/campaign.json). The coast is open to the sky; the corridor and the treasury are under water (fog)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivprops import *

args = sys.argv[sys.argv.index("--") + 1:]
out, area = args[0], args[1]
sea = glow_material("sea", "#1d6a80", 0.55); foam = glow_material("foam", "#bfe6ea", 0.8); seafire = glow_material("seafire", "#58e0d0", 2.0)
shard = glow_material("shard", GLOW["water"], 2.0); pearl = glow_material("pearl", "#e8f4ff", 1.6); jelly = glow_material("jelly", "#ff8ad0", 1.4)
daylight = glow_material("daylight", "#9fd8e8", 1.2)
SEA = ["#7f9aa0", "#6f8b93", "#8faab0", "#64808a", "#5a747e"]; DEEP = ["#4f6a74", "#45606a", "#5a7680", "#3f5862", "#38505a"]
MARBLE, GOLD, SAND, TEAL, SILVER = "#c9d6d2", "#c8a84a", "#8a8468", "#2f7f8a", "#aab4bc"
KELP = ["#2f6a4a", "#3a7a52", "#27573f"]; CORAL = ["#d96a5a", "#e89a6a", "#c85a8a", "#e8c070"]
SEAFIRE, SHARD = "#58e0d0", GLOW["water"]
R = None


def U(a, b):
    return R.rnd.uniform(a, b)


def pool(x0, x1, y0, y1, level=0.1, ripples=6):
    """Standing water over a rectangle of the floor, with a few pale ripples."""
    put(box("water", (x1 - x0, y1 - y0, 0.02), "#000000", loc=((x0 + x1) / 2, (y0 + y1) / 2, level), material=sea, vary=0))
    for k in range(ripples):
        w = min(U(0.6, 1.8), (x1 - x0) * 0.8)
        put(box("ripple", (w, 0.05, 0.01), "#000000", loc=(U(x0 + w / 2, x1 - w / 2), U(y0 + 0.1, y1 - 0.1), level + 0.013), rot=(0, 0, U(-12, 12)), material=foam))
    R.water(x0, x1, y0, y1, level)


def column(x, y, h, r=0.45, broken=0.0, solid=True, col=MARBLE, seed=0):
    """A fluted column; broken = the height of the stump that is left."""
    hh = (broken or h) - 0.5
    put(box("column_foot", (r * 2.7, r * 2.7, 0.3), col, loc=(x, y, 0.15), vary=0.06, seed=seed), prism("column_ring", r * 1.25, r * 1.1, 0.2, col, n=10, loc=(x, y, 0.3), vary=0.06),
        prism("column", r, r * 0.88, hh - (0 if broken else 0.5), col, n=10, loc=(x, y, 0.5), vary=0.07, seed=seed))
    if broken:
        put(rock("column_break", (r * 1.9, r * 1.9, 0.5), col, seed=seed + 3, cuts=7, loc=(x, y, broken)))
    else:
        put(prism("capital", r * 0.95, r * 1.4, 0.3, col, n=10, loc=(x, y, h - 0.5), vary=0.06), box("abacus", (r * 3.0, r * 3.0, 0.2), col, loc=(x, y, h - 0.1), vary=0.06))
    if solid:
        R.solid(x, y, r * 1.3, r * 1.3, "column", broken or h)


def drum(x, y, r=0.45, length=1.6, yaw=0.0, col=MARBLE, solid=True):
    """A piece of a fallen column lying on the floor."""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    put(prism("drum", r, r * 0.95, length, col, n=10, loc=(x - c * length / 2, y - s * length / 2, r * 0.92), rot=(0, 90, yaw), vary=0.08, seed=int(x * 5 + y * 3)))
    if solid:
        R.solid(x, y, abs(c) * length / 2 + abs(s) * r + 0.05, abs(s) * length / 2 + abs(c) * r + 0.05, "fallen column", r * 2)


def statue(x, y, yaw=0.0, h=3.2, headless=False, col=MARBLE, trident=True, corrupt=False, what="statue of Dariel"):
    """Dariel, the sea god: robed, bearded, a trident in the right hand. Faces -y at yaw 0."""
    s = h / 3.2; t = math.radians(yaw); fx, fy, rx, ry = math.sin(t), -math.cos(t), math.cos(t), math.sin(t)
    put(box("plinth", (1.3 * s, 1.3 * s, 0.6 * s), col, loc=(x, y, 0.3 * s), rot=(0, 0, yaw), vary=0.06), box("plinth_top", (1.1 * s, 1.1 * s, 0.1 * s), col, loc=(x, y, 0.65 * s), rot=(0, 0, yaw)),
        prism("robe", 0.52 * s, 0.3 * s, 1.5 * s, col, n=8, loc=(x, y, 0.7 * s), rot=(0, 0, yaw), vary=0.07), prism("chest", 0.32 * s, 0.42 * s, 0.6 * s, col, n=8, loc=(x, y, 2.2 * s), rot=(0, 0, yaw), vary=0.07),
        box("shoulders", (1.0 * s, 0.34 * s, 0.2 * s), col, loc=(x, y, 2.82 * s), rot=(0, 0, yaw), bevel=0.03 * s))
    for e in (-1, 1):
        sx, sy = x + rx * e * 0.5 * s, y + ry * e * 0.5 * s
        hx, hy = (sx + fx * 0.35 * s + rx * e * 0.1 * s, sy + fy * 0.35 * s + ry * e * 0.1 * s)
        put(limb("arm", (sx, sy, 2.8 * s), (hx, hy, 2.25 * s), 0.11 * s, 0.09 * s, col, n=6))
        if e == 1 and trident:
            put(limb("trident", (hx, hy, 0.7 * s), (hx, hy, 3.7 * s), 0.035 * s, 0.035 * s, GOLD, n=5), box("trident_bar", (0.5 * s, 0.05 * s, 0.05 * s), GOLD, loc=(hx, hy, 3.7 * s), rot=(0, 0, yaw)))
            for p in (-1, 0, 1):
                put(prism("prong", 0.03 * s, 0.03 * s, 0.3 * s, GOLD, n=4, tip=0.15 * s, loc=(hx + rx * p * 0.22 * s, hy + ry * p * 0.22 * s, 3.7 * s)))
    if not headless:
        put(rock("head", (0.4 * s, 0.42 * s, 0.46 * s), col, seed=7, cuts=7, loc=(x, y, 3.14 * s)), prism("beard", 0.16 * s, 0.03 * s, 0.34 * s, col, n=5, loc=(x + fx * 0.16 * s, y + fy * 0.16 * s, 3.05 * s), rot=(180, 0, 0)),
            prism("crown", 0.2 * s, 0.24 * s, 0.1 * s, GOLD, n=8, loc=(x, y, 3.34 * s)))
        if corrupt:
            for e in (-1, 1):
                put(box("eye", (0.07 * s, 0.05 * s, 0.05 * s), "#000000", loc=(x + fx * 0.2 * s + rx * e * 0.09 * s, y + fy * 0.2 * s + ry * e * 0.09 * s, 3.2 * s), rot=(0, 0, yaw), material=void))
    else:
        put(rock("neck_break", (0.3 * s, 0.3 * s, 0.14 * s), col, seed=2, cuts=6, loc=(x, y, 2.96 * s)))
    if corrupt:
        for k in range(7):
            put(box("void_crack", (0.05 * s, 0.04 * s, U(0.25, 0.6) * s), "#000000", loc=(x + fx * 0.4 * s + rx * U(-0.25, 0.25) * s, y + fy * 0.4 * s + ry * U(-0.25, 0.25) * s, U(1.5, 2.7) * s),
                    rot=(0, U(-40, 40), yaw), material=void))
    R.solid(x, y, 0.7 * s, 0.7 * s, what, h)


def brazier(x, y, lit=True, strength=30, solid=True, reach=13):
    """A bronze bowl on three legs, burning with the pale green sea-fire of the temple."""
    for k in range(3):
        a = k / 3 * math.tau + 0.4
        put(limb("brazier_leg", (x + math.cos(a) * 0.3, y + math.sin(a) * 0.3, 0), (x + math.cos(a) * 0.12, y + math.sin(a) * 0.12, 0.85), 0.03, 0.03, "#8a6a3a", n=4))
    put(prism("brazier_bowl", 0.16, 0.4, 0.26, "#8a6a3a", n=10, loc=(x, y, 0.82), vary=0.08), prism("brazier_rim", 0.42, 0.42, 0.04, GOLD, n=10, loc=(x, y, 1.08)))
    if lit:
        for k in range(4):
            put(prism("seafire", 0.1, 0.06, 0.05, "#000000", n=5, tip=U(0.2, 0.5), loc=(x + U(-0.15, 0.15), y + U(-0.15, 0.15), 1.1), material=seafire))
        R.light(x, y, 1.7, SEAFIRE, strength, "sea-fire brazier", reach=reach)
    if solid:
        R.solid(x, y, 0.42, 0.42, "brazier", 1.2)


def coral(x, y, s=0.6, n=6, col=None):
    col = col or R.rnd.choice(CORAL)
    for k in range(n):
        a = U(0, math.tau); r = U(0.1, 0.5) * s; top = (x + math.cos(a) * r, y + math.sin(a) * r, U(0.5, 1.1) * s)
        put(limb("coral", (x + U(-0.08, 0.08), y + U(-0.08, 0.08), 0), top, 0.07 * s, 0.035 * s, col, n=4, vary=0.1, seed=k))
        if k % 2 == 0:
            put(limb("coral_twig", top, (top[0] + U(-0.2, 0.2) * s, top[1] + U(-0.2, 0.2) * s, top[2] + U(0.15, 0.4) * s), 0.035 * s, 0.02 * s, col, n=4, vary=0.1))


def kelp(x, y, h=1.8, n=5, spread=0.3):
    for k in range(n):
        hh = h * U(0.55, 1.1)
        put(prism("kelp", 0.07, 0.012, hh, R.rnd.choice(KELP), n=3, loc=(x + U(-spread, spread), y + U(-spread, spread), 0), rot=(U(3, 13), 0, U(0, 360)), vary=0.12, seed=k))


def shells(x, y, n=5, spread=0.5):
    for k in range(n):
        px, py = x + U(-spread, spread), y + U(-spread, spread)
        if k % 3 == 0:
            put(prism("starfish", 0.14, 0.13, 0.03, R.rnd.choice(CORAL), n=5, loc=(px, py, 0.0), rot=(0, 0, U(0, 72)), vary=0.1))
        else:
            put(prism("shell", 0.07, 0.02, 0.05, R.rnd.choice(["#e8dcc8", "#d8b8a8", "#c8c0b0"]), n=6, loc=(px, py, 0.0), rot=(U(-20, 20), 0, U(0, 360)), vary=0.08))


def barnacles(wall, along, z0=0.2, z1=1.6, n=14, width=1.6):
    for k in range(n):
        x, y = R.spot(wall, along + U(-width / 2, width / 2), -0.06)
        put(rock("barnacle", (U(0.08, 0.16), U(0.08, 0.16), U(0.07, 0.12)), R.rnd.choice(["#b8b8a8", "#a8a898", "#c8c4b0"]), seed=k, cuts=4, loc=(x, y, U(z0, z1))))


def urn(x, y, h=0.9, broken=False, col="#9a6a4a", solid=True):
    put(prism("urn_low", 0.13, 0.3, h * 0.45, col, n=9, loc=(x, y, 0), vary=0.08))
    if broken:
        for k in range(4):
            put(box("shard", (U(0.12, 0.25), U(0.1, 0.2), 0.03), col, loc=(x + U(-0.5, 0.5), y + U(-0.5, 0.5), 0.02), rot=(U(-10, 10), U(-10, 10), U(0, 180)), vary=0.1))
    else:
        put(prism("urn_high", 0.3, 0.11, h * 0.4, col, n=9, loc=(x, y, h * 0.45), vary=0.08), prism("urn_neck", 0.11, 0.15, h * 0.15, col, n=9, loc=(x, y, h * 0.85)),
            prism("urn_band", 0.305, 0.305, 0.05, TEAL, n=9, loc=(x, y, h * 0.42)))
    if solid:
        R.solid(x, y, 0.32, 0.32, "urn", h)


def crystal(x, y, h=1.0, material=None, n=4, z=0.0):
    for k in range(n):
        hh = h * (1.0 if k == 0 else U(0.35, 0.7)); d = 0 if k == 0 else U(0.15, 0.35) * h; a = U(0, math.tau)
        put(prism("crystal", hh * 0.11, hh * 0.13, hh * 0.6, "#000000", n=5, tip=hh * 0.4, loc=(x + math.cos(a) * d, y + math.sin(a) * d, z),
                  rot=(0 if k == 0 else U(10, 35), 0, math.degrees(a) - 90), material=material or shard))


def jellyfish(x, y, z, material=None, colour="#9fc8ff", light=True, s=1.0):
    material = material or jelly
    put(ellipsoid("jelly_bell", (0.5 * s, 0.5 * s, 0.34 * s), "#000000", loc=(x, y, z), material=material))
    for k in range(6):
        a = k / 6 * math.tau; ln = U(0.4, 0.9) * s
        put(box("jelly_arm", (0.02, 0.02, ln), "#000000", loc=(x + math.cos(a) * 0.14 * s, y + math.sin(a) * 0.14 * s, z - 0.1 * s - ln / 2), rot=(U(-8, 8), U(-8, 8), 0), material=material))
    if light:
        R.light(x, y, z, colour, 9, "jellyfish", reach=8, flicker=False)


def fish(x, y, z, n=9, yaw=None, col=SILVER):
    yaw = U(0, 360) if yaw is None else yaw
    for k in range(n):
        px, py, pz = x + U(-0.8, 0.8), y + U(-0.8, 0.8), z + U(-0.3, 0.3)
        put(prism("fish", 0.055, 0.012, 0.2, col, n=4, tip=0.05, loc=(px, py, pz), rot=(0, 90, yaw + U(-12, 12)), vary=0.1), prism("fish_tail", 0.012, 0.05, 0.07, col, n=3, loc=(px, py, pz), rot=(0, -90, yaw)))


def bubbles(x, y, top, n=8):
    for k in range(n):
        s = U(0.03, 0.08)
        put(box("bubble", (s, s, s), "#000000", loc=(x + U(-0.15, 0.15), y + U(-0.15, 0.15), U(0.2, top)), rot=(45, 45, 0), material=foam))


def treasure(x, y, r=1.0, solid=True):
    put(rock("gold_mound", (r * 2.0, r * 1.8, r * 0.9), "#e0b848", seed=int(x * 9 + y * 5), cuts=9, loc=(x, y, r * 0.2), vary=0.14))
    for k in range(int(26 * r)):
        a, d = U(0, math.tau), U(0.3, 1.5) * r
        put(prism("coin", 0.045, 0.045, 0.012, R.rnd.choice(["#d8b040", "#f2d060", "#b89030"]), n=6, loc=(x + math.cos(a) * d, y + math.sin(a) * d, 0.004 + max(0.0, (r - d)) * 0.55),
                  rot=(U(-25, 25), U(-25, 25), 0)))
    for k in range(int(3 * r) + 1):
        a, d = U(0, math.tau), U(0.2, 0.9) * r; gx, gy, gz = x + math.cos(a) * d, y + math.sin(a) * d, max(0.0, (r - d)) * 0.5
        put(prism("goblet_foot", 0.06, 0.02, 0.1, GOLD, n=6, loc=(gx, gy, gz)), prism("goblet", 0.03, 0.07, 0.12, GOLD, n=6, loc=(gx, gy, gz + 0.1)))
        put(prism("gem", 0.05, 0.05, 0.02, R.rnd.choice(["#c83a4a", "#3aa86a", "#3a6ac8", "#b060d0"]), n=5, tip=0.05, loc=(gx + U(-0.3, 0.3), gy + U(-0.3, 0.3), gz + 0.03)))
    if solid:
        R.solid(x, y, r * 0.95, r * 0.85, "treasure", r * 0.7)


def mosaic(x, y, r=2.0):
    """A round floor mosaic: sea-blue and gold rings around a wave star."""
    for k, (f, col) in enumerate(((1.0, TEAL), (0.86, GOLD), (0.8, MARBLE), (0.5, "#3f8f9a"), (0.42, GOLD), (0.36, "#1f5a6a"))):
        put(prism("mosaic", r * f, r * f, 0.004, col, n=20, loc=(x, y, 0.004 + k * 0.004), vary=0.03))
    for k in range(8):
        a = k / 8 * 360
        put(box("mosaic_ray", (r * 0.28, 0.07, 0.004), GOLD, loc=(x + math.cos(math.radians(a)) * r * 0.65, y + math.sin(math.radians(a)) * r * 0.65, 0.022), rot=(0, 0, a), vary=0.03))


def pew(x, y, w=3.0, yaw=0.0, tipped=False, solid=True, z=0.0):
    if tipped:
        put(box("pew", (w, 0.5, 0.08), WOOD2, loc=(x, y, z + 0.2), rot=(U(55, 80), U(-6, 6), yaw), vary=0.08), box("pew_back", (w, 0.08, 0.6), WOOD, loc=(x, y + 0.3, z + 0.1), rot=(U(60, 85), 0, yaw), vary=0.08))
    else:
        put(box("pew", (w, 0.5, 0.08), WOOD2, loc=(x, y, 0.45), rot=(0, 0, yaw), vary=0.08), box("pew_back", (w, 0.08, 0.6), WOOD, loc=(x, y + 0.24, 0.75), rot=(0, 0, yaw), vary=0.08))
        for e in (-1, 1):
            put(box("pew_end", (0.09, 0.56, 1.05), BEAM, loc=(x + e * (w / 2 - 0.05), y, 0.52), rot=(0, 0, yaw), vary=0.06))
    if solid:
        R.solid(x, y, w / 2, 0.36, "pew", 1.0)


def relief(wall, a0, a1, z=1.5):
    """A band of waves carved along a wall."""
    n = int((a1 - a0) / 0.5)
    R.on(wall, (a1 - a0, 0.06, 0.08), (a0 + a1) / 2, z - 0.22, -0.05, GOLD, vary=0.05); R.on(wall, (a1 - a0, 0.06, 0.08), (a0 + a1) / 2, z + 0.3, -0.05, GOLD, vary=0.05)
    for k in range(n):
        x, y = R.spot(wall, a0 + (k + 0.5) * (a1 - a0) / n, -0.05)
        put(box("wave", (0.42, 0.07, 0.2), TEAL if k % 2 else "#3f8f9a", loc=(x, y, z + (0.08 if k % 2 else -0.04)), rot=(0, 18 if k % 2 else -18, YAW[wall]), vary=0.08))


def emblem(wall, along, z, s=1.0):
    """Dariel's trident in gold over a doorway."""
    R.on(wall, (0.08 * s, 0.06, 1.1 * s), along, z, -0.12, GOLD); R.on(wall, (0.7 * s, 0.06, 0.08 * s), along, z + 0.25 * s, -0.12, GOLD)
    for e in (-1, 1):
        R.on(wall, (0.08 * s, 0.06, 0.45 * s), along + e * 0.31 * s, z + 0.45 * s, -0.12, GOLD)
    x, y = R.spot(wall, along, -0.1); put(prism("emblem_disc", 0.75 * s, 0.75 * s, 0.05, TEAL, n=12, loc=(x, y, z + 0.1 * s), rot=(90, 0, YAW[wall]), vary=0.06))


def chandelier(x, y, z, top, strength=34):
    put(prism("chandelier", 0.9, 0.9, 0.07, "#8a6a3a", n=12, loc=(x, y, z)), box("chandelier_chain", (0.04, 0.04, top - z), IRON, loc=(x, y, (top + z) / 2)))
    for k in range(6):
        a = k / 6 * math.tau; cx, cy = x + math.cos(a) * 0.85, y + math.sin(a) * 0.85
        put(prism("cup", 0.05, 0.09, 0.1, GOLD, n=6, loc=(cx, cy, z + 0.05)), prism("seafire", 0.06, 0.04, 0.03, "#000000", n=5, tip=0.2, loc=(cx, cy, z + 0.15), material=seafire))
        if k % 2 == 0:
            put(limb("chain", (cx, cy, z + 0.05), (x, y, z + 1.2), 0.012, 0.012, IRON, n=3))
    R.light(x, y, z - 0.4, SEAFIRE, strength, "chandelier", reach=20)


def vein(x0, y0, x1, y1, w=0.07, material=None):
    """A crack in the floor that glows."""
    ln = math.hypot(x1 - x0, y1 - y0)
    put(box("vein", (ln + 0.04, w, 0.012), "#000000", loc=((x0 + x1) / 2, (y0 + y1) / 2, 0.03), rot=(0, 0, math.degrees(math.atan2(y1 - y0, x1 - x0))), material=material or void))


def veins(x, y, heading, length, material=None, seed=0):
    """A branching crack that runs from (x, y) in the direction `heading` (degrees)."""
    rnd = random.Random(seed); todo = [(x, y, heading, length)]
    while todo:
        px, py, h, left = todo.pop()
        while left > 0:
            seg = rnd.uniform(0.4, 0.9); h += rnd.uniform(-35, 35); nx, ny = px + math.cos(math.radians(h)) * seg, py + math.sin(math.radians(h)) * seg
            vein(px, py, nx, ny, material=material); px, py = nx, ny; left -= seg
            if rnd.random() < 0.22 and left > 1:
                todo.append((px, py, h + rnd.choice((-55, 55)), left * 0.5))


def wall_cracks(wall, along, z0, z1, n=8, width=1.5, material=None):
    for k in range(n):
        ln = U(0.3, 0.8); x, y = R.spot(wall, along + U(-width / 2, width / 2), -0.07)
        put(box("wall_crack", (0.06, 0.05, ln), "#000000", loc=(x, y, U(z0, z1)), rot=(0, U(-50, 50), YAW[wall]), material=material or void))


def stalactite(x, y, top, length, col):
    put(prism("stalactite", length * 0.16, 0.02, length, col, n=5, loc=(x, y, top), rot=(180, 0, U(0, 70)), vary=0.1, seed=int(x * 11 + y * 7)))


def rock_wall(wall, n, top, cols, depth=(0.0, 0.5), size=(1.3, 2.6)):
    """Boulders along a wall: a cave side or a cliff."""
    L = R.length[wall]
    for k in range(n):
        s = U(*size); x, y = R.spot(wall, -L / 2 + (k + U(0.1, 0.9)) * L / n, U(*depth))
        put(rock("cave_rock", (s, s * U(0.7, 1.0), s * U(0.8, 1.3)), R.rnd.choice(cols), seed=R.rnd.randint(0, 9999), cuts=8, loc=(x, y, U(0.2, top)), rot=(0, 0, U(0, 90)), vary=0.1))


def silt(x, y, s=1.6):
    put(rock("silt", (s, s * U(0.6, 1.0), s * 0.22), SAND, seed=int(x * 3 + y * 17), cuts=6, loc=(x, y, 0.0), rot=(0, 0, U(0, 180)), vary=0.08))


def daylight_hole(x, y, top, w=2.2, d=1.8, strength=26):
    """A hole in the ceiling: pale light falls in and the fallen stone lies below."""
    put(box("ceiling_hole", (w, d, 0.06), "#000000", loc=(x, y, top - 0.02), rot=(0, 0, U(-15, 15)), material=daylight))
    for k in range(5):
        put(box("hole_edge", (U(0.4, 0.9), U(0.3, 0.6), 0.25), R.rnd.choice(R.stone), loc=(x + U(-w / 2, w / 2), y + U(-d / 2, d / 2) * 1.2, top - 0.1), rot=(U(-20, 20), U(-20, 20), U(0, 90)), vary=0.08))
    R.light(x, y, top - 1.4, "#bfe8f0", strength, "daylight through the roof", reach=16, flicker=False)


def cot(x, y, wet=False):
    """A priest's bed: a stone slab 0.9 m wide and 2 m long (along y), head to +y."""
    put(box("cot", (0.95, 2.05, 0.4), SEA[2], loc=(x, y, 0.2), vary=0.07, seed=int(x * 3)), box("cot_pad", (0.85, 1.9, 0.1), "#a89a78", loc=(x, y, 0.45), vary=0.08),
        box("cot_blanket", (0.9, 1.1, 0.05), R.rnd.choice(["#2a5a6a", "#3a4a6a", "#4a5a5a"]), loc=(x, y - 0.35, 0.52), rot=(0, 0, U(-4, 4)), vary=0.1),
        rock("pillow", (0.5, 0.3, 0.14), "#c8c0a8", seed=int(x * 7), cuts=5, loc=(x, y + 0.8, 0.55)))
    if wet:
        coral(x + 0.2, y - 0.6, 0.4, 4)
    R.solid(x, y, 0.5, 1.05, "cot", 0.6)


def open_chest(x, y, yaw=0):
    chest(x, y, yaw)
    put(prism("chest_gold", 0.3, 0.2, 0.1, "#d8b040", n=7, loc=(x, y, 0.56)))


# -------------------------------------------------------------------------------------------------------------------
if area == "coastal_approach":        # Rocky Coastline: "Jagged rocks and crashing waves guard the approach to the sunken temple."
    W, D = 18.0, 26.0
    R = use(Room("temple_coastal_approach", W, D, 9.0, seed=51, style="stone", roof=False, floor="earth", heights=dict(north=9.0, east=1.0, west=1.0, south=1.0), earth="#8f866c",
                 stone=SEA, skip=("east", "west", "south"), frame="#aab8b6"))
    rnd = R.rnd; R.sky("coast", moon_colour="#ffe2c0", moon_strength=1.0, moon_from=(-14, -6, 6)); R.ambient("#a8b8c8", 0.75)
    put(box("sea", (500, 500, 0.02), "#000000", loc=(0, 0, -0.35), material=sea, vary=0))
    R.flags(-1.8, 1.8, -D / 2, D / 2, stone=SEA, missing=0.3)             # the causeway, broken by the tides
    R.door("north", 0, to="temple_entrance", width=2.6, height=3.6, kind="arch"); emblem("north", 0, 4.9, 1.2)
    # the temple front: a portico of four columns, a stepped gable, the dome behind, all leaning into the sea
    for x in (-5.6, -2.7, 2.7, 5.6):
        column(x, D / 2 - 1.7, 6.5, 0.5, seed=int(x))
    put(box("entablature", (14.0, 1.6, 0.7), MARBLE, loc=(0, D / 2 - 1.3, 6.85), vary=0.06))
    for k, w in enumerate((13.0, 9.0, 5.0)):
        put(box("gable", (w, 1.4, 0.75), SEA[k], loc=(0, D / 2 - 1.3, 7.57 + k * 0.75), vary=0.06, seed=k))
    put(box("temple_body", (24, 18, 9.5), SEA[3], loc=(0, D / 2 + 9.6, 4.6), vary=0.06), prism("dome", 7.5, 4.0, 3.5, SEA[1], n=12, tip=3.5, loc=(0, D / 2 + 10, 9.3), vary=0.08),
        prism("dome_spike", 0.25, 0.05, 2.5, GOLD, n=5, loc=(0, D / 2 + 10, 16.0)), box("sunk_wing", (10, 12, 7), SEA[4], loc=(15, D / 2 + 7, 1.2), rot=(0, 14, 6), vary=0.06))
    relief("north", -8.5, -2.2, 2.0); relief("north", 2.2, 8.5, 2.0)
    brazier(-4.1, D / 2 - 3.2); brazier(4.1, D / 2 - 3.2)
    for wall, n in (("east", 16), ("west", 16), ("south", 11)):           # the jagged shore
        rock_wall(wall, n, 0.5, ["#5a5a58", "#4f504f", "#66645e", "#45484a"], depth=(0.4, 1.6), size=(1.6, 3.4))
        L = R.length[wall]
        for k in range(n // 2):
            x, y = R.spot(wall, U(-L / 2, L / 2), U(1.2, 4.0)); h = U(2.5, 6.5)
            put(prism("spire", h * 0.3, h * 0.05, h * 0.8, rnd.choice(["#4f504f", "#5a5a58", "#45484a"]), n=5, tip=h * 0.2, loc=(x, y, -0.5), rot=(U(-10, 10), U(-10, 10), U(0, 70)), vary=0.12, seed=k))
        for k in range(n):                                               # surf between the rocks
            x, y = R.spot(wall, U(-L / 2, L / 2), U(1.5, 5.0))
            put(box("surf", (U(1.5, 4.0), U(0.25, 0.6), 0.02), "#000000", loc=(x, y, -0.33), rot=(0, 0, YAW[wall] + U(-20, 20)), material=foam))
    for k in range(18):                                                  # sea stacks further out
        a = U(math.radians(150), math.radians(390)); d = U(26, 110); h = U(5, 22)
        put(prism("stack", h * 0.28, h * 0.12, h, rnd.choice(["#4f504f", "#5a5a58", "#45484a"]), n=6, tip=h * 0.15, loc=(math.cos(a) * d, math.sin(a) * d, -0.5), rot=(U(-6, 6), U(-6, 6), U(0, 60)), vary=0.12, seed=k))
    # a wrecked boat on the west side: keel, ribs, a few planks, the mast down across the rocks
    bx, by = -5.6, -3.0
    put(box("keel", (0.22, 6.4, 0.26), BEAM, loc=(bx, by, 0.13), rot=(0, 0, 14), vary=0.08))
    for k in range(8):
        t = -2.8 + k * 0.8; c, s_ = math.cos(math.radians(14)), math.sin(math.radians(14)); kx, ky = bx - s_ * t, by + c * t; wid = 1.25 - abs(t) * 0.22
        for e in (-1, 1):
            if not (e == 1 and k in (2, 3, 6)):
                put(limb("rib", (kx, ky, 0.15), (kx + e * c * wid, ky + e * s_ * wid, 0.5), 0.06, 0.05, WOOD2, n=4), limb("rib_up", (kx + e * c * wid, ky + e * s_ * wid, 0.5), (kx + e * c * (wid + 0.2), ky + e * s_ * (wid + 0.2), 1.25), 0.05, 0.04, WOOD2, n=4))
    for k in range(4):
        put(box("hull_plank", (0.05, U(2.5, 5.0), 0.2), WOOD, loc=(bx - 1.25, by + U(-0.5, 0.5), 0.45 + k * 0.22), rot=(0, 10, 14), vary=0.1, seed=k))
    put(limb("mast", (bx + 0.2, by + 0.5, 0.3), (bx + 4.6, by - 2.6, 1.7), 0.13, 0.08, WOOD, n=6), box("sail", (1.8, 0.03, 1.2), "#b8b0a0", loc=(bx + 3.2, by - 1.7, 0.85), rot=(0, 16, -35), vary=0.1),
        box("sail_rag", (0.9, 0.03, 0.7), "#b8b0a0", loc=(bx + 4.2, by - 2.5, 0.9), rot=(10, 30, -35), vary=0.1))
    R.solid(bx, by, 1.6, 3.3, "wrecked boat", 1.3); R.solid(bx + 3.3, by - 1.7, 1.2, 0.9, "fallen mast", 1.7)
    ax, ay = 5.0, -7.5                                                    # the anchor
    put(limb("anchor_shank", (ax, ay, 0.1), (ax + 0.5, ay + 1.3, 0.9), 0.07, 0.06, IRON, n=5), limb("anchor_arm", (ax - 0.6, ay + 0.3, 0.35), (ax, ay, 0.1), 0.06, 0.06, IRON, n=5),
        limb("anchor_arm", (ax + 0.65, ay - 0.2, 0.3), (ax, ay, 0.1), 0.06, 0.06, IRON, n=5), prism("anchor_ring", 0.16, 0.16, 0.05, IRON, n=8, loc=(ax + 0.5, ay + 1.3, 0.95), rot=(60, 0, 0)))
    R.solid(ax + 0.2, ay + 0.6, 0.7, 0.9, "anchor", 1.0)
    statue(6.3, 6.6, yaw=-30, h=3.6, headless=True, trident=False)        # Dariel without his head ...
    put(rock("fallen_head", (1.1, 1.2, 1.25), MARBLE, seed=7, cuts=8, loc=(4.9, 3.2, 0.5), rot=(40, 20, 0)), prism("fallen_crown", 0.5, 0.6, 0.25, GOLD, n=8, loc=(4.4, 2.7, 0.05), rot=(70, 0, 30)))
    R.solid(4.9, 3.2, 0.7, 0.7, "the head of a statue", 1.1)             # ... which lies by the path
    column(-6.6, 6.2, 6.5, 0.5, broken=1.6); drum(-5.6, 3.9, 0.5, 2.2, yaw=70); drum(-3.9, 1.6, 0.5, 1.4, yaw=20)
    for (x0, y0, w, d) in ((4.6, -2.6, 2.4, 1.6), (-4.4, -9.6, 2.0, 1.5), (6.0, -11.0, 1.8, 1.4)):   # tide pools
        pool(x0, x0 + w, y0, y0 + d, level=0.012, ripples=2)
        for k in range(9):
            a = k / 9 * math.tau
            put(rock("pool_stone", (0.5, 0.45, 0.3), rnd.choice(SEA), seed=k, cuts=5, loc=(x0 + w / 2 + math.cos(a) * w * 0.62, y0 + d / 2 + math.sin(a) * d * 0.68, 0.06)))
        coral(x0 + w / 2, y0 + d / 2, 0.35, 4); shells(x0 + w / 2, y0 + d / 2, 4, 0.5)
    crate(3.4, -10.4, 0.8); crate(2.5, -10.9, 0.6); barrel(-3.0, -6.6, lying=True); barrel(7.0, 0.6, broken=True)
    for k in range(7):                                                   # driftwood and wrack
        x, y = U(-7.5, 7.5), U(-11.5, 8.0)
        if abs(x) > 2.2:
            put(limb("driftwood", (x, y, 0.06), (x + U(-1.2, 1.2), y + U(-1.2, 1.2), 0.1), 0.07, 0.04, "#9a9080", n=4, vary=0.1))
    for k in range(26):
        x, y = U(-8.0, 8.0), U(-12.0, 9.0)
        put(box("wrack", (U(0.4, 1.2), U(0.2, 0.5), 0.02), rnd.choice(KELP), loc=(x, y, 0.012 + k * 0.0004), rot=(0, 0, U(0, 180)), vary=0.12)); shells(x + 0.5, y + 0.3, 3, 0.6)
    bones(-2.8, 7.6, 6); rubble(7.2, 9.6, 0.9, 8, cols=SEA); rubble(-7.4, 10.2, 0.8, 7, cols=SEA)
    for k in range(4):
        vine("north", U(-8, 8), U(2.5, 6.0))
    for k in range(34):
        x, y = U(-8.4, 8.4), U(1.0, 12.4)
        if abs(x) > 2.0:
            weeds(x, y, rnd.randint(3, 5), U(0.3, 0.6))
    barnacles("north", -5.0, 0.2, 1.4, 16, 5.0); barnacles("north", 5.0, 0.2, 1.4, 16, 5.0)
    R.spawn(0, -D / 2 + 2.5); R.slot("monster", 0.4, 1.8); R.slot("event", 2.9, -4.8); R.slot("search", -3.0, 6.6)

elif area == "temple_entrance":       # Flooded Entrance: "The temple's grand entrance is half-submerged, requiring careful navigation."
    W, D, H = 14.0, 16.0, 6.0
    R = use(Room("temple_temple_entrance", W, D, H, seed=52, style="stone", stone=SEA, missing=0.05, beams=False, frame="#aab8b6", ceiling="#3f4a50", earth="#4a5650"))
    rnd = R.rnd; R.ambient("#a8d0d8", 0.5)
    R.door("south", 0, to="coastal_approach", width=2.6, height=3.6, kind="arch"); R.door("north", 0, to="prayer_hall", width=2.4, height=3.6, kind="arch")
    R.door("east", -3.0, to="side_chamber", width=1.4, height=2.4); emblem("north", 0, 4.7, 1.0)
    pool(-W / 2, W / 2, -D / 2, 0.8, ripples=16); pool(-W / 2, -2.4, 0.8, 2.6, ripples=3); pool(3.2, W / 2, 0.8, 1.7, ripples=2)   # the sea has come in through the door
    for k in range(16):                                                  # silt and wrack along the water's edge
        x = -W / 2 + 0.4 + k * 0.88
        put(box("silt_edge", (U(0.7, 1.3), U(0.3, 0.6), 0.02), SAND, loc=(x, (2.6 if x < -2.4 else 1.7 if x > 3.2 else 0.8) + U(-0.1, 0.15), 0.112), rot=(0, 0, U(-15, 15)), vary=0.1))
    for k, y in enumerate((-5.2, -1.6, 2.0, 5.6)):
        column(-3.6, y, H, 0.5, seed=k)
        column(3.6, y, H, 0.5, seed=k + 5, broken=1.4 if k == 1 else 0.0)
    drum(5.1, -3.3, 0.5, 2.4, yaw=-50); drum(2.2, -3.4, 0.5, 1.2, yaw=20, solid=False)
    statue(-2.7, D / 2 - 1.1, h=4.2); statue(2.7, D / 2 - 1.1, h=4.2, headless=True)
    put(rock("fallen_head", (0.55, 0.6, 0.62), MARBLE, seed=7, cuts=8, loc=(1.6, 4.6, 0.25), rot=(60, 10, 0)))
    brazier(-5.9, 4.4); brazier(5.6, 5.6)
    daylight_hole(-1.2, -3.4, H); rubble(-1.2, -3.4, 1.1, 12, cols=SEA)
    for wall in ("east", "west"):
        relief(wall, -7.0, -4.2, 2.6) if wall == "west" else relief(wall, 1.0, 7.0, 2.6)
        relief(wall, -3.0, 7.0, 2.6) if wall == "west" else relief(wall, -7.0, -4.6, 2.6)
        for a in (-6, -2, 2, 6):
            barnacles(wall, a, 0.15, 1.5, 12, 3.0)
    barnacles("south", -4.5, 0.15, 1.8, 16, 4.0); barnacles("south", 4.5, 0.15, 1.8, 16, 4.0)
    for k in range(16):
        x, y = rnd.choice((-1, 1)) * U(4.6, 6.6), U(-7.4, 0.2); kelp(x, y, U(0.9, 2.0), 4)
    for (x, y) in ((-5.8, -6.2), (6.0, -0.8), (-6.2, -1.0), (5.6, -6.6), (-1.6, -7.0)):
        coral(x, y, U(0.5, 0.9))
    for k in range(5):                                                   # planks afloat
        put(box("float_plank", (U(0.9, 1.8), 0.22, 0.05), rnd.choice([WOOD, WOOD2]), loc=(U(-5, 5), U(-7, 0), 0.125), rot=(0, 0, U(0, 180)), vary=0.1, seed=k))
    mosaic(0, 4.3, 1.7)
    urn(-6.3, 7.2); urn(-5.5, 7.3, 0.7); urn(6.3, 7.3, broken=True); urn(6.3, -0.2, 0.8)
    shells(-1.5, 2.4, 6, 0.9); shells(1.8, 3.0, 5, 0.8); shells(-4.8, 6.0, 4, 0.6)
    for a in (-5.0, 5.0):
        banner("north", a, z=5.2, col="#2a5a6a", length=2.6)
    fish(-4.8, -4.0, 0.05, 5); wall_cracks("north", 0.0, 3.8, 5.6, 5, 2.6)
    R.spawn(0, -D / 2 + 2.2); R.slot("monster", 0.4, -0.4); R.slot("event", -5.4, 6.0); R.slot("search", 5.2, 4.3)

elif area == "side_chamber":          # Priests' Quarters: "Former living quarters now home to aquatic creatures." A hidden passage.
    W, D, H = 12.0, 10.0, 3.6
    R = use(Room("temple_side_chamber", W, D, H, seed=53, style="stone", stone=SEA, missing=0.03, frame="#aab8b6", ceiling="#3f4a50", earth="#4a5650"))
    rnd = R.rnd; R.ambient("#b8d0d0", 0.45)
    R.door("west", 0, to="temple_entrance", width=1.4, height=2.4)
    for k, x in enumerate((-3.6, -1.2, 1.2, 3.6)):                       # the priests' cots along the far wall
        cot(x, D / 2 - 1.15, wet=(k in (1, 3)))
        if k != 2:
            put(box("cot_chest", (0.7, 0.45, 0.4), WOOD, loc=(x, D / 2 - 2.5, 0.2), vary=0.08, seed=k), box("cot_chest_lid", (0.74, 0.49, 0.06), WOOD2, loc=(x, D / 2 - 2.5, 0.43), rot=(0, 0, U(-6, 6))))
            R.solid(x, D / 2 - 2.5, 0.4, 0.28, "footlocker", 0.45)
    R.on("north", (9.4, 0.3, 0.08), 0, 2.0, -0.15, WOOD2)                # a shelf over the cots with what the sea left on it
    for k in range(12):
        x, y = R.spot("north", -4.4 + k * 0.8, -0.18)
        if k % 3 == 0:
            put(prism("jar", 0.07, 0.1, 0.2, rnd.choice(["#9a6a4a", TEAL, "#c8c0a8"]), n=7, loc=(x, y, 2.04)))
        elif k % 3 == 1:
            put(box("book", (0.3, 0.2, 0.06), rnd.choice(["#5a3038", "#2a5a6a", "#4a4a3a"]), loc=(x, y, 2.07), rot=(0, 0, U(-20, 20))))
        else:
            put(prism("shelf_shell", 0.1, 0.03, 0.07, "#e8dcc8", n=6, loc=(x, y, 2.04), rot=(0, 0, U(0, 360))))
    table(0.4, -3.7, 2.2, 0.95)                                           # the writing desk
    for k in range(5):
        put(prism("scroll", 0.035, 0.035, 0.34, "#d8cfae", n=6, loc=(-0.4 + k * 0.35, -3.7 + U(-0.25, 0.25), 0.86), rot=(0, 90, U(0, 180))))
    put(prism("ink", 0.04, 0.05, 0.07, "#1c2a38", n=6, loc=(1.2, -3.5, 0.82)), prism("candle", 0.035, 0.03, 0.18, "#d9cfae", n=6, loc=(0.9, -3.95, 0.82)),
        prism("candle_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.07, loc=(0.9, -3.95, 1.0), material=seafire))
    R.light(0.9, -3.4, 1.4, SEAFIRE, 16, "candle", reach=9)
    put(box("stool", (0.45, 0.45, 0.06), WOOD2, loc=(0.4, -2.7, 0.45), rot=(0, 0, 12)), box("stool_leg", (0.3, 0.3, 0.44), BEAM, loc=(0.4, -2.7, 0.22), rot=(0, 0, 12), taper=0.6))
    R.solid(0.4, -2.7, 0.28, 0.28, "stool", 0.5)
    # bookshelves on the near wall, one collapsed
    for k in range(4):
        R.on("south", (2.2, 0.36, 0.06), 4.2, 0.3 + k * 0.55, -0.22, WOOD2)
    for e in (-1, 1):
        R.on("south", (0.08, 0.38, 2.1), 4.2 + e * 1.1, 1.05, -0.22, BEAM)
    for k in range(22):
        x, y = R.spot("south", 4.2 + U(-0.95, 0.95), -0.22)
        put(box("book", (0.07, 0.22, U(0.22, 0.32)), rnd.choice(["#5a3038", "#2a5a6a", "#4a4a3a", "#6a5a3a"]), loc=(x, y, 0.33 + rnd.randint(0, 3) * 0.55 + 0.14), rot=(0, U(-10, 10), 0), vary=0.1, seed=k))
    x, y = R.spot("south", 4.2, -0.3); R.solid(x, y, 1.2, 0.3, "bookshelf", 2.1)
    put(box("shelf_fallen", (2.0, 0.36, 0.06), WOOD2, loc=(-1.9, -4.3, 0.4), rot=(0, 35, 8), vary=0.08))
    for k in range(9):
        put(box("book", (0.3, 0.22, 0.07), rnd.choice(["#5a3038", "#2a5a6a", "#4a4a3a"]), loc=(-1.9 + U(-0.8, 0.8), -4.1 + U(-0.4, 0.4), 0.04 + k * 0.004), rot=(0, 0, U(0, 180)), vary=0.1))
    R.solid(-1.9, -4.3, 1.0, 0.45, "fallen shelf", 0.9)
    # a small shrine against the east wall
    sx, sy = W / 2 - 0.85, 0.2
    statue(sx, sy, yaw=-90, h=1.9, trident=True, what="shrine")
    for e in (-1, 1):
        put(prism("offering_bowl", 0.08, 0.16, 0.1, GOLD, n=8, loc=(sx - 0.75, sy + e * 0.5, 0)), prism("shrine_candle", 0.035, 0.03, 0.2, "#d9cfae", n=6, loc=(sx - 0.2, sy + e * 0.85, 0)),
            prism("candle_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.07, loc=(sx - 0.2, sy + e * 0.85, 0.2), material=seafire))
    R.light(sx - 1.0, sy, 1.2, SEAFIRE, 18, "shrine candles", reach=9)
    put(box("rug", (3.2, 2.0, 0.02), "#2a5a6a", loc=(-0.6, 0.2, 0.012), rot=(0, 0, -5), vary=0.1), box("rug_edge", (3.3, 0.14, 0.022), GOLD, loc=(-0.6, 1.2, 0.013), rot=(0, 0, -5)),
        box("rug_edge", (3.3, 0.14, 0.022), GOLD, loc=(-0.6, -0.8, 0.013), rot=(0, 0, -5)))
    # the washstand
    bx, by = -W / 2 + 0.8, -3.2
    put(prism("wash_stand", 0.2, 0.26, 0.8, MARBLE, n=8, loc=(bx, by, 0), vary=0.08), prism("wash_bowl", 0.28, 0.46, 0.2, MARBLE, n=10, loc=(bx, by, 0.8)), prism("wash_water", 0.4, 0.4, 0.01, "#000000", n=10, loc=(bx, by, 0.99), material=sea))
    R.solid(bx, by, 0.48, 0.48, "washstand", 1.0)
    put(box("wardrobe", (1.0, 0.6, 2.1), WOOD2, loc=(-W / 2 + 0.8, 3.3, 0.5), rot=(0, 62, 90), vary=0.08), box("wardrobe_door", (0.5, 0.05, 1.9), WOOD, loc=(-W / 2 + 1.9, 2.5, 0.03), rot=(88, 0, 30), vary=0.08))
    R.solid(-W / 2 + 1.0, 3.3, 0.9, 0.7, "fallen wardrobe", 1.1)
    # the hidden passage: a slab in the near wall that does not sit quite right, a draught of blue light around it
    hx = -4.0
    R.on("south", (1.3, 0.12, 2.1), hx, 1.05, -0.02, SEA[4], vary=0.04)
    for e in (-1, 1):
        R.on("south", (0.04, 0.05, 2.1), hx + e * 0.67, 1.05, -0.07, "#000000", material=shard)
    R.on("south", (1.3, 0.05, 0.04), hx, 2.12, -0.07, "#000000", material=shard)
    x, y = R.spot("south", hx, -1.1); R.light(x, y, 1.2, SHARD, 8, "light around a slab in the wall", reach=6, flicker=False); R.slot("landmark", x, y)
    for k in range(5):
        px, py = R.spot("south", hx + U(-0.5, 0.5), -U(0.2, 0.5)); put(rock("loose_stone", (0.2, 0.18, 0.14), rnd.choice(SEA), seed=k, cuts=5, loc=(px, py, 0.06)))
    put(box("puddle", (2.4, 1.6, 0.01), "#1c3a48", loc=(2.6, -1.0, 0.006), rot=(0, 0, 25), vary=0.02), box("puddle", (1.3, 1.0, 0.01), "#1c3a48", loc=(-3.6, 1.6, 0.007), rot=(0, 0, -20), vary=0.02))
    torch("north", 2.4, True, z=2.5); torch("west", -2.6, False); chest(4.9, -2.2, yaw=80)
    urn(5.3, 2.2); urn(5.2, 3.0, 0.7, broken=True, solid=False); coral(5.0, -3.9, 0.5); coral(-5.2, -1.2, 0.45); kelp(5.4, -3.4, 1.0, 3); shells(2.4, -0.8, 5, 0.8); shells(-3.2, 1.8, 4, 0.6)
    for a, wall in ((-3.0, "east"), (3.5, "east"), (-3.6, "west"), (2.2, "south")):
        barnacles(wall, a, 0.15, 1.1, 10, 2.0)
    R.spawn(-W / 2 + 2.0, 0); R.slot("monster", 1.6, 0.9); R.slot("event", -3.2, -1.6); R.slot("search", 2.6, -1.6)

elif area == "prayer_hall":           # Great Prayer Hall: "A vast chamber with towering pillars, partially filled with seawater."
    W, D, H = 20.0, 26.0, 9.0
    R = use(Room("temple_prayer_hall", W, D, H, seed=54, style="stone", stone=SEA, missing=0.03, beams=False, frame="#aab8b6", ceiling="#3a454c", earth="#4a5650"))
    rnd = R.rnd; R.ambient("#9fc8d0", 0.5)
    R.door("south", 0, to="temple_entrance", width=2.4, height=3.6, kind="arch"); R.door("north", 0, to="inner_sanctum", width=3.0, height=4.4, kind="arch")
    R.door("east", 6.0, to="underwater_passage", width=1.8, height=2.6, kind="stairs_down"); emblem("north", 0, 5.9, 1.4); emblem("south", 0, 4.9, 1.0)
    pool(4.2, W / 2, -D / 2, 3.6, ripples=18); pool(1.6, 4.2, -9.4, -3.0, ripples=4)                      # the sea rises from the stair on the east side
    for k in range(18):
        y = -D / 2 + 0.5 + k * 0.92
        put(box("silt_edge", (U(0.3, 0.6), U(0.7, 1.3), 0.02), SAND, loc=((1.6 if -9.4 < y < -3.0 else 4.2) + U(-0.15, 0.1), y, 0.112), rot=(0, 0, U(-15, 15)), vary=0.1))
    put(box("aisle", (2.4, D - 3.0, 0.008), "#2a5a6a", loc=(0, 0, 0.006), vary=0.05), box("aisle_edge", (0.12, D - 3.0, 0.01), GOLD, loc=(-1.2, 0, 0.007)), box("aisle_edge", (0.12, D - 3.0, 0.01), GOLD, loc=(1.2, 0, 0.007)))
    mosaic(0, -8.2, 1.9); mosaic(0, 0, 2.6); mosaic(0, 8.2, 1.9)
    for k, y in enumerate((-10.4, -5.2, 0.0, 5.2, 10.4)):                 # the towering pillars
        column(-5.6, y, H, 0.62, seed=k, broken=2.2 if k == 3 else 0.0)
        column(5.6, y, H, 0.62, seed=k + 9)
    drum(-7.6, 7.2, 0.62, 2.6, yaw=40); drum(-8.2, 3.6, 0.62, 1.5, yaw=-20); rubble(-6.9, 5.4, 0.8, 8, solid=False, cols=[MARBLE, "#b8c4c0"])
    for sy in (-1, 1):                                                   # ribs of the vault
        put(box("vault_rib", (W, 0.6, 0.5), SEA[3], loc=(0, sy * 5.2, H - 0.25), vary=0.06), box("vault_rib", (W, 0.6, 0.5), SEA[3], loc=(0, sy * 10.4, H - 0.25), vary=0.06))
    put(box("vault_rib", (W, 0.6, 0.5), SEA[3], loc=(0, 0, H - 0.25), vary=0.06))
    for sx in (-1, 1):
        put(box("vault_beam", (0.7, D, 0.6), SEA[4], loc=(sx * 5.6, 0, H - 0.3), vary=0.06))
    for y in (-8.0, -6.0, -4.0, 4.0, 6.0, 8.0):                          # the pews: in rows on the dry side, adrift on the wet one
        pew(-3.0, y, 3.0)
        if y > 3.8:
            pew(3.0, y, 3.0)
    for (x, y, yaw) in ((5.0, -7.2, 30), (7.6, -3.4, -50), (6.6, -10.6, 80), (8.4, 1.2, 10)):
        pew(x, y, 3.0, yaw=yaw, tipped=True, solid=False, z=0.05)
    bx, by = 0.0, 0.0                                                     # the font in the middle of the hall, still full, still shining
    put(prism("font_foot", 0.9, 0.7, 0.3, MARBLE, n=12, loc=(bx, by, 0), vary=0.08), prism("font_stem", 0.4, 0.5, 0.5, MARBLE, n=10, loc=(bx, by, 0.3)), prism("font_bowl", 0.55, 1.15, 0.35, MARBLE, n=14, loc=(bx, by, 0.8), vary=0.08),
        prism("font_rim", 1.18, 1.18, 0.06, GOLD, n=14, loc=(bx, by, 1.14)), prism("font_water", 1.05, 1.05, 0.02, "#000000", n=14, loc=(bx, by, 1.17), material=shard))
    R.solid(bx, by, 1.2, 1.2, "font", 1.2); R.light(bx, by, 2.0, SHARD, 26, "the font", reach=15, flicker=False)
    statue(-3.6, D / 2 - 1.6, h=6.4); statue(3.6, D / 2 - 1.6, h=6.4, corrupt=True)
    chandelier(0, -7.0, 5.6, H); chandelier(0, 7.0, 5.6, H)
    brazier(-9.0, -2.6); brazier(-9.0, 7.8, lit=False); brazier(-3.2, -11.6, lit=False)
    daylight_hole(7.2, 8.4, H, 3.0, 2.4, 30); rubble(7.2, 8.4, 1.5, 16, cols=SEA)
    for a in (-10.4, -5.2, 0.0, 5.2, 10.4):
        banner("west", a + 2.6 if a < 10 else a - 2.6, z=7.4, col="#2a5a6a", length=3.6); banner("east", a + 2.6 if a < 10 else a - 2.6, z=7.4, col="#2a5a6a", length=3.6)
    relief("west", -12.5, 12.5, 2.8); relief("east", -12.5, 4.6, 2.8); relief("east", 7.4, 12.5, 2.8)
    relief("north", -9.5, -2.0, 2.8); relief("north", 2.0, 9.5, 2.8); relief("south", -9.5, -1.7, 2.8); relief("south", 1.7, 9.5, 2.8)
    for a in (-10, -6, -2, 2, 10):
        barnacles("east", a, 0.15, 1.6, 12, 3.6)
    for k in range(22):
        kelp(U(5.0, 9.6), U(-12.4, 3.0), U(0.9, 2.4), 4)
    for (x, y) in ((9.0, -11.6), (8.8, -8.0), (6.4, -1.2), (9.2, 2.6), (4.8, -11.8), (2.6, -8.4)):
        coral(x, y, U(0.6, 1.0))
    fish(7.4, -8.6, 0.06, 6); fish(3.0, -6.0, 0.06, 4)
    wall_cracks("north", 0.0, 4.6, 7.6, 14, 5.0); wall_cracks("north", 2.6, 0.4, 4.4, 8, 1.2)   # Malachar's violet has reached the sanctum door
    veins(0.8, D / 2 - 0.4, -95, 5.0, seed=3); veins(-0.9, D / 2 - 0.4, -80, 3.0, seed=4)
    urn(-9.2, -11.8); urn(-8.4, -12.0, 0.7); urn(-9.2, 11.9, broken=True); urn(-8.2, 12.0); shells(2.8, -2.0, 6, 0.8); shells(-7.6, -6.4, 4, 0.7); bones(-7.8, -9.4, 6)
    R.spawn(0, -D / 2 + 2.2); R.slot("monster", 0.2, -4.6); R.slot("event", -8.0, -6.0); R.slot("search", -7.6, 0.6)

elif area == "underwater_passage":    # Submerged Corridor: "A completely flooded passage that requires swimming to navigate."
    W, D, H = 8.0, 24.0, 3.8
    R = use(Room("temple_underwater_passage", W, D, H, seed=55, style="stone", stone=DEEP, missing=0.45, beams=False, frame=DEEP[2], ceiling="#243a44", earth="#5a6a5e"))
    rnd = R.rnd; R.ambient("#4fa8c0", 0.8); R.fog("#0f3a4a", 4.0, 26.0)
    R.door("west", -9.5, to="prayer_hall", width=1.8, height=2.6, kind="stairs_up"); R.door("east", -9.5, to="treasure_chamber", width=2.0, height=2.8, kind="arch")
    for k, y in enumerate((-10.0, -6.0, -2.0, 2.0, 6.0, 10.0)):           # ribs every four metres; the third has come down
        for sx in (-1, 1):
            put(box("pilaster", (0.5, 0.7, H), DEEP[0], loc=(sx * (W / 2 - 0.25), y, H / 2), vary=0.08, seed=k), box("pilaster_foot", (0.7, 0.9, 0.3), DEEP[4], loc=(sx * (W / 2 - 0.3), y, 0.15)))
        if k != 2:
            put(box("rib", (W, 0.6, 0.4), DEEP[1], loc=(0, y, H - 0.2), vary=0.06))
        else:
            put(box("rib_fallen", (3.6, 0.6, 0.4), DEEP[1], loc=(-1.9, y + 0.4, 0.7), rot=(0, 24, 12), vary=0.06), box("rib_stub", (1.6, 0.6, 0.4), DEEP[1], loc=(3.2, y, H - 0.2), vary=0.06))
            rubble(-2.3, y + 0.5, 1.2, 14, cols=DEEP)
    for k in range(46):                                                  # kelp along both walls
        kelp(rnd.choice((-1, 1)) * U(2.6, 3.7), U(-11.5, 11.5), U(1.2, 3.2), 4)
    for k in range(13):
        sx = rnd.choice((-1, 1)); y = U(-11, 11)
        if not (sx < 0 and abs(y + 1.6) < 2.2):
            coral(sx * U(2.4, 3.5), y, U(0.5, 1.0))
    for k in range(9):
        silt(U(-3.4, 3.4), U(-11.5, 11.5), U(1.2, 2.4))
    jellyfish(-1.4, -6.4, 2.5); jellyfish(1.9, -0.6, 2.8, material=seafire, colour=SEAFIRE); jellyfish(-1.8, 5.4, 2.4, material=seafire, colour=SEAFIRE); jellyfish(1.4, 9.8, 2.7)
    jellyfish(2.6, -8.0, 3.1, light=False, s=0.6); jellyfish(-2.6, 1.4, 3.0, light=False, s=0.5); jellyfish(0.4, 7.6, 3.2, light=False, s=0.6)
    for (x, y, z) in ((1.0, -8.6, 1.9), (-2.4, -4.0, 2.4), (2.2, 3.0, 1.6), (-0.6, 6.4, 2.6), (2.4, 10.4, 1.4), (-2.0, 10.0, 2.9)):
        fish(x, y, z, 10)
    for (x, y) in ((-3.0, -9.0), (2.9, -5.2), (-2.8, -0.4), (3.0, 4.6), (-3.1, 8.2), (0.6, 11.2), (0.2, -3.4)):
        bubbles(x, y, H - 0.2, 9)
    # a rowing boat that came down with the flood
    bx, by = 2.3, -4.2
    put(box("boat_floor", (1.0, 3.0, 0.08), WOOD2, loc=(bx, by, 0.12), rot=(0, 8, 10), vary=0.1))
    for e in (-1, 1):
        put(box("boat_side", (0.06, 3.1, 0.5), WOOD, loc=(bx + e * 0.55, by - e * 0.09, 0.36), rot=(0, 8 + e * 12, 10), vary=0.1))
    put(box("boat_stern", (1.1, 0.06, 0.5), WOOD, loc=(bx + 0.26, by - 1.5, 0.36), rot=(0, 8, 10)), box("oar", (0.06, 2.2, 0.04), WOOD, loc=(bx - 1.1, by + 0.4, 0.04), rot=(0, 0, 40)),
        prism("boat_bow", 0.55, 0.05, 0.9, WOOD, n=4, loc=(bx - 0.26, by + 1.5, 0.36), rot=(-90, 0, 10)))
    R.solid(bx, by, 0.9, 1.8, "sunken boat", 0.7)
    drum(1.2, 4.4, 0.5, 2.6, yaw=10, col=DEEP[2]); put(rock("fallen_head", (0.6, 0.65, 0.68), MARBLE, seed=7, cuts=8, loc=(-2.4, 7.4, 0.26), rot=(50, 10, 40))); R.solid(-2.4, 7.4, 0.4, 0.4, "the head of a statue", 0.6)
    urn(3.3, 1.2); urn(-3.2, -7.2, broken=True, solid=False); urn(3.2, 7.6, 0.7); shells(0.6, -6.0, 6, 0.9); shells(-1.0, 2.0, 6, 0.9); shells(0.8, 8.6, 5, 0.8); bones(-0.8, -8.6, 5)
    crystal(3.3, 10.6, 0.9, n=4); crystal(-3.3, 11.2, 0.7, n=3); x, y = 2.4, 10.4; R.light(x, y, 1.0, SHARD, 10, "crystals", reach=8, flicker=False)
    for wall, a in (("west", -5.0), ("west", 4.0), ("east", 0.0), ("east", 6.0), ("north", 0.0), ("south", 0.0)):
        barnacles(wall, a, 0.2, 2.4, 14, 3.0)
    for k in range(5):
        put(box("chain", (0.04, 0.04, U(0.8, 1.8)), IRON, loc=(U(-2.5, 2.5), U(-10, 10), H - 0.6), vary=0.05))
    R.spawn(-W / 2 + 1.7, -9.5); R.slot("monster", -0.2, -0.6); R.slot("event", -1.6, 3.4); R.slot("search", -1.6, 9.4)

elif area == "treasure_chamber":      # Drowned Treasury: "The temple's treasury, now an underwater cave filled with ancient treasures."
    W, D, H = 14.0, 12.0, 4.4
    CAVE = ["#3f5058", "#364850", "#4a5c62", "#2f4048", "#44555c"]
    R = use(Room("temple_treasure_chamber", W, D, H, seed=56, style="stone", stone=CAVE, floor="earth", beams=False, frame=DEEP[2], ceiling="#1f2f38", earth="#6a705e"))
    rnd = R.rnd; R.ambient("#5fb0c0", 0.75); R.fog("#0f3a4a", 5.0, 30.0)
    R.door("west", -2.0, to="underwater_passage", width=2.0, height=2.8, kind="arch")
    for wall, n in (("north", 12), ("south", 12), ("east", 10), ("west", 10)):     # the walls are living rock
        L = R.length[wall]
        for k in range(n * 2):
            a = -L / 2 + (k + U(0.1, 0.9)) * L / (n * 2)
            if wall == "west" and abs(a + 2.0) < 1.9:
                continue
            s = U(1.2, 2.3); x, y = R.spot(wall, a, U(-0.25, 0.3))
            put(rock("cave_rock", (s, s * U(0.7, 1.0), s * U(0.9, 1.4)), rnd.choice(CAVE), seed=rnd.randint(0, 9999), cuts=8, loc=(x, y, U(0.3, H - 0.2)), rot=(0, 0, U(0, 90)), vary=0.1))
    for k in range(14):
        put(rock("roof_rock", (U(1.5, 3.0), U(1.5, 3.0), U(0.6, 1.2)), rnd.choice(CAVE), seed=200 + k, cuts=8, loc=(U(-6.5, 6.5), U(-5.5, 5.5), H), vary=0.1))
    for k in range(30):
        stalactite(U(-6.4, 6.4), U(-5.4, 5.4), H - 0.1, U(0.4, 1.5), rnd.choice(CAVE))
    for (x, y, h) in ((-2.6, 4.6, 1.5), (6.0, -1.6, 1.2), (-5.9, 2.4, 1.0), (0.6, -5.3, 0.9)):
        put(prism("stalagmite", h * 0.22, 0.03, h, rnd.choice(CAVE), n=5, loc=(x, y, 0), vary=0.1, seed=int(h * 9))); R.solid(x, y, h * 0.22, h * 0.22, "stalagmite", h)
    # the great hoard against the far wall
    hx, hy = 3.4, 3.4
    treasure(hx, hy, 2.0); treasure(hx - 2.2, hy + 1.0, 1.0, solid=False); treasure(hx + 2.0, hy - 1.2, 0.9, solid=False)
    R.solid(hx - 2.2, hy + 1.0, 0.9, 0.8, "treasure", 0.7); R.solid(hx + 2.0, hy - 1.2, 0.8, 0.8, "treasure", 0.6)
    put(box("chest", (0.9, 0.55, 0.45), WOOD, loc=(hx - 0.6, hy - 0.6, 1.05), rot=(8, -6, 20), vary=0.08), box("chest_lid", (0.94, 0.59, 0.12), WOOD2, loc=(hx - 0.72, hy - 0.28, 1.42), rot=(-55, -6, 20)),
        prism("chest_gold", 0.3, 0.2, 0.1, "#f2d060", n=7, loc=(hx - 0.6, hy - 0.6, 1.25)), prism("gold_idol_base", 0.3, 0.26, 0.2, GOLD, n=8, loc=(hx + 0.6, hy + 0.5, 1.0)),
        prism("gold_idol", 0.2, 0.1, 0.7, GOLD, n=7, loc=(hx + 0.6, hy + 0.5, 1.2), vary=0.08), rock("gold_idol_head", (0.26, 0.26, 0.28), GOLD, seed=3, cuts=6, loc=(hx + 0.6, hy + 0.5, 2.02)),
        prism("crown", 0.2, 0.26, 0.14, GOLD, n=8, loc=(hx - 1.2, hy - 1.3, 0.3), rot=(20, 10, 0)))
    for k in range(5):                                                   # swords and a spear stuck in the gold
        a = U(0, math.tau); px, py = hx + math.cos(a) * U(0.6, 1.5), hy + math.sin(a) * U(0.5, 1.2)
        put(box("blade", (0.07, 0.02, 1.0), SILVER, loc=(px, py, 0.9), rot=(U(-25, 25), U(-25, 25), U(0, 180))), box("hilt", (0.3, 0.04, 0.05), GOLD, loc=(px, py, 1.3), rot=(0, 0, U(0, 180))))
    for k in range(4):                                                   # amphorae
        urn(hx + 3.0 - k * 0.1, hy - 2.6 - k * 0.75 if k < 2 else hy - 0.2 + k * 0.4, 1.0, col="#b08050", solid=False)
    R.solid(hx + 2.9, hy - 3.0, 0.45, 0.8, "amphorae", 1.0)
    R.slot("landmark", hx - 2.6, hy - 2.2)
    # the giant clam and its pearl
    cx, cy = -3.6, 3.6
    put(rock("clam_low", (2.0, 1.7, 0.6), "#b8a8b0", seed=11, cuts=9, loc=(cx, cy, 0.2), vary=0.1), rock("clam_high", (2.0, 1.7, 0.5), "#c8b8c0", seed=12, cuts=9, loc=(cx, cy + 0.55, 1.05), rot=(-50, 0, 0), vary=0.1),
        box("clam_flesh", (1.4, 1.1, 0.1), "#d88aa8", loc=(cx, cy, 0.5), vary=0.1), ellipsoid("the_pearl", (0.42, 0.42, 0.42), "#000000", loc=(cx, cy - 0.1, 0.72), material=pearl))
    R.solid(cx, cy + 0.2, 1.1, 1.1, "giant clam", 1.5); R.light(cx, cy - 0.6, 1.2, "#e8f4ff", 16, "the pearl", reach=10, flicker=False)
    treasure(5.4, -3.9, 0.9); treasure(-1.4, -4.7, 0.7); open_chest(3.4, -4.6, yaw=20); chest(-5.6, 0.6, yaw=95); open_chest(0.8, 4.9, yaw=-8)
    # a thief who came for the gold and stayed
    bones(-4.4, -4.5, 9); put(rock("sack", (0.6, 0.5, 0.4), "#a89a78", seed=91, cuts=7, loc=(-3.6, -4.9, 0.18)), box("thief_blade", (0.6, 0.06, 0.02), SILVER, loc=(-4.9, -3.9, 0.02), rot=(0, 0, 50)))
    for k in range(5):
        put(prism("coin", 0.045, 0.045, 0.012, "#f2d060", n=6, loc=(-3.6 + U(-0.5, 0.5), -4.4 + U(-0.4, 0.4), 0.004)))
    crystal(6.2, 1.0, 1.4, n=5); crystal(5.6, 0.2, 0.8, n=3); R.solid(6.1, 0.8, 0.5, 0.6, "crystals", 1.4); R.light(5.2, 0.8, 1.2, SHARD, 16, "crystals", reach=10, flicker=False)
    crystal(-6.2, -4.6, 0.9, n=3); crystal(-0.6, 5.5, 0.7, n=3)
    jellyfish(0.2, 0.8, 3.2); jellyfish(-2.8, -1.8, 3.4, material=seafire, colour=SEAFIRE); jellyfish(4.0, -1.8, 3.5, light=False, s=0.6); jellyfish(-5.0, 4.6, 3.3, light=False, s=0.5)
    for (x, y, z) in ((1.6, -1.6, 2.2), (-3.4, 0.6, 2.8), (4.6, 1.6, 2.6), (-1.0, 3.6, 1.8)):
        fish(x, y, z, 10, col=rnd.choice([SILVER, "#e8b060", "#6ac0d0"]))
    for k in range(16):
        x, y = U(-6.2, 6.2), rnd.choice((-1, 1)) * U(4.4, 5.5); kelp(x, y, U(1.0, 2.6), 4)
    for (x, y) in ((-6.0, -1.0), (6.2, 5.0), (1.8, -5.4), (-1.6, 5.2), (6.2, -5.2)):
        coral(x, y, U(0.5, 0.9))
    for (x, y) in ((-5.6, -3.0), (2.2, 0.6), (-0.6, -2.8), (5.8, 3.0)):
        bubbles(x, y, H - 0.4, 9)
    for k in range(6):
        silt(U(-5.5, 5.5), U(-4.5, 4.5), U(1.2, 2.2)); shells(U(-5, 5), U(-4, 2), 4, 0.8)
    R.spawn(-W / 2 + 1.9, -2.0); R.slot("monster", -0.4, -0.6); R.slot("event", -3.0, 0.8); R.slot("search", 2.4, -2.6)

elif area == "inner_sanctum":         # Sanctum of Dariel: "The holiest chamber, where the water shard pulses with oceanic power." The boss.
    W, D, H = 18.0, 18.0, 8.0
    PALE = ["#8fa8ac", "#7f9aa0", "#9fb6b8", "#74909a", "#688490"]
    R = use(Room("temple_inner_sanctum", W, D, H, seed=57, style="stone", stone=PALE, missing=0.0, beams=False, frame=MARBLE, ceiling="#35424a", earth="#4a5650"))
    rnd = R.rnd; R.ambient("#9fc0e0", 0.45)
    R.door("south", 0, to="prayer_hall", width=3.0, height=4.4, kind="arch"); emblem("south", 0, 5.9, 1.4)
    cx, cy = 0.0, 0.6
    # the dais and the water shard above its basin
    put(prism("dais", 2.7, 2.6, 0.3, MARBLE, n=16, loc=(cx, cy, 0), vary=0.08), prism("dais_step", 2.0, 1.9, 0.25, MARBLE, n=16, loc=(cx, cy, 0.3), vary=0.08), prism("dais_gold", 2.05, 2.05, 0.04, GOLD, n=16, loc=(cx, cy, 0.28)),
        prism("basin", 0.9, 1.3, 0.4, MARBLE, n=12, loc=(cx, cy, 0.55), vary=0.08), prism("basin_water", 1.2, 1.2, 0.02, "#000000", n=12, loc=(cx, cy, 0.94), material=shard))
    put(prism("water_shard", 0.1, 0.42, 0.9, "#000000", n=6, tip=1.1, loc=(cx, cy, 1.6), material=shard), prism("water_shard_low", 0.42, 0.42, 0.01, "#000000", n=6, tip=0.0, loc=(cx, cy, 2.5), material=shard))
    for k in range(6):
        a = k / 6 * math.tau; r = 1.0 + (k % 2) * 0.35
        put(prism("shard_splinter", 0.03, 0.09, 0.2, "#000000", n=5, tip=0.3, loc=(cx + math.cos(a) * r, cy + math.sin(a) * r, 1.6 + (k % 3) * 0.5), rot=(U(-20, 20), U(-20, 20), 0), material=shard))
    for k in range(4):
        a = k / 4 * math.tau + 0.4; put(limb("water_rise", (cx + math.cos(a) * 0.8, cy + math.sin(a) * 0.8, 0.95), (cx + math.cos(a + 0.6) * 0.3, cy + math.sin(a + 0.6) * 0.3, 1.7), 0.05, 0.015, "#000000", n=4, material=sea))
    R.solid(cx, cy, 2.4, 2.4, "the dais of the water shard", 3.5); R.light(cx, cy, 3.4, SHARD, 60, "the water shard", reach=22, flicker=False)
    # a channel of water around the dais, crossed by four slabs
    a0, a1 = 3.9, 4.9
    pool(cx - a1, cx + a1, cy - a1, cy - a0, 0.06, 5); pool(cx - a1, cx + a1, cy + a0, cy + a1, 0.06, 5); pool(cx - a1, cx - a0, cy - a0, cy + a0, 0.06, 4); pool(cx + a0, cx + a1, cy - a0, cy + a0, 0.06, 4)
    for (dx, dy) in ((0, -1), (0, 1), (-1, 0), (1, 0)):
        put(box("bridge", (2.2 if dx == 0 else 1.3, 1.3 if dx == 0 else 2.2, 0.03), MARBLE, loc=(cx + dx * 4.4, cy + dy * 4.4, 0.085), vary=0.06))
    for k in range(40):                                                  # kerb stones along the channel
        t = k / 40 * 4; side = int(t); f = (t - side) * 2 - 1
        for rr in (a0 - 0.12, a1 + 0.12):
            px, py = ((f * rr, -rr), (rr, f * rr), (-f * rr, rr), (-rr, -f * rr))[side]
            if abs(f) > 0.3:
                put(box("kerb", (0.9, 0.2, 0.1) if side % 2 == 0 else (0.2, 0.9, 0.1), rnd.choice(PALE), loc=(cx + px, cy + py, 0.05), vary=0.06, seed=k))
    for k in range(8):                                                   # the ring of columns
        a = math.radians(22.5 + k * 45); column(cx + math.cos(a) * 6.9, cy + math.sin(a) * 6.9, H, 0.6, seed=k, broken=2.6 if k == 1 else 0.0)
    drum(6.9, 6.6, 0.6, 2.2, yaw=35); put(prism("ring_beam", 7.6, 7.6, 0.5, PALE[3], n=16, loc=(cx, cy, H - 0.5), vary=0.06), prism("ring_hollow", 6.3, 6.3, 0.52, "#35424a", n=16, loc=(cx, cy, H - 0.51), vary=0.02))
    put(prism("oculus", 2.2, 2.2, 0.05, "#000000", n=12, loc=(cx, cy, H - 0.04), material=daylight))
    # Dariel himself against the far wall, seven metres tall, Malachar's violet breaking out of his chest
    statue(0, D / 2 - 1.7, h=7.0, corrupt=True, what="the great statue of Dariel")
    R.light(0, D / 2 - 3.6, 4.6, GLOW["void"], 22, "the corruption in the statue", reach=14)
    wall_cracks("north", 0.0, 0.5, 7.4, 30, 9.0); veins(-0.5, D / 2 - 3.4, -100, 5.5, seed=5); veins(0.9, D / 2 - 3.3, -70, 4.5, seed=6); veins(-2.2, D / 2 - 2.6, 200, 4.0, seed=8); veins(2.4, D / 2 - 2.6, -20, 4.0, seed=9)
    for k in range(6):
        crystal(U(-3.4, 3.4), D / 2 - U(0.5, 1.1), U(0.5, 1.1), material=void, n=3)
    for wall, spots in (("east", (-4.0, 3.0)), ("west", (-3.0, 4.0))):    # water falls down the side walls into troughs
        for a in spots:
            R.on(wall, (1.3, 0.08, H - 1.4), a, (H - 1.4) / 2 + 0.5, -0.08, "#000000", material=sea); R.on(wall, (1.7, 0.5, 0.3), a, H - 0.75, -0.2, PALE[4])
            R.on(wall, (2.2, 0.9, 0.5), a, 0.25, -0.5, PALE[2], vary=0.06); R.on(wall, (1.9, 0.7, 0.04), a, 0.5, -0.5, "#000000", material=sea)
            for j in range(5):
                R.on(wall, (U(0.15, 0.4), 0.05, U(0.4, 1.2)), a + U(-0.5, 0.5), U(0.9, H - 1.6), -0.13, "#000000", material=foam)
            x, y = R.spot(wall, a, -0.5); R.solid(x, y, 0.5, 1.15, "trough", 0.5)
    relief("east", -8.5, -5.2, 2.8); relief("east", -2.6, 1.6, 2.8); relief("east", 4.4, 8.5, 2.8); relief("west", -8.5, -4.4, 2.8); relief("west", -1.6, 2.6, 2.8); relief("west", 5.4, 8.5, 2.8)
    relief("south", -8.5, -2.0, 2.8); relief("south", 2.0, 8.5, 2.8)
    brazier(-6.0, -7.6, strength=26); brazier(6.0, -7.6, strength=26)
    for (x, y) in ((-7.9, -7.9), (7.9, -7.9)):                           # offering tables in the corners
        put(box("offering_table", (1.2, 1.2, 0.8), MARBLE, loc=(x, y, 0.4), vary=0.06), prism("offering_bowl", 0.12, 0.3, 0.16, GOLD, n=9, loc=(x, y, 0.8)), prism("offering_shell", 0.14, 0.03, 0.08, "#e8dcc8", n=6, loc=(x + 0.35, y + 0.3, 0.8)))
        R.solid(x, y, 0.62, 0.62, "offering table", 0.8)
    for k in range(6):                                                   # censers on chains
        a = math.radians(k * 60 + 30); x, y = cx + math.cos(a) * 5.6, cy + math.sin(a) * 5.6; ln = U(2.0, 3.4)
        put(box("censer_chain", (0.03, 0.03, ln), IRON, loc=(x, y, H - 0.5 - ln / 2)), prism("censer", 0.08, 0.16, 0.2, GOLD, n=7, loc=(x, y, H - 0.7 - ln)), prism("censer_glow", 0.1, 0.1, 0.03, "#000000", n=7, loc=(x, y, H - 0.5 - ln), material=seafire))
    mosaic(0, -6.1, 1.7); banner("north", -6.0, z=6.8, col="#2a5a6a", length=3.4); banner("north", 6.0, z=6.8, col="#2a5a6a", length=3.4)
    urn(-8.2, 4.8); urn(8.2, 0.2, 0.8); urn(-8.2, -0.4, broken=True, solid=False); shells(-2.6, -6.4, 4, 0.6); bones(4.8, -6.6, 7); bones(-5.6, 2.2, 5, skull=False)
    R.spawn(0, -D / 2 + 2.0); R.slot("boss", 0.0, -5.6); R.slot("landmark", 0.0, -2.7); R.slot("monster", 4.4, -5.0); R.slot("event", -4.6, -6.2); R.slot("search", -6.4, 6.6)
else:
    raise SystemExit("unknown area " + area)

R.save(out)
