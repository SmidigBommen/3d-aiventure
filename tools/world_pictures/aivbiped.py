"""Two-legged creatures from one description: joints, radii and colours give a bending skin, the bones
and the four clips. Asset scripts add what makes the creature (head shape, tail, horns, clothes, weapon).

    b = Biped("orc", S=1.1, J={...}, R={...}, C={"main": "#..", "dark": "#..", "light": "#.."})
    b.body(); b.E(...); b.HP(...); b.sword()
    b.finish(); b.clips(attack="smash", death="back"); b.export(out)

All coordinates are for a 1.9 m figure and are multiplied by S. Left is +x, the figure faces -y.
"""
from aivlib import *

DEFAULT_J = dict(hips=(0, 0, 0.95), spine=(0, 0, 1.1), chest=(0, 0, 1.36), neck=(0, -0.01, 1.6), head=(0, -0.03, 1.74),
                 crown=(0, -0.03, 1.94), shoulder=(0.23, 0, 1.52), elbow=(0.42, 0, 1.2), wrist=(0.56, -0.04, 0.9),
                 hand_end=(0.6, -0.06, 0.72), hip=(0.13, 0, 0.95), knee=(0.17, -0.02, 0.52), ankle=(0.19, 0.02, 0.1),
                 toe=(0.19, -0.24, 0.03))
DEFAULT_R = dict(pelvis=(0.42, 0.3, 0.34), waist=(0.15, 0.14), chest=(0.5, 0.32, 0.44), neck=(0.07, 0.065),
                 head=(0.26, 0.28, 0.3), shoulder=0.2, upperarm=(0.08, 0.065), forearm=(0.065, 0.055),
                 hand=(0.13, 0.15, 0.2), thigh=(0.125, 0.095), shin=(0.095, 0.075), foot=(0.2, 0.36, 0.15))
SIDES = ((1, "L"), (-1, "R"))


def _mid(a, b):
    return tuple((a[i] + b[i]) / 2 for i in range(3))


def _len(a, b):
    return (Vector(a) - Vector(b)).length


class Biped:
    def __init__(self, name, S=1.0, J=None, R=None, C=None, tris=2300, legs=True):
        """legs=False leaves out legs and their bones: the lower body is then a tail() (ghost wisp, serpent coil)."""
        self.name, self.S, self.tris, self.legs = name, S, tris, legs
        self.more_bones = []   # extra (name, parent, head, tail), unscaled; clips can key them by name
        self.J = {**DEFAULT_J, **(J or {})}
        self.R = {**DEFAULT_R, **(R or {})}
        self.C = {"main": "#8a8a8a", "dark": "#5a5a5a", "light": "#b0b0b0", **(C or {})}
        self.body_parts, self.extra, self.bone_of, self.tail_pts = [], [], {}, []

    # --- building blocks; sizes and positions are unscaled ---
    def V(self, x, y, z):
        return (x * self.S, y * self.S, z * self.S)

    def side(self, joint, s):
        p = self.J[joint]
        return (p[0] * s, p[1], p[2])

    def hand(self, s=-1):
        return _mid(self.side("wrist", s), self.side("hand_end", s))

    def soft(self, ob, bone):
        self.body_parts.append(ob); self.bone_of[ob.name] = bone; return ob

    def hard(self, ob, bone):
        self.extra.append(ob); self.bone_of[ob.name] = bone; return ob

    def E(self, name, size, col, loc, bone, rot=(0, 0, 0)):          # soft ellipsoid
        return self.soft(ellipsoid(name, self.V(*size), col, loc=self.V(*loc), rot=rot), bone)

    def L(self, name, a, b, r0, r1, col, bone, n=8):                   # soft tube
        return self.soft(limb(name, self.V(*a), self.V(*b), r0 * self.S, r1 * self.S, col, n=n), bone)

    def HL(self, name, a, b, r0, r1, col, bone, n=5, material=None):   # solid tube
        return self.hard(limb(name, self.V(*a), self.V(*b), r0 * self.S, r1 * self.S, col, n=n, material=material), bone)

    def HP(self, name, r, tip, col, loc, rot, bone, n=4, material=None):   # solid spike, pointing up before rot
        S = self.S
        return self.hard(prism(name, r * S, r * 0.6 * S, 0.02 * S, col, n=n, tip=tip * S, loc=self.V(*loc), rot=rot, material=material), bone)

    def HB(self, name, size, col, loc, bone, rot=(0, 0, 0), taper=1.0, bevel=0.0, vary=0.06, seed=0, material=None):
        return self.hard(box(name, self.V(*size), col, loc=self.V(*loc), rot=rot, taper=taper, bevel=bevel * self.S, vary=vary, seed=seed, material=material), bone)

    def HR(self, name, size, col, loc, bone, seed=0, cuts=6, material=None):
        return self.hard(rock(name, self.V(*size), col, seed=seed, cuts=cuts, loc=self.V(*loc), material=material), bone)

    # --- the standard body ---
    def body(self):
        J, R, C = self.J, self.R, self.C
        head_col = C.get("head", C["main"])
        self.E("pelvis", R["pelvis"], C["dark"], (0, J["hips"][1], J["hips"][2] + 0.05), "hips")
        self.L("waist", (0, J["hips"][1], J["hips"][2] + 0.05), J["chest"], *R["waist"], C["main"], "spine")
        c = _mid(J["chest"], J["neck"])
        self.E("chest", R["chest"], C["main"], (c[0], c[1] - 0.02, c[2]), "chest")
        if "belly" in R:
            self.E("belly", R["belly"][0], C["light"], R["belly"][1], "spine")
        self.L("neck", J["neck"], J["head"], *R["neck"], head_col, "head")
        self.E("skull", R["head"], head_col, J["head"], "head")
        for s, n in SIDES:
            sh, el, wr = self.side("shoulder", s), self.side("elbow", s), self.side("wrist", s)
            hip, kn, an, toe = self.side("hip", s), self.side("knee", s), self.side("ankle", s), self.side("toe", s)
            self.E("shoulder." + n, (R["shoulder"],) * 3, C["dark"], sh, "upperarm." + n)
            self.L("upperarm." + n, sh, el, *R["upperarm"], C["main"], "upperarm." + n)
            self.L("forearm." + n, el, wr, *R["forearm"], C["main"], "forearm." + n)
            self.E("hand." + n, R["hand"], C.get("hand", C["dark"]), self.hand(s), "hand." + n)
            if not self.legs:
                continue
            self.L("thigh." + n, hip, kn, *R["thigh"], C["main"], "thigh." + n)
            self.L("shin." + n, kn, an, *R["shin"], C["main"], "shin." + n)
            f = _mid(an, toe)
            self.E("foot." + n, R["foot"], C["dark"], (f[0], f[1], R["foot"][2] / 2 if an[2] < 0.3 else f[2]), "foot." + n)

    def paint(self, prefix, col):
        """Recolours the parts whose name starts with prefix (before finish())."""
        c = lin(col)
        for ob in self.body_parts + self.extra:
            if ob.name.startswith(prefix):
                for d in ob.data.color_attributes[COL].data:
                    d.color = c

    def skirt(self, prefix, n, length, col, col2=None, radius=(0.2, 0.17), top=0.98, bone="hips", width=0.2, taper=1.2, flare=12, open_front=False):
        """A ring of n hanging strips (robe, coat, tatters). taper below 1 gives points, above 1 a flare."""
        for i in range(n):
            deg = i * 360 / n + 180 / n
            if open_front and abs(deg - 180) < 200 / n:
                continue
            a = math.radians(deg); ln = length * (1 + 0.1 * (i % 2))
            self.HB(f"{prefix}{i}", (width, 0.03, ln), col if i % 2 or not col2 else col2, (math.sin(a) * radius[0], math.cos(a) * radius[1], top - ln / 2), bone,
                    rot=(math.cos(a) * -flare, math.sin(a) * flare, -deg), taper=taper, vary=0.08, seed=i)

    def tail(self, points, radii, col):
        self.tail_pts = points
        for i in range(len(points) - 1):
            self.L(f"tailseg{i + 1}", points[i], points[i + 1], radii[i], radii[i + 1], col, f"tail{i + 1}")

    # --- things held in the right hand (rest pose: pointing forward) ---
    def sword(self, length=0.95, width=0.09, col="#9aa0b0", hilt="#3a3a44", material=None, s=-1):
        hx, hy, hz = self.hand(s); b = "hand." + ("L" if s > 0 else "R")
        self.HB("blade", (0.03, width, length), col, (hx, hy - 0.1 - length / 2, hz), b, rot=(90, 0, 0), taper=0.3, vary=0.03, material=material)
        self.HB("guard", (0.05, 0.05, width * 3.2), hilt, (hx, hy - 0.09, hz), b, bevel=0.01)
        self.hard(prism("grip", 0.026 * self.S, 0.026 * self.S, 0.24 * self.S, "#3a2a22", n=6, loc=self.V(hx, hy + 0.14, hz), rot=(90, 0, 0)), b)
        self.HR("pommel", (0.07, 0.07, 0.07), hilt, (hx, hy + 0.16, hz), b, cuts=5)

    def staff(self, height=2.1, col="#6b5a48", s=-1):
        """Upright staff through the hand. Returns the point at its top."""
        hx, hy, hz = self.hand(s); b = "hand." + ("L" if s > 0 else "R")
        top = (hx + 0.03 * s * -1, hy - 0.05, height)
        self.HL("staff", (hx - 0.04 * s * -1, hy - 0.08, 0.03), top, 0.03, 0.022, col, b, n=6)
        return top

    # --- skin, bones ---
    def finish(self, ao=0.5):
        S, J = self.S, self.J
        skin_ob, w = organic(self.body_parts, "skin", self.bone_of, voxel=0.024 * S, smooth=4, tris=self.tris, blend=3, vary=0.07)
        self.model, ranges = join([skin_ob] + self.extra, self.name)
        bake_light(self.model, ao=ao, bottom=0.82)
        V = self.V
        bones = [("root", None, (0, 0, 0), V(0, 0, 0.2)), ("hips", "root", V(*J["hips"]), V(*J["spine"])),
                 ("spine", "hips", V(*J["spine"]), V(*J["chest"])), ("chest", "spine", V(*J["chest"]), V(*J["neck"])),
                 ("head", "chest", V(*J["neck"]), V(*J["crown"]))]
        for s, n in SIDES:
            g = lambda j: V(*self.side(j, s))
            bones += [("upperarm." + n, "chest", g("shoulder"), g("elbow")), ("forearm." + n, "upperarm." + n, g("elbow"), g("wrist")),
                      ("hand." + n, "forearm." + n, g("wrist"), g("hand_end"))]
            if self.legs:
                bones += [("thigh." + n, "hips", g("hip"), g("knee")), ("shin." + n, "thigh." + n, g("knee"), g("ankle")),
                          ("foot." + n, "shin." + n, g("ankle"), g("toe"))]
        for i in range(len(self.tail_pts) - 1):
            bones.append((f"tail{i + 1}", f"tail{i}" if i else "hips", V(*self.tail_pts[i]), V(*self.tail_pts[i + 1])))
        bones += [(n, p, V(*h), V(*t)) for n, p, h, t in self.more_bones]
        self.arm = armature(self.name + "Armature", bones)
        self.bones = [b[0] for b in bones]
        skin(self.model, self.arm, ranges, self.bone_of, soft={"skin": w})

    # --- the four clips ---
    def clips(self, attack="smash", death="back", base=None, hover=0.0, extra=None):
        """attack: smash (right arm overhead), lash (left arm across), thrust (right arm lunge), cast (both arms).
        death: back (falls on its back), kneel (sinks to the knees and slumps) or sink (legless: drops and folds).
        extra: {clip name: {frame: {bone: (rx, ry, rz) or (x, y, z, rx, ry, rz)}}} adds offsets for more_bones or overrides. base: {bone: (rx, ry, rz)}
        changes the stance all clips share. hover lifts the figure off the ground while it lives."""
        S, J, arm = self.S, self.J, self.arm
        BASE = {b: {"rot": (0, 0, 0), "loc": (0, 0, 0)} for b in self.bones if b != "root"}
        stance = {"upperarm.L": (0, 14, 0), "upperarm.R": (0, -14, 0), "forearm.L": (-14, 0, 0), "forearm.R": (-14, 0, 0),
                  "hand.R": (30, 0, 0), "chest": (3, 0, 0), "head": (2, 0, 0)}
        if hover and self.legs:
            stance.update({"foot.L": (50, 0, 0), "foot.R": (55, 0, 0), "shin.L": (12, 0, 0), "shin.R": (20, 0, 0), "thigh.R": (-12, 0, 0)})
        if hover:
            BASE["hips"]["loc"] = self.V(0, 0, hover)
        stance.update(base or {})
        for b, rot in stance.items():
            BASE[b]["rot"] = rot

        def K(_k=1.0, **d):      # the stance plus offsets; a 6-tuple also moves the bone (x, y, z first)
            pose = {b: dict(v) for b, v in BASE.items()}
            for key, val in d.items():
                names = [key + ".L", key + ".R"] if key in ("thigh", "shin", "foot") else [key.replace("_", ".")]
                for b in names:
                    if b not in pose:
                        continue
                    rot, loc, v = pose[b]["rot"], pose[b]["loc"], val
                    if len(v) == 6:
                        loc = tuple(loc[i] + v[i] * S * _k for i in range(3)); v = v[3:]
                    pose[b] = {"rot": tuple(rot[i] + v[i] * _k for i in range(3)), "loc": loc}
            return pose

        def ABS(**d):            # the stance with whole bones replaced: (rx, ry, rz) or (x, y, z, rx, ry, rz)
            pose = {b: dict(v) for b, v in BASE.items()}
            for key, v in d.items():
                b = key.replace("_", ".")
                if b in pose:
                    pose[b] = {"rot": tuple(v[-3:]), "loc": self.V(*v[:3]) if len(v) == 6 else (0, 0, 0)}
            return pose

        extra = extra or {}
        import aivlib as _lib
        lib_clip = _lib.clip
        def clip(arm, name, keys):     # merges `extra` offsets into the standard keys of this clip
            for f, d in extra.get(name, {}).items():
                near = keys.get(f) or keys[min(keys, key=lambda k: abs(k - f))]
                pose = {b: dict(v) for b, v in near.items()}
                for key, v in d.items():
                    b = key.replace("_", ".")
                    if b not in pose:
                        continue
                    loc = pose[b]["loc"]
                    if len(v) == 6:
                        loc = tuple(loc[i] + v[i] * S for i in range(3)); v = v[3:]
                    pose[b] = {"rot": tuple(pose[b]["rot"][i] + v[i] for i in range(3)), "loc": loc}
                keys[f] = pose
            return lib_clip(arm, name, keys)
        thigh, shin = _len(J["hip"], J["knee"]), _len(J["knee"], J["ankle"])
        leg = (thigh + shin) / 0.9
        bob = 0.05 if hover else 0.015
        clip(arm, "Idle", {
            0:  K(tail1=(0, 0, -6), tail2=(0, 0, -8), tail3=(0, 0, -8)),
            30: K(chest=(3, 0, 1.5), spine=(2, 0, 0), head=(-3, 0, -4), hips=(0, 0, -bob, 0, 0, 0), upperarm_L=(0, 3, 0),
                  upperarm_R=(-3, -3, 0), forearm_L=(-4, 0, 0), forearm_R=(-5, 0, 0), tail1=(0, 0, 6), tail2=(0, 0, 8), tail3=(0, 0, 8)),
            60: K(tail1=(0, 0, -6), tail2=(0, 0, -8), tail3=(0, 0, -8)),
        })
        if attack == "smash":
            hit = dict(chest=(24, 0, 10), spine=(12, 0, 4), head=(-14, 0, -6), hips=(0, -0.05, -0.065 * leg, 0, 0, 0), upperarm_R=(-50, 14, 0),
                       forearm_R=(6, 0, 0), hand_R=(15, 0, 0), upperarm_L=(25, 10, 0), thigh=(-25, 0, 0), shin=(40, 0, 0), foot=(-15, 0, 0), tail1=(0, 0, 15))
            clip(arm, "Attack", {0: K(), 11: K(chest=(-18, 0, -14), spine=(-10, 0, -6), head=(6, 0, 10), upperarm_R=(-150, 7, 0), forearm_R=(-30, 0, 0),
                                              hand_R=(-40, 0, 0), upperarm_L=(-25, 10, 0), tail1=(0, 0, -15)),
                                 16: K(**hit), 21: K(0.92, **hit), 36: K()})
        elif attack == "lash":
            hit = dict(chest=(22, 0, 18), spine=(12, 0, 8), head=(-18, 0, -8), hips=(0, -0.06, -0.04 * leg, 0, 0, 0), upperarm_L=(-62, 16, 0),
                       forearm_L=(6, 0, 0), hand_L=(25, 0, 0), thigh=(-18, 0, 0), shin=(30, 0, 0), foot=(-12, 0, 0), tail1=(0, 0, -15))
            clip(arm, "Attack", {0: K(), 10: K(chest=(-18, 0, -20), spine=(-8, 0, -10), head=(-2, 0, 14), upperarm_L=(-130, -4, 0), forearm_L=(-41, 0, 0),
                                              upperarm_R=(15, -6, 0), tail1=(0, 0, 15)),
                                 15: K(**hit), 20: K(0.9, **hit), 33: K()})
        elif attack == "thrust":
            hit = dict(chest=(14, 0, 24), spine=(6, 0, 10), head=(-8, 0, -18), hips=(0, -0.14, -0.03 * leg, 0, 0, 0), upperarm_R=(-78, 10, 0),
                       forearm_R=(10, 0, 0), hand_R=(29, 0, 0), upperarm_L=(30, 12, 0), thigh=(-12, 0, 0), shin=(20, 0, 0), foot=(-8, 0, 0))
            clip(arm, "Attack", {0: K(), 8: K(chest=(-6, 0, -22), spine=(0, 0, -10), head=(0, 0, 15), hips=(0, 0.06, -0.02, 0, 0, 0), upperarm_R=(35, 5, 0),
                                             forearm_R=(-75, 0, 0), hand_R=(-30, 0, 0)),
                                 13: K(**hit), 17: K(0.93, **hit), 30: K()})
        else:   # cast
            hit = dict(chest=(14, 0, 0), spine=(8, 0, 0), head=(-10, 0, 0), hips=(0, -0.04, -0.02, 0, 0, 0), upperarm_L=(-80, 8, 0), upperarm_R=(-80, -8, 0),
                       forearm_L=(8, 0, 0), forearm_R=(8, 0, 0), hand_L=(-40, 0, 0))
            clip(arm, "Attack", {0: K(), 12: K(chest=(-12, 0, 0), spine=(-6, 0, 0), head=(-8, 0, 0), hips=(0, 0.03, 0.02, 0, 0, 0), upperarm_L=(-150, -10, 0),
                                              upperarm_R=(-150, 10, 0), forearm_L=(-30, 0, 0), forearm_R=(-30, 0, 0)),
                                 18: K(**hit), 26: K(0.95, **hit), 40: K()})
        hurt = dict(chest=(-18, 0, 12), spine=(-8, 0, 5), head=(-16, 0, -10), hips=(0, 0.09, -0.01, 0, 0, 0), upperarm_L=(-28, -10, 0),
                    forearm_L=(-25, 0, 0), upperarm_R=(12, -18, 0), tail1=(10, 0, 0))
        clip(arm, "Hurt", {0: K(), 4: K(**hurt), 9: K(0.35, **hurt), 15: K()})
        hz = J["hips"][2]
        stagger = K(chest=(-14, 0, 6), spine=(-8, 0, 0), head=(-20, 0, 0), hips=(0, 0.1, 0, -8, 0, 0), upperarm_L=(-40, -14, 0), upperarm_R=(-30, -16, 0))
        if death == "sink":
            fold = dict(spine=(28, 0, 4), chest=(34, 0, 6), head=(38, 0, 8), upperarm_L=(-20, 24, 0), forearm_L=(-10, 0, 0), upperarm_R=(-10, -8, 0),
                        hand_R=(0, 0, -70), tail1=(80, 0, 0), tail2=(8, 0, 20), tail3=(0, 0, 25))
            z = -(hz - 0.28)
            D = ABS(hips=(0, 0, z, 6, 0, 0), **fold)
            clip(arm, "Death", {0: K(), 8: stagger, 26: ABS(hips=(0, 0, z + 0.1, 0, 0, 0), head=(20, 0, 0), tail1=(70, 0, 0)), 40: D, 50: D})
        elif death == "back":
            z = -(hz - self.R["chest"][1] * 0.5 - 0.1)
            down = dict(spine=(0, 0, 0), chest=(-4, 0, 4), head=(4, 0, 25), upperarm_L=(20, -35, 0), upperarm_R=(20, 30, 0), forearm_L=(10, 0, 0),
                        forearm_R=(5, 0, 0), hand_R=(0, 0, -80), thigh_L=(22, 0, -12), thigh_R=(26, 0, 14), shin_L=(-8, 0, 0), shin_R=(-12, 0, 0),
                        foot_L=(-30, 0, 0), foot_R=(-35, 0, 0))
            D = ABS(hips=(0, 0.5 * hz, z, -88, 0, 0), **down)
            clip(arm, "Death", {0: K(), 8: stagger, 24: D, 28: ABS(hips=(0, 0.5 * hz, z + 0.07, -84, 0, 0), **down), 33: D, 45: D})
        else:
            z = -(hz - thigh - 0.04)
            kneel = dict(thigh_L=(-6, 0, 0), thigh_R=(-10, 0, 0), shin_L=(96, 0, 0), shin_R=(100, 0, 0), foot_L=(40, 0, 0), foot_R=(40, 0, 0))
            slump = dict(spine=(30, 0, 3), chest=(38, 0, 5), head=(40, 0, 6), upperarm_L=(-25, 26, 0), forearm_L=(-10, 0, 0), upperarm_R=(-10, -8, 0),
                         tail1=(-10, 0, 25), tail2=(0, 0, 25))
            D = ABS(hips=(0, -0.04, z - 0.02, 0, 0, 0), **kneel, **slump)
            clip(arm, "Death", {0: K(), 8: stagger, 24: ABS(hips=(0, -0.04, z, 0, 0, 0), head=(22, 0, 0), upperarm_L=(0, 24, 0), **kneel), 42: D, 54: D})

    def export(self, out):
        export_glb(out, [self.arm, self.model], ground=getattr(self, "ground", None))
