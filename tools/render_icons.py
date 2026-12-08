# Renders a transparent 128px icon for every item_* / tool_* model (run after build_assets.py).
import bpy, math, os
from mathutils import Vector

ROOT = os.environ.get("FARM_ROOT", r"C:\Users\PC\Documents\GITHUBprojects\Farming")
OUTDIR = os.path.join(ROOT, "assets", "icons")
os.makedirs(OUTDIR, exist_ok=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 128
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "Standard"
sc.view_settings.look = "None"
try:
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Punchy"
except Exception:
    pass
sc.render.filter_size = 1.2

world = sc.world or bpy.data.worlds.new("W")
sc.world = world
world.use_nodes = True
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (0.9, 0.92, 1.0, 1)
bg.inputs[1].default_value = 0.9

for o in list(bpy.data.objects):
    if o.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(o, do_unlink=True)
cam_data = bpy.data.cameras.new("IconCam")
cam_data.type = "ORTHO"
cam = bpy.data.objects.new("IconCam", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
sun_d = bpy.data.lights.new("IconSun", "SUN")
sun_d.energy = 3.5
sun_d.angle = math.radians(10)
sun = bpy.data.objects.new("IconSun", sun_d)
sc.collection.objects.link(sun)
sun.rotation_euler = (math.radians(40), math.radians(20), math.radians(-30))

export = bpy.data.collections["Export"]
EXTRA = ["fence", "path_stone", "scarecrow", "lamp_post", "chicken", "crow"]
tops = [o for o in export.objects if o.parent is None and (o.name.startswith("item_") or o.name.startswith("tool_") or o.name in EXTRA)]

def all_children(o):
    out = [o]
    for c in o.children:
        out += all_children(c)
    return out

ICON_ROT = {"tool_": (0, math.radians(-40), 0)}
done = []
for o in tops:
    for other in export.objects:
        other.hide_render = True
    for p in all_children(o):
        p.hide_render = False
    saved_loc, saved_rot = o.location.copy(), o.rotation_euler.copy()
    o.location = (0, 0, 0)
    if o.name.startswith("tool_") and o.name != "tool_can":
        o.rotation_euler = (0, math.radians(-45), 0)
    bpy.context.view_layer.update()
    pts = []
    for p in all_children(o):
        if p.type == "MESH":
            pts += [p.matrix_world @ Vector(c) for c in p.bound_box]
    mn = Vector((min(v.x for v in pts), min(v.y for v in pts), min(v.z for v in pts)))
    mx = Vector((max(v.x for v in pts), max(v.y for v in pts), max(v.z for v in pts)))
    ctr = (mn + mx) / 2
    size = (mx - mn).length
    d = Vector((0.55, -1.0, 0.75)).normalized()
    cam.location = ctr + d * 10
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    cam_data.ortho_scale = size * 0.92
    sc.render.filepath = os.path.join(OUTDIR, o.name.replace("item_", "").replace("tool_", "tool_") + ".png")
    bpy.ops.render.render(write_still=True)
    o.location, o.rotation_euler = saved_loc, saved_rot
    done.append(o.name)
for other in export.objects:
    other.hide_render = False
print("icons:", done)
