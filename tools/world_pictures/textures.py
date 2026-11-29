"""Ground and floor textures that repeat without a seam, rendered straight down from modelled stones, planks and leaves.
Run: blender -b --factory-startup --python tools/world_pictures/textures.py -- OUTDIR [--size 512]
Writes cobble.jpg (2 m per repeat), planks.jpg (2 m), grass.jpg (4 m), forest_floor.jpg (4 m), dirt.jpg (3 m)."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import aivlib
from aivlib import *

args = sys.argv[sys.argv.index("--") + 1:]
outdir = args[0]; size = int(args[args.index("--size") + 1]) if "--size" in args else 512
os.makedirs(outdir, exist_ok=True)


def strokes(name, tile, count, palette, length, width, seed, lift=0.02):
    """count flat strokes (blades, leaves, crumbs) in random directions, repeated around the tile so the edges match."""
    rnd = random.Random(seed); bm = bmesh.new(); layer = bm.loops.layers.float_color.new(COL)
    cols = [lin(c) for c in palette]
    for i in range(count):
        x, y, a = rnd.uniform(0, tile), rnd.uniform(0, tile), rnd.uniform(0, math.tau)
        ln, w, z = rnd.uniform(*length), rnd.uniform(*width), rnd.uniform(0.001, lift)
        c = rnd.choice(cols); k = rnd.uniform(0.8, 1.15); tilt = rnd.uniform(-0.03, 0.03)
        dx, dy = math.cos(a) * ln / 2, math.sin(a) * ln / 2; px, py = -math.sin(a) * w / 2, math.cos(a) * w / 2
        for ox in (-tile, 0, tile):
            for oy in (-tile, 0, tile):
                X, Y = x + ox - tile / 2, y + oy - tile / 2
                vs = [bm.verts.new((X - dx, Y - dy, z)), bm.verts.new((X + px, Y + py, z + tilt)), bm.verts.new((X + dx, Y + dy, z)), bm.verts.new((X - px, Y - py, z - tilt))]
                f = bm.faces.new(vs)
                for l in f.loops:
                    l[layer] = (c[0] * k, c[1] * k, c[2] * k, 1)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); me.materials.append(stone_material())
    return ob


def stones(tile, n, size_range, palette, seed, height=0.1):
    rnd = random.Random(seed); cell = tile / n; made = []
    for i in range(n):
        for j in range(n):
            x, y = (i + 0.5) * cell + rnd.uniform(-0.12, 0.12) * cell, (j + 0.5) * cell + rnd.uniform(-0.12, 0.12) * cell
            s = rnd.uniform(*size_range) * cell; c = rnd.choice(palette); yaw = rnd.uniform(0, 360); sd = rnd.randint(0, 9999)
            for ox in (-tile, 0, tile):
                for oy in (-tile, 0, tile):
                    if abs(x + ox - tile / 2) > tile * 0.75 or abs(y + oy - tile / 2) > tile * 0.75:
                        continue
                    made.append(rock("stone", (s, s * rnd.uniform(0.8, 1.0), height * 2), c, seed=sd, cuts=5, loc=(x + ox - tile / 2, y + oy - tile / 2, 0), rot=(0, 0, yaw), vary=0.1))
    return made


def shoot(name, tile, base):
    sc = bpy.context.scene
    box("base", (tile * 3, tile * 3, 0.02), base, loc=(0, 0, -0.03), vary=0)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = tile; cam.location = (0, 0, 10)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", 'SUN')); sun.data.energy = 3.0; sun.data.angle = math.radians(20)
    sun.rotation_euler = (math.radians(38), 0, math.radians(30)); sc.collection.objects.link(sun)
    w = bpy.data.worlds.new("w"); w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.58, 0.65, 1); sc.world = w
    sc.render.engine = 'BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples = 32; sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x = sc.render.resolution_y = size
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 88
    sc.render.filepath = os.path.join(outdir, name + ".jpg")
    bpy.ops.render.render(write_still=True)
    print("EXPORTED", sc.render.filepath)


reset(); stones(2.0, 6, (1.2, 1.38), ["#8f8a82", "#7d786f", "#9a9186", "#86807a", "#746f6a"], 1); shoot("cobble", 2.0, "#2f2b27")
reset()
rnd = random.Random(2)
for i in range(-8, 16):
    box(f"plank{i}", (0.235, 6.0, 0.04), rnd.choice(["#8a6a48", "#7d5f40", "#94734f", "#735639"]), loc=(i * 0.25 - 0.875, 0, 0), vary=0.0, bevel=0.006, seed=i)
    for k in range(2):   # knots and scuffs; the same on every repeat because y is fixed per plank
        box(f"mark{i}_{k}", (0.03 + 0.05 * rnd.random(), 0.06 + 0.2 * rnd.random(), 0.002), "#5e452e", loc=(((i % 8) - 3.5) * 0.25 + rnd.uniform(-0.07, 0.07), rnd.uniform(-1, 1), 0.021), vary=0.1)
shoot("planks", 2.0, "#241a12")
reset(); strokes("grass", 4.0, 5200, ["#4f7a3a", "#5d8a42", "#6a9a4a", "#446b33", "#7aa552"], (0.12, 0.3), (0.02, 0.045), 4); shoot("grass", 4.0, "#3d5f30")
reset()
strokes("litter", 4.0, 2600, ["#5a4a32", "#6b5638", "#4a3d2a", "#58603a", "#7a6040"], (0.1, 0.28), (0.03, 0.07), 5)
strokes("leaves", 4.0, 700, ["#8a5a2a", "#a06a2c", "#6f7a3a", "#7a4a26"], (0.1, 0.16), (0.07, 0.1), 6, lift=0.04)
strokes("twigs", 4.0, 160, ["#3a2c20", "#4a3828"], (0.3, 0.7), (0.012, 0.02), 7, lift=0.05)
shoot("forest_floor", 4.0, "#3f3424")
reset()
strokes("dirt", 3.0, 2600, ["#8a7052", "#7a6248", "#96795a", "#6e583f"], (0.1, 0.35), (0.04, 0.1), 8)
stones(3.0, 5, (0.12, 0.3), ["#8f8a82", "#7d786f"], 9, height=0.03)
shoot("dirt", 3.0, "#7a6248")
