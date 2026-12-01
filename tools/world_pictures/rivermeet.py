"""Rivermeet Town out of doors, one scene per campaign area: "a small trading post at the confluence of two rivers".
Run: blender -b --factory-startup --python tools/world_pictures/rivermeet.py -- OUT.glb AREA     (also writes OUT.json, see aivroom.py)
AREA: town_square, market, docks, bridge (the ids of json/campaign.json). All four are open to the evening sky.
Each scene has a middle to walk towards, house fronts as its edges, streets as its exits and people at work (`people`
in the data file: the models of tools/world_pictures/townsfolk.py)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivprops import *

args = sys.argv[sys.argv.index("--") + 1:]
out, area = args[0], args[1]
window = glow_material("window", "#ffc46a", 1.5); river = glow_material("river", "#2a6a78", 0.5); foam = glow_material("foam", "#bfe6ea", 0.7)
rune = glow_material("rune", "#8fe8ff", 2.0); forge = glow_material("forge", "#ff6a1e", 2.0)
COBBLE = ["#a39a8e", "#958d80", "#b0a698", "#9d9385", "#8c8377"]; PLASTERS = ["#e0d2b0", "#d8c8a0", "#e6dcc0", "#d2c09a", "#dccab0"]
ROOFS = ["#2f6f7a", "#2a6470", "#357a84", "#2c5f6e"]; TIMBER = "#4a3426"; LEAVES = ["#4f7a3a", "#5d8a42", "#6a9a4a", "#8a9a3a", "#446b33"]
CLOTHS = [("#b03a30", "#e8dcc0"), ("#2f5f8a", "#e8dcc0"), ("#3f7a4a", "#e8d070"), ("#c8902a", "#e8dcc0"), ("#6a3a7a", "#e8dcc0")]
R = None


def U(a, b):
    return R.rnd.uniform(a, b)


class At:
    """A place and a heading: boxes are given in its own axes (x to its right, -y its front)."""
    def __init__(self, x, y, yaw=0.0):
        self.x, self.y, self.yaw = x, y, yaw; t = math.radians(yaw); self.c, self.s = math.cos(t), math.sin(t)

    def p(self, lx, ly):
        return self.x + self.c * lx - self.s * ly, self.y + self.s * lx + self.c * ly

    def box(self, name, size, col, loc, rot=(0, 0, 0), **kw):
        x, y = self.p(loc[0], loc[1])
        return put(box(name, size, col, loc=(x, y, loc[2]), rot=(rot[0], rot[1], rot[2] + self.yaw), **kw))

    def prism(self, name, r1, r2, h, col, loc, rot=(0, 0, 0), **kw):
        x, y = self.p(loc[0], loc[1])
        return put(prism(name, r1, r2, h, col, loc=(x, y, loc[2]), rot=(rot[0], rot[1], rot[2] + self.yaw), **kw))

    def half(self, w, d):
        """Half extents on the map of a w x d footprint (headings in steps of 90 degrees)."""
        return (w / 2, d / 2) if round(self.yaw / 90) % 2 == 0 else (d / 2, w / 2)


def house(x, y, yaw, w=6.0, d=5.0, floors=2, gable=False, plaster=None, roof=None, door=0.0, sign=None, lit=0.6, jetty=0.25, chimney=True, detail=True, seed=0):
    """A timber-framed house whose front (its -y) looks along `yaw`; x, y is the middle of its footprint.
    gable: the roof ridge runs front to back. sign: the colour of a hanging sign. detail=False: body and roof only (far rows)."""
    rnd = random.Random(seed * 7 + int(x * 3 + y * 5)); a = At(x, y, yaw); plaster = plaster or rnd.choice(PLASTERS); roof = roof or rnd.choice(ROOFS)
    h1, hu = 2.8, 2.5
    a.box("house_base", (w, d, h1), rnd.choice(STONES) if detail else plaster, (0, 0, h1 / 2), vary=0.05, seed=seed)
    top, ww, dd = h1, w, d
    for f in range(1, floors):
        ww, dd = w + 2 * jetty * f, d + 2 * jetty * f
        a.box("house_floor", (ww, dd, hu), plaster, (0, 0, top + hu / 2), vary=0.04, seed=seed + f); a.box("jetty_beam", (ww + 0.1, dd + 0.1, 0.2), TIMBER, (0, 0, top + 0.1), vary=0.06)
        if detail:
            fy = -dd / 2 - 0.04; n = max(2, int(ww / 1.5)); xs = [-ww / 2 + 0.1 + k * (ww - 0.2) / n for k in range(n + 1)]
            for k, lx in enumerate(xs):
                a.box("post", (0.16, 0.1, hu), TIMBER, (lx, fy, top + hu / 2), vary=0.06, seed=k)
                for side in (-1, 1):                                     # the same frame on the side walls, thinner
                    if k in (0, n // 2, n):
                        a.box("side_post", (0.1, 0.16, hu), TIMBER, (side * (ww / 2 + 0.04), -dd / 2 + 0.1 + k * (dd - 0.2) / n, top + hu / 2))
            a.box("rail", (ww, 0.1, 0.14), TIMBER, (0, fy, top + hu - 0.07)); a.box("rail", (ww, 0.1, 0.12), TIMBER, (0, fy, top + 0.95))
            for k in range(n):
                mid = (xs[k] + xs[k + 1]) / 2; bay = xs[k + 1] - xs[k]
                if k in (0, n - 1) and n > 2:
                    a.box("brace", (0.12, 0.09, math.hypot(bay, hu - 1.0) * 0.95), TIMBER, (mid, fy, top + 0.95 + (hu - 1.0) / 2), rot=(0, (38 if k == 0 else -38), 0))
                else:
                    on = rnd.random() < lit
                    a.box("pane", (0.7, 0.06, 0.95), "#000000" if on else "#1c2430", (mid, fy, top + 1.55), material=window if on else None, vary=0)
                    a.box("mullion", (0.05, 0.08, 0.95), TIMBER, (mid, fy - 0.01, top + 1.55)); a.box("sill", (0.9, 0.16, 0.07), TIMBER, (mid, fy - 0.04, top + 1.04))
                    sc = rnd.choice(["#3f6a5a", "#7a3a34", "#3a4a6a", "#6a5a3a"])
                    for e in (-1, 1):
                        a.box("shutter", (0.3, 0.05, 0.95), sc, (mid + e * 0.52, fy - 0.01, top + 1.55), vary=0.08)
        top += hu
    if detail:                                                           # the ground floor: door, windows, a flower box
        fy = -d / 2 - 0.04
        a.box("door", (1.0, 0.1, 2.05), "#5a3d2a", (door, fy, 1.03), vary=0.08); a.box("lintel", (1.3, 0.14, 0.16), TIMBER, (door, fy, 2.14)); a.box("step", (1.3, 0.5, 0.14), COBBLE[2], (door, fy - 0.2, 0.07))
        for e in (-1, 1):
            a.box("door_post", (0.14, 0.14, 2.1), TIMBER, (door + e * 0.57, fy, 1.05))
        for lx in [v for v in (-w / 2 + 1.1, w / 2 - 1.1, 0.0) if abs(v - door) > 1.4 and w > 4.5]:
            on = rnd.random() < lit
            a.box("pane", (0.9, 0.06, 1.0), "#000000" if on else "#1c2430", (lx, fy, 1.65), material=window if on else None, vary=0)
            a.box("frame", (1.06, 0.07, 0.08), TIMBER, (lx, fy - 0.01, 2.18)); a.box("mullion", (0.05, 0.08, 1.0), TIMBER, (lx, fy - 0.01, 1.65)); a.box("mullion", (0.9, 0.08, 0.05), TIMBER, (lx, fy - 0.01, 1.65))
            a.box("flower_box", (1.0, 0.22, 0.16), WOOD2, (lx, fy - 0.1, 1.06))
            for k in range(5):
                a.box("flower", (0.12, 0.12, 0.12), rnd.choice(["#d84a5a", "#e8c040", "#e87a3a", "#c85ac0", "#5d8a42", "#5d8a42"]), (lx - 0.4 + k * 0.2, fy - 0.12, 1.2), rot=(30, 30, 0), vary=0.1)
        if sign:
            a.box("sign_arm", (0.07, 0.9, 0.07), IRON, (door + 1.1, fy - 0.45, 3.25)); a.box("sign_board", (0.07, 0.66, 0.5), sign, (door + 1.1, fy - 0.55, 2.92), vary=0.06)
            a.box("sign_mark", (0.09, 0.3, 0.22), "#e8dcc0", (door + 1.1, fy - 0.55, 2.92))
    ra = At(x, y, yaw + (90 if gable else 0)); L, span = (dd, ww) if gable else (ww, dd)
    s = span / 2 + 0.35; pitch = 48.0; rise = s * math.tan(math.radians(pitch)); slab = s / math.cos(math.radians(pitch)) + 0.1
    for sg in (-1, 1):
        ra.box("roof", (L + 0.7, slab, 0.16), roof, (0, sg * s / 2, top + rise / 2 + 0.04), rot=(-sg * pitch, 0, 0), vary=0.07, seed=seed + sg)
        if detail:
            for k in (1, 2, 3):                                          # courses of tiles
                ra.box("tiles", (L + 0.74, 0.08, 0.05), ROOFS[(seed + k) % 4], (0, sg * s * (1 - k / 4), top + rise * k / 4 + 0.16), rot=(-sg * pitch, 0, 0), vary=0.05)
    ra.box("ridge", (L + 0.8, 0.26, 0.2), TIMBER, (0, 0, top + rise + 0.04))
    for e in (-1, 1):                                                    # the gable walls, in steps under the roof
        for k in range(8):
            ra.box("gable", (0.2, span * (1 - (k + 1) / 8) + 0.1, rise * 0.92 / 8 + 0.01), plaster, (e * (L / 2 - 0.1), 0, top + (k + 0.5) * rise * 0.92 / 8), vary=0.04)
        if detail:
            ra.box("king_post", (0.1, 0.16, rise * 0.8), TIMBER, (e * (L / 2 + 0.02), 0, top + rise * 0.4)); ra.box("tie", (0.1, span * 0.55, 0.12), TIMBER, (e * (L / 2 + 0.02), 0, top + rise * 0.42))
    if chimney:
        a.box("chimney", (0.7, 0.7, rise + 1.3), STONES[seed % 5], (ww * 0.24, dd * 0.12, top + (rise + 1.3) / 2), vary=0.08); a.box("chimney_cap", (0.86, 0.86, 0.14), STONES[4], (ww * 0.24, dd * 0.12, top + rise + 1.3))
    return a


def row(x, y, yaw, widths, depth=5.0, seed=0, detail=True, **kw):
    """Houses side by side; x, y is the middle of the row's front line, the fronts look along `yaw`."""
    a = At(x, y, yaw); total = sum(widths) + 0.3 * (len(widths) - 1); lx = -total / 2
    for k, w in enumerate(widths):
        rnd = random.Random(seed + k); dd = depth + rnd.uniform(-0.5, 0.8)
        hx, hy = a.p(lx + w / 2, dd / 2 + rnd.uniform(0.0, 0.5))
        house(hx, hy, yaw, w, dd, floors=rnd.choice((2, 2, 3)), gable=rnd.random() < 0.4, seed=seed + k, detail=detail, **kw)
        lx += w + 0.3


def far_rows(spots, seed=0):
    """Plain houses further off, so the town goes on behind the first row."""
    for k, (x, y, yaw) in enumerate(spots):
        rnd = random.Random(seed + k)
        house(x, y, yaw, rnd.uniform(5, 8), rnd.uniform(4.5, 6), floors=rnd.choice((2, 3, 3)), gable=rnd.random() < 0.5, detail=False, chimney=k % 2 == 0, seed=seed + k)


def bell_tower(x, y, h=19.0):
    """The tower of Rivermeet: the one thing seen from every scene."""
    put(box("tower", (4.6, 4.6, h), STONES[1], loc=(x, y, h / 2), vary=0.06), box("tower_foot", (5.2, 5.2, 1.2), STONES[4], loc=(x, y, 0.6), vary=0.06), box("tower_belt", (5.0, 5.0, 0.4), STONES[2], loc=(x, y, h - 4.2)),
        box("tower_top", (5.2, 5.2, 0.5), STONES[4], loc=(x, y, h)), prism("tower_roof", 3.9, 0.3, 5.0, ROOFS[0], n=4, tip=2.0, loc=(x, y, h + 0.25), rot=(0, 0, 45), vary=0.08), prism("tower_vane", 0.05, 0.03, 1.4, "#c8a84a", n=4, loc=(x, y, h + 7.0)))
    for k in range(4):
        a = At(x, y, k * 90)
        a.box("belfry", (1.5, 0.12, 2.4), "#141214", (0, -2.3, h - 2.2), vary=0); a.box("belfry_sill", (2.0, 0.3, 0.2), STONES[4], (0, -2.35, h - 3.5))
        a.prism("clock", 1.15, 1.15, 0.1, "#e8dcc0", (0, -2.36, h - 6.2), rot=(90, 0, 0), n=12); a.box("clock_hand", (0.08, 0.06, 0.9), "#2a2019", (0.05, -2.48, h - 5.85), rot=(0, 18, 0)); a.box("clock_hand", (0.08, 0.06, 0.6), "#2a2019", (-0.2, -2.48, h - 6.3), rot=(0, -70, 0))
        a.box("tower_slit", (0.3, 0.1, 1.4), "#000000", (0, -2.32, h * 0.38), material=window)
    put(prism("bell", 0.25, 0.6, 0.8, "#b08a3a", n=8, loc=(x, y, h - 2.8)))


def stall(x, y, yaw, w=3.0, d=1.7, cloth=None, goods="fruit", solid=True):
    """A market stall whose counter looks along `yaw` (its -y)."""
    rnd = R.rnd; a = At(x, y, yaw); c1, c2 = cloth or rnd.choice(CLOTHS)
    for sx in (-1, 1):
        a.box("stall_post", (0.1, 0.1, 2.1), TIMBER, (sx * (w / 2 - 0.05), -d / 2 + 0.05, 1.05)); a.box("stall_post", (0.1, 0.1, 2.6), TIMBER, (sx * (w / 2 - 0.05), d / 2 - 0.05, 1.3))
    a.box("counter", (w, 0.85, 0.08), WOOD, (0, -d / 2 + 0.45, 0.92), vary=0.08); a.box("counter_front", (w, 0.06, 0.86), WOOD2, (0, -d / 2 + 0.06, 0.45), vary=0.08); a.box("counter_cloth", (w * 0.9, 0.07, 0.4), c1, (0, -d / 2 + 0.03, 0.7), vary=0.06)
    n = 6
    for k in range(n):                                                   # the striped awning, lower at the front
        a.box("awning", (w / n + 0.02, d + 0.9, 0.04), c1 if k % 2 else c2, (-w / 2 + (k + 0.5) * w / n, -0.3, 2.4), rot=(13, 0, 0), vary=0.05)
        a.box("valance", (w / n + 0.02, 0.03, 0.26), c2 if k % 2 else c1, (-w / 2 + (k + 0.5) * w / n, -d / 2 - 0.72, 2.07), taper=0.5 if k % 2 else 1.0)
    for k in range(4):                                                   # what is sold
        lx = -w / 2 + 0.45 + k * (w - 0.9) / 3
        if goods == "fruit":
            a.box("tray", (0.6, 0.55, 0.12), WOOD2, (lx, -d / 2 + 0.45, 1.0), rot=(8, 0, 0)); col = rnd.choice(["#c83a30", "#e8a030", "#6a9a3a", "#d8c040", "#7a3a6a"])
            for j in range(7):
                px, py = a.p(lx + rnd.uniform(-0.2, 0.2), -d / 2 + 0.45 + rnd.uniform(-0.18, 0.18)); put(rock("fruit", (0.13, 0.13, 0.12), col, seed=j, cuts=4, loc=(px, py, 1.1)))
        elif goods == "fish":
            a.box("slab", (0.6, 0.6, 0.06), "#b8c4c8", (lx, -d / 2 + 0.45, 0.99))
            for j in range(4):
                a.prism("fish", 0.06, 0.015, 0.34, "#9ab0b8", (lx - 0.2, -d / 2 + 0.3 + j * 0.12, 1.05), rot=(0, 90, rnd.uniform(-15, 15)), n=4)
        elif goods == "cloth":
            for j in range(3):
                a.prism("bolt", 0.09, 0.09, 0.6, rnd.choice(["#7a3a34", "#2f5f8a", "#c8902a", "#3f7a4a", "#6a3a7a", "#e0d8c0"]), (lx - 0.3, -d / 2 + 0.3 + j * 0.17, 1.05 + (0.15 if j == 1 else 0)), rot=(0, 90, 0), n=7)
        elif goods == "pots":
            a.prism("pot", 0.09, 0.15, 0.2, rnd.choice(["#9a6a4a", "#b08050", "#6a7a8a"]), (lx, -d / 2 + 0.45, 0.96), n=8); a.prism("pot_neck", 0.15, 0.08, 0.12, "#9a6a4a", (lx, -d / 2 + 0.45, 1.16), n=8)
        else:                                                            # bread
            for j in range(4):
                px, py = a.p(lx + rnd.uniform(-0.2, 0.2), -d / 2 + 0.45 + rnd.uniform(-0.18, 0.18)); put(rock("loaf", (0.3, 0.18, 0.13), "#c8a060", seed=j, cuts=5, loc=(px, py, 1.03), rot=(0, 0, rnd.uniform(0, 180))))
    a.box("stall_crate", (0.6, 0.6, 0.5), WOOD2, (w / 2 - 0.4, d / 2 - 0.4, 0.25), vary=0.08); a.prism("stall_sack", 0.25, 0.18, 0.5, "#a89a78", (-w / 2 + 0.4, d / 2 - 0.4, 0), n=7, vary=0.08)
    if solid:
        hx, hy = a.half(w, d); R.solid(x, y, hx, hy, "market stall", 2.5)
    return a


def lamp(x, y, h=3.2, lit=True, strength=22, yaw=0.0, solid=True):
    a = At(x, y, yaw)
    a.prism("lamp_post", 0.09, 0.06, h, TIMBER, (0, 0, 0), n=6); a.prism("lamp_foot", 0.2, 0.12, 0.3, STONES[4], (0, 0, 0), n=6); a.box("lamp_arm", (0.6, 0.06, 0.06), IRON, (0.3, 0, h - 0.1))
    a.box("lantern", (0.2, 0.2, 0.3), "#000000" if lit else "#1c2430", (0.55, 0, h - 0.36), material=window if lit else None, vary=0); a.box("lantern_cap", (0.28, 0.28, 0.06), IRON, (0.55, 0, h - 0.18))
    if lit:
        lx, ly = a.p(0.55, 0); R.light(lx, ly, h - 0.4, "#ffb060", strength, "street lantern", reach=13)
    if solid:
        R.solid(x, y, 0.15, 0.15, "lantern post", h)


def bunting(p0, p1, n=12, sag=0.6):
    """A line of small flags between two points (x, y, z)."""
    cols = ["#b03a30", "#e8c040", "#2f5f8a", "#3f7a4a", "#e8dcc0"]; last = p0; yaw = math.degrees(math.atan2(p1[1] - p0[1], p1[0] - p0[0]))
    for k in range(1, n + 1):
        t = k / n; q = (p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t - sag * 4 * t * (1 - t))
        put(limb("bunting_line", last, q, 0.012, 0.012, "#3a2a1e", n=3))
        if k < n:
            put(box("flag", (0.26, 0.02, 0.34), cols[k % 5], loc=(q[0], q[1], q[2] - 0.18), rot=(0, 180, yaw), taper=0.05, vary=0.06))
        last = q


def tree(x, y, h=6.0, seed=0, solid=True, crowns=6):
    rnd = random.Random(seed); top = (x + rnd.uniform(-0.3, 0.3), y + rnd.uniform(-0.3, 0.3), h * 0.5)
    put(limb("tree_trunk", (x, y, 0), top, 0.26, 0.15, "#5a4636", n=6, vary=0.1, seed=seed))
    for k in range(crowns):
        a = rnd.uniform(0, math.tau); r = rnd.uniform(0.3, 1.2) * h / 6
        put(rock("tree_crown", (h * 0.42, h * 0.42, h * 0.34), rnd.choice(LEAVES), seed=seed * 9 + k, cuts=9 if crowns > 3 else 6, loc=(top[0] + math.cos(a) * r, top[1] + math.sin(a) * r, h * 0.62 + rnd.uniform(-0.4, 0.9)), vary=0.12))
    if solid:
        R.solid(x, y, 0.35, 0.35, "tree", h)


def boat(x, y, z, yaw, length=5.0, w=1.7, col=None, mast=False, cargo=False):
    """A river boat afloat; z is the water line. Its bow points along `yaw` + 90 (its own +y)."""
    rnd = R.rnd; a = At(x, y, yaw); col = col or rnd.choice([WOOD, WOOD2, "#6a5a48", "#7a4a3a"])
    a.box("boat_floor", (w * 0.8, length * 0.8, 0.1), WOOD2, (0, -length * 0.08, z + 0.05), vary=0.08)
    for e in (-1, 1):
        a.box("boat_side", (0.08, length * 0.72, 0.6), col, (e * w / 2, -length * 0.12, z + 0.32), rot=(0, e * 14, 0), vary=0.08); a.box("boat_bow", (0.08, length * 0.36, 0.6), col, (e * w * 0.27, length * 0.38, z + 0.34), rot=(0, e * 14, e * 28), vary=0.08)
        a.box("boat_rim", (0.12, length * 0.72, 0.06), TIMBER, (e * (w / 2 + 0.07), -length * 0.12, z + 0.62))
    a.box("boat_stern", (w, 0.08, 0.6), col, (0, -length * 0.48, z + 0.32), vary=0.08); a.box("thwart", (w, 0.3, 0.05), WOOD, (0, -length * 0.2, z + 0.42)); a.box("thwart", (w * 0.8, 0.3, 0.05), WOOD, (0, length * 0.15, z + 0.42))
    a.prism("stem", 0.07, 0.05, 0.9, TIMBER, (0, length * 0.54, z + 0.1), n=4)
    if mast:
        a.prism("mast", 0.08, 0.05, length * 0.9, WOOD, (0, length * 0.05, z + 0.1), n=6); a.prism("yard", 0.05, 0.05, w * 1.6, WOOD, (-w * 0.8, length * 0.05, z + length * 0.75), rot=(0, 90, 0), n=5)
        a.prism("furled_sail", 0.14, 0.14, w * 1.4, "#d8d0b8", (-w * 0.7, length * 0.05, z + length * 0.75 - 0.16), rot=(0, 90, 0), n=6, vary=0.06)
    if cargo:
        a.box("cargo", (0.7, 0.7, 0.6), WOOD2, (0.1, -length * 0.3, z + 0.4), rot=(0, 0, 12), vary=0.08); a.prism("cargo_barrel", 0.3, 0.3, 0.7, WOOD2, (-0.2, length * 0.02, z + 0.1), n=9, vary=0.1); a.prism("cargo_sack", 0.25, 0.18, 0.4, "#a89a78", (0.35, 0.3, z + 0.1), n=7)
    else:
        a.box("oar", (0.06, length * 0.6, 0.04), WOOD, (0.3, 0, z + 0.48), rot=(0, 0, 8)); a.box("net_heap", (0.7, 0.9, 0.2), "#6a7a6a", (-0.1, -length * 0.3, z + 0.2), vary=0.12)


def pier(x0, x1, y0, y1, water=-1.0):
    """A wooden pier over the rectangle: planks across, piles down into the water."""
    n = max(1, int((y1 - y0) / 0.36)); w = x1 - x0
    for k in range(n):
        put(box("pier_plank", (w + U(-0.06, 0.1), (y1 - y0) / n - 0.03, 0.08), R.rnd.choice([WOOD, WOOD2, "#94734f", "#7d5f40", "#6b5240"]), loc=((x0 + x1) / 2, y0 + (k + 0.5) * (y1 - y0) / n, -0.04), rot=(0, 0, U(-0.6, 0.6)), vary=0.07, seed=k))
    for e, x in ((-1, x0), (1, x1)):
        put(box("pier_beam", (0.16, y1 - y0, 0.2), TIMBER, loc=(x + e * 0.04, (y0 + y1) / 2, -0.18)))
        k = 0; y = y0 + 0.2
        while y < y1:
            top = 0.75 if k % 2 == 0 else 0.1
            put(prism("pile", 0.16, 0.14, top - water + 1.2, "#4f4034", n=7, loc=(x + e * 0.2, y, water - 1.2), vary=0.1, seed=k))
            if k % 2 == 0:
                put(prism("pile_cap", 0.17, 0.1, 0.1, "#3a2f28", n=7, loc=(x + e * 0.2, y, top)))
            y += 2.4; k += 1


def cobbles(x0, x1, y0, y1, size=0.95, earth="#5f574c"):
    put(box("ground", (x1 - x0 + 0.6, y1 - y0 + 0.6, 0.3), earth, loc=((x0 + x1) / 2, (y0 + y1) / 2, -0.2), vary=0.05))
    R.flags(x0, x1, y0, y1, stone=COBBLE, missing=0.015, size=size)


def street(wall, along, to, width=3.4, length=14.0, posts=True):
    """A street that leaves the scene through `wall`: cobbles running on, and a timber gateway to hang the name on."""
    R.door(wall, along, to, width=width, height=3.3, kind="road")
    x0, y0 = R.spot(wall, along, 0.0); x1, y1 = R.spot(wall, along, length); hx = abs(x1 - x0) / 2 + (width / 2 if wall in ("north", "south") else 0); hy = abs(y1 - y0) / 2 + (width / 2 if wall in ("east", "west") else 0)
    put(box("street", (hx * 2, hy * 2, 0.08), COBBLE[3], loc=((x0 + x1) / 2, (y0 + y1) / 2, -0.045), vary=0.05))
    for k in range(int(length / 1.2)):
        x, y = R.spot(wall, along + U(-width / 2 + 0.4, width / 2 - 0.4), 0.6 + k * 1.2)
        put(box("street_stone", (U(0.6, 1.0), U(0.6, 1.0), 0.03), R.rnd.choice(COBBLE), loc=(x, y, 0.0), rot=(0, 0, U(0, 90)), vary=0.05))
    if posts:
        for e in (-1, 1):
            x, y = R.spot(wall, along + e * (width / 2 + 0.15), 0.1)
            put(box("gate_post", (0.26, 0.26, 3.5), TIMBER, loc=(x, y, 1.75), vary=0.06), box("gate_foot", (0.42, 0.42, 0.5), STONES[4], loc=(x, y, 0.25)))
        R.on(wall, (width + 0.9, 0.24, 0.24), along, 3.5, 0.1, TIMBER, vary=0.06)
        x, y = R.spot(wall, along, 0.1); put(box("gate_lantern", (0.2, 0.2, 0.28), "#000000", loc=(x, y, 3.2), material=window))


def water_plane(level, size=400.0, x=0.0, y=0.0, ripples=40, around=40.0):
    put(box("river", (size, size, 0.02), "#000000", loc=(x, y, level), material=river, vary=0))
    for k in range(ripples):
        put(box("ripple", (U(0.8, 2.6), 0.07, 0.01), "#000000", loc=(x + U(-around, around), y + U(-around, around), level + 0.015), rot=(0, 0, U(-10, 10)), material=foam))


def bank(x, y, w, d, yaw=0.0, level=-1.0, trees=4, seed=0, reeds=10):
    """A stretch of the far bank: earth, grass, reeds at the water, a few trees."""
    rnd = random.Random(seed); a = At(x, y, yaw)
    a.box("bank", (w, d, 3.0), "#5a5040", (0, 0, level - 0.9), vary=0.06); a.box("bank_grass", (w, d - 0.6, 0.2), "#5d7a42", (0, 0.3, level + 0.62), vary=0.08)
    for k in range(reeds):
        px, py = a.p(rnd.uniform(-w / 2, w / 2), -d / 2 - rnd.uniform(0.0, 0.5))
        for j in range(2):
            put(prism("reed", 0.04, 0.006, rnd.uniform(0.8, 1.6), rnd.choice(["#6a8a4a", "#7a9a52", "#8a8a4a"]), n=3, loc=(px + rnd.uniform(-0.3, 0.3), py + rnd.uniform(-0.3, 0.3), level), rot=(rnd.uniform(2, 10), 0, rnd.uniform(0, 360)), vary=0.1))
    for k in range(trees):
        px, py = a.p(rnd.uniform(-w / 2 + 2, w / 2 - 2), rnd.uniform(-d / 2 + 2, d / 2 - 1)); tree(px, py, rnd.uniform(6, 10), seed=seed * 13 + k, solid=False, crowns=3)
        for o in R.P[-4:]:                                               # the trunk and three crowns tree() just added: down onto the bank
            o.location.z += level + 0.7


def quay_edge(x0, x1, y, level=-1.0, facing=-1):
    """The stone face of the quay along a line of constant y, and bollards on top."""
    put(box("quay_face", (x1 - x0, 0.7, 2.6), STONES[3], loc=((x0 + x1) / 2, y + facing * -0.3, -1.3), vary=0.06), box("quay_kerb", (x1 - x0, 0.5, 0.16), STONES[0], loc=((x0 + x1) / 2, y + facing * -0.22, 0.02), vary=0.06))
    for k in range(int((x1 - x0) / 1.1)):
        put(box("quay_block", (U(0.6, 1.0), 0.1, 0.36), R.rnd.choice(STONES), loc=(x0 + 0.5 + k * 1.1, y + facing * 0.06, -U(0.3, 1.6)), vary=0.06, seed=k))


def bollard(x, y):
    put(prism("bollard", 0.14, 0.12, 0.55, "#3a2f28", n=7, loc=(x, y, 0)), prism("bollard_cap", 0.18, 0.14, 0.1, "#3a2f28", n=7, loc=(x, y, 0.5)), prism("rope_coil", 0.34, 0.3, 0.1, "#b8a070", n=9, loc=(x + 0.5, y + 0.2, 0), vary=0.08))


def net_rack(x, y, yaw=0.0, w=3.0):
    """Fishing nets hung to dry and be mended."""
    a = At(x, y, yaw)
    for e in (-1, 1):
        a.box("rack_post", (0.1, 0.1, 2.1), TIMBER, (e * w / 2, 0, 1.05)); a.box("rack_foot", (0.1, 0.9, 0.08), TIMBER, (e * w / 2, 0, 0.04))
    a.box("rack_bar", (w + 0.3, 0.08, 0.08), TIMBER, (0, 0, 2.08))
    for k in range(int(w / 0.25)):
        a.box("net_strand", (0.02, 0.02, 1.6), "#8a9a8a", (-w / 2 + 0.15 + k * 0.25, 0, 1.25), rot=(0, 0, 0), vary=0.1)
    for k in range(6):
        a.box("net_strand", (w - 0.2, 0.02, 0.02), "#8a9a8a", (0, 0, 0.55 + k * 0.27), vary=0.1)
    for k in range(4):
        a.prism("net_float", 0.06, 0.06, 0.08, "#c8603a", (-w / 2 + 0.5 + k * (w - 1) / 3, 0.0, 0.5), n=6)
    hx, hy = a.half(w + 0.3, 0.5); R.solid(x, y, hx, hy, "drying nets", 2.1)


def fountain(x, y):
    put(prism("fountain_step", 2.7, 2.6, 0.18, COBBLE[2], n=12, loc=(x, y, 0), vary=0.06), prism("fountain_wall", 2.2, 2.2, 0.75, STONES[0], n=12, loc=(x, y, 0.18), vary=0.08), prism("fountain_rim", 2.32, 2.32, 0.1, STONES[2], n=12, loc=(x, y, 0.9)),
        prism("fountain_water", 1.95, 1.95, 0.02, "#000000", n=12, loc=(x, y, 0.82), material=river), prism("fountain_stem", 0.4, 0.3, 1.6, STONES[2], n=8, loc=(x, y, 0.2), vary=0.08), prism("fountain_bowl", 0.35, 1.0, 0.3, STONES[0], n=10, loc=(x, y, 1.8)),
        prism("bowl_water", 0.9, 0.9, 0.02, "#000000", n=10, loc=(x, y, 2.08), material=river), prism("fountain_top", 0.2, 0.14, 0.7, STONES[2], n=8, loc=(x, y, 2.1)))
    # on top: two fish, tail to tail, for the two rivers
    for e in (-1, 1):
        put(limb("stone_fish", (x, y, 2.8), (x + e * 0.5, y, 3.35), 0.16, 0.05, STONES[0], n=5))
    for k in range(4):
        a = k / 4 * math.tau + 0.4; put(limb("spout", (x + math.cos(a) * 0.95, y + math.sin(a) * 0.95, 2.05), (x + math.cos(a) * 1.25, y + math.sin(a) * 1.25, 0.85), 0.04, 0.03, "#000000", n=4, material=river))
    R.solid(x, y, 2.5, 2.5, "fountain", 3.4)


def cart(x, y, yaw=0.0, load="hay"):
    a = At(x, y, yaw)
    a.box("cart_bed", (1.5, 2.6, 0.12), WOOD2, (0, 0, 0.75), vary=0.08)
    for e in (-1, 1):
        a.box("cart_side", (0.08, 2.6, 0.5), WOOD, (e * 0.72, 0, 1.05), vary=0.08); a.prism("cart_wheel", 0.6, 0.6, 0.1, TIMBER, (e * 0.86, -0.3, 0.6), rot=(0, 90, 0), n=10); a.box("cart_shaft", (0.08, 2.0, 0.08), TIMBER, (e * 0.45, -2.2, 0.55), rot=(-10, 0, 0))
    if load == "hay":
        px, py = a.p(0, 0); put(rock("hay", (1.5, 2.5, 1.1), STRAW, seed=int(x * 7), cuts=9, loc=(px, py, 1.3), rot=(0, 0, yaw), vary=0.12))
    else:
        a.prism("cart_barrel", 0.34, 0.34, 0.9, WOOD2, (0.2, 0.6, 0.81), n=9, vary=0.1); a.box("cart_crate", (0.7, 0.7, 0.6), WOOD, (-0.2, -0.5, 1.11), rot=(0, 0, 14), vary=0.08); a.prism("cart_sack", 0.28, 0.2, 0.5, "#a89a78", (-0.3, 0.5, 0.81), n=7)
    hx, hy = a.half(1.9, 2.8); R.solid(x, y, hx, hy, "cart", 1.6)


def sacks(x, y, n=4):
    for k in range(n):
        put(rock("sack", (0.6, 0.5, 0.5), "#a89a78", seed=int(x * 3 + k), cuts=7, loc=(x + (k % 2) * 0.5 + U(-0.1, 0.1), y + (k // 2) * 0.5, 0.2 + (0.4 if k == n - 1 and n > 2 else 0)), vary=0.08))
    R.solid(x + 0.25, y + 0.25, 0.65, 0.65, "sacks", 0.8)


def puddles(n, x0, x1, y0, y1):
    for k in range(n):
        put(box("puddle", (U(0.8, 2.0), U(0.6, 1.4), 0.008), "#3a4a58", loc=(U(x0, x1), U(y0, y1), 0.006 + k * 0.0003), rot=(0, 0, U(0, 180)), vary=0.02))
        if k % 2 == 0:
            put(box("plank", (U(1.2, 2.0), 0.22, 0.04), WOOD2, loc=(U(x0, x1), U(y0, y1), 0.03), rot=(0, 0, U(0, 180)), vary=0.1))


def evening(x_from=12, y_from=6):
    R.sky("rivermeet", moon_colour="#ffd2a0", moon_strength=1.15, moon_from=(x_from, y_from, 5)); R.ambient("#c8bcc8", 1.05)


def wet(x0, x1, y0, y1):
    R.solid((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, "water", 0.2)


def notice_board(x, y, yaw=0.0):
    a = At(x, y, yaw)
    for e in (-1, 1):
        a.box("board_post", (0.12, 0.12, 2.3), TIMBER, (e * 0.8, 0, 1.15))
    a.box("board", (1.7, 0.08, 1.1), WOOD2, (0, 0, 1.55), vary=0.08); a.box("board_roof", (2.0, 0.5, 0.08), ROOFS[0], (0, 0, 2.3), rot=(12, 0, 0))
    for k in range(5):
        a.box("notice", (U(0.25, 0.4), 0.02, U(0.3, 0.45)), R.rnd.choice(["#e8dcc0", "#d8cfae", "#e0d0a0"]), (-0.6 + k * 0.3, -0.05, 1.5 + U(-0.2, 0.2)), rot=(0, U(-8, 8), 0))
    hx, hy = a.half(1.9, 0.4); R.solid(x, y, hx, hy, "notice board", 2.3)


# -------------------------------------------------------------------------------------------------------------------
if area == "town_square":             # "The heart of Rivermeet, where merchants hawk their wares and townsfolk gather."
    W, D = 26.0, 24.0
    R = use(Room("rivermeet_town_square", W, D, 1.0, seed=61, style="stone", roof=False, floor="none", skip=YAW.keys(), frame=TIMBER))
    rnd = R.rnd; evening(); cobbles(-W / 2, W / 2, -D / 2, D / 2)
    for k, (r, col) in enumerate(((5.4, COBBLE[2]), (5.0, COBBLE[4]), (3.6, COBBLE[2]), (3.3, COBBLE[0]))):       # rings of paving around the fountain
        put(prism("paving_ring", r, r, 0.004, col, n=24, loc=(0, -1, 0.002 + k * 0.003), vary=0.04))
    fountain(0, -1)
    # north: The Flowing Tankard, a house beside it, and the bell tower in the corner
    house(-1.5, D / 2 + 3.9, 0, w=11.0, d=7.5, floors=3, sign="#c8902a", lit=1.0, door=-0.5, seed=1, plaster="#e6dcc0")
    R.door("north", -2.0, to="tavern", width=1.3, height=2.2)
    house(9.3, D / 2 + 3.0, 0, w=6.5, d=5.5, floors=2, gable=True, sign="#3f7a4a", seed=2); bell_tower(-11.5, D / 2 + 3.2)
    for (x, y) in ((1.6, D / 2 - 0.9), (3.4, D / 2 - 0.9)):
        bench(x, y, 1.5); R.solid(x, y, 0.8, 0.25, "bench", 0.5)
    barrel(-4.6, D / 2 - 0.7); barrel(-5.5, D / 2 - 0.8); put(prism("tankard_sign", 0.16, 0.2, 0.36, "#c8902a", n=8, loc=(-0.9, D / 2 - 0.55, 2.75)))
    # east: two houses and between them the street to the market
    house(W / 2 + 3.0, 8.6, -90, w=6.6, d=5.5, floors=2, sign="#2f5f8a", seed=3); house(W / 2 + 3.2, -6.4, -90, w=10.0, d=6.0, floors=3, gable=True, seed=4, door=2.0)
    street("east", -2.2, "market")
    # south: houses and the street down to the docks
    house(-6.0, -D / 2 - 3.1, 180, w=12.0, d=5.8, floors=2, seed=5, door=-2.0, sign="#7a3a34"); house(9.6, -D / 2 - 3.0, 180, w=6.4, d=5.6, floors=3, gable=True, seed=6)
    street("south", -3.8, "docks")
    # west: a long house and the smithy with its forge alight
    house(-W / 2 - 3.0, 6.2, 90, w=8.4, d=5.6, floors=3, seed=7, sign="#6a3a7a"); house(-W / 2 - 3.1, -6.0, 90, w=9.0, d=5.8, floors=2, gable=True, seed=8, door=-2.6, sign="#5a5a62")
    a = At(-W / 2 + 0.2, -3.6, 90)
    a.box("forge", (1.6, 1.2, 1.0), STONES[3], (0, -0.6, 0.5), vary=0.08); a.box("forge_fire", (1.0, 0.7, 0.08), "#000000", (0, -0.6, 1.02), material=forge); a.box("forge_hood", (1.8, 1.4, 0.9), STONES[1], (0, -0.6, 2.6), taper=0.5)
    a.box("anvil_block", (0.5, 0.5, 0.6), TIMBER, (1.7, -1.3, 0.3)); a.box("anvil", (0.7, 0.26, 0.24), "#3a3a44", (1.7, -1.3, 0.72), bevel=0.03); a.box("smithy_roof", (4.6, 2.6, 0.1), ROOFS[1], (0.6, -1.0, 3.1), rot=(10, 0, 0))
    for e in (-1.6, 2.8):
        a.box("smithy_post", (0.14, 0.14, 2.9), TIMBER, (e, -2.1, 1.45))
    fx, fy = a.p(0, -0.6); R.light(fx + 0.8, fy, 1.4, "#ff7a30", 26, "the smith's forge", reach=11); R.solid(-W / 2 + 1.1, -3.1, 1.2, 2.6, "smithy", 3.0)
    far_rows([(-22, 24, 0), (-4, 27, 0), (12, 26, 0), (24, 22, -90), (26, 6, -90), (27, -12, -90), (20, -24, 180), (2, -26, 180), (-16, -25, 180), (-27, -14, 90), (-26, 12, 90), (-30, 0, 90)], seed=20)
    stall(-9.6, 3.6, 90, cloth=CLOTHS[0], goods="fruit"); stall(-9.6, 7.4, 90, cloth=CLOTHS[1], goods="bread")
    notice_board(8.4, 8.0, yaw=0); cart(8.6, -7.6, yaw=25, load="hay"); tree(9.4, 3.6, 6.5, seed=3); tree(-8.6, -8.6, 7.0, seed=5)
    for k in range(8):                                                   # a ring seat around the west tree
        a_ = k / 8 * math.tau; put(box("ring_seat", (0.9, 0.36, 0.08), WOOD2, loc=(-8.6 + math.cos(a_) * 0.95, -8.6 + math.sin(a_) * 0.95, 0.45), rot=(0, 0, math.degrees(a_) + 90), vary=0.08))
    R.solid(-8.6, -8.6, 1.2, 1.2, "tree seat", 0.5)
    lamp(-5.6, 5.6, yaw=-45); lamp(5.6, 5.4, yaw=-135, lit=False); lamp(5.8, -7.4, yaw=135); lamp(-5.4, -7.6, yaw=45, lit=False)
    bunting((-9.2, D / 2 + 0.2, 6.2), (5.6, 5.4, 3.3), 14); bunting((5.6, 5.4, 3.3), (W / 2 + 0.3, 8.6, 5.4), 8); bunting((-5.6, 5.6, 3.3), (-W / 2 - 0.2, 6.2, 5.6), 8); bunting((5.8, -7.4, 3.3), (W / 2 + 0.2, -6.4, 5.6), 8)
    sacks(-11.6, 0.6, 3); crate(11.6, 10.6, 0.8); crate(11.7, 9.6, 0.6); barrel(11.6, -10.6); barrel(10.7, -10.9, lying=True); crate(-3.6, -10.9, 0.7); puddles(7, -10, 10, -10, 9)
    for k in range(40):                                                  # grass in the joints along the house fronts
        s_ = rnd.choice(((1, 0), (-1, 0), (0, 1), (0, -1))); x, y = (s_[0] * (W / 2 - U(0.2, 0.8)) if s_[0] else U(-12, 12)), (s_[1] * (D / 2 - U(0.2, 0.8)) if s_[1] else U(-11, 11)); weeds(x, y, 3, 0.25)
    R.person("people/merchant", -10.6, 3.6, face=(1, 0)); R.person("people/townswoman", -7.2, 4.6, face=(-1, -0.3)); R.person("people/guard", 6.6, -10.6, face=(-0.4, 1)); R.person("people/elder", 2.5, 9.6, face=(0, -1)); R.person("people/child", 3.4, -3.4, face=(-1, 0.6))
    R.spawn(0.0, -8.6); R.slot("event", 8.4, 6.4); R.slot("search", -6.6, -9.6); R.slot("monster", -3.6, 3.6)

elif area == "market":                # Riverside Market: "A bustling marketplace where goods from distant lands are traded."
    W, D = 22.0, 26.0
    R = use(Room("rivermeet_market", W, D, 1.0, seed=62, style="stone", roof=False, floor="none", skip=YAW.keys(), frame=TIMBER))
    rnd = R.rnd; evening(); cobbles(-W / 2, W / 2, -D / 2, D / 2); LV = -1.6
    water_plane(LV, x=60, y=0, around=45)
    # east: the river wall, the water below it, boats, the far bank with the mill
    put(box("river_wall", (0.7, D + 10, 1.0), STONES[1], loc=(W / 2 + 0.35, 0, 0.5), vary=0.06), box("river_cope", (0.9, D + 10, 0.14), STONES[0], loc=(W / 2 + 0.35, 0, 1.05), vary=0.05), box("river_face", (0.9, D + 30, 3.0), STONES[3], loc=(W / 2 + 0.6, 0, -1.5), vary=0.06))
    for k in range(9):
        put(box("wall_post", (0.9, 0.9, 1.3), STONES[k % 5], loc=(W / 2 + 0.35, -D / 2 + 1.5 + k * 3.1, 0.65), vary=0.06))
    boat(W / 2 + 3.2, 6.5, LV, 4, 5.5, cargo=True); boat(W / 2 + 3.4, -1.5, LV, -8, 7.5, 2.1, mast=True, cargo=True); boat(W / 2 + 2.8, -9.0, LV, 10, 4.5)
    bank(W / 2 + 42, 0, 30, 120, yaw=90, level=LV, trees=14, seed=3, reeds=40)
    mx, my = W / 2 + 33, 6                                                # the mill on the far bank, its wheel in the river
    house(mx, my, 90, w=9, d=7, floors=3, seed=40, lit=1.0, plaster="#e0d2b0")
    put(prism("mill_wheel", 3.0, 3.0, 1.0, TIMBER, n=12, loc=(mx - 5.6, my - 0.5, 0.6), rot=(-90, 0, 0), vary=0.08), prism("wheel_hub", 0.4, 0.4, 1.3, IRON, n=8, loc=(mx - 5.6, my - 0.65, 0.6), rot=(-90, 0, 0)))
    for k in range(12):
        a_ = k / 12 * math.tau; put(box("wheel_paddle", (0.9, 1.1, 0.08), WOOD2, loc=(mx - 5.6 + math.cos(a_) * 2.9, my, 0.6 + math.sin(a_) * 2.9), rot=(0, -math.degrees(a_), 0)))
    far_rows([(W / 2 + 36, -14, 90), (W / 2 + 40, 22, 90), (W / 2 + 46, -30, 90), (W / 2 + 38, 38, 90)], seed=60)
    # west: shop fronts and the street to the square; north and south: houses, the street to the docks
    house(-W / 2 - 3.0, 9.6, 90, w=7.0, d=5.6, floors=3, seed=11, sign="#c8902a"); house(-W / 2 - 3.1, -6.6, 90, w=11.0, d=5.8, floors=2, seed=12, door=-2.4, sign="#7a3a34")
    street("west", 2.6, "town_square")
    row(-2.0, D / 2 + 0.3, 0, (6.5, 7.5, 6.0), seed=13); house(-5.6, -D / 2 - 3.0, 180, w=9.5, d=5.6, floors=3, gable=True, seed=16); house(8.0, -D / 2 - 3.0, 180, w=5.0, d=5.4, floors=2, seed=17)
    street("south", -3.4, "docks")
    bell_tower(-30, 16); far_rows([(-24, 22, 90), (-25, 2, 90), (-24, -18, 90), (-8, 28, 0), (8, 29, 0), (-12, -27, 180), (10, -27, 180)], seed=70)
    # the stalls: a row under the north houses (Elara's in the middle), a row along the river wall, two back to back in the middle
    stall(-6.4, D / 2 - 1.3, 0, cloth=CLOTHS[3], goods="pots"); el = stall(-1.6, D / 2 - 1.4, 0, w=3.8, d=1.9, cloth=CLOTHS[4], goods="cloth"); stall(3.4, D / 2 - 1.3, 0, cloth=CLOTHS[2], goods="fruit")
    for k in range(3):                                                   # Elara's: lanterns and a painted board
        px, py = el.p(-1.2 + k * 1.2, -1.5); put(box("stall_lantern", (0.16, 0.16, 0.22), "#000000", loc=(px, py, 1.95), material=window))
    el.box("shop_board", (2.2, 0.06, 0.4), "#3a2a4a", (0, -1.72, 2.5)); el.box("shop_board_mark", (1.6, 0.07, 0.14), "#e8c040", (0, -1.74, 2.5)); R.light(-1.6, D / 2 - 3.0, 2.0, "#ffb060", 20, "the lanterns of Elara's stall", reach=11)
    R.slot("shop", -1.6, D / 2 - 1.15)
    stall(W / 2 - 1.2, 7.0, -90, cloth=CLOTHS[1], goods="fish"); stall(W / 2 - 1.2, 1.4, -90, cloth=CLOTHS[0], goods="bread"); stall(W / 2 - 1.2, -7.4, -90, cloth=CLOTHS[2], goods="fish")
    stall(-1.0, -1.9, 180, cloth=CLOTHS[0], goods="fruit"); stall(-1.0, -3.7, 0, cloth=CLOTHS[3], goods="pots")
    put(prism("cross_step", 1.3, 1.2, 0.25, COBBLE[2], n=8, loc=(4.6, -3.0, 0), vary=0.06), prism("cross_step", 0.9, 0.85, 0.25, COBBLE[0], n=8, loc=(4.6, -3.0, 0.25)), prism("cross_shaft", 0.22, 0.16, 3.2, STONES[2], n=8, loc=(4.6, -3.0, 0.5), vary=0.08),
        box("cross_head", (0.9, 0.2, 0.2), STONES[0], loc=(4.6, -3.0, 3.4)), box("cross_top", (0.2, 0.2, 0.7), STONES[0], loc=(4.6, -3.0, 3.6)))
    R.solid(4.6, -3.0, 1.2, 1.2, "market cross", 4.0)
    cart(-7.4, -8.6, yaw=-70, load="goods"); sacks(-9.6, 6.0, 4); sacks(6.6, -10.9, 3); crate(-9.9, -1.0, 0.9); crate(-9.8, -2.0, 0.7); crate(-9.9, -1.1, 0.6, z=0.9); barrel(-9.8, -3.2); barrel(8.6, 10.6); barrel(7.7, 11.0); crate(1.6, -11.6, 0.8)
    lamp(-6.0, 5.6, yaw=0); lamp(5.4, 6.4, yaw=180, lit=False); lamp(-5.6, -11.0, yaw=45); lamp(6.2, -7.2, yaw=200, lit=False)
    bunting((-6.0, 5.6, 3.3), (-1.6, D / 2 - 2.6, 2.9), 8); bunting((-6.0, 5.6, 3.3), (-1.0, -2.8, 2.8), 10); bunting((5.4, 6.4, 3.3), (W / 2 - 0.4, 7.0, 2.7), 6); bunting((5.4, 6.4, 3.3), (4.6, -3.0, 3.7), 10); bunting((-5.6, -11.0, 3.3), (-1.0, -3.7, 2.8), 9)
    tree(-9.2, -11.2, 6.0, seed=8); puddles(6, -9, 8, -10, 8)
    for k in range(30):
        weeds(W / 2 - U(0.9, 1.3), U(-12, 12), 3, 0.25) if k % 2 else weeds(U(-10, 9), rnd.choice((-1, 1)) * (D / 2 - U(0.2, 0.6)), 3, 0.25)
    R.person("people/merchant", W / 2 - 0.75, 1.4, face=(-1, 0)); R.person("people/fisher", W / 2 - 0.75, -7.4, face=(-1, 0)); R.person("people/townswoman", 1.9, -5.3, face=(-0.6, 1)); R.person("people/dockhand", -6.0, -6.6, face=(1, 0.4))
    R.person("people/child", 2.6, 4.6, face=(-0.5, 1)); R.person("people/elder", 6.4, 9.4, face=(-1, -0.6))
    R.spawn(-W / 2 + 2.6, 2.6); R.slot("event", -6.4, 0.2); R.slot("search", 8.4, -2.6); R.slot("monster", 2.4, 1.0)

elif area == "docks":                 # River Docks: "Wooden piers where riverboats dock and fishermen mend their nets."
    W, D = 28.0, 22.0; LV = -1.0; QY = 3.0                                # the quay is the strip north of y = QY
    R = use(Room("rivermeet_docks", W, D, 1.0, seed=63, style="stone", roof=False, floor="none", skip=YAW.keys(), frame=TIMBER))
    rnd = R.rnd; evening(); cobbles(-W / 2 - 6, W / 2 + 6, QY, D / 2); water_plane(LV, y=-60, around=50)
    quay_edge(-W / 2 - 6, W / 2 + 6, QY, LV)
    # two piers, the east one with a head across its end
    pier(-9.0, -6.0, -D / 2, QY); pier(4.0, 7.5, -8.0, QY); pier(1.0, 10.5, -D / 2, -8.0)
    wet(-W / 2, -9.0, -D / 2, QY); wet(-6.0, 4.0, -8.0, QY); wet(-6.0, 1.0, -D / 2, -8.0); wet(7.5, W / 2, -8.0, QY); wet(10.5, W / 2, -D / 2, -8.0)
    # the boats: a river barge between the piers, fishing boats around
    boat(-1.0, -2.6, LV, 0, 9.0, 2.6, mast=True, cargo=True, col="#6a4a3a"); boat(-11.4, -2.0, LV, 6, 5.0); boat(-11.2, -8.0, LV, -5, 4.4); boat(10.2, -2.6, LV, 174, 5.2, cargo=True); boat(12.6, -9.6, LV, 80, 4.2)
    boat(-30, -24, LV, 70, 8.0, 2.4, mast=True); boat(26, -30, LV, 100, 6.0, mast=True)
    for (x, y) in ((-7.5, 3.5), (-3.0, 3.5), (2.0, 3.5), (5.8, 3.5), (11.0, 3.5), (-7.5, -10.4), (5.7, -10.4)):
        bollard(x, y)
    for x in (-7.5, 5.75):                                               # ladders down to the water
        for e in (-1, 1):
            put(box("ladder_rail", (0.06, 0.06, 1.6), WOOD2, loc=(x + e * 0.25 + 2.1, QY - 0.42, -0.6)))
        for k in range(4):
            put(box("ladder_rung", (0.5, 0.05, 0.05), WOOD, loc=(x + 2.1, QY - 0.42, -0.2 - k * 0.32)))
    # the quay: warehouse with its hoist, the street to the square, the net loft, the fishmonger
    house(-9.0, D / 2 + 3.6, 0, w=11.0, d=7.0, floors=3, gable=True, seed=21, door=2.0, sign="#5a5a62", lit=0.4)
    put(box("hoist_beam", (0.22, 3.0, 0.22), TIMBER, loc=(-9.0, D / 2 - 1.0, 9.0)), box("hoist_rope", (0.04, 0.04, 5.2), "#b8a070", loc=(-9.0, D / 2 - 2.2, 6.4)), box("hoist_crate", (0.9, 0.9, 0.8), WOOD2, loc=(-9.0, D / 2 - 2.2, 3.5), rot=(0, 0, 20), vary=0.08),
        box("loft_door", (1.6, 0.1, 2.0), "#2a2019", loc=(-9.0, D / 2 + 0.02, 7.0)))
    street("north", 0.6, "town_square"); house(8.6, D / 2 + 3.2, 0, w=9.0, d=6.0, floors=2, seed=22, sign="#2f5f8a")
    house(W / 2 + 9.5, 7.4, -90, w=6.0, d=5.6, floors=2, gable=True, seed=23, detail=False); street("east", -7.0, "market", length=5.0); street("west", 7.0, "bridge", length=12.0)
    house(-W / 2 - 9.4, 13.4, 90, w=6.0, d=5.6, floors=2, seed=24, detail=False)
    bell_tower(-12, 46); far_rows([(-22, 22, 0), (-6, 27, 0), (10, 25, 0), (24, 21, 0), (2, 36, 0), (-30, 30, 0), (34, 28, 0)], seed=80)
    # the crane at the quay edge
    cx, cy = -3.4, 4.6
    put(prism("crane_foot", 0.7, 0.6, 0.4, STONES[4], n=8, loc=(cx, cy, 0)), prism("crane_post", 0.2, 0.16, 4.6, TIMBER, n=6, loc=(cx, cy, 0.3), vary=0.08), limb("crane_jib", (cx, cy, 3.4), (cx + 0.6, cy - 3.6, 5.4), 0.12, 0.09, TIMBER, n=5),
        limb("crane_stay", (cx, cy, 4.9), (cx + 0.6, cy - 3.6, 5.4), 0.03, 0.03, "#b8a070", n=3), box("crane_rope", (0.04, 0.04, 3.0), "#b8a070", loc=(cx + 0.6, cy - 3.6, 3.9)), box("crane_load", (0.8, 0.8, 0.7), WOOD2, loc=(cx + 0.6, cy - 3.6, 2.1), rot=(0, 0, 30), vary=0.08),
        prism("crane_wheel", 0.9, 0.9, 0.3, WOOD, n=10, loc=(cx - 0.3, cy + 0.9, 1.0), rot=(0, 90, 20)))
    R.solid(cx, cy + 0.3, 1.0, 1.2, "crane", 5.0)
    net_rack(6.4, 8.4, yaw=10, w=3.4); net_rack(11.2, 6.6, yaw=90, w=2.6); stall(9.6, D / 2 - 1.3, 0, cloth=CLOTHS[1], goods="fish")
    for k in range(5):                                                   # lobster pots and fish crates
        put(prism("pot", 0.3, 0.3, 0.5, "#8a7a5a", n=7, loc=(12.4 + (k % 2) * 0.6, 9.4 + (k // 2) * 0.62, 0.3 if k < 4 else 0.82), rot=(0, 90, 0), vary=0.1))
    R.solid(12.7, 9.9, 0.7, 0.9, "lobster pots", 1.0)
    for (x, y) in ((-12.2, 5.0), (-11.2, 5.2), (-12.0, 6.1)):
        crate(x, y, 0.8)
    crate(-11.8, 5.2, 0.6, z=0.8); barrel(-12.4, 8.2); barrel(-11.5, 8.6); barrel(-12.5, 9.2, broken=True); sacks(-5.6, 9.6, 4); barrel(3.2, 9.9, lying=True)
    barrel(-8.2, -3.0, solid=False); R.solid(-8.2, -3.0, 0.4, 0.4, "barrel", 0.95); crate(9.6, -9.9, 0.7); put(prism("rope_coil", 0.4, 0.36, 0.12, "#b8a070", n=9, loc=(2.2, -9.8, 0.04)), prism("bucket", 0.16, 0.2, 0.3, WOOD, n=7, loc=(6.6, -3.0, 0.04)))
    put(limb("anchor_shank", (1.0, 5.2, 0.1), (1.5, 6.5, 0.9), 0.07, 0.06, IRON, n=5), limb("anchor_arm", (0.4, 5.5, 0.35), (1.0, 5.2, 0.1), 0.06, 0.06, IRON, n=5), limb("anchor_arm", (1.65, 5.0, 0.3), (1.0, 5.2, 0.1), 0.06, 0.06, IRON, n=5)); R.solid(1.2, 5.8, 0.6, 0.8, "anchor", 0.9)
    lamp(-5.4, 3.9, yaw=90); lamp(8.2, 3.9, yaw=90, lit=False); lamp(-2.4, D / 2 - 0.9, yaw=-90); lamp(7.3, -9.4, yaw=180, strength=18)
    bank(0, -52, 160, 30, yaw=0, level=LV, trees=18, seed=5, reeds=50); far_rows([(-20, -56, 0), (14, -58, 0), (40, -55, 0)], seed=90)
    # the stone bridge, seen up the river to the west
    put(box("far_bridge_deck", (5.0, 50, 1.2), STONES[2], loc=(-52, -18, 3.2), vary=0.06), box("far_bridge_wall", (5.4, 50, 0.6), STONES[0], loc=(-52, -18, 4.1), vary=0.06))
    for k in range(4):
        put(box("far_bridge_pier", (6.0, 3.0, 6.0), STONES[3], loc=(-52, -36 + k * 11, 0.4), vary=0.06), box("far_rune", (0.2, 0.8, 1.6), "#000000", loc=(-48.95, -36 + k * 11, 1.2), material=rune))
    puddles(5, -10, 10, 4, 10)
    for k in range(24):
        weeds(U(-13, 13), QY + U(0.3, 0.6), 3, 0.25) if k % 2 else weeds(U(-13, 13), D / 2 - U(0.2, 0.5), 3, 0.25)
    R.person("people/fisher", 9.6, -9.6, face=(0.3, -1)); R.person("people/dockhand", -4.6, 6.6, face=(0.4, -1)); R.person("people/merchant", 9.6, D / 2 - 0.85, face=(0, -1)); R.person("people/guard", -1.6, 9.6, face=(0, -1)); R.person("people/elder", -7.4, -7.2, face=(1, -0.2))
    R.spawn(0.6, 8.2); R.slot("monster", 3.4, 6.2); R.slot("event", 3.6, -9.6); R.slot("search", -7.5, -9.4)

elif area == "bridge":                # Stone Bridge: "An ancient stone bridge spanning the confluence, with strange runes carved into its supports."
    W, D = 16.0, 36.0; LV = -6.0; BY = 6.0; HW = 3.2                      # the bank is the strip north of y = BY, the deck is 2 x HW wide
    R = use(Room("rivermeet_bridge", W, D, 1.0, seed=64, style="stone", roof=False, floor="none", skip=YAW.keys(), frame=TIMBER))
    rnd = R.rnd; evening(); water_plane(LV, around=60, ripples=70)
    cobbles(-W / 2 - 10, W / 2 + 10, BY, D / 2 + 4); put(box("bank_face", (W + 60, 1.0, 8.0), STONES[3], loc=(0, BY - 0.5, -4.0), vary=0.06), box("bank_earth", (W + 60, 30, 8.0), "#5a5040", loc=(0, BY + 15, -4.2), vary=0.05))
    wet(-W / 2, -HW, -D / 2, BY); wet(HW, W / 2, -D / 2, BY)
    # the deck: old flagstones, worn, with parapets and refuges over the piers
    put(box("deck", (HW * 2 + 1.2, D / 2 + BY + 1.0, 1.3), STONES[2], loc=(0, (BY - D / 2) / 2 - 0.5, -0.7), vary=0.05)); R.flags(-HW, HW, -D / 2, BY, stone=["#8a8880", "#7c7a74", "#96948a", "#84807a", "#72706a"], missing=0.03, size=0.8)
    for e in (-1, 1):
        put(box("parapet", (0.5, D / 2 + BY, 1.0), STONES[1], loc=(e * (HW + 0.25), (BY - D / 2) / 2, 0.5), vary=0.06), box("parapet_cope", (0.66, D / 2 + BY, 0.14), STONES[0], loc=(e * (HW + 0.25), (BY - D / 2) / 2, 1.05), vary=0.05))
        for k in range(int((D / 2 + BY) / 0.9)):
            put(box("parapet_block", (0.1, U(0.5, 0.8), 0.34), rnd.choice(STONES), loc=(e * (HW - 0.03), -D / 2 + 0.5 + k * 0.9, U(0.25, 0.75)), vary=0.06, seed=k))
    PIERS = (-12.0, -3.0)
    for py in PIERS + (BY - 1.2,):
        put(box("pier", (HW * 2 + 2.0, 3.0, 6.4), STONES[3], loc=(0, py, -3.9), vary=0.06), box("pier_foot", (HW * 2 + 3.0, 4.0, 1.2), STONES[4], loc=(0, py, LV + 0.3), vary=0.06))
        for e in (-1, 1):
            put(prism("cutwater", 1.7, 1.5, 6.0, STONES[1], n=3, loc=(e * (HW + 1.6), py, LV - 0.2), rot=(0, 0, 0 if e > 0 else 180), vary=0.08), prism("refuge", 1.5, 1.7, 0.9, STONES[0], n=3, loc=(e * (HW + 1.5), py, -0.9), rot=(0, 0, 0 if e > 0 else 180)))
            for k in range(5):                                           # the runes: on the faces of every support, bright in the dusk
                put(box("rune", (0.08, U(0.25, 0.7), U(0.15, 0.6)), "#000000", loc=(e * (HW + 1.02), py + U(-1.1, 1.1), -1.6 - k * 0.8), rot=(U(-30, 30), 0, 0), material=rune))
                put(box("rune", (U(0.3, 0.8), 0.08, U(0.2, 0.6)), "#000000", loc=(e * U(0.5, 3.4), py + 1.52, -1.6 - k * 0.8), rot=(0, U(-30, 30), 0), material=rune))
        for sgn in (-1, 1):                                              # the spring of the arches
            for k in range(4):
                put(box("arch_step", (HW * 2 + 1.0, 0.9, 0.5), STONES[(k + 1) % 5], loc=(0, py + sgn * (1.9 + k * 0.85), -1.5 - (3 - k) * 0.5 + 0.9), vary=0.06))
    R.light(HW + 2.0, PIERS[1], -3.0, "#8fe8ff", 20, "the runes of the bridge", reach=14, flicker=False); R.light(-HW - 2.0, PIERS[0], -3.0, "#8fe8ff", 20, "the runes of the bridge", reach=14, flicker=False)
    for py in PIERS:                                                     # a rune stone on each parapet above the piers
        for e in (-1, 1):
            put(box("rune_stone", (0.5, 0.6, 1.5), STONES[4], loc=(e * (HW + 0.25), py, 1.85), vary=0.08, taper=0.7), box("stone_rune", (0.06, 0.3, 0.7), "#000000", loc=(e * (HW - 0.02), py, 1.9), material=rune))
    R.light(0, PIERS[1], 2.2, "#8fe8ff", 12, "rune stones", reach=9, flicker=False)
    # the far end: the old gatehouse on the south bank, its gate shut
    put(box("gatehouse", (HW * 2 + 5.0, 5.0, 9.0), STONES[1], loc=(0, -D / 2 - 2.6, 2.5), vary=0.06), box("gate_arch", (3.4, 0.2, 3.6), "#0b0a0c", loc=(0, -D / 2 - 0.05, 1.8), vary=0), box("gatehouse_top", (HW * 2 + 5.6, 5.6, 0.5), STONES[4], loc=(0, -D / 2 - 2.6, 7.2)),
        prism("gatehouse_roof", 5.6, 0.4, 3.0, ROOFS[0], n=4, tip=1.4, loc=(0, -D / 2 - 2.6, 7.4), rot=(0, 0, 45), vary=0.08))
    for k in range(9):
        put(box("portcullis", (0.08, 0.08, 3.6), IRON, loc=(-1.5 + k * 0.375, -D / 2 + 0.06, 1.8)))
    for z in (0.8, 1.7, 2.6):
        put(box("portcullis", (3.3, 0.07, 0.08), IRON, loc=(0, -D / 2 + 0.06, z)))
    for e in (-1, 1):
        put(box("gate_slit", (0.2, 0.1, 1.2), "#000000", loc=(e * 2.9, -D / 2 - 0.05, 4.6), material=window)); x_ = e * 2.4
        put(box("torch_arm", (0.08, 0.3, 0.08), IRON, loc=(x_, -D / 2 + 0.15, 2.6)), prism("torch", 0.035, 0.055, 0.45, WOOD2, n=5, loc=(x_, -D / 2 + 0.3, 2.6)), prism("torch_flame", 0.07, 0.05, 0.04, "#000000", n=5, tip=0.24, loc=(x_, -D / 2 + 0.3, 3.05), material=flame))
    R.light(0, -D / 2 + 1.2, 3.0, "#ff9a3c", 24, "gate torches", reach=12)
    bank(0, -D / 2 - 24, 200, 40, yaw=0, level=LV + 4.5, trees=20, seed=7, reeds=0); bank(60, -40, 80, 30, yaw=30, level=LV, trees=10, seed=9, reeds=30)
    # the confluence east of the bridge: a spit of land between the two rivers with a standing stone
    bank(34, -8, 26, 9, yaw=-18, level=LV, trees=2, seed=11, reeds=24); put(box("standing_stone", (1.2, 0.8, 4.2), STONES[4], loc=(25, -5, LV + 2.6), rot=(4, -6, 20), taper=0.6, vary=0.08), box("stone_rune", (0.5, 0.1, 1.6), "#000000", loc=(24.7, -5.5, LV + 2.8), rot=(4, -6, 20), material=rune))
    for k in range(14):
        a_ = U(0, math.tau); d_ = U(9, 40); put(rock("river_rock", (U(1, 3), U(1, 3), U(0.8, 2)), rnd.choice(STONES), seed=k, cuts=7, loc=(math.cos(a_) * d_ + (12 if math.cos(a_) > 0 else -12), -6 + math.sin(a_) * 10, LV + 0.2)))
    boat(16, -9, LV, 100, 4.6); boat(-20, 1.5, LV, 80, 5.0, cargo=True)
    # the docks, seen down the river to the east
    for k in range(3):
        put(box("far_pier", (3.0, 12, 0.3), WOOD2, loc=(48 + k * 12, -4, LV + 1.0), vary=0.08)); boat(52 + k * 12, -6, LV, 5, 6.0, mast=k != 1)
    put(box("far_quay", (70, 6, 3.0), STONES[3], loc=(66, 5, LV + 0.6), vary=0.06)); far_rows([(44, 12, 180), (56, 13, 180), (68, 12, 180), (82, 13, 180), (50, 24, 180), (70, 25, 180)], seed=95)
    # the north bank: the toll house, the street to the docks, a waystone whose runes are the bridge's
    house(-W / 2 - 1.0, D / 2 + 1.6, 0, w=7.0, d=5.4, floors=2, seed=31, sign="#5a5a62", door=1.0); house(6.6, D / 2 + 7.0, 0, w=6.0, d=5.4, floors=3, gable=True, seed=32)
    street("east", -12.6, "docks", length=12.0)
    put(box("toll_bar", (3.6, 0.1, 0.1), "#b03a30", loc=(-1.2, BY + 0.9, 1.6), rot=(0, -38, 0)), box("toll_post", (0.16, 0.16, 1.3), TIMBER, loc=(-HW + 0.1, BY + 0.9, 0.65))); R.solid(-HW + 0.1, BY + 0.9, 0.15, 0.15, "toll post", 1.3)
    wx, wy = 5.6, 8.6
    put(prism("waystone_foot", 0.8, 0.7, 0.3, STONES[4], n=6, loc=(wx, wy, 0)), box("waystone", (0.8, 0.6, 2.6), STONES[2], loc=(wx, wy, 1.5), rot=(0, 3, 12), taper=0.6, vary=0.08))
    for k in range(4):
        put(box("stone_rune", (0.3, 0.06, 0.3), "#000000", loc=(wx - 0.05, wy - 0.3 + k * 0.01, 0.8 + k * 0.5), rot=(0, U(-30, 30), 12), material=rune))
    R.solid(wx, wy, 0.6, 0.6, "waystone", 2.8); R.light(wx - 0.6, wy - 0.8, 1.6, "#8fe8ff", 10, "the waystone", reach=7, flicker=False); R.slot("landmark", wx, wy - 1.3)
    bell_tower(34, 52); far_rows([(-20, 24, 0), (-6, 30, 0), (16, 27, 0), (28, 24, 0), (-32, 26, 0), (4, 38, 0), (22, 38, 0)], seed=98)
    lamp(-HW - 0.9, BY + 1.5, yaw=0); lamp(HW + 0.9, BY + 1.5, yaw=180, lit=False); cart(-5.2, 12.8, yaw=80, load="goods"); crate(-6.9, 8.4, 0.8); barrel(-6.8, 9.5); sacks(2.6, 16.4, 3); tree(-5.6, 16.6, 6.5, seed=9, solid=False); tree(11, 15, 7.5, seed=12, solid=False)
    for k in range(3):                                                   # stones fallen from the parapet, a gap where they were
        put(box("fallen_stone", (0.6, 0.45, 0.35), STONES[k], loc=(-HW + 0.8 + k * 0.5, -7.6 - k * 0.7, 0.18), rot=(U(-10, 10), U(-10, 10), U(0, 90))))
    R.solid(-HW + 1.1, -8.2, 0.8, 1.1, "fallen stones", 0.4); bones(1.9, -15.6, 5); crate(-2.4, -16.6, 0.7)
    for k in range(40):
        weeds(rnd.choice((-1, 1)) * (HW - U(0.1, 0.4)), U(-17.5, BY), 3, U(0.2, 0.4))
    for k in range(10):
        put(prism("moss", 0.3, 0.2, 0.05, "#5f8046", n=6, loc=(rnd.choice((-1, 1)) * (HW + 0.25), U(-17, BY), 1.12), vary=0.1))
    R.person("people/guard", -HW - 0.4, BY + 2.4, face=(0.6, -1)); R.person("people/fisher", HW - 0.5, -1.2, face=(1, 0)); R.person("people/elder", 4.6, 10.2, face=(0.6, -1)); R.person("people/dockhand", -3.6, 11.2, face=(1, 0.2))
    R.spawn(W / 2 - 2.0, 12.6); R.slot("monster", 0.0, -8.6); R.slot("event", -4.6, 15.6); R.slot("search", 1.4, -14.4)
else:
    raise SystemExit("unknown area " + area)

R.save(out)
