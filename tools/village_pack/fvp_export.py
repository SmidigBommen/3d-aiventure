"""Blender script: exports every model of the Fantastic Village Pack .blend as its own glTF file with
shared textures, and writes a catalogue.

Run: blender -b --disable-autoexec PACK.blend --python fvp_export.py -- OUTDIR [--max-texture 1024] [--only NAME,NAME]

OUTDIR gets NAME.gltf + NAME.bin per model, textures/*.webp shared by all of them, and catalogue.json
(name, collection, triangles, size in metres as width/depth/height, materials, children). Collision
meshes and LOD1/LOD2 meshes are left out. Each model is exported with its pivot at the origin, Y up.
"""
import bpy, sys, json, os, re

args = sys.argv[sys.argv.index("--") + 1:]
out = args[0]
opt = lambda name, default: args[args.index(name) + 1] if name in args else default
max_tex = int(opt("--max-texture", "1024"))
only = set(opt("--only", "").split(",")) - {""}
os.makedirs(out, exist_ok=True)

for img in bpy.data.images:
    w, h = img.size
    if max(w, h) > max_tex:
        f = max_tex / max(w, h)
        img.scale(max(1, int(w * f)), max(1, int(h * f)))

# Materials as a web renderer needs them: matt surfaces (the file has roughness 0 on most), a cut-out
# where the texture has transparent pixels, and back faces only where a surface is a single sheet.
import numpy
TWO_SIDED = re.compile(r"cloth|flags|laundry|paper|leather|rope|chains|rooftiles|plants|grass|potplants|hay")
cutouts = []
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        continue
    metal = "metal" in m.name
    if "_E" not in m.name:
        bsdf.inputs["Metallic"].default_value = 0.6 if metal else 0.0
        bsdf.inputs["Roughness"].default_value = 0.55 if metal else 0.9
    tex = next((n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
    cut = False
    if tex and tex.image.channels == 4:
        alpha = numpy.array(tex.image.pixels[:], dtype=numpy.float32)[3::4]
        cut = float((alpha < 0.5).mean()) > 0.01
    if cut:
        m.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        m.blend_method = 'CLIP'; m.alpha_threshold = 0.5
        cutouts.append(m.name)
    m.use_backface_culling = not (cut or TWO_SIDED.search(m.name))
print("CUTOUTS", cutouts)

skip = re.compile(r"Collision|^UCX|_LOD[12]$|\.\d{3}$")
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and not skip.search(o.name)]
roots = [o for o in meshes if o.parent is None or o.parent not in meshes]
if only:
    roots = [o for o in roots if o.name in only]

def family(o):
    return [o] + [c for child in o.children if child in meshes for c in family(child)]

def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

catalogue = []
for root in sorted(roots, key=lambda o: o.name):
    parts = family(root)
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts:
        p.hide_set(False); p.hide_viewport = False; p.hide_select = False
        if p.name not in bpy.context.view_layer.objects:
            bpy.context.scene.collection.objects.link(p)
        p.select_set(True)
    bpy.context.view_layer.objects.active = root
    keep = root.location.copy()
    root.location = (0, 0, 0)
    bpy.context.view_layer.update()
    name = re.sub(r"_LOD0$", "", root.name)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + ".gltf"), export_format='GLTF_SEPARATE', use_selection=True,
                              export_texture_dir="textures", export_image_format='WEBP', export_image_quality=82,
                              export_apply=True, export_yup=True, export_animations=False, export_skins=False,
                              export_cameras=False, export_lights=False, export_tangents=False)
    corners = [root.matrix_world.inverted() @ (p.matrix_world @ __import__("mathutils").Vector(c)) for p in parts for c in p.bound_box]
    lo = [min(c[i] for c in corners) for i in range(3)]; hi = [max(c[i] for c in corners) for i in range(3)]
    s = root.scale
    catalogue.append({
        "name": name,
        "collection": sorted(c.name for c in root.users_collection)[0] if root.users_collection else "",
        "triangles": sum(tris(p) for p in parts),
        "size": [round((hi[0] - lo[0]) * s[0], 2), round((hi[1] - lo[1]) * s[1], 2), round((hi[2] - lo[2]) * s[2], 2)],
        "ground": round(lo[2] * s[2], 2),
        "materials": sorted({m.material.name for p in parts for m in p.material_slots if m.material}),
        "parts": [p.name for p in parts[1:]],
    })
    root.location = keep

# The exporter writes a transparent texture as a blended material; a cut-out sorts correctly and is cheaper.
for entry in catalogue:
    path = os.path.join(out, entry["name"] + ".gltf")
    g = json.load(open(path))
    for m in g.get("materials", []):
        if m.get("alphaMode") == "BLEND":
            m["alphaMode"] = "MASK"; m["alphaCutoff"] = 0.5
        if m["name"] in cutouts:
            m.setdefault("pbrMetallicRoughness", {})["roughnessFactor"] = 0.9
    json.dump(g, open(path, "w"), separators=(",", ":"))

if not only:
    json.dump(catalogue, open(os.path.join(out, "catalogue.json"), "w"), indent=1)
print("EXPORTED", len(catalogue))
