"""Panoramic sky for an outdoor area: sun and atmosphere, clouds, a ring of mountains, wooded hills and,
for towns, a far village. Rendered once by Cycles as an equirectangular picture the game shows as its background.
Run: blender -b --factory-startup --python tools/world_pictures/sky.py -- OUT.jpg [rivermeet|woods|emberforge|plains|watchtower|watchtower_peak|coast|day] [--width 4096]
The viewer stands at the origin with eyes at 1.7 m; the horizon is the middle row of the picture."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aivlib import *

args = sys.argv[sys.argv.index("--") + 1:]
out, variant = args[0], (args[1] if len(args) > 1 and not args[1].startswith("--") else "rivermeet")
width = int(args[args.index("--width") + 1]) if "--width" in args else 4096
BASE = dict(sun_el=30, sun_rot=140, strength=0.06, dust=1.0, tint="#ffffff", haze="#9fb6cf", ground="#4f6a3c", cloud="#ffffff", mountain="#7b8fab",
            hill="#5d8a4a", tree="#35603c", snow="#ffffff", village=False, lava=False, mountains=32, peak=(450, 1000), snowline=0.72,
            hills=18, hill_h=(60, 130), hill_r=(380, 820), eye=1.7, stars=0, forest=0, trees=42, clouds=24, cloud_alt=(500, 1500), cloud_size=1.0)
LOOKS = {
    # Rivermeet Town: the sun just down behind the mountains, a far hamlet with lit windows
    "rivermeet": dict(sun_el=4, sun_rot=25, strength=0.8, dust=3.0, haze="#b98a86", ground="#3f3a30", cloud="#ffe9dc", mountain="#46507e", hill="#4a5a44",
                      tree="#2f4236", snow="#f0c8b8", village=True),
    # Whispering Woods: grey-green daylight, forest on every hill, low cloud
    "woods": dict(sun_el=28, sun_rot=200, strength=0.075, dust=2.5, tint="#cfe6d2", haze="#8fa89a", ground="#3a5232", cloud="#dfe8e0", mountain="#55706a",
                  hill="#3f6238", tree="#274a2e", snow="#c9d6cf", snowline=0.86, mountains=22, peak=(350, 700), hills=34, hill_h=(90, 190), trees=80,
                  clouds=40, cloud_alt=(420, 900), cloud_size=1.5),
    # Emberforge Mountains: black peaks with fire in them under a red sky and smoke
    "emberforge": dict(sun_el=7, sun_rot=300, strength=0.9, dust=4.0, tint="#ffa27a", haze="#8a4a34", ground="#4a342a", cloud="#8a5a4c", mountain="#5a3f3c",
                       hill="#4a3830", tree="#2a2422", snow="#5a4038", snowline=0.9, mountains=46, peak=(500, 1100), hills=10, hill_h=(50, 110), hill_r=(800, 1300), trees=8,
                       lava=True, clouds=46, cloud_alt=(600, 1300), cloud_size=1.8),
    # Windswept Plains: a wide pale sky, grass to the horizon, long streaks of cloud, mountains small and far
    "plains": dict(sun_el=18, sun_rot=60, strength=0.07, dust=2.0, tint="#fff4dc", haze="#c9c6a8", ground="#8f8a4f", cloud="#fff6e6", mountain="#8a8fa0",
                   hill="#9a9552", tree="#6a7040", snow="#f2efe6", mountains=20, peak=(160, 380), hills=26, hill_h=(25, 60), trees=3,
                   clouds=30, cloud_alt=(900, 2400), cloud_size=1.7),
    # Abandoned Watchtower: a moonlit night over the forest the corruption comes from
    "watchtower": dict(sun_el=32, sun_rot=215, strength=0.02, dust=1.5, tint="#aebcff", haze="#2f3850", ground="#232b26", cloud="#7f8ab0", mountain="#3a4466",
                       hill="#2a3a30", tree="#1c2c24", snow="#aab4d8", snowline=0.8, mountains=26, peak=(380, 800), hills=26, hill_h=(70, 150), trees=70,
                       clouds=26, cloud_alt=(600, 1600), cloud_size=1.4, stars=700, forest=900),
    # the same night from the top of the tower, 28 m up: the forest lies below
    "watchtower_peak": dict(sun_el=32, sun_rot=215, strength=0.02, dust=1.5, tint="#aebcff", haze="#2f3850", ground="#232b26", cloud="#7f8ab0", mountain="#3a4466",
                            hill="#2a3a30", tree="#1c2c24", snow="#aab4d8", snowline=0.8, mountains=26, peak=(380, 800), hills=26, hill_h=(70, 150), trees=70,
                            clouds=26, cloud_alt=(600, 1600), cloud_size=1.4, stars=700, forest=2600, eye=28.0),
    # Sunken Temple of Dariel: the open sea under a heavy late sky, a few islands, no land behind
    "coast": dict(sun_el=11, sun_rot=250, strength=0.3, dust=3.0, tint="#cfdde8", haze="#7f9aaa", ground="#1f5a6a", cloud="#d8dde4", mountain="#56687a",
                  hill="#4f5a58", tree="#3a4a44", snow="#8a98a4", snowline=0.95, mountains=7, peak=(150, 420), hills=6, hill_h=(40, 110), hill_r=(900, 1500), trees=6,
                  clouds=38, cloud_alt=(700, 1700), cloud_size=1.3),
    "day": dict(sun_el=40),
}
LOOK = {**BASE, **LOOKS[variant]}
reset()
sc = bpy.context.scene
rnd = random.Random(11)
haze = lin(LOOK["haze"])
def far(hexs, k):          # a colour seen through k of the air between here and there
    c = lin(hexs)
    return (c[0] + (haze[0] - c[0]) * k, c[1] + (haze[1] - c[1]) * k, c[2] + (haze[2] - c[2]) * k, 1)

parts = [box("ground", (9000, 9000, 1), far(LOOK["ground"], 0.15), loc=(0, 0, -0.5), vary=0)]
lava = glow_material("lava", "#ff4a14", 2.0) if LOOK["lava"] else None
N = LOOK["mountains"]
for i in range(N):        # mountains
    a = i / N * math.tau + rnd.uniform(-0.08, 0.08); r = rnd.uniform(1500, 2400); h = rnd.uniform(*LOOK["peak"]); w = h * rnd.uniform(0.9, 1.5)
    m = prism(f"mountain{i}", w, w * 0.05, h * 0.8, far(LOOK["mountain"], 0.3), n=rnd.choice((6, 7, 8)), tip=h * 0.2, loc=(r * math.cos(a), r * math.sin(a), -20),
              rot=(0, 0, rnd.uniform(0, 60)), vary=0.1, seed=i)
    for v in m.data.vertices:
        if v.co.z > 0:
            v.co += Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.4, 0.4))) * w * 0.09
    snow = far(LOOK["snow"], 0.25); col = m.data.color_attributes[COL].data
    for p in m.data.polygons:
        for li in p.loop_indices:
            if m.data.vertices[m.data.loops[li].vertex_index].co.z > h * LOOK["snowline"]:
                col[li].color = snow
    parts.append(m)
    if lava and i % 3 == 0:   # a crater and a stream of fire down the side facing the viewer
        parts.append(prism(f"crater{i}", w * 0.085, w * 0.02, h * 0.02, "#000000", n=6, tip=h * 0.2, loc=(r * math.cos(a), r * math.sin(a), h * 0.8 - 20), material=lava))
for i in range(LOOK["hills"]):        # wooded hills
    a = rnd.uniform(0, math.tau); r = rnd.uniform(*LOOK["hill_r"]); sx, sy, sz = rnd.uniform(350, 620), rnd.uniform(260, 460), rnd.uniform(*LOOK["hill_h"])
    cx, cy = r * math.cos(a), r * math.sin(a)
    parts.append(ellipsoid(f"hill{i}", (sx, sy, sz), far(LOOK["hill"], 0.1), loc=(cx, cy, -10), vary=0.08, seed=i))
    for j in range(LOOK["trees"]):
        u, v = rnd.uniform(-0.3, 0.3), rnd.uniform(-0.3, 0.3)
        z = sz / 2 * math.sqrt(max(0.0, 1 - (u * 2) ** 2 - (v * 2) ** 2)) - 12
        th = rnd.uniform(16, 28)
        parts.append(prism(f"tree{i}_{j}", th * 0.36, 0.3, th * 0.8, far(LOOK["tree"], 0.08), n=5, tip=th * 0.2, loc=(cx + u * sx, cy + v * sy, z), vary=0.12, seed=j))
clouds = []
CS = LOOK["cloud_size"]
for i in range(LOOK["clouds"]):        # clouds: soft, flat, smooth-shaded
    a = rnd.uniform(0, math.tau); r = rnd.uniform(2200, 5200); alt = rnd.uniform(*LOOK["cloud_alt"])
    for j in range(rnd.randint(3, 5)):
        c = ellipsoid(f"cloud{i}_{j}", (rnd.uniform(280, 520) * CS, rnd.uniform(200, 320) * CS, rnd.uniform(28, 52)), LOOK["cloud"],
                      loc=(r * math.cos(a) + rnd.uniform(-220, 220) * CS, r * math.sin(a) + rnd.uniform(-220, 220) * CS, alt + rnd.uniform(-12, 14)), vary=0.0, seed=j)
        clouds.append(c)
if LOOK["village"]:        # a far village with lit windows and a tower
    win = glow_material("window", "#ffc46a", 2.0)
    a0, r0 = math.radians(115), 260
    for i in range(16):
        a = a0 + rnd.uniform(-0.3, 0.3); r = r0 + rnd.uniform(-50, 70); x, y = r * math.cos(a), r * math.sin(a)
        w, h = rnd.uniform(8, 13), rnd.uniform(6, 11); tall = i == 0
        if tall:
            w, h = 8, 30
        yaw = math.degrees(a) + 90
        parts.append(box(f"vh{i}", (w, w * 0.8, h), far("#8a7a66", 0.15), loc=(x, y, h / 2), rot=(0, 0, yaw), seed=i))
        parts.append(prism(f"vr{i}", w * 0.85, 0.2, h * 0.5, far("#5a3f38", 0.15), n=4, tip=h * (0.5 if tall else 0.15), loc=(x, y, h), rot=(0, 0, yaw + 45), seed=i))
        fx, fy = -math.cos(a), -math.sin(a)   # the side facing the viewer
        for k in range(2 if not tall else 1):
            parts.append(box(f"vw{i}_{k}", (1.3, 1.3, 1.6), "#000000", loc=(x + fx * w * 0.42 + (k - 0.5) * 3 * fy, y + fy * w * 0.42 - (k - 0.5) * 3 * fx, h * 0.55),
                             rot=(0, 0, yaw), material=win))
for i in range(LOOK["forest"]):   # a forest on the flat land around the viewer
    a = rnd.uniform(0, math.tau); r = 26 + rnd.random() ** 1.6 * 520; th = rnd.uniform(9, 17)
    parts.append(prism(f"wood{i}", th * 0.3, 0.3, th * 0.8, far(LOOK["tree"], min(0.5, r / 900)), n=5, tip=th * 0.2, loc=(r * math.cos(a), r * math.sin(a), 0), vary=0.14, seed=i))
if LOOK["stars"]:
    star = glow_material("star", "#dfe6ff", 2.0)
    for i in range(LOOK["stars"]):
        a = rnd.uniform(0, math.tau); el = math.asin(rnd.uniform(0.04, 1.0)); s_ = rnd.choice((9, 9, 12, 16))
        parts.append(box(f"star{i}", (s_, s_, s_), "#000000", loc=(8000 * math.cos(el) * math.cos(a), 8000 * math.cos(el) * math.sin(a), 8000 * math.sin(el)), material=star))
join(parts, "panorama")
cloud_ob, _ = join(clouds, "clouds")
for p in cloud_ob.data.polygons:
    p.use_smooth = True

world = bpy.data.worlds.new("sky"); world.use_nodes = True; sc.world = world
nt = world.node_tree; bg = nt.nodes["Background"]
sky = nt.nodes.new("ShaderNodeTexSky"); sky.sky_type = 'NISHITA'
sky.sun_elevation = math.radians(LOOK["sun_el"]); sky.sun_rotation = math.radians(LOOK["sun_rot"]); sky.sun_size = math.radians(2.5)
sky.dust_density = LOOK["dust"]; sky.air_density = 1.0; sky.ozone_density = 1.0
mix = nt.nodes.new("ShaderNodeMixRGB"); mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1.0; mix.inputs[2].default_value = lin(LOOK["tint"])
nt.links.new(sky.outputs[0], mix.inputs[1]); nt.links.new(mix.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = LOOK["strength"]

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0, 0, LOOK["eye"]); cam.rotation_euler = (math.radians(90), 0, 0)
cam.data.type = 'PANO'
try:
    cam.data.panorama_type = 'EQUIRECTANGULAR'
except AttributeError:
    cam.data.cycles.panorama_type = 'EQUIRECTANGULAR'
cam.data.clip_end = 20000
sc.render.engine = 'CYCLES'; sc.cycles.samples = 64; sc.cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
except Exception as e:
    print("CPU render:", e)
sc.render.resolution_x, sc.render.resolution_y = width, width // 2
sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print("EXPORTED", out)
