"""Blender script: renders one thumbnail per exported glTF model, to check the export and to choose models.
Run: blender -b --factory-startup --python fvp_thumbs.py -- MODELDIR OUTDIR [--size 256] [--match REGEX]"""
import bpy, sys, os, re, math, mathutils
args = sys.argv[sys.argv.index("--") + 1:]
src, out = args[0], args[1]
size = int(args[args.index("--size") + 1]) if "--size" in args else 256
match = re.compile(args[args.index("--match") + 1]) if "--match" in args else None
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'TEXTURE'
sc.render.resolution_x = sc.render.resolution_y = size
sc.render.film_transparent = False
sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.25, 0.27, 0.3)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
done = 0
for f in sorted(os.listdir(src)):
    if not f.endswith(".gltf") or (match and not match.search(f)): continue
    bpy.ops.import_scene.gltf(filepath=os.path.join(src, f))
    objs = [o for o in bpy.context.selected_objects]
    pts = [o.matrix_world @ mathutils.Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
    lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
    centre = (lo + hi) / 2; r = max((hi - lo).length / 2, 0.05)
    d = mathutils.Vector((0.8, -1.0, 0.55)).normalized()
    cam.location = centre + d * r * 2.6
    cam.rotation_euler = (centre - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_start = r * 0.05; cam.data.clip_end = r * 10
    sc.render.filepath = os.path.join(out, f[:-5] + ".png")
    bpy.ops.render.render(write_still=True)
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    done += 1
print("THUMBS", done)
