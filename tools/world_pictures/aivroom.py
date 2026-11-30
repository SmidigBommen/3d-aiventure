"""A room as one mesh plus a data file the game can read: plank floor, timber and plaster walls, ceiling beams,
windows and doors, and a record of what is solid, where the lights are and where the doors lead.
Used by tavern.py and inn_room.py:

    room = Room("tavern", 12, 9, 3.4); room.window("east", 1.6); room.door("south", 2.5, to="town_square")
    room.add(box(...)); room.solid(x, y, half_x, half_y); room.light(x, y, z, "#ff8a3c", 70); room.save("out/town/tavern.glb")

Blender axes while building (x right, y away, z up). The data file is in the game's axes: x, y up, z = -y of Blender,
metres, origin in the middle of the floor. Walls: "north" is the far wall (Blender +y, game -z), "south" the near one."""
import json, math, os, random
from aivlib import *

BEAM, WOOD, WOOD2, PLASTER, STONE, DARK = "#4a3426", "#8a6a48", "#735639", "#d8c8a0", "#8d8a86", "#2a2019"
YAW = {"north": 0, "south": 180, "east": -90, "west": 90}


class Room:
    def __init__(self, name, W, D, H, seed=5, plaster=PLASTER, beams=True):
        self.name, self.W, self.D, self.H = name, W, D, H
        self.rnd = random.Random(seed); self.P = []
        self.meta = dict(name=name, size=dict(x=W, y=H, z=D), doors=[], solids=[], lights=[], rest=None, spawn=None)
        self.at = {"north": (0, D / 2), "south": (0, -D / 2), "east": (W / 2, 0), "west": (-W / 2, 0)}
        self.length = {"north": W, "south": W, "east": D, "west": D}
        for i in range(int(W / 0.3)):
            self.add(box("plank", (0.285, D, 0.06), self.rnd.choice([WOOD, WOOD2, "#94734f", "#7d5f40"]), loc=(-W / 2 + 0.15 + i * 0.3, 0, -0.03), vary=0.04, seed=i))
        self.add(box("ceiling", (W, D, 0.1), "#5e452e", loc=(0, 0, H + 0.05), vary=0.03))
        if beams:
            n = int(D / 1.5)
            for i in range(n):
                self.add(box("ceiling_beam", (W, 0.28, 0.32), BEAM, loc=(0, -D / 2 + D / n * (i + 0.5), H - 0.16), vary=0.08, seed=i))
            for sx in (-1, 0, 1):
                self.add(box("long_beam", (0.3, D, 0.3), BEAM, loc=(sx * W * 0.29, 0, H - 0.42), vary=0.08))
        for wall in YAW:
            L = self.length[wall]
            self.on(wall, (L, 0.2, H), 0, H / 2, 0.1, plaster, vary=0.03)
            self.on(wall, (L, 0.08, 1.0), 0, 0.5, -0.03, WOOD2, vary=0.06)
            self.on(wall, (L, 0.12, 0.1), 0, 1.03, -0.05, BEAM)
            n = max(1, round(L / 2))
            for k in range(n + 1):
                self.on(wall, (0.22, 0.14, H), -L / 2 + k * L / n, H / 2, -0.06, BEAM, vary=0.08, seed=k)

    def add(self, *obs):
        self.P.extend(obs); return obs[0]

    def spot(self, wall, along, depth=0.0):
        """A point on a wall: `along` metres from its middle, `depth` metres outwards (negative: into the room)."""
        c, s = math.cos(math.radians(YAW[wall])), math.sin(math.radians(YAW[wall])); ax, ay = self.at[wall]
        return ax + c * along - s * depth, ay + s * along + c * depth

    def on(self, wall, size, along, z, depth, col, **kw):
        x, y = self.spot(wall, along, depth)
        return self.add(box(wall, size, col, loc=(x, y, z), rot=(0, 0, YAW[wall]), **kw))

    def window(self, wall, along, material, width=1.3, height=1.3, z=1.95):
        self.on(wall, (width, 0.06, height), along, z, -0.08, "#000000", material=material)
        self.on(wall, (width + 0.2, 0.1, 0.1), along, z + height / 2 + 0.05, -0.1, BEAM); self.on(wall, (width + 0.2, 0.14, 0.1), along, z - height / 2 - 0.05, -0.12, BEAM)
        self.on(wall, (0.07, 0.1, height), along, z, -0.1, BEAM); self.on(wall, (width, 0.1, 0.07), along, z, -0.1, BEAM)
        for e in (-1, 1):
            self.on(wall, (0.1, 0.1, height + 0.2), along + e * (width / 2 + 0.05), z, -0.1, BEAM)

    def door(self, wall, along, to, width=1.2, height=2.2):
        """A closed door on a wall. The game puts the exit to area `to` on the floor in front of it."""
        self.on(wall, (width, 0.1, height), along, height / 2, -0.08, "#5a3d2a", vary=0.08)
        self.on(wall, (width + 0.3, 0.14, 0.16), along, height + 0.08, -0.1, BEAM)
        for e in (-1, 1):
            self.on(wall, (0.14, 0.14, height), along + e * (width / 2 + 0.07), height / 2, -0.1, BEAM)
        self.on(wall, (0.06, 0.08, 0.06), along + width * 0.36, 1.05, -0.15, "#b59a52")
        x, y = self.spot(wall, along, 0.0); ix, iy = self.spot(wall, along, -1.0)
        self.meta["doors"].append(dict(to=to, wall=wall, x=round(x, 3), z=round(-y, 3), width=width, height=height, inward=dict(x=round(ix - x, 3), z=round(-(iy - y), 3))))

    def solid(self, x, y, half_x, half_y, what, height=1.0):
        self.meta["solids"].append(dict(what=what, x=round(x, 3), z=round(-y, 3), halfX=round(half_x, 3), halfZ=round(half_y, 3), height=height))

    def light(self, x, y, z, colour, strength, what, reach=14, flicker=True):
        self.meta["lights"].append(dict(what=what, x=round(x, 3), y=round(z, 3), z=round(-y, 3), colour=colour, strength=strength, reach=reach, flicker=flicker))

    def rest(self, x, y):
        self.meta["rest"] = dict(x=round(x, 3), z=round(-y, 3))

    def spawn(self, x, y):
        self.meta["spawn"] = dict(x=round(x, 3), z=round(-y, 3))

    def save(self, out):
        ob, _ = join(self.P, self.name)
        bake_light(ob, ao=0.5, bottom=0.9, rays=14, reach=1.2, floor=False)
        export_glb(out, [ob])
        self.meta["triangles"] = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        with open(os.path.splitext(out)[0] + ".json", "w") as f:
            json.dump(self.meta, f, indent=1)
        print("ROOM", self.name, self.meta["triangles"], "triangles,", len(self.meta["solids"]), "solids,", len(self.meta["doors"]), "doors,", len(self.meta["lights"]), "lights")
