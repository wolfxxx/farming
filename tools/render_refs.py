# Renders head-and-shoulders reference images of each character model (run after build_assets.py).
import bpy, math, os
from mathutils import Vector

ROOT = os.environ.get("FARM_ROOT", r"C:\Users\PC\Documents\GITHUBprojects\Farming")
OUT = os.path.join(ROOT, "tools", "refs")
os.makedirs(OUT, exist_ok=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 768
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
world = sc.world
bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
bg.inputs[0].default_value = (0.95, 0.93, 0.9, 1)
bg.inputs[1].default_value = 0.9
for o in list(bpy.data.objects):
    if o.type in ("CAMERA", "LIGHT"):
        bpy.data.objects.remove(o, do_unlink=True)
cam_d = bpy.data.cameras.new("RefCam"); cam_d.lens = 85
cam = bpy.data.objects.new("RefCam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
for name, energy, rot in (("Key", 3.0, (50, 0, -30)), ("Rim", 2.0, (60, 0, 150))):
    ld = bpy.data.lights.new(name, "SUN"); ld.energy = energy
    lo = bpy.data.objects.new(name, ld); sc.collection.objects.link(lo); lo.rotation_euler = [math.radians(a) for a in rot]
export = bpy.data.collections["Export"]
def kids(o):
    r = [o]
    for c in o.children: r += kids(c)
    return r
for name in ("npc_hazel", "npc_tobias", "npc_mira", "npc_pip", "npc_june", "npc_felix"):
    root = bpy.data.objects[name]
    for o in export.objects: o.hide_render = True
    for o in kids(root): o.hide_render = False
    head = bpy.data.objects[name + "_head"]
    bpy.context.view_layer.update()
    hp = head.matrix_world.translation + Vector((0, 0, 0.12 * root.scale.z))
    d = Vector((0.35, -1, 0.12)).normalized()
    cam.location = hp + d * 3.2 * root.scale.z
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(OUT, name.replace("npc_", "") + ".png")
    bpy.ops.render.render(write_still=True)
for o in export.objects: o.hide_render = False
print("refs done")
