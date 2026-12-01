"""A room as one mesh plus a data file the game can read: plank floor, timber and plaster walls, ceiling beams,
windows and doors, and a record of what is solid, where the lights are and where the doors lead.
Used by assets/tavern.py and assets/inn_room.py:

    room = Room("tavern", 12, 9, 3.4); room.window("east", 1.6); room.door("south", 2.5, to="town_square")
    room.add(box(...)); room.solid(x, y, half_x, half_y); room.light(x, y, z, "#ff8a3c", 70); room.save("out/town/tavern.glb")

Blender axes while building (x right, y away, z up). The data file is in the game's axes: x, y up, z = -y of Blender,
metres, origin in the middle of the floor. Walls: "north" is the far wall (Blender +y, game -z), "south" the near one."""
import json, math, os, random
from aivlib import *

BEAM, WOOD, WOOD2, PLASTER, STONE, DARK = "#4a3426", "#8a6a48", "#735639", "#d8c8a0", "#8d8a86", "#2a2019"
STONES = ["#8d8a86", "#7d7a76", "#99948c", "#86807a", "#74706b"]
IRON = "#5a5a62"
YAW = {"north": 0, "south": 180, "east": -90, "west": 90}


class Room:
    def __init__(self, name, W, D, H, seed=5, plaster=PLASTER, beams=True, style="timber", roof=True, heights=None, floor=None,
                 stone=STONES, missing=0.0, earth="#5a4a38", skip=(), frame=None, ceiling=None):
        """style "timber" (planks, plaster, posts) or "stone" (flagstones or earth, block walls; floor="earth" bare earth,
        floor="none" no floor at all: the script lays it). roof=False leaves the room
        open to the sky; heights gives a wall its own height, e.g. {"north": 12}. skip names walls that are not built
        (the script puts cliffs or rocks there; the floor still ends at them). frame is the colour of stone door frames."""
        self.name, self.W, self.D, self.H, self.style = name, W, D, H, style
        self.rnd = random.Random(seed); self.P = []; self.stone = stone; self.frame = frame
        self.heights = {w: (heights or {}).get(w, H) for w in YAW}
        self.meta = dict(name=name, size=dict(x=W, y=H, z=D), open=not roof, wallHeights=self.heights, doors=[], solids=[], lights=[], rest=None, spawn=None, slots={})
        self.at = {"north": (0, D / 2), "south": (0, -D / 2), "east": (W / 2, 0), "west": (-W / 2, 0)}
        self.length = {"north": W, "south": W, "east": D, "west": D}
        rnd = self.rnd
        if style == "timber":
            for i in range(int(W / 0.3)):
                self.add(box("plank", (0.285, D, 0.06), rnd.choice([WOOD, WOOD2, "#94734f", "#7d5f40"]), loc=(-W / 2 + 0.15 + i * 0.3, 0, -0.03), vary=0.04, seed=i))
        elif floor != "none":
            self.add(box("earth", (W + 1, D + 1, 0.06), earth, loc=(0, 0, -0.08 if floor != "earth" else -0.03), vary=0.08))
            if floor != "earth":
                self.flags(-W / 2, W / 2, -D / 2, D / 2, stone, missing)
        if roof:
            self.add(box("ceiling", (W, D, 0.1), ceiling or ("#5e452e" if style == "timber" else "#4a4038"), loc=(0, 0, H + 0.05), vary=0.03))
            if beams:
                n = int(D / 1.5)
                for i in range(n):
                    self.add(box("ceiling_beam", (W, 0.28, 0.32), BEAM, loc=(0, -D / 2 + D / n * (i + 0.5), H - 0.16), vary=0.08, seed=i))
                for sx in (-1, 0, 1):
                    self.add(box("long_beam", (0.3, D, 0.3), BEAM, loc=(sx * W * 0.29, 0, H - 0.42), vary=0.08))
        for wall in YAW:
            L, h = self.length[wall], self.heights[wall]
            if wall in skip:
                continue
            if style == "timber":
                self.on(wall, (L, 0.2, H), 0, H / 2, 0.1, plaster, vary=0.03)
                self.on(wall, (L, 0.08, 1.0), 0, 0.5, -0.03, WOOD2, vary=0.06)
                self.on(wall, (L, 0.12, 0.1), 0, 1.03, -0.05, BEAM)
                n = max(1, round(L / 2))
                for k in range(n + 1):
                    self.on(wall, (0.22, 0.14, H), -L / 2 + k * L / n, H / 2, -0.06, BEAM, vary=0.08, seed=k)
            else:
                self.on(wall, (L + 1.0, 0.5, h), 0, h / 2, 0.25, stone[1], vary=0.05)
                self.on(wall, (L, 0.14, 0.35), 0, 0.175, -0.07, stone[4], vary=0.06)
                for k in range(int(L * h * 0.75)):        # blocks that stand proud of the wall, in courses
                    bw, bh = rnd.uniform(0.45, 0.95), rnd.choice((0.3, 0.38))
                    z = 0.36 + int(rnd.uniform(0, max(1, (h - 0.4 - bh) / 0.4))) * 0.4 + bh / 2
                    self.on(wall, (bw, 0.1, bh), rnd.uniform(-L / 2 + bw / 2, L / 2 - bw / 2), z, -0.03, rnd.choice(stone), vary=0.06, seed=k)

    def flags(self, x0, x1, y0, y1, stone=None, missing=0.0, size=1.0):
        """Flagstones over a rectangle of the floor; `missing` is the share left out (bare earth shows)."""
        stone = stone or STONES; rnd = self.rnd
        nx, ny = max(1, round((x1 - x0) / size)), max(1, round((y1 - y0) / size)); cw, cd = (x1 - x0) / nx, (y1 - y0) / ny
        for i in range(nx):
            for j in range(ny):
                if rnd.random() < missing:
                    continue
                self.add(box("flag", (cw - 0.05, cd - 0.05, 0.07), rnd.choice(stone), loc=(x0 + (i + 0.5) * cw, y0 + (j + 0.5) * cd, -0.035),
                             rot=(0, 0, rnd.uniform(-1.5, 1.5)), vary=0.05, seed=i * 31 + j))

    def battlements(self, wall, merlon=0.9, gap=0.7, height=0.85, stone=None):
        stone = stone or STONES; L, h = self.length[wall], self.heights[wall]; a = -L / 2 + merlon / 2
        while a < L / 2:
            self.on(wall, (merlon, 0.5, height), a, h + height / 2, 0.25, self.rnd.choice(stone), vary=0.06); a += merlon + gap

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

    def door(self, wall, along, to, width=1.2, height=2.2, kind="door"):
        """A way out on a wall; the game puts the exit to area `to` on the floor in front of it.
        kind: "door" (closed, wooden), "gate" (portcullis), "arch" (open, dark beyond), "stairs_up", "stairs_down", "ladder",
        "road" (a street that leads on; nothing is drawn here, the script builds the street and its gateway)."""
        if kind == "road":
            x, y = self.spot(wall, along, 0.0); ix, iy = self.spot(wall, along, -1.0)
            self.meta["doors"].append(dict(to=to, kind=kind, wall=wall, x=round(x, 3), z=round(-y, 3), width=width, height=height, inward=dict(x=round(ix - x, 3), z=round(-(iy - y), 3))))
            return
        frame = self.frame or (BEAM if self.style == "timber" else STONES[4])
        if kind == "door":
            self.on(wall, (width, 0.1, height), along, height / 2, -0.08, "#5a3d2a", vary=0.08)
            self.on(wall, (0.06, 0.08, 0.06), along + width * 0.36, 1.05, -0.15, "#b59a52")
            for z in (0.5, height - 0.5):
                self.on(wall, (width * 0.9, 0.03, 0.08), along, z, -0.14, IRON)
        else:
            self.on(wall, (width, 0.06, height), along, height / 2, -0.04, "#0b0a0c", vary=0.0)
        if kind == "gate":
            n = int(width / 0.3)
            for k in range(n + 1):
                self.on(wall, (0.06, 0.06, height), along - width / 2 + k * width / n, height / 2, -0.12, IRON)
            for z in (0.7, 1.5, 2.3):
                if z < height:
                    self.on(wall, (width, 0.05, 0.06), along, z, -0.12, IRON)
        if kind == "stairs_up":
            for k in range(3):
                self.on(wall, (width, 0.3, 0.2 * (3 - k)), along, 0.1 * (3 - k), -0.15 - 0.3 * k, STONES[k % 3], vary=0.06)
        if kind == "stairs_down":
            self.on(wall, (width, 0.9, 0.02), along, 0.012, -0.5, "#141214", vary=0.0)
            for e in (-1, 1):
                self.on(wall, (0.12, 0.9, 0.5), along + e * (width / 2 + 0.06), 0.25, -0.5, STONES[3], vary=0.06)
        if kind == "ladder":
            top = self.heights[wall]
            for e in (-1, 1):
                self.on(wall, (0.07, 0.07, top), along + e * 0.28, top / 2, -0.2, WOOD2)
            for k in range(int(top / 0.35)):
                self.on(wall, (0.6, 0.05, 0.05), along, 0.3 + k * 0.35, -0.2, WOOD)
        self.on(wall, (width + 0.3, 0.16, 0.2), along, height + 0.1, -0.1, frame, vary=0.06)
        for e in (-1, 1):
            self.on(wall, (0.16, 0.16, height), along + e * (width / 2 + 0.08), height / 2, -0.1, frame, vary=0.06)
        x, y = self.spot(wall, along, 0.0); ix, iy = self.spot(wall, along, -1.0)
        self.meta["doors"].append(dict(to=to, kind=kind, wall=wall, x=round(x, 3), z=round(-y, 3), width=width, height=height, inward=dict(x=round(ix - x, 3), z=round(-(iy - y), 3))))

    def slot(self, kind, x, y):
        """Where the game puts its content: "monster", "boss", "event", "search", "landmark"."""
        self.meta["slots"][kind] = dict(x=round(x, 3), z=round(-y, 3))

    def sky(self, picture, moon_colour="#9fb4ff", moon_strength=0.9, moon_from=(-12, -7, 16)):
        """An open room: the sky picture behind it and the one far light that falls into it (direction in Blender axes)."""
        self.meta["sky"] = picture
        self.meta["sun"] = dict(colour=moon_colour, strength=moon_strength, **{"from": dict(x=moon_from[0], y=moon_from[2], z=-moon_from[1])})

    def ambient(self, colour, strength):
        self.meta["ambient"] = dict(colour=colour, strength=strength)

    def fog(self, colour, near, far):
        """Air (or water) that swallows what is far away: nothing is seen beyond `far` metres."""
        self.meta["fog"] = dict(colour=colour, near=near, far=far)

    def water(self, x0, x1, y0, y1, level):
        """Record a rectangle of standing water, `level` metres deep; the script draws it."""
        self.meta.setdefault("water", []).append(dict(x0=round(min(x0, x1), 3), x1=round(max(x0, x1), 3), z0=round(min(-y0, -y1), 3), z1=round(max(-y0, -y1), 3), level=level))

    def person(self, model, x, y, face=(0, -1)):
        """Someone who stands here and plays the idle clip of `model`; face is the direction looked in (Blender x, y)."""
        ln = math.hypot(*face) or 1.0
        self.meta.setdefault("people", []).append(dict(model=model, x=round(x, 3), z=round(-y, 3), facing=dict(x=round(face[0] / ln, 3), z=round(-face[1] / ln, 3))))
        self.solid(x, y, 0.3, 0.3, "person", 1.8)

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
