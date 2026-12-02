#!/usr/bin/env python3
"""Checks the data file of a room (written by aivroom.py) the way the game will use it.

    tools/world_pictures/check_room.py out/rooms/*.json [--exits 'approach=courtyard' ...] [--radius 0.35] [--clear 0.6]

Per room, one line: ok, or what is wrong. Checked: every door lies on its wall; solids lie on the floor (0.4 m into a wall is allowed); the spawn, the
point 1.5 m inside each door, the rest spot and every slot are `--clear` metres from walls and solids; and a walker of
`--radius` can get from the spawn to every door, slot and rest spot. Exit status 1 when any room has a problem."""
import argparse, json, math, sys
from collections import deque

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("files", nargs="+"); p.add_argument("--radius", type=float, default=0.35); p.add_argument("--clear", type=float, default=0.6)
a = p.parse_args()
bad = False
for path in a.files:
    d = json.load(open(path)); hx, hz = d["size"]["x"] / 2, d["size"]["z"] / 2; problems = []

    def gap(x, z):          # distance to the nearest wall or solid; negative inside one
        g = min(hx - abs(x), hz - abs(z))
        for s in d["solids"]:
            dx, dz = abs(x - s["x"]) - s["halfX"], abs(z - s["z"]) - s["halfZ"]
            g = min(g, math.hypot(max(dx, 0), max(dz, 0)) if max(dx, dz) > 0 else max(dx, dz))
        return g

    for s in d["solids"]:
        if abs(s["x"]) + s["halfX"] > hx + 0.4 or abs(s["z"]) + s["halfZ"] > hz + 0.4:
            problems.append(f"solid '{s['what']}' leaves the floor")
    points = {"spawn": d["spawn"]}
    if d.get("rest"):
        points["rest"] = d["rest"]
    points.update({"slot " + k: v for k, v in d.get("slots", {}).items() if k != "shop"})
    shop = d.get("slots", {}).get("shop")          # the shopkeeper stands behind the counter: inside the stall's solid
    if shop and gap(shop["x"], shop["z"]) >= 0:
        problems.append("slot shop is not inside a solid (the stall)")
    for door in d["doors"]:
        on = abs(abs(door["x"]) - hx) < 0.01 or abs(abs(door["z"]) - hz) < 0.01
        if not on:
            problems.append(f"door to {door['to']} is not on a wall")
        points["door " + door["to"]] = dict(x=door["x"] + door["inward"]["x"] * 1.5, z=door["z"] + door["inward"]["z"] * 1.5)
    for name, pt in points.items():
        need = a.radius if name.startswith("door") or name == "rest" else a.clear
        if gap(pt["x"], pt["z"]) < need - 1e-6:
            problems.append(f"{name} has {gap(pt['x'], pt['z']):.2f} m around it, needs {need}")
    names = list(points); keys = [(points[n]["x"], points[n]["z"]) for n in names]
    for i in range(len(keys)):
        for j in range(i + 1, len(keys)):
            if not names[i].startswith("door") and not names[j].startswith("door") and math.dist(keys[i], keys[j]) < a.clear:
                problems.append(f"{names[i]} and {names[j]} are {math.dist(keys[i], keys[j]):.2f} m apart")
    step = 0.2; cell = lambda x, z: (round(x / step), round(z / step))
    start = cell(d["spawn"]["x"], d["spawn"]["z"]); seen = {start}; queue = deque([start])
    while queue:
        cx, cz = queue.popleft()
        for nx, nz in ((cx + 1, cz), (cx - 1, cz), (cx, cz + 1), (cx, cz - 1)):
            if (nx, nz) not in seen and gap(nx * step, nz * step) >= a.radius:
                seen.add((nx, nz)); queue.append((nx, nz))
    for name, pt in points.items():
        c = cell(pt["x"], pt["z"])
        if not any((c[0] + i, c[1] + j) in seen for i in (-1, 0, 1) for j in (-1, 0, 1)):
            problems.append(f"{name} cannot be walked to from the spawn")
    free = len(seen) * step * step
    print(f"{d['name']}: {'ok' if not problems else 'PROBLEMS'}  {d['size']['x']:g} x {d['size']['z']:g} m, {d['triangles']} triangles, {len(d['solids'])} solids, "
          f"{len(d['doors'])} doors, {len(d['lights'])} lights, {'open, sky ' + d['sky'] if d.get('open') else 'roofed'}, {free:.0f} m2 to walk on")
    for q in problems:
        print("   -", q)
    bad |= bool(problems)
sys.exit(1 if bad else 0)
