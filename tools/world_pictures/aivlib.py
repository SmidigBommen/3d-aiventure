"""Helpers for asset scripts that run inside Blender (blender -b --python assets/NAME.py -- OUT.glb).

Conventions: metres, Z up, the model faces -Y (glTF +Z after export), feet on z = 0.
Colour lives in one corner colour attribute "Col" drawn by one shared material, so a model is one
draw call; glowing parts use extra emissive materials. Primitives bake their transform into the mesh.
"""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Euler, Quaternion
from mathutils.bvhtree import BVHTree

COL = "Col"

# The story's colour code. A glow on a model always means one of these powers and nothing else:
# the five shards of the Crown by province, and violet for Malachar's corruption (the Shadowfell).
GLOW = {"woods": "#63ff6e", "fire": "#ff3d14", "water": "#2f9bff", "air": "#d6f1ff", "earth": "#ffc23a", "void": "#9a5cff"}


def lin(hexs):
    """'#rrggbb' (sRGB) -> linear RGBA."""
    h = hexs.lstrip("#")
    def f(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(h[0:2]), f(h[2:4]), f(h[4:6]), 1.0)


def reset(fps=30):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = fps


def stone_material():
    m = bpy.data.materials.get("surface")
    if m:
        return m
    m = bpy.data.materials.new("surface"); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    vc = nt.nodes.new("ShaderNodeVertexColor"); vc.layer_name = COL
    nt.links.new(vc.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.95; b.inputs["Metallic"].default_value = 0
    return m


def glow_material(name, hexs, strength=4.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(hexs)
    b.inputs["Emission Color"].default_value = lin(hexs)
    # above 2 the colour clips to white in the game and the colour code can no longer be read
    b.inputs["Emission Strength"].default_value = min(strength, 2.0)
    return m


def _finish(bm, name, color, loc, rot, vary, seed, material):
    bmesh.ops.transform(bm, matrix=Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4(), verts=bm.verts)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    layer = bm.loops.layers.float_color.new(COL)
    rnd = random.Random(seed)
    base = lin(color) if isinstance(color, str) else color
    for f in bm.faces:
        k = 1 + rnd.uniform(-vary, vary)
        for l in f.loops:
            l[layer] = (base[0] * k, base[1] * k, base[2] * k, 1)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    me.materials.append(material or stone_material())
    return ob


def box(name, size, color, loc=(0, 0, 0), rot=(0, 0, 0), taper=1.0, bevel=0.0, vary=0.05, seed=0, material=None):
    """Box centred on its origin; taper scales the top face in x and y."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES')
    return _finish(bm, name, color, loc, rot, vary, seed, material)


def prism(name, r1, r2, h, color, n=6, tip=0.0, loc=(0, 0, 0), rot=(0, 0, 0), vary=0.05, seed=0, material=None):
    """n-sided column standing on its origin, radius r1 at the base and r2 at the top; tip adds a point of that height."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r1, radius2=r2, depth=h)
    bmesh.ops.translate(bm, vec=(0, 0, h / 2), verts=bm.verts)
    if tip:
        top = max(bm.faces, key=lambda f: f.calc_center_median().z)
        res = bmesh.ops.poke(bm, faces=[top])
        res["verts"][0].co.z += tip
    return _finish(bm, name, color, loc, rot, vary, seed, material)


def rock(name, size, color, seed=0, cuts=9, loc=(0, 0, 0), rot=(0, 0, 0), vary=0.07, material=None):
    """Faceted boulder centred on its origin: a sphere sliced by random planes."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
    for _ in range(cuts):
        n = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized()
        d = rnd.uniform(0.30, 0.44)
        res = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * d, plane_no=n, clear_outer=True)
        edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.contextual_create(bm, geom=edges)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(12), verts=bm.verts[:], edges=bm.edges[:])
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    return _finish(bm, name, color, loc, rot, vary, seed, material)


def tint_up(ob, color, min_up=0.55, amount=0.85, seed=0, chance=1.0):
    """Blends a colour into faces that look upward (moss, snow, dust)."""
    rnd = random.Random(seed); c = lin(color)
    col = ob.data.color_attributes[COL].data
    for p in ob.data.polygons:
        if p.normal.z >= min_up and rnd.random() < chance:
            for li in p.loop_indices:
                o = col[li].color
                col[li].color = [o[i] + (c[i] - o[i]) * amount for i in range(3)] + [1]


def join(parts, name):
    """Joins objects into one. Returns the object and {part name: (first vertex, end vertex)}."""
    bm = bmesh.new(); ranges = {}; mats = []; face_mats = []
    for p in parts:
        start = len(bm.verts)
        bm.from_mesh(p.data)
        ranges[p.name] = (start, len(bm.verts))
        m = p.data.materials[0]
        if m not in mats:
            mats.append(m)
        face_mats += [mats.index(m)] * len(p.data.polygons)
    bm.faces.ensure_lookup_table()
    for f, mi in zip(bm.faces, face_mats):
        f.material_index = mi
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    for p in parts:
        bpy.data.objects.remove(p, do_unlink=True)
    return ob, ranges


def bake_light(ob, ao=0.65, reach=None, rays=24, floor=True, bottom=0.8, seed=1):
    """Darkens the colour attribute where the surface is enclosed (ambient occlusion, with the floor
    as an occluder) and towards the bottom of the model. Glowing materials are left alone."""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    tree = BVHTree.FromBMesh(bm); bm.free()
    zs = [v.co.z for v in me.vertices]; z0, z1 = min(zs), max(zs)
    reach = reach or (z1 - z0) * 0.25
    rnd = random.Random(seed)
    dirs = []
    while len(dirs) < rays:
        d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1)))
        if d.length > 1e-6:
            dirs.append(d.normalized())
    col = me.color_attributes[COL].data
    surface = [i for i, m in enumerate(me.materials) if m.name == "surface"]
    for p in me.polygons:
        if p.material_index not in surface:
            continue
        n = p.normal
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            o = co + n * 0.01 + (p.center - co) * 0.08
            hit = total = 0
            for d in dirs:
                w = d.dot(n)
                if w <= 0.05:
                    continue
                total += w
                if tree.ray_cast(o, d, reach)[0] is not None or (floor and d.z < -0.05 and (o.z - 0) / -d.z < reach):
                    hit += w
            k = (1 - ao * hit / total) * (bottom + (1 - bottom) * (co.z - z0) / max(z1 - z0, 1e-6))
            c = col[li].color
            col[li].color = (c[0] * k, c[1] * k, c[2] * k, 1)


# ---- rig and animation -------------------------------------------------------------------------

def armature(name, bones):
    """bones: [(name, parent or None, head, tail)] in armature space."""
    arm = bpy.data.objects.new(name, bpy.data.armatures.new(name))
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for n, parent, head, tail in bones:
        b = arm.data.edit_bones.new(n); b.head = head; b.tail = tail
        if parent:
            b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


def skin_rigid(ob, arm, ranges, part_bone):
    """Binds every part to exactly one bone (weight 1): no bending, parts move as solid pieces."""
    for part, (a, b) in ranges.items():
        bone = part_bone[part]
        g = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
        g.add(list(range(a, b)), 1.0, 'REPLACE')
    ob.parent = arm
    ob.modifiers.new("Armature", 'ARMATURE').object = arm


def _rot(deg):
    return Euler([math.radians(a) for a in deg]).to_matrix()


def clip(arm, name, keys):
    """Adds an animation clip. keys: {frame: {bone: spec}}; frame 0 starts every bone at rest unless given.
    spec is a dict with any of
      rot=(x, y, z)  degrees about the armature's axes, relative to the parent (+x leans forward)
      loc=(x, y, z)  metres along the armature's axes, relative to the parent
      to=(dx, dy, dz, rx, ry, rz)  absolute end pose: the bone's head moved by d and the bone turned by r
                     in armature space, whatever its parents do (for parts that fall apart).
    """
    sc = bpy.context.scene
    ad = arm.animation_data or arm.animation_data_create()
    act = bpy.data.actions.new(name); ad.action = act
    pbs = arm.pose.bones
    order = [b.name for b in arm.data.bones]   # parents first
    for pb in pbs:
        pb.rotation_mode = 'QUATERNION'
    frames = sorted(keys)

    def clear():
        for pb in pbs:
            pb.matrix_basis.identity()

    # absolute targets are resolved with every bone at its last-given 'to' pose
    final = {}
    for f in frames:
        for b, s in keys[f].items():
            if "to" in s:
                final[b] = s["to"]
    basis_abs = {}
    if final:
        clear()
        for b in order:
            if b in final:
                d = final[b]; rest = arm.data.bones[b].matrix_local
                m = Matrix.Translation(rest.translation + Vector(d[:3])) @ (_rot(d[3:]) @ rest.to_3x3()).to_4x4()
                pbs[b].matrix = m
                bpy.context.view_layer.update()
                basis_abs[b] = pbs[b].matrix_basis.copy()
        clear()

    for f in frames:
        specs = dict(keys[f])
        if f == frames[0]:
            for b in order:
                specs.setdefault(b, {})
        for b, s in specs.items():
            pb = pbs[b]; R = arm.data.bones[b].matrix_local.to_3x3()
            if "to" in s:
                pb.matrix_basis = basis_abs[b]
            else:
                q = (R.inverted() @ _rot(s.get("rot", (0, 0, 0))) @ R).to_quaternion()
                pb.rotation_quaternion = q
                pb.location = R.inverted() @ Vector(s.get("loc", (0, 0, 0)))
            pb.keyframe_insert("rotation_quaternion", frame=f)
            pb.keyframe_insert("location", frame=f)
    # keep quaternion signs continuous so interpolation takes the short way
    for fc_group in _quat_groups(act):
        prev = None
        n = len(fc_group[0].keyframe_points)
        for i in range(n):
            q = [fc.keyframe_points[i].co[1] for fc in fc_group]
            if prev and sum(a * b for a, b in zip(q, prev)) < 0:
                q = [-a for a in q]
                for fc, v in zip(fc_group, q):
                    kp = fc.keyframe_points[i]; kp.co[1] = v; kp.handle_left[1] = v; kp.handle_right[1] = v
            prev = q
        for fc in fc_group:
            fc.update()
    tr = ad.nla_tracks.new(); tr.name = name
    tr.strips.new(name, frames[0], act)
    ad.action = None
    clear()
    sc.frame_end = max(sc.frame_end, frames[-1])
    return act


def _quat_groups(act):
    groups = {}
    for fc in _fcurves(act):
        if fc.data_path.endswith("rotation_quaternion"):
            groups.setdefault(fc.data_path, []).append(fc)
    return [sorted(g, key=lambda fc: fc.array_index) for g in groups.values() if len(g) == 4]


def _fcurves(act):
    if hasattr(act, "layers") and act.layers:
        return [fc for layer in act.layers for strip in layer.strips for cb in strip.channelbags for fc in cb.fcurves]
    return list(act.fcurves)


DISTAL = ("hand", "foot", "tail", "horse.leg", "horse.tail")   # bones that are turned to lie on the floor


def ground_clips(arm, meshes, names=("Death",), parts=False, vanish=()):
    """Brings the last pose of the named clips onto the floor (z = 0), so a body that falls, kneels or folds
    rests on the ground and not in it.

    The body (every bone not named in DISTAL) is lifted as a whole until it touches the floor. Then each DISTAL
    bone (hands with their weapons, feet, tails) that still reaches under it is turned about its joint by the
    smallest angle that lays it on the floor. `parts=True` is for figures that fall apart: every bone's own
    piece is lifted by itself. Bones in `vanish` shrink to nothing at the floor (a mount that sinks away).
    The corrections grow from nothing at 15 % of the clip to full at 55 % (the fall itself) and are keyed on
    every frame. Returns {clip: {what was done}}."""
    import numpy as np
    sc = bpy.context.scene
    ad = arm.animation_data
    if not ad:
        return {}
    pbs = arm.pose.bones
    order = [bn.name for bn in arm.data.bones]                       # parents first
    was_nla, was_frame = ad.use_nla, sc.frame_current
    ad.use_nla = False
    inv_world = arm.matrix_world.inverted()

    # which bone each vertex follows most
    owner = []
    for ob in meshes:
        names_of = {g.index: g.name for g in ob.vertex_groups}
        for v in ob.data.vertices:
            gs = [(g.weight, names_of[g.group]) for g in v.groups if names_of.get(g.group) in pbs]
            owner.append(max(gs)[1] if gs else "")
    owner = np.array(owner)

    def positions():                                                 # armature space, all meshes
        dg = bpy.context.evaluated_depsgraph_get()
        out = []
        for ob in meshes:
            ev = ob.evaluated_get(dg)
            me = ev.to_mesh()
            co = np.empty(len(me.vertices) * 3)
            me.vertices.foreach_get("co", co)
            m = np.array(inv_world @ ev.matrix_world)
            out.append(co.reshape(-1, 3) @ m[:3, :3].T + m[:3, 3])
            ev.to_mesh_clear()
        return np.concatenate(out)

    def subtree(name):
        return [name] + [c.name for c in arm.data.bones[name].children_recursive]

    def is_distal(name):
        return name.startswith(DISTAL) and not any(name.startswith(v) for v in vanish)

    def about(pivot, m3):
        return Matrix.Translation(pivot) @ m3.to_4x4() @ Matrix.Translation(-Vector(pivot))

    done = {}
    for act in bpy.data.actions:
        if act.name not in names:
            continue
        ad.action = act
        if hasattr(ad, "action_slot") and ad.action_slot is None and getattr(act, "slots", None):
            ad.action_slot = act.slots[0]
        first, last = (int(round(x)) for x in act.frame_range)
        frames = list(range(first, last + 1))
        base = {}
        for f in frames:                                             # the clip as written, before any change
            sc.frame_set(f)
            base[f] = {pb.name: pb.matrix.copy() for pb in pbs}
        sc.frame_set(last)
        fixes = []                                                   # (bone, kind, value), parents first
        report = {}

        def apply(f, w):
            """Poses frame f with the fixes at weight w; returns the bones it set."""
            sc.frame_set(f)
            C = {}                                                   # armature-space correction per bone
            touched = []
            for name in order:
                parent = arm.data.bones[name].parent
                c = C[parent.name] if parent else Matrix.Identity(4)
                mine = [(k, v) for b, k, v in fixes if b == name]
                for kind, v in mine:
                    if kind == "lift":
                        c = Matrix.Translation((0, 0, v * w)) @ c
                    elif kind == "turn":
                        pivot = (c @ base[f][name]).translation
                        c = about(pivot, Quaternion().slerp(v, w).to_matrix()) @ c
                    elif kind == "vanish":
                        pivot = (c @ base[f][name]).translation
                        pivot.z = 0.0
                        k = 1.0 + (0.01 - 1.0) * w
                        c = about(pivot, Matrix.Diagonal((k, k, k))) @ c
                C[name] = c
                if mine or (parent and parent.name in touched):
                    pbs[name].matrix = c @ base[f][name]
                    bpy.context.view_layer.update()
                    touched.append(name)
            return touched

        def solve():
            apply(last, 1.0)
            return positions()

        P = solve()
        for name in vanish:
            fixes.append((name, "vanish", None))
        if vanish:
            P = solve()
            report["vanish"] = list(vanish)
        gone = {n for v in vanish for n in subtree(v)}
        if parts:
            for name in order:
                mask = owner == name
                if mask.any() and P[mask, 2].min() < 0:
                    fixes.append((name, "lift", float(-P[mask, 2].min())))
                    P = solve()
            report["lifted parts"] = len(fixes)
        else:
            core = np.array([o != "" and o not in gone and not is_distal(o) for o in owner])
            if core.any() and P[core, 2].min() < 0:
                root = next(n for n in order if arm.data.bones[n].parent is None)
                fixes.append((root, "lift", float(-P[core, 2].min())))
                report["lift"] = round(fixes[-1][2], 3)
                P = solve()
            turned = {}
            for name in order:
                if not is_distal(name) or name in gone:
                    continue
                mask = np.isin(owner, subtree(name))
                if not mask.any() or P[mask, 2].min() >= -0.004:
                    continue
                pivot = np.array(pbs[name].matrix.translation)
                rel = P[mask] - pivot
                best = None
                for deg in range(4, 180, 4):                         # the smallest turn about a level axis that clears the floor
                    for axis_deg in range(0, 360, 15):
                        ax = Vector((math.cos(math.radians(axis_deg)), math.sin(math.radians(axis_deg)), 0))
                        q = Quaternion(ax, math.radians(deg))
                        low = (rel @ np.array(q.to_matrix()).T)[:, 2].min() + pivot[2]
                        if best is None or low > best[0]:
                            best = (low, q, deg)
                        if low >= 0.0:
                            break
                    if best[0] >= 0.0:
                        break
                fixes.append((name, "turn", best[1]))
                turned[name] = best[2]
                P = solve()
            if turned:
                report["turned"] = turned
        left = P[np.array([o not in gone for o in owner]), 2].min()
        if left < -0.004:                                            # what blended weights still leave under the floor
            root = next(n for n in order if arm.data.bones[n].parent is None)
            fixes.append((root, "lift", float(-left)))
            report["last lift"] = round(float(-left), 3)
        for f in frames:
            span = max(1.0, last - first)                             # from the stagger to the fall: 15 to 55 % of the clip
            t = min(1.0, max(0.0, (f - first - 0.15 * span) / (0.4 * span)))
            touched = apply(f, t * t * (3 - 2 * t))
            if not parts:                                            # on the way down the body may not dip under the floor either
                low = positions()[core, 2].min() if core.any() else 0.0
                if low < 0:
                    root = next(n for n in order if arm.data.bones[n].parent is None)
                    pbs[root].matrix = Matrix.Translation((0, 0, -low)) @ pbs[root].matrix
                    bpy.context.view_layer.update()
                    touched = touched + [root] if root not in touched else touched
            for name in touched:
                pb = pbs[name]
                pb.keyframe_insert("location", frame=f)
                pb.keyframe_insert("rotation_quaternion", frame=f)
                pb.keyframe_insert("scale", frame=f)
        for fc_group in _quat_groups(act):                           # the short way between neighbouring keys
            prev = None
            for i in range(len(fc_group[0].keyframe_points)):
                q = [fc.keyframe_points[i].co[1] for fc in fc_group]
                if prev and sum(x * y for x, y in zip(q, prev)) < 0:
                    q = [-x for x in q]
                    for fc, v in zip(fc_group, q):
                        kp = fc.keyframe_points[i]; kp.co[1] = v; kp.handle_left[1] = v; kp.handle_right[1] = v
                prev = q
            for fc in fc_group:
                fc.update()
        sc.frame_set(last)
        report["lowest"] = round(float(positions()[np.array([o not in gone for o in owner]), 2].min()), 3)
        done[act.name] = report
    ad.action = None
    ad.use_nla = was_nla
    for pb in pbs:
        pb.matrix_basis.identity()
    sc.frame_set(was_frame)
    return done


def export_glb(path, objs, ground=None):
    """ground: arguments for ground_clips (parts=True, vanish=(...)), or False to leave the clips as written."""
    arms = [o for o in objs if o.type == 'ARMATURE']
    if arms and ground is not False:   # no clip may end under the floor: the game holds the last frame of Death
        print("GROUNDED", ground_clips(arms[0], [o for o in objs if o.type == 'MESH'], **(ground or {})))
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
        export_vertex_color='MATERIAL', export_animations=True, export_animation_mode='ACTIONS',
        export_force_sampling=True, export_optimize_animation_size=True, export_skins=True,
        export_def_bones=False, export_rest_position_armature=True, export_cameras=False, export_lights=False)
    print("EXPORTED", path)


# ---- organic bodies: primitives fused into one skin that bends -----------------------------------

def ellipsoid(name, size, color, loc=(0, 0, 0), rot=(0, 0, 0), vary=0.05, seed=0, material=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    return _finish(bm, name, color, loc, rot, vary, seed, material)


def limb(name, p0, p1, r0, r1, color, n=8, vary=0.05, seed=0, material=None):
    """Tapered tube from point p0 (radius r0) to p1 (radius r1)."""
    p0, p1 = Vector(p0), Vector(p1)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r0, radius2=r1, depth=(p1 - p0).length)
    m = Matrix.Translation((p0 + p1) / 2) @ Vector((0, 0, 1)).rotation_difference((p1 - p0).normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return _finish(bm, name, color, (0, 0, 0), (0, 0, 0), vary, seed, material)


def organic(parts, name, part_bone, voxel=0.04, smooth=6, tris=2400, blend=3, vary=0.05, seed=0):
    """Fuses overlapping primitives into one closed low-poly skin (voxel remesh, smooth, decimate).
    Each face takes the colour of the nearest primitive; each vertex starts on the bone of the nearest
    primitive and the weights are then blended along the surface `blend` times, so joints bend.
    Returns (object, (bone names, weights[vertex][bone]))."""
    import numpy as np
    src, ranges = join(parts, name + "_src")
    sm = src.data
    bones = sorted(set(part_bone[p] for p in ranges))
    starts = sorted((a, part_bone[p]) for p, (a, b) in ranges.items())
    def bone_of_vertex(i):
        k = 0
        while k + 1 < len(starts) and starts[k + 1][0] <= i:
            k += 1
        return bones.index(starts[k][1])
    scol = sm.color_attributes[COL].data
    face_col = [tuple(scol[p.loop_start].color) for p in sm.polygons]
    face_bone = [bone_of_vertex(p.vertices[0]) for p in sm.polygons]
    tree = BVHTree.FromPolygons([v.co.copy() for v in sm.vertices], [tuple(p.vertices) for p in sm.polygons])

    r = src.modifiers.new("remesh", 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.adaptivity = 0
    s = src.modifiers.new("smooth", 'SMOOTH'); s.factor = 0.5; s.iterations = smooth
    dg = bpy.context.evaluated_depsgraph_get()
    tmp = src.evaluated_get(dg).to_mesh(); tmp.calc_loop_triangles(); count = len(tmp.loop_triangles)
    src.evaluated_get(dg).to_mesh_clear()
    d = src.modifiers.new("decimate", 'DECIMATE'); d.ratio = min(1.0, tris / max(count, 1))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(src.evaluated_get(dg)); me.name = name
    bpy.data.objects.remove(src, do_unlink=True)
    for v in me.vertices:
        v.co.z = max(v.co.z, 0.0)
    for p in me.polygons:
        p.use_smooth = False
    for a in list(me.color_attributes):
        me.color_attributes.remove(a)
    col = me.color_attributes.new(COL, 'FLOAT_COLOR', 'CORNER').data
    rnd = random.Random(seed)
    for p in me.polygons:
        _, _, fi, _ = tree.find_nearest(p.center)
        c = face_col[fi]; k = 1 + rnd.uniform(-vary, vary)
        for li in p.loop_indices:
            col[li].color = (c[0] * k, c[1] * k, c[2] * k, 1)
    me.materials.clear(); me.materials.append(stone_material())
    nv = len(me.vertices)
    W = np.zeros((nv, len(bones)))
    for v in me.vertices:
        W[v.index, face_bone[tree.find_nearest(v.co)[2]]] = 1
    E = np.array([e.vertices[:] for e in me.edges])
    deg = np.maximum(np.bincount(E.ravel(), minlength=nv), 1)[:, None]
    for _ in range(blend):
        S = np.zeros_like(W); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]])
        W = 0.5 * W + 0.5 * S / deg
    small = np.argsort(W, axis=1)[:, :-4]            # keep the four largest per vertex
    np.put_along_axis(W, small, 0, axis=1)
    W[W < 0.02] = 0
    W /= W.sum(axis=1, keepdims=True)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob, (bones, W)


def skin(ob, arm, ranges, part_bone, soft=None):
    """Binds a joined object to the rig. Parts named in soft ({part: (bones, weights)} from organic())
    bend; every other part follows the one bone part_bone gives it."""
    soft = soft or {}
    def group(b):
        return ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)
    for part, (a, b) in ranges.items():
        if part in soft:
            bones, W = soft[part]
            for j, bone in enumerate(bones):
                g = group(bone)
                for i in W[:, j].nonzero()[0]:
                    g.add([a + int(i)], float(W[i, j]), 'REPLACE')
        else:
            group(part_bone[part]).add(list(range(a, b)), 1.0, 'REPLACE')
    ob.parent = arm
    ob.modifiers.new("Armature", 'ARMATURE').object = arm
