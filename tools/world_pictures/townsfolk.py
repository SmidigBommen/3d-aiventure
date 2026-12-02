"""The people of Rivermeet: figures that stand in a scene and play their Idle clip.
Run: blender -b --factory-startup --python tools/world_pictures/townsfolk.py -- OUT.glb ROLE
ROLE: merchant, fisher, dockhand, guard, townswoman, elder, child. About 1.75 m tall (the child 1.15 m), facing -Y."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivbiped import *

args = sys.argv[sys.argv.index("--") + 1:]
out, role = args[0], args[1]
reset()
SKINS = dict(merchant="#e0b89a", fisher="#c89a78", dockhand="#b88660", guard="#d8ac8c", townswoman="#e4c0a4", elder="#d8b8a0", child="#e8c4a8")
LOOK = dict(merchant=("#7a3a34", "#4a2a26", 0.93), fisher=("#4a6a7a", "#3a4a4a", 0.92), dockhand=("#8a7a5a", "#5a4a3a", 0.96), guard=("#2f6f7a", "#3a3a44", 0.95),
            townswoman=("#5a7a4a", "#3f5a3a", 0.89), elder=("#6a5a6a", "#4a3f4a", 0.88), child=("#b8863a", "#6a4a2a", 0.6))
if role not in LOOK:
    raise SystemExit("unknown role " + role)
MAIN, DARK, S = LOOK[role]; SKIN = SKINS[role]
R = dict(chest=(0.46, 0.3, 0.42), pelvis=(0.4, 0.28, 0.32), waist=(0.15, 0.13), upperarm=(0.07, 0.06), forearm=(0.06, 0.05), hand=(0.1, 0.12, 0.16),
         thigh=(0.12, 0.09), shin=(0.09, 0.07), foot=(0.15, 0.3, 0.12), neck=(0.06, 0.055), head=(0.24, 0.26, 0.29), shoulder=0.17)
if role == "merchant":
    R.update(chest=(0.54, 0.38, 0.46), waist=(0.2, 0.19), belly=((0.5, 0.42, 0.44), (0, -0.06, 1.16)))
if role == "dockhand":
    R.update(chest=(0.56, 0.34, 0.46), upperarm=(0.09, 0.075), forearm=(0.075, 0.06), shoulder=0.2)
if role == "child":
    R.update(head=(0.3, 0.32, 0.34))
b = Biped(role, S=S, C=dict(main=MAIN, dark=DARK, light=MAIN, head=SKIN, hand=SKIN), R=R)
b.body()
base, extra = {}, {}
for s, n in SIDES:
    b.HB("eye." + n, (0.035, 0.02, 0.03), "#2a2420", (s * 0.06, -0.15, 1.76), "head")
b.HB("belt", (0.44, 0.32, 0.07), "#3a2a1e", (0, 0, 1.05), "hips", bevel=0.015)
if role == "merchant":      # an apron over a red doublet, a flat cap, a hand that sells
    b.HB("apron", (0.44, 0.04, 0.7), "#e0d8c0", (0, -0.31, 0.98), "spine", rot=(-4, 0, 0)); b.HB("apron_bib", (0.3, 0.04, 0.3), "#e0d8c0", (0, -0.25, 1.42), "chest", rot=(12, 0, 0))
    b.HR("cap", (0.34, 0.36, 0.14), "#3a4a6a", (0, -0.02, 1.9), "head", seed=2, cuts=6); b.E("moustache", (0.16, 0.05, 0.05), "#4a3426", (0, -0.16, 1.68), "head")
    base = {"upperarm.R": (-30, -14, 0), "forearm.R": (-70, 0, 0), "upperarm.L": (0, 22, 0), "forearm.L": (-30, 0, 0)}
    extra = {"Idle": {15: {"forearm_R": (-18, 0, 0), "hand_R": (0, 0, 25), "head": (0, 0, 10)}, 45: {"forearm_R": (10, 0, 0), "hand_R": (0, 0, -20), "head": (4, 0, -8)}}}
elif role == "fisher":      # a straw hat, a rod over the water
    b.hard(prism("hat_brim", 0.34 * S, 0.3 * S, 0.03 * S, "#c9a94e", n=10, loc=b.V(0, -0.02, 1.9)), "head"); b.hard(prism("hat", 0.17 * S, 0.12 * S, 0.14 * S, "#c9a94e", n=8, loc=b.V(0, -0.02, 1.92)), "head")
    hx, hy, hz = b.hand(-1)
    b.HL("rod", (hx, hy + 0.25, hz - 0.1), (hx, hy - 2.3, hz + 1.3), 0.018, 0.006, "#6b5a48", "hand.R", n=4); b.HL("line", (hx, hy - 2.3, hz + 1.3), (hx, hy - 2.5, hz - 0.6), 0.004, 0.004, "#d8d8d0", "hand.R", n=3)
    b.HB("boot.L", (0.17, 0.2, 0.34), "#3a2a1e", (0.11, 0.02, 0.3), "shin.L"); b.HB("boot.R", (0.17, 0.2, 0.34), "#3a2a1e", (-0.11, 0.02, 0.3), "shin.R")
    base = {"upperarm.R": (-38, -8, 0), "forearm.R": (-40, 0, 0), "hand.R": (0, 0, 0)}
    extra = {"Idle": {30: {"forearm_R": (-6, 0, 0), "head": (6, 0, 0)}}}
elif role == "dockhand":    # bare arms, a sack on the shoulder
    b.paint("upperarm", SKIN); b.paint("forearm", SKIN); b.paint("shoulder", SKIN)
    b.HR("sack", (0.5, 0.75, 0.42), "#a89a78", (0.3, 0.05, 1.72), "chest", seed=5, cuts=7); b.HR("headcloth", (0.3, 0.32, 0.14), "#8a3a34", (0, 0, 1.9), "head", seed=3, cuts=5)
    base = {"upperarm.L": (-150, 10, 0), "forearm.L": (-50, 0, 0), "chest": (6, 0, -4), "head": (4, 0, -12)}
    extra = {"Idle": {30: {"chest": (2, 0, 2), "hips": (0, 0, -0.01, 0, 0, 0)}}}
elif role == "guard":       # the town's teal tabard, a kettle hat, a spear
    b.HB("tabard", (0.4, 0.04, 0.9), "#2f6f7a", (0, -0.21, 1.05), "spine"); b.HB("tabard_back", (0.4, 0.04, 0.9), "#2f6f7a", (0, 0.2, 1.05), "spine"); b.HB("badge", (0.14, 0.02, 0.16), "#e8dcc0", (0, -0.24, 1.4), "chest")
    b.hard(prism("helm_brim", 0.33 * S, 0.3 * S, 0.04 * S, "#9aa0a8", n=10, loc=b.V(0, -0.02, 1.86)), "head"); b.hard(prism("helm", 0.2 * S, 0.1 * S, 0.14 * S, "#9aa0a8", n=8, loc=b.V(0, -0.02, 1.9)), "head")
    top = b.staff(height=2.35, col="#6b5a48"); b.HP("spear_tip", 0.05, 0.3, "#c0c4cc", top, (0, 0, 0), "hand.R")
    base = {"upperarm.R": (-25, -10, 0), "forearm.R": (-55, 0, 0), "hand.R": (0, 0, 0), "upperarm.L": (0, 10, 0)}
    extra = {"Idle": {20: {"head": (0, 0, 18)}, 40: {"head": (0, 0, -18)}}}
elif role == "townswoman":  # a long skirt, a headscarf, a basket on the arm
    b.skirt("skirt", 10, 0.92, MAIN, DARK, radius=(0.22, 0.2), top=1.04, taper=1.5, flare=9, width=0.2)
    b.HR("scarf", (0.3, 0.32, 0.26), "#e0d8c0", (0, 0.03, 1.82), "head", seed=4, cuts=6); b.HB("apron", (0.32, 0.03, 0.6), "#e0d8c0", (0, -0.33, 0.78), "hips", rot=(-12, 0, 0))
    b.hard(prism("basket", 0.14 * S, 0.2 * S, 0.2 * S, "#b08a4a", n=8, loc=b.V(0.36, -0.3, 1.0)), "forearm.L"); b.HR("bread", (0.2, 0.14, 0.1), "#c8a060", (0.36, -0.3, 1.22), "forearm.L", seed=1, cuts=5)
    base = {"upperarm.L": (-10, 12, 0), "forearm.L": (-45, 0, 0), "upperarm.R": (0, -10, 0)}
    extra = {"Idle": {30: {"head": (0, 0, 14), "chest": (0, 0, 5)}}}
elif role == "elder":       # bent over a stick, a hood and a white beard
    b.skirt("robe", 9, 0.9, MAIN, DARK, radius=(0.2, 0.18), top=1.04, taper=1.3, flare=7, width=0.2)
    b.HR("hood", (0.32, 0.34, 0.3), DARK, (0, 0.04, 1.8), "head", seed=6, cuts=6); b.hard(prism("beard", 0.1 * S, 0.02 * S, 0.3 * S, "#e8e4dc", n=5, loc=b.V(0, -0.15, 1.68), rot=(180, 0, 0)), "head")
    b.staff(height=1.35, col="#5a4636")
    base = {"spine": (10, 0, 0), "chest": (16, 0, 0), "head": (-12, 0, 0), "upperarm.R": (-40, -8, 0), "forearm.R": (-30, 0, 0), "hand.R": (0, 0, 0)}
    extra = {"Idle": {30: {"head": (5, 0, 8), "chest": (2, 0, 0)}}}
else:                       # child: a mop of hair, a wooden sword
    b.HR("hair", (0.34, 0.36, 0.22), "#6a4a2a", (0, 0.02, 1.86), "head", seed=8, cuts=6)
    b.sword(length=0.6, width=0.05, col="#8a6a48", hilt="#6b5240")
    base = {"upperarm.R": (-30, -10, 0), "forearm.R": (-40, 0, 0)}
    extra = {"Idle": {15: {"upperarm_R": (-40, 0, 0), "forearm_R": (-20, 0, 0), "chest": (0, 0, 10)}, 45: {"upperarm_R": (10, 0, 0), "chest": (0, 0, -8), "hips": (0, 0, 0.03, 0, 0, 0)}}}
b.finish()
b.clips(attack="smash", death="kneel", base=base, extra=extra)
b.export(out)
print("PERSON", role, sum(len(p.vertices) - 2 for p in b.model.data.polygons), "triangles")
