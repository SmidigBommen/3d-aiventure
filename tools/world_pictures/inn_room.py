"""Inn Rooms: the sleeping room above the Flowing Tankard. Three beds with chests, a small hearth, a wardrobe, a washstand.
Run: blender -b --factory-startup --python tools/world_pictures/inn_room.py -- OUT.glb     (also writes OUT.json, see aivroom.py)
9 m wide, 7 m deep, 2.9 m high. One door, in the near wall: tavern."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivroom import *

out = sys.argv[sys.argv.index("--") + 1]
reset()
W, D, H = 9.0, 7.0, 2.9
room = Room("inn_rooms", W, D, H, seed=9, plaster="#d3c6a6"); rnd = room.rnd; add = room.add
flame = glow_material("flame", "#ffb040", 2.0); night = glow_material("night_window", "#4f6fc0", 1.0); ember = glow_material("ember", "#ff5a1e", 2.0)
room.window("north", -3.0, night, width=1.1); room.window("north", 0.0, night, width=1.1); room.window("north", 3.0, night, width=1.1)
room.door("south", 3.0, to="tavern"); room.spawn(-3.0, -D / 2 + 1.5)
BLANKETS = ["#7a2f3a", "#2f5a6a", "#5a6a2f"]
for k, x in enumerate((-3.0, 0.0, 3.0)):          # beds, heads at the far wall under the windows
    y = D / 2 - 1.25
    add(box("bed_frame", (1.15, 2.1, 0.3), WOOD2, loc=(x, y, 0.3), vary=0.06, seed=k), box("mattress", (1.05, 2.0, 0.16), "#d9d2bd", loc=(x, y, 0.53), vary=0.03, bevel=0.03),
        box("blanket", (1.09, 1.3, 0.08), BLANKETS[k], loc=(x, y - 0.36, 0.63), vary=0.06, bevel=0.02), box("pillow", (0.7, 0.4, 0.12), "#efe8d6", loc=(x, y + 0.72, 0.66), vary=0.02, bevel=0.04),
        box("headboard", (1.2, 0.1, 1.0), BEAM, loc=(x, y + 1.05, 0.6), vary=0.08), box("footboard", (1.2, 0.1, 0.6), BEAM, loc=(x, y - 1.05, 0.4), vary=0.08))
    for sx in (-1, 1):
        for sy in (-1, 1):
            add(box("bed_leg", (0.1, 0.1, 0.3), BEAM, loc=(x + sx * 0.52, y + sy * 1.0, 0.15)))
    room.solid(x, y, 0.6, 1.1, "bed", 0.7)
    add(box("chest", (0.8, 0.45, 0.4), WOOD, loc=(x, y - 1.45, 0.2), vary=0.08, seed=k), box("chest_lid", (0.84, 0.49, 0.1), WOOD2, loc=(x, y - 1.45, 0.45), bevel=0.03),
        box("chest_lock", (0.1, 0.04, 0.12), "#b59a52", loc=(x, y - 1.69, 0.36)))
    room.solid(x, y - 1.45, 0.42, 0.25, "chest", 0.5)
    nx = x + 0.95                                  # a stand with a candle beside each bed
    add(box("stand", (0.42, 0.42, 0.55), WOOD2, loc=(nx, y + 0.75, 0.275), vary=0.06), prism("candle", 0.035, 0.03, 0.16, "#d9cfae", n=6, loc=(nx, y + 0.75, 0.55)),
        prism("candle_flame", 0.02, 0.025, 0.02, "#000000", n=5, tip=0.06, loc=(nx, y + 0.75, 0.72), material=flame))
    room.solid(nx, y + 0.75, 0.22, 0.22, "bedside stand", 0.55)
room.rest(0.0, D / 2 - 3.2)
room.light(0.95, D / 2 - 0.5, 1.1, "#ffc27a", 16, "bedside candles", reach=9)
# a small hearth in the east wall
hx = W / 2 - 0.4
add(box("hearth", (0.9, 1.8, 0.16), STONE, loc=(hx - 0.1, -0.6, 0.08), vary=0.1), box("fire_back", (0.2, 1.1, 1.0), DARK, loc=(hx + 0.2, -0.6, 0.6)),
    box("mantel", (0.7, 1.9, 0.16), BEAM, loc=(hx, -0.6, 1.25), vary=0.08), box("flue", (0.6, 1.3, H - 1.3), STONE, loc=(hx + 0.05, -0.6, (H + 1.3) / 2), taper=0.75, vary=0.1))
for s in (-1, 1):
    add(box("jamb", (0.7, 0.35, 1.2), STONE, loc=(hx, -0.6 + s * 0.75, 0.6), vary=0.12, seed=s))
for k, (y, h) in enumerate(((-0.8, 0.3), (-0.6, 0.45), (-0.42, 0.32))):
    add(prism("fire", 0.1, 0.07, 0.06, "#000000", n=5, tip=h, loc=(hx, y, 0.22), material=ember if k % 2 else flame))
add(box("glow_bed", (0.4, 0.8, 0.05), "#000000", loc=(hx, -0.6, 0.18), material=ember))
room.solid(hx - 0.05, -0.6, 0.5, 0.95, "hearth", H); room.light(hx - 1.0, -0.6, 0.7, "#ff8a3c", 40, "hearth", reach=12)
# wardrobe and washstand on the west wall, a rug, a chair by the fire
wx = -W / 2 + 0.45
add(box("wardrobe", (0.7, 1.5, 2.1), WOOD2, loc=(wx, 0.6, 1.05), vary=0.06), box("wardrobe_top", (0.8, 1.6, 0.1), BEAM, loc=(wx, 0.6, 2.15)),
    box("wardrobe_gap", (0.02, 0.03, 1.8), DARK, loc=(wx + 0.36, 0.6, 1.05)))
room.solid(wx, 0.6, 0.4, 0.8, "wardrobe", 2.2)
add(box("washstand", (0.5, 0.8, 0.8), WOOD, loc=(wx, -1.3, 0.4), vary=0.06), prism("basin", 0.2, 0.26, 0.1, "#cfd6d8", n=9, loc=(wx, -1.3, 0.8)), prism("jug", 0.07, 0.09, 0.22, "#9aa8b0", n=7, loc=(wx, -1.0, 0.8)))
room.solid(wx, -1.3, 0.28, 0.42, "washstand", 0.9)
add(box("rug", (3.4, 1.8, 0.02), "#2f4a5a", loc=(0.4, -1.2, 0.01), vary=0.04), box("rug_border", (3.7, 2.1, 0.015), "#b59a52", loc=(0.4, -1.2, 0.005), vary=0.03))
cx, cy = hx - 1.5, -1.5
add(box("chair_seat", (0.5, 0.5, 0.06), WOOD, loc=(cx, cy, 0.46)), box("chair_back", (0.5, 0.06, 0.6), WOOD2, loc=(cx, cy - 0.24, 0.78), rot=(-8, 0, 0)))
for sx in (-1, 1):
    for sy in (-1, 1):
        add(box("chair_leg", (0.06, 0.06, 0.46), BEAM, loc=(cx + sx * 0.2, cy + sy * 0.2, 0.23)))
room.save(out)
