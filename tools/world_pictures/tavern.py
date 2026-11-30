"""The Flowing Tankard: the common room of the inn. Fireplace on the far wall, the bar on the left, tables, a candle wheel.
Run: blender -b --factory-startup --python tools/world_pictures/tavern.py -- OUT.glb     (also writes OUT.json, see aivroom.py)
12 m wide, 9 m deep, 3.4 m high. Doors: town_square in the near wall, inn_rooms in the far wall right of the fire."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivroom import *

out = sys.argv[sys.argv.index("--") + 1]
reset()
W, D, H = 12.0, 9.0, 3.4
room = Room("tavern", W, D, H); rnd = room.rnd; add = room.add
flame = glow_material("flame", "#ffb040", 2.0); dusk = glow_material("dusk_window", "#6f8fd0", 1.2); ember = glow_material("ember", "#ff5a1e", 2.0)
for a in (-2.2, 1.6):
    room.window("east", a, dusk)
room.door("south", 2.5, to="town_square"); room.door("north", 5.0, to="inn_rooms")
room.spawn(-2.5, -D / 2 + 1.6)
# fireplace
fy = D / 2 - 0.45
add(box("hearth", (3.0, 1.2, 0.2), STONE, loc=(0, fy - 0.1, 0.1), vary=0.1), box("fire_back", (2.0, 0.2, 1.5), DARK, loc=(0, fy + 0.25, 0.95), vary=0.05),
    box("mantel", (3.2, 0.9, 0.22), BEAM, loc=(0, fy, 1.82), vary=0.08), box("flue", (2.2, 0.8, H - 1.9), STONE, loc=(0, fy + 0.05, (H + 1.9) / 2), taper=0.7, vary=0.1))
for s in (-1, 1):
    add(box("jamb", (0.6, 0.9, 1.7), STONE, loc=(s * 1.25, fy, 0.95), vary=0.12, seed=s))
    for k in range(3):
        add(rock("jamb_stone", (0.5, 0.5, 0.4), "#7a7773", seed=60 + k + s, loc=(s * 1.3, fy - 0.42, 0.4 + k * 0.5)))
for k, (x, r_) in enumerate(((-0.4, 12), (0.1, -8), (0.45, 25))):
    add(prism("log", 0.11, 0.1, 0.9, "#3a2a1e", n=6, loc=(x - 0.4, fy, 0.3 + 0.06 * k), rot=(0, 90, r_)))
for k, (x, h) in enumerate(((-0.35, 0.5), (0.0, 0.75), (0.3, 0.55), (0.12, 0.4), (-0.15, 0.6))):
    add(prism("fire", 0.13, 0.09, 0.08, "#000000", n=5, tip=h, loc=(x, fy + 0.02 * k, 0.36), material=ember if k % 2 else flame))
add(box("glow_bed", (1.3, 0.5, 0.06), "#000000", loc=(0, fy, 0.27), material=ember))
room.solid(0, fy - 0.1, 1.6, 0.65, "fireplace", H); room.light(0, fy - 1.2, 0.9, "#ff8a3c", 70, "fireplace", reach=16)
room.rest(0, fy - 2.0)
add(box("rug", (2.6, 1.6, 0.02), "#6a1f2a", loc=(0, fy - 1.7, 0.01), vary=0.04), box("rug_border", (2.9, 1.9, 0.015), "#b59a52", loc=(0, fy - 1.7, 0.005), vary=0.03))
# the bar with shelves and barrels
bx = -W / 2 + 1.9
add(box("bar_body", (0.7, 4.6, 1.05), WOOD2, loc=(bx, 0.6, 0.525), vary=0.06), box("bar_top", (0.95, 4.9, 0.09), WOOD, loc=(bx, 0.6, 1.1), vary=0.05, bevel=0.02))
room.solid(bx, 0.6, 0.48, 2.45, "bar", 1.15)
for k in range(3):
    add(box("shelf", (0.35, 4.2, 0.06), BEAM, loc=(-W / 2 + 0.32, 0.6, 1.5 + k * 0.5)))
    for j in range(9):
        add(prism("bottle", 0.06, 0.035, rnd.uniform(0.2, 0.32), rnd.choice(["#3f6b45", "#7a4a26", "#5a5f72", "#93543c", "#c9b27a"]), n=6,
                  loc=(-W / 2 + 0.32, -1.3 + j * 0.45 + rnd.uniform(-0.08, 0.08), 1.53 + k * 0.5), vary=0.05, seed=j))
for (x, y) in ((-W / 2 + 0.6, -3.4), (-W / 2 + 0.6, -2.5), (-W / 2 + 1.5, -3.6), (W / 2 - 0.7, -3.7), (W / 2 - 0.7, -2.8)):
    add(prism("barrel", 0.36, 0.36, 0.95, WOOD2, n=10, loc=(x, y, 0), vary=0.1))
    for h in (0.14, 0.8):
        add(prism("hoop", 0.385, 0.385, 0.05, "#5a5a62", n=10, loc=(x, y, h)))
    room.solid(x, y, 0.38, 0.38, "barrel", 0.95)
for y in (-0.8, 0.4, 1.6):
    add(prism("stool", 0.2, 0.2, 0.06, WOOD, n=8, loc=(bx + 0.95, y, 0.68)), prism("stool_leg", 0.05, 0.09, 0.68, BEAM, n=5, loc=(bx + 0.95, y, 0)))
# tables
for k, (x, y) in enumerate(((1.2, 0.2), (3.9, -1.6), (3.6, 1.9), (0.4, -2.8))):
    add(prism("table_top", 0.8, 0.8, 0.08, WOOD, n=10, loc=(x, y, 0.76), vary=0.06, seed=k), prism("table_leg", 0.14, 0.3, 0.76, BEAM, n=6, loc=(x, y, 0)),
        prism("candle", 0.035, 0.03, 0.16, "#d9cfae", n=6, loc=(x, y, 0.84)), prism("candle_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.06, loc=(x, y, 1.0), material=flame))
    room.solid(x, y, 0.75, 0.75, "table", 0.84)
    for j in range(4):
        a = math.radians(j * 90 + k * 20); sx, sy = x + math.cos(a) * 1.15, y + math.sin(a) * 1.15
        add(prism("stool", 0.19, 0.19, 0.06, WOOD2, n=8, loc=(sx, sy, 0.46)), prism("stool_leg", 0.05, 0.1, 0.46, BEAM, n=5, loc=(sx, sy, 0)))
        if j % 2 == 0:
            add(prism("mug", 0.055, 0.05, 0.13, "#7a5a40", n=7, loc=(x + math.cos(a) * 0.5, y + math.sin(a) * 0.5, 0.84)))
add(box("bench", (0.4, 2.6, 0.08), WOOD2, loc=(W / 2 - 0.55, 0.3, 0.46)), box("bench_leg", (0.3, 0.1, 0.46), BEAM, loc=(W / 2 - 0.55, -0.8, 0.23)),
    box("bench_leg", (0.3, 0.1, 0.46), BEAM, loc=(W / 2 - 0.55, 1.4, 0.23)))
room.solid(W / 2 - 0.55, 0.3, 0.22, 1.3, "bench", 0.5)
# candle wheel
cx, cy, cz = 1.2, -0.4, 2.45
for k in range(8):
    a = math.radians(k * 45); px, py = cx + math.cos(a) * 0.75, cy + math.sin(a) * 0.75
    add(box("wheel", (0.62, 0.09, 0.07), BEAM, loc=(px, py, cz), rot=(0, 0, math.degrees(a) + 90)), prism("wheel_candle", 0.03, 0.026, 0.14, "#d9cfae", n=6, loc=(px, py, cz + 0.035)),
        prism("wheel_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.07, loc=(px, py, cz + 0.18), material=flame))
add(box("spoke", (1.5, 0.06, 0.05), BEAM, loc=(cx, cy, cz)), box("spoke", (0.06, 1.5, 0.05), BEAM, loc=(cx, cy, cz)), prism("chain", 0.02, 0.02, H - cz - 0.3, "#5a5a62", n=4, loc=(cx, cy, cz)))
room.light(cx, cy, cz - 0.2, "#ffc27a", 34, "candle wheel", reach=12)
room.light(W / 2 - 0.8, -0.3, 2.0, "#7f9fe0", 10, "evening through the windows", reach=7, flicker=False)
room.save(out)
