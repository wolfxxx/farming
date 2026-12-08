# Builds every 3D model for "Hollowbrook Farm" and exports them to assets/models/world.glb.
# Run inside Blender (MCP: exec(open(path).read())) or headless:
#   blender --background --python tools/build_assets.py
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, Euler

ROOT = os.environ.get("FARM_ROOT", r"C:\Users\PC\Documents\GITHUBprojects\Farming")
OUT = os.path.join(ROOT, "assets", "models", "world.glb")
random.seed(11)

# ---------------------------------------------------------------- scene reset
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
for coll in list(bpy.data.collections):
    bpy.data.collections.remove(coll)
for me in list(bpy.data.meshes):
    bpy.data.meshes.remove(me)
for m in list(bpy.data.materials):
    bpy.data.materials.remove(m)
COL = bpy.data.collections.new("Export")
bpy.context.scene.collection.children.link(COL)

# ---------------------------------------------------------------- materials
def srgb(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

MATS = {}
def mat(name, hexcol, rough=0.85, metal=0.0, emit=0.0):
    if name in MATS:
        return MATS[name]
    h = hexcol.lstrip("#")
    rgb = [srgb(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit > 0:
        b.inputs["Emission Color"].default_value = (*rgb, 1)
        b.inputs["Emission Strength"].default_value = emit
    m.diffuse_color = (*rgb, 1)
    MATS[name] = m
    return m

M = {
    "wall": mat("wall", "#efe2c4"), "wood": mat("wood", "#9a6a3f"), "darkwood": mat("darkwood", "#6b4528"),
    "roof": mat("roof", "#b9624c", 0.9), "roofdark": mat("roofdark", "#8e3329", 0.85),
    "stone": mat("stone", "#9a9890"), "stonedark": mat("stonedark", "#6f6d68"),
    "window": mat("window", "#ffd98a", 0.3, 0, 0.0), "glass": mat("glass", "#9fd3e6", 0.15),
    "trunk": mat("trunk", "#7a5234"), "leaf": mat("leaf", "#5f9e3c", 0.8), "leaf2": mat("leaf2", "#4f8a33", 0.8),
    "leafpine": mat("leafpine", "#3b7a46", 0.8), "bush": mat("bush", "#5a9a3a", 0.8),
    "rock": mat("rock", "#9097a0", 0.9), "rock2": mat("rock2", "#b3b8bf", 0.9),
    "weed": mat("weed", "#6fae3f"), "cropleaf": mat("cropleaf", "#58b045", 0.7), "cropleaf2": mat("cropleaf2", "#3f9440", 0.7),
    "turnip": mat("turnip", "#f3efe6", 0.6), "purple": mat("purple", "#9b4d9e", 0.6),
    "carrot": mat("carrot", "#ee7a1f", 0.6), "tomato": mat("tomato", "#e0352b", 0.35), "tomatog": mat("tomatog", "#7fbf3f", 0.5),
    "pumpkin": mat("pumpkin", "#ef8a1c", 0.55), "stem": mat("stem", "#5f7d2a"),
    "corn": mat("corn", "#f4cf3a", 0.5), "husk": mat("husk", "#9cc05a", 0.7), "stalk": mat("stalk", "#79a83e", 0.8),
    "petal": mat("petal", "#ffcd1f", 0.6), "seedhead": mat("seedhead", "#5a3a1c", 0.9),
    "berry": mat("berry", "#e23b4d", 0.35), "white": mat("white", "#fbfaf5", 0.6),
    "skin": mat("skin", "#f2c29b", 0.7), "hair": mat("hair", "#6b3b1f", 0.7), "shirt": mat("shirt", "#4f86c6"),
    "overall": mat("overall", "#3a5a8c"), "boot": mat("boot", "#5a3a22"), "eye": mat("eye", "#2a1d17", 0.3),
    "cheek": mat("cheek", "#f19a8e", 0.7), "hat": mat("hat", "#e7c66b", 0.85), "hatband": mat("hatband", "#b8473a"),
    "npc_hair": mat("npc_hair", "#c9693a", 0.7), "npc_dress": mat("npc_dress", "#7cae6a"), "apron": mat("apron", "#f5efe0"),
    "npc2_hair": mat("npc2_hair", "#d8d4cc", 0.7), "npc2_shirt": mat("npc2_shirt", "#c8873e"), "npc2_pants": mat("npc2_pants", "#4f5b47"),
    "metal": mat("metal", "#b9c0c6", 0.35, 0.8), "darkmetal": mat("darkmetal", "#5d646b", 0.4, 0.7),
    "gold": mat("gold", "#e8b84a", 0.3, 0.9), "chicken": mat("chicken", "#fbf7ee", 0.8), "comb": mat("comb", "#e0412f"),
    "beak": mat("beak", "#f2a93a"), "fish": mat("fish", "#7fa9c9", 0.35, 0.3), "fish2": mat("fish2", "#e0884a", 0.35, 0.2),
    "fishbelly": mat("fishbelly", "#e9eef0", 0.4), "fiber": mat("fiber", "#9cbf4f"), "awning": mat("awning", "#d9534a"),
    "awning2": mat("awning2", "#f6efe0"), "lamp": mat("lamp", "#ffcf6e", 0.4, 0, 6.0), "flower_r": mat("flower_r", "#ee5a7a"),
    "flower_y": mat("flower_y", "#ffd447"), "flower_b": mat("flower_b", "#7d9cf0"), "flower_w": mat("flower_w", "#ffffff"),
    "soil": mat("soil", "#6a4a2e", 0.95), "paper": mat("paper", "#e6d3a3"), "red": mat("red", "#c94b3c"),
    "blue": mat("blue", "#3f78c2"), "egg": mat("egg", "#f2e4cc", 0.5), "straw": mat("straw", "#e1c46a", 0.9),
    "mushroom": mat("mushroom", "#c5503f", 0.6),
    "roof2": mat("roof2", "#9d5545", 0.9), "leaf_hi": mat("leaf_hi", "#8fc957", 0.85), "bushhi": mat("bushhi", "#82bf52", 0.85),
    "cauli": mat("cauli", "#f4efdc", 0.7), "potato": mat("potato", "#c8a06a", 0.9), "melon": mat("melon", "#5e9e3e", 0.5), "melonlite": mat("melonlite", "#a6d36a", 0.5),
    "blueberry": mat("blueberry", "#3f4fa8", 0.4), "eggplant": mat("eggplant", "#5b2a6e", 0.3), "beet": mat("beet", "#8e1f3a", 0.5), "beetstem": mat("beetstem", "#c23a5a", 0.7),
    "catfish": mat("catfish", "#6b5a45", 0.5), "trout": mat("trout", "#8aa36a", 0.4, 0.2), "perch": mat("perch", "#c9b43c", 0.4, 0.2), "koi": mat("koi", "#fbf6ee", 0.35), "koiorange": mat("koiorange", "#ee6a2a", 0.35),
    "skin2": mat("skin2", "#c98e66", 0.7), "mira_hair": mat("mira_hair", "#3b2a20", 0.7), "teal": mat("teal", "#2f9a9a"), "leather": mat("leather", "#8a5a34", 0.6),
    "cream": mat("cream", "#efe4cc"), "pip_hair": mat("pip_hair", "#e8c063", 0.7), "yellow": mat("yellow", "#f2c94c"), "crow": mat("crow", "#26252e", 0.5),
    "bluewall": mat("bluewall", "#dfe7ea"), "slate": mat("slate", "#6d7a86", 0.9), "moss": mat("moss", "#6f9a45", 0.95),
    "cavefloor": mat("cavefloor", "#4a4650", 0.95), "cavefloor2": mat("cavefloor2", "#3c3942", 0.95), "cavewall": mat("cavewall", "#5c5864", 0.9), "cavewall2": mat("cavewall2", "#6e6a78", 0.9),
    "copper": mat("copper", "#d9853b", 0.35, 0.7), "quartz": mat("quartz", "#e8f4ff", 0.1, 0.0, 0.8), "amethyst": mat("amethyst", "#b46ee8", 0.1, 0.0, 1.6), "teal_crystal": mat("teal_crystal", "#5ee0d0", 0.1, 0.0, 1.4),
    "rail": mat("rail", "#7a7f86", 0.4, 0.8), "kale": mat("kale", "#3f7a4a", 0.8), "kale2": mat("kale2", "#5a9a5a", 0.8),
    "garlic": mat("garlic", "#f2ecdc", 0.6), "bean": mat("bean", "#6ab84a", 0.5), "ruby": mat("ruby", "#e8324a", 0.1, 0.0, 1.6), "void": mat("void", "#0b0a0d", 1.0),
    "floor": mat("floor", "#b07a48", 0.7), "floor2": mat("floor2", "#9c6a3c", 0.7), "wallpaper": mat("wallpaper", "#e9d9b6", 0.9), "wainscot": mat("wainscot", "#7d5634", 0.8),
    "quilt": mat("quilt", "#c9584a", 0.9), "quilt2": mat("quilt2", "#f0d27a", 0.9), "rug": mat("rug", "#4f7aa8", 0.95), "rug2": mat("rug2", "#e8c56a", 0.95),
    "iron": mat("iron", "#2f2f35", 0.5, 0.6), "screen": mat("screen", "#7fd6c8", 0.2, 0, 1.6), "fire": mat("fire", "#ff9a3a", 0.5, 0, 8.0),
    "skysun": mat("skysun", "#bfe6ff", 0.3, 0, 1.2), "plate": mat("plate", "#f6f3ec", 0.3), "soup": mat("soup", "#e8873a", 0.3), "stew": mat("stew", "#b9773e", 0.35),
    "crust": mat("crust", "#d9a35e", 0.8), "butter": mat("butter", "#ffe48a", 0.4), "yolk": mat("yolk", "#ffb52e", 0.3), "purpleshawl": mat("purpleshawl", "#7a6088", 0.9),
    "greyhair": mat("greyhair", "#c9c6c2", 0.7), "skirt": mat("skirt", "#5c4b7a", 0.9), "beanie": mat("beanie", "#3f7a4a", 0.9), "auburn": mat("auburn", "#8a4a2a", 0.7),
    "jacket": mat("jacket", "#7a5236", 0.9), "scarf": mat("scarf", "#d9a73a", 0.9), "glasslens": mat("glasslens", "#cfe8f0", 0.1, 0.5), "board": mat("board", "#8a5a34", 0.8), "slate2": mat("slate2", "#5a6670", 0.9), "roofblue": mat("roofblue", "#5d7d98", 0.9), "roofblue2": mat("roofblue2", "#4c6a83", 0.9), "water2": mat("water2", "#5fb8d8", 0.2),
}

# ---------------------------------------------------------------- builder
def T(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    return (Matrix.Translation(Vector(loc)) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4()
            @ Matrix.Diagonal((*scale, 1.0)))

def jitter(bm, amt):
    for v in bm.verts:
        v.co += Vector((random.uniform(-amt, amt), random.uniform(-amt, amt), random.uniform(-amt, amt)))

class B:
    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def _add(self, tmp, material, matrix, smooth=False):
        bmesh.ops.transform(tmp, matrix=matrix, verts=tmp.verts)
        me = bpy.data.meshes.new("tmp")
        tmp.to_mesh(me)
        tmp.free()
        n = len(self.bm.faces)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.faces.ensure_lookup_table()
        if material not in self.mats:
            self.mats.append(material)
        idx = self.mats.index(material)
        for f in self.bm.faces[n:]:
            f.material_index = idx
            f.smooth = smooth
        return self

    def box(self, m, loc=(0, 0, 0), size=(1, 1, 1), rot=(0, 0, 0), bevel=0.0, jit=0.0):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1.0)
        bmesh.ops.scale(t, vec=Vector(size), verts=t.verts)
        if bevel > 0:
            bmesh.ops.bevel(t, geom=list(t.edges), offset=bevel, segments=1, affect="EDGES", profile=0.5)
        if jit:
            jitter(t, jit)
        return self._add(t, m, T(loc, rot))

    def cyl(self, m, loc=(0, 0, 0), r=0.5, h=1.0, seg=8, rot=(0, 0, 0), r2=None, smooth=False, jit=0.0):
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r,
                              radius2=r if r2 is None else r2, depth=h)
        if jit:
            jitter(t, jit)
        # base at z=0 of local frame
        return self._add(t, m, T(loc, rot) @ Matrix.Translation((0, 0, h / 2)), smooth)

    def ball(self, m, loc=(0, 0, 0), r=0.5, scale=(1, 1, 1), rot=(0, 0, 0), sub=1, jit=0.0, smooth=False, uv=None):
        t = bmesh.new()
        if uv:
            bmesh.ops.create_uvsphere(t, u_segments=uv[0], v_segments=uv[1], radius=r)
        else:
            bmesh.ops.create_icosphere(t, subdivisions=sub, radius=r)
        if jit:
            jitter(t, jit)
        return self._add(t, m, T(loc, rot, scale), smooth)

    def prism(self, m, loc, w, d, h, rot=(0, 0, 0)):
        """triangular gable prism, ridge along X, base centered at loc"""
        t = bmesh.new()
        hw, hd = w / 2, d / 2
        vs = [t.verts.new(p) for p in [(-hw, -hd, 0), (-hw, hd, 0), (-hw, 0, h), (hw, -hd, 0), (hw, hd, 0), (hw, 0, h)]]
        t.faces.new([vs[0], vs[1], vs[2]]); t.faces.new([vs[5], vs[4], vs[3]])
        t.faces.new([vs[0], vs[3], vs[4], vs[1]]); t.faces.new([vs[0], vs[2], vs[5], vs[3]]); t.faces.new([vs[1], vs[4], vs[5], vs[2]])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._add(t, m, T(loc, rot))

    def leaf(self, m, loc, length=0.3, width=0.12, yaw=0, tilt=45, smooth=True):
        t = bmesh.new()
        L, W = length, width
        pts = [(0, 0, 0), (W * 0.5, L * 0.35, 0.02), (W * 0.45, L * 0.7, 0.03), (0, L, 0), (-W * 0.45, L * 0.7, 0.03), (-W * 0.5, L * 0.35, 0.02)]
        vs = [t.verts.new(p) for p in pts]
        c = t.verts.new((0, L * 0.5, 0.045))
        for i in range(6):
            t.faces.new([vs[i], vs[(i + 1) % 6], c])
        # double sided: duplicate flipped
        return self._add(t, m, T(loc, (0, 0, yaw)) @ T((0, 0, 0), (-tilt, 0, 0)) @ T((0, 0, 0), (90, 0, 0)), smooth)

    def obj(self, name, loc=(0, 0, 0), parent=None):
        me = bpy.data.meshes.new(name)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.0001)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        COL.objects.link(ob)
        ob.location = loc
        if parent:
            ob.parent = parent
        return ob

def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    COL.objects.link(e)
    e.location = loc
    e.empty_display_size = 0.3
    if parent:
        e.parent = parent
    return e

LAYOUT = {"x": 0, "y": 0}
def place(ob, w=3):
    ob.location = (LAYOUT["x"], LAYOUT["y"], 0)
    LAYOUT["x"] += w
    if LAYOUT["x"] > 60:
        LAYOUT["x"] = 0
        LAYOUT["y"] += 8

# ================================================================ BUILDINGS
def house():
    b = B()
    W, D, H = 5.2, 4.0, 2.6
    b.box(M["stone"], (0, 0, 0.2), (W + 0.3, D + 0.3, 0.4), bevel=0.05)
    b.box(M["wall"], (0, 0, 0.4 + H / 2), (W, D, H))
    # timber frame
    for x in (-W / 2, -W / 6, W / 6, W / 2):
        b.box(M["darkwood"], (x, -D / 2 - 0.03, 0.4 + H / 2), (0.18, 0.1, H))
        b.box(M["darkwood"], (x, D / 2 + 0.03, 0.4 + H / 2), (0.18, 0.1, H))
    for y in (-D / 2, 0, D / 2):
        b.box(M["darkwood"], (-W / 2 - 0.03, y, 0.4 + H / 2), (0.1, 0.18, H))
        b.box(M["darkwood"], (W / 2 + 0.03, y, 0.4 + H / 2), (0.1, 0.18, H))
    b.box(M["darkwood"], (0, -D / 2 - 0.04, 0.4 + H), (W + 0.1, 0.12, 0.18))
    b.box(M["darkwood"], (0, -D / 2 - 0.04, 0.45), (W + 0.1, 0.12, 0.12))
    # gable walls
    b.prism(M["wall"], (0, 0, 0.4 + H), W - 0.02, D, 1.7, rot=(0, 0, 90)) if False else None
    t_h = 1.8
    gable = B()
    # roof planes (two slabs)
    rl = math.hypot(D / 2 + 0.5, t_h)
    ang = math.degrees(math.atan2(t_h, D / 2 + 0.5))
    tiled_roof(b, W + 0.9, D / 2 + 0.5, 0.4 + H, t_h, M["roof"], M["roof2"], M["roofdark"])
    # gable triangles
    for x in (-W / 2, W / 2):
        t = bmesh.new()
        vs = [t.verts.new(p) for p in [(x, -D / 2, 0.4 + H), (x, D / 2, 0.4 + H), (x, 0, 0.4 + H + t_h - 0.05)]]
        t.faces.new(vs)
        t.faces.new(list(reversed([t.verts.new(v.co + Vector((0.001 if x > 0 else -0.001, 0, 0))) for v in vs])))
        b._add(t, M["wall"], Matrix.Identity(4))
        b.box(M["darkwood"], (x * 1.01, 0, 0.4 + H + 0.75), (0.1, 0.16, 1.4))
    # chimney
    b.box(M["stonedark"], (1.5, 0.8, 0.4 + H + 1.4), (0.6, 0.6, 1.6), bevel=0.04)
    b.box(M["stone"], (1.5, 0.8, 0.4 + H + 2.25), (0.75, 0.75, 0.15))
    # door (front = -Y)
    b.box(M["darkwood"], (0, -D / 2 - 0.08, 0.4 + 0.75), (1.0, 0.12, 1.5), bevel=0.03)
    b.box(M["wood"], (0, -D / 2 - 0.12, 0.4 + 0.72), (0.84, 0.06, 1.38))
    for i in range(3):
        b.box(M["darkwood"], (-0.28 + i * 0.28, -D / 2 - 0.16, 0.4 + 0.72), (0.04, 0.03, 1.3))
    b.ball(M["gold"], (0.3, -D / 2 - 0.2, 1.1), 0.05)
    # windows
    for x in (-1.65, 1.65):
        b.box(M["darkwood"], (x, -D / 2 - 0.06, 1.75), (0.95, 0.1, 0.85))
        b.box(M["window"], (x, -D / 2 - 0.09, 1.75), (0.75, 0.06, 0.65))
        b.box(M["darkwood"], (x, -D / 2 - 0.13, 1.75), (0.06, 0.04, 0.68))
        b.box(M["darkwood"], (x, -D / 2 - 0.13, 1.75), (0.78, 0.04, 0.06))
        b.box(M["wood"], (x, -D / 2 - 0.22, 1.28), (1.05, 0.3, 0.1))
        # flower box
        b.box(M["darkwood"], (x, -D / 2 - 0.26, 1.17), (0.95, 0.24, 0.18))
        for k in range(5):
            b.ball([M["flower_r"], M["flower_y"], M["flower_w"]][k % 3], (x - 0.38 + k * 0.19, -D / 2 - 0.27, 1.32), 0.07)
        b.ball(M["bush"], (x, -D / 2 - 0.27, 1.27), 0.1, scale=(4.2, 1.2, 0.9))
    for y in (-0.8, 0.8):
        b.box(M["darkwood"], (W / 2 + 0.06, y, 1.75), (0.1, 0.8, 0.8))
        b.box(M["window"], (W / 2 + 0.09, y, 1.75), (0.06, 0.62, 0.62))
    # porch
    b.box(M["wood"], (0, -D / 2 - 0.7, 0.32), (2.4, 1.2, 0.14), bevel=0.02)
    for x in (-1.05, 1.05):
        b.cyl(M["darkwood"], (x, -D / 2 - 1.15, 0.38), 0.07, 2.2, seg=6)
    b.box(M["roof2"], (0, -D / 2 - 0.75, 2.62), (2.7, 1.4, 0.1), rot=(12, 0, 0), bevel=0.03)
    b.box(M["stone"], (0, -D / 2 - 1.45, 0.12), (1.2, 0.4, 0.24), bevel=0.03)
    # lantern by door
    b.box(M["darkmetal"], (-0.75, -D / 2 - 0.15, 1.95), (0.18, 0.18, 0.26))
    b.box(M["lamp"], (-0.75, -D / 2 - 0.15, 1.95), (0.13, 0.2, 0.2))
    return b.obj("house")

def tiled_roof(b, L, half, z0, t_h, m1, m2, mr, rows=8, cols=16):
    rl = math.hypot(half, t_h)
    ang = math.degrees(math.atan2(t_h, half))
    rnd = random.Random(5)
    for s in (-1, 1):
        b.box(m2, (0, s * half / 2, z0 + t_h / 2 - 0.06), (L, rl, 0.12), rot=(-s * ang, 0, 0))
        for i in range(rows):
            f = (i + 0.5) / rows
            yy, zz = s * half * (1 - f), z0 + t_h * f
            off = 0.5 if i % 2 else 0.0
            for k in range(cols + 1):
                x = -L / 2 + (k + off) * L / cols
                w = L / cols * 0.94
                lo, hi = max(-L / 2, x - w / 2), min(L / 2, x + w / 2)
                if hi - lo < 0.06:
                    continue
                b.box(m1 if rnd.random() > 0.3 else m2, ((lo + hi) / 2, yy, zz + 0.05), (hi - lo, rl / rows * 1.25, 0.07), rot=(-s * (ang + 5), 0, 0), bevel=0.02)
    b.box(mr, (0, 0, z0 + t_h + 0.02), (L + 0.1, 0.32, 0.18), bevel=0.04)

def shipping_bin():
    b = B()
    b.box(M["wood"], (0, 0, 0.42), (1.3, 0.85, 0.8), bevel=0.03)
    for x in (-0.6, 0.6):
        b.box(M["darkwood"], (x, 0, 0.42), (0.1, 0.9, 0.84))
    b.box(M["darkwood"], (0, 0, 0.12), (1.34, 0.9, 0.1))
    b.box(M["darkwood"], (0, 0, 0.72), (1.34, 0.9, 0.08))
    b.box(M["metal"], (0, -0.44, 0.62), (0.2, 0.04, 0.12))
    b.box(M["paper"], (0.3, -0.44, 0.45), (0.3, 0.02, 0.2))
    bin_ = b.obj("shipping_bin")
    lid = B()
    lid.box(M["wood"], (0, -0.47, 0.04), (1.38, 0.95, 0.1), bevel=0.02)
    lid.box(M["darkwood"], (0, -0.47, 0.1), (1.2, 0.12, 0.04))
    lid.box(M["metal"], (0, -0.93, 0.0), (0.22, 0.04, 0.1))
    lid.obj("shipping_bin_lid", (0, 0.45, 0.86), bin_)
    return bin_

def shop_stall():
    b = B()
    b.box(M["wood"], (0, 0, 0.5), (3.0, 1.2, 1.0), bevel=0.03)
    b.box(M["darkwood"], (0, 0, 1.02), (3.2, 1.35, 0.1))
    for x in (-1.45, 1.45):
        for y in (-0.6, 0.6):
            b.cyl(M["darkwood"], (x, y, 0), 0.07, 2.6, seg=6)
    # striped awning
    for i in range(8):
        b.box([M["awning"], M["awning2"]][i % 2], (-1.4 + i * 0.4, -0.62, 2.5), (0.4, 1.0, 0.08), rot=(14, 0, 0))
    for i in range(8):
        b.box([M["awning"], M["awning2"]][i % 2], (-1.4 + i * 0.4, -1.08, 2.33), (0.4, 0.05, 0.3))
    # produce crates on counter
    for i, (mm, x) in enumerate([(M["tomato"], -1.0), (M["carrot"], 0.0), (M["pumpkin"], 1.0)]):
        b.box(M["darkwood"], (x, -0.15, 1.15), (0.75, 0.55, 0.22))
        for k in range(6):
            b.ball(mm, (x - 0.22 + (k % 3) * 0.22, -0.28 + (k // 3) * 0.22, 1.3), 0.11, jit=0.01)
    # sign
    b.box(M["darkwood"], (0, -0.72, 2.95), (1.4, 0.08, 0.45), bevel=0.02)
    b.box(M["paper"], (0, -0.77, 2.95), (1.25, 0.03, 0.32))
    return b.obj("shop_stall")

def well():
    b = B()
    b.cyl(M["stone"], (0, 0, 0), 0.8, 0.8, seg=10, jit=0.02)
    b.cyl(M["glass"], (0, 0, 0.05), 0.62, 0.7, seg=10)
    for x in (-0.7, 0.7):
        b.box(M["darkwood"], (x, 0, 1.2), (0.12, 0.12, 1.7))
    b.prism(M["roof"], (0, 0, 1.95), 1.9, 1.3, 0.6, rot=(0, 0, 90)) if False else None
    for s in (-1, 1):
        b.box(M["roof"], (0, s * 0.35, 2.25), (1.9, 0.85, 0.08), rot=(-s * 35, 0, 0))
    b.cyl(M["wood"], (-0.7, 0, 1.55), 0.08, 1.4, seg=8, rot=(0, 90, 0))
    b.cyl(M["darkmetal"], (0, 0, 0.9), 0.17, 0.25, seg=8)
    return b.obj("well")

def fence():
    b = B()
    for x in (-0.45, 0.45):
        b.box(M["wood"], (x, 0, 0.42), (0.14, 0.14, 0.84), bevel=0.02)
        b.box(M["wood"], (x, 0, 0.88), (0.1, 0.1, 0.06), rot=(0, 0, 45))
    for z in (0.35, 0.65):
        b.box(M["wood"], (0, 0, z), (1.0, 0.07, 0.12), bevel=0.01)
    return b.obj("fence")

def lamp_post():
    b = B()
    b.box(M["stonedark"], (0, 0, 0.1), (0.4, 0.4, 0.2), bevel=0.03)
    b.cyl(M["darkmetal"], (0, 0, 0.2), 0.06, 2.2, seg=8)
    b.box(M["darkmetal"], (0, 0, 2.4), (0.4, 0.4, 0.06))
    b.box(M["lamp"], (0, 0, 2.58), (0.28, 0.28, 0.32))
    b.cyl(M["darkmetal"], (0, 0, 2.74), 0.28, 0.2, seg=4, r2=0.02, rot=(0, 0, 45))
    return b.obj("lamp_post")

def mailbox():
    b = B()
    b.box(M["wood"], (0, 0, 0.5), (0.1, 0.1, 1.0))
    b.box(M["blue"], (0, 0, 1.08), (0.3, 0.5, 0.26), bevel=0.06)
    b.box(M["red"], (0.17, 0.12, 1.2), (0.03, 0.04, 0.22))
    return b.obj("mailbox")

def coop():
    b = B()
    W, D, H = 2.6, 2.0, 1.4
    b.box(M["stonedark"], (0, 0, 0.12), (W + 0.3, D + 0.3, 0.24), bevel=0.03)
    b.box(M["wood"], (0, 0, 0.24 + H / 2), (W, D, H))
    for k in range(9):
        b.box(M["darkwood"], (-W / 2 + 0.15 + k * (W - 0.3) / 8, -D / 2 - 0.02, 0.24 + H / 2), (0.04, 0.03, H))
    for x in (-W / 2, W / 2):
        b.box(M["darkwood"], (x, -D / 2, 0.24 + H / 2), (0.12, 0.12, H + 0.02))
    t = bmesh.new()
    for x in (-W / 2, W / 2):
        vs = [t.verts.new(q) for q in [(x, -D / 2, 0.24 + H), (x, D / 2, 0.24 + H), (x, 0, 0.24 + H + 0.9)]]
        t.faces.new(vs if x > 0 else list(reversed(vs)))
    b._add(t, M["wood"], Matrix.Identity(4))
    tiled_roof(b, W + 0.5, D / 2 + 0.35, 0.24 + H, 0.9, M["roof"], M["roof2"], M["roofdark"], rows=5, cols=9)
    b.box(M["darkwood"], (0.55, -D / 2 - 0.05, 0.75), (0.62, 0.08, 0.95), bevel=0.02)
    b.box(M["wood"], (0.55, -D / 2 - 0.08, 0.72), (0.5, 0.04, 0.82))
    b.box(M["darkwood"], (0.55, -D / 2 - 0.1, 0.72), (0.5, 0.03, 0.06), rot=(0, 55, 0))
    b.box(M["wood"], (0.55, -D / 2 - 0.55, 0.15), (0.45, 0.9, 0.04), rot=(-18, 0, 0))
    for k in range(4): b.box(M["darkwood"], (0.55, -D / 2 - 0.3 - k * 0.18, 0.22 - k * 0.05), (0.45, 0.03, 0.03))
    b.cyl(M["darkwood"], (-0.55, -D / 2 - 0.03, 1.1), 0.24, 0.06, seg=12, rot=(90, 0, 0))
    b.cyl(M["window"], (-0.55, -D / 2 - 0.06, 1.1), 0.18, 0.04, seg=12, rot=(90, 0, 0))
    b.box(M["wood"], (-W / 2 - 0.35, 0, 0.55), (0.5, 1.2, 0.5), bevel=0.03)
    b.box(M["straw"], (-W / 2 - 0.35, -0.2, 0.82), (0.42, 0.35, 0.08))
    b.ball(M["egg"], (-W / 2 - 0.35, -0.2, 0.88), 0.06, scale=(0.85, 0.85, 1.15), smooth=True)
    b.cyl(M["darkmetal"], (0, 0, 0.24 + H + 0.9), 0.02, 0.5, seg=4)
    b.box(M["darkmetal"], (0.08, 0, 0.24 + H + 1.35), (0.25, 0.02, 0.12))
    return b.obj("coop")

def notice_board():
    b = B()
    for x in (-0.7, 0.7): b.box(M["darkwood"], (x, 0, 0.9), (0.12, 0.12, 1.8))
    b.box(M["board"], (0, 0, 1.2), (1.5, 0.08, 0.9), bevel=0.03)
    b.box(M["roof2"], (0, 0.05, 1.85), (1.75, 0.5, 0.06), rot=(15, 0, 0))
    for k, (x, z, w) in enumerate([(-0.4, 1.35, 0.35), (0.1, 1.1, 0.4), (0.45, 1.38, 0.3), (-0.35, 0.95, 0.3)]):
        b.box(M["paper"] if k % 2 == 0 else M["cream"], (x, -0.06, z), (w, 0.02, 0.32), rot=(0, (k - 1.5) * 4, 0))
        b.ball(M["red"], (x, -0.08, z + 0.13), 0.025)
    return b.obj("notice_board")

def planter():
    b = B()
    b.box(M["wood"], (0, 0, 0.22), (1.1, 0.5, 0.44), bevel=0.03)
    b.box(M["darkwood"], (0, 0, 0.44), (1.16, 0.56, 0.06))
    b.box(M["soil"], (0, 0, 0.43), (1.0, 0.42, 0.04))
    rr = random.Random(3)
    for k in range(7):
        x = -0.42 + k * 0.14
        h = rr.uniform(0.2, 0.35)
        b.cyl(M["stem"], (x, rr.uniform(-0.1, 0.1), 0.44), 0.012, h, seg=4)
        b.ball([M["flower_r"], M["flower_y"], M["flower_b"], M["flower_w"]][k % 4], (x, 0, 0.44 + h), 0.07, scale=(1, 1, 0.6), smooth=True)
        b.ball(M["bush"], (x, 0.05, 0.5), 0.09, smooth=True)
    return b.obj("planter")

def lute():
    b = B()
    b.ball(M["wood"], (0, 0, 0.0), 0.16, scale=(1, 0.45, 1.25), uv=(12, 8), smooth=True)
    b.cyl(M["darkwood"], (0, -0.07, 0.0), 0.05, 0.02, seg=10, rot=(90, 0, 0))
    b.box(M["darkwood"], (0, 0, 0.32), (0.06, 0.04, 0.38))
    b.box(M["darkwood"], (0, 0.02, 0.53), (0.08, 0.06, 0.1), rot=(25, 0, 0))
    return b.obj("lute")

def interior():
    b = B()
    W, D, H = 8.0, 6.0, 2.8
    # floor planks
    for k in range(16):
        b.box(M["floor"] if k % 2 else M["floor2"], (-W / 2 + 0.25 + k * 0.5, 0, -0.05), (0.48, D, 0.1))
    # back + side walls
    b.box(M["wallpaper"], (0, D / 2 + 0.1, H / 2), (W + 0.4, 0.2, H))
    b.box(M["wainscot"], (0, D / 2 - 0.02, 0.45), (W, 0.06, 0.9))
    b.box(M["darkwood"], (0, D / 2 - 0.05, 0.92), (W, 0.08, 0.06))
    for x in (-W / 2 - 0.1, W / 2 + 0.1):
        b.box(M["wallpaper"], (x, 0, H / 2), (0.2, D, H))
        b.box(M["wainscot"], (x * 0.99, 0, 0.45), (0.06, D, 0.9))
    for x in (-W / 2 - 0.1, W / 2 + 0.1):
        b.box(M["darkwood"], (x, D / 2 + 0.1, H / 2), (0.3, 0.3, H + 0.1))
    # low front wall with doorway gap
    for x in (-2.5, 2.5):
        b.box(M["wainscot"], (x, -D / 2 - 0.1, 0.25), (3.0 + 0.4 * (abs(x) > 0), 0.2, 0.5))
    b.box(M["rug2"], (0, -D / 2 + 0.25, 0.01), (1.3, 0.6, 0.02), bevel=0.01)
    # window above counter
    b.box(M["darkwood"], (-2.5, D / 2 - 0.02, 1.85), (1.3, 0.12, 1.0))
    b.box(M["skysun"], (-2.5, D / 2 - 0.06, 1.85), (1.1, 0.06, 0.8))
    b.box(M["darkwood"], (-2.5, D / 2 - 0.1, 1.85), (0.06, 0.04, 0.8)); b.box(M["darkwood"], (-2.5, D / 2 - 0.1, 1.85), (1.1, 0.04, 0.06))
    # kitchen counter + sink + stove (tiles x -4..-2 at back)
    b.box(M["wood"], (-3.0, 2.5, 0.45), (2.0, 0.9, 0.9), bevel=0.02)
    b.box(M["cream"], (-3.0, 2.5, 0.92), (2.06, 0.96, 0.06))
    b.box(M["metal"], (-3.4, 2.5, 0.93), (0.6, 0.5, 0.05)); b.cyl(M["metal"], (-3.4, 2.75, 0.95), 0.025, 0.25, seg=6)
    for x in (-3.5, -2.5): b.box(M["darkwood"], (x, 2.04, 0.45), (0.8, 0.02, 0.6))
    b.box(M["iron"], (-1.5, 2.5, 0.45), (0.9, 0.85, 0.9), bevel=0.03)
    b.box(M["fire"], (-1.5, 2.06, 0.3), (0.45, 0.02, 0.18))
    for x in (-1.72, -1.28): b.cyl(M["darkmetal"], (x, 2.5, 0.9), 0.15, 0.04, seg=10)
    b.cyl(M["darkmetal"], (-1.72, 2.5, 0.94), 0.17, 0.06, seg=12); b.box(M["darkmetal"], (-1.95, 2.3, 0.97), (0.3, 0.04, 0.03))
    b.cyl(M["darkmetal"], (-1.5, 2.9, 0.9), 0.08, 1.9, seg=8)
    # shelves with jars
    b.box(M["darkwood"], (-3.0, D / 2 - 0.15, 1.3), (1.6, 0.25, 0.05))
    for k in range(5): b.cyl([M["red"], M["yellow"], M["cropleaf"], M["blue"], M["carrot"]][k], (-3.6 + k * 0.3, D / 2 - 0.15, 1.33), 0.07, 0.16, seg=8, smooth=True)
    # side table + calendar (tile x -1)
    b.box(M["wood"], (-0.5, 2.6, 0.35), (0.6, 0.5, 0.7), bevel=0.02)
    b.cyl(M["wood"], (-0.5, 2.6, 0.7), 0.1, 0.12, seg=8); b.ball(M["bush"], (-0.5, 2.6, 0.9), 0.14, smooth=True)
    b.box(M["paper"], (-0.5, D / 2 - 0.02, 1.7), (0.6, 0.03, 0.75)); b.box(M["red"], (-0.5, D / 2 - 0.04, 1.98), (0.6, 0.02, 0.18))
    for r in range(3):
        for c in range(4): b.box(M["wainscot"], (-0.72 + c * 0.15, D / 2 - 0.045, 1.75 - r * 0.15), (0.1, 0.01, 0.1))
    # TV on stand (tile x 0)
    b.box(M["darkwood"], (0.5, 2.6, 0.25), (0.9, 0.5, 0.5), bevel=0.02)
    b.box(M["wood"], (0.5, 2.6, 0.78), (0.8, 0.6, 0.56), bevel=0.06)
    b.box(M["screen"], (0.42, 2.29, 0.78), (0.52, 0.02, 0.4), bevel=0.03)
    b.cyl(M["darkmetal"], (0.78, 2.29, 0.86), 0.035, 0.03, seg=8, rot=(90, 0, 0)); b.cyl(M["darkmetal"], (0.78, 2.29, 0.72), 0.035, 0.03, seg=8, rot=(90, 0, 0))
    for a in (-25, 25): b.cyl(M["darkmetal"], (0.5, 2.6, 1.05), 0.01, 0.35, seg=4, rot=(0, a, 0))
    # fireplace (tile x 1)
    b.box(M["stone"], (1.5, 2.7, 0.65), (1.2, 0.6, 1.3), bevel=0.05)
    b.box(M["iron"], (1.5, 2.62, 0.42), (0.7, 0.05, 0.6))
    b.box(M["fire"], (1.5, 2.48, 0.3), (0.42, 0.14, 0.18), bevel=0.04)
    for x in (1.35, 1.65): b.cyl(M["trunk"], (x, 2.38, 0.16), 0.06, 0.45, seg=6, rot=(0, 90, 20))
    b.box(M["darkwood"], (1.5, 2.6, 1.35), (1.4, 0.7, 0.1))
    b.box(M["stone"], (1.5, 2.85, 2.1), (0.7, 0.3, 1.4))
    b.cyl(M["gold"], (1.2, 2.6, 1.4), 0.06, 0.18, seg=8); b.ball(M["flower_r"], (1.8, 2.6, 1.5), 0.1)
    # bed (tiles x 2..3, z -3..-2)
    b.box(M["darkwood"], (3.0, 2.0, 0.25), (1.6, 2.0, 0.3), bevel=0.03)
    b.box(M["darkwood"], (3.0, 2.95, 0.65), (1.7, 0.12, 1.1), bevel=0.03)
    b.box(M["darkwood"], (3.0, 1.0, 0.45), (1.7, 0.1, 0.6), bevel=0.03)
    b.box(M["white"], (3.0, 2.0, 0.45), (1.5, 1.85, 0.16), bevel=0.05)
    b.box(M["white"], (3.0, 2.6, 0.62), (1.1, 0.4, 0.15), bevel=0.07)
    for k in range(4):
        for c in range(3):
            b.box(M["quilt"] if (k + c) % 2 else M["quilt2"], (2.5 + c * 0.5, 1.2 + k * 0.32, 0.56), (0.49, 0.31, 0.05))
    # dining table + chairs (tile -3, 0)
    b.cyl(M["wood"], (-2.5, -0.5, 0.0), 0.08, 0.72, seg=8)
    b.cyl(M["wood"], (-2.5, -0.5, 0.72), 0.55, 0.06, seg=16)
    b.cyl(M["cream"], (-2.5, -0.5, 0.78), 0.4, 0.01, seg=16)
    b.cyl(M["blue"], (-2.4, -0.4, 0.78), 0.07, 0.18, seg=8); b.ball(M["flower_y"], (-2.4, -0.4, 1.0), 0.08); b.ball(M["flower_r"], (-2.32, -0.48, 0.98), 0.06)
    for y in (0.3, -1.3):
        b.box(M["darkwood"], (-2.5, y, 0.42), (0.45, 0.45, 0.06))
        for dx in (-0.18, 0.18):
            for dy in (-0.18, 0.18): b.box(M["darkwood"], (-2.5 + dx, y + dy, 0.2), (0.05, 0.05, 0.42))
        b.box(M["darkwood"], (-2.5, y + (0.2 if y > 0 else -0.2), 0.7), (0.45, 0.05, 0.5))
    # rug
    b.cyl(M["rug"], (1.0, -0.4, 0.0), 1.35, 0.03, seg=24)
    b.cyl(M["rug2"], (1.0, -0.4, 0.0), 1.0, 0.035, seg=24)
    b.cyl(M["rug"], (1.0, -0.4, 0.0), 0.6, 0.04, seg=24)
    # armchair by fire
    b.box(M["quilt"], (1.9, 0.6, 0.3), (0.8, 0.8, 0.4), bevel=0.08); b.box(M["quilt"], (1.9, 0.95, 0.7), (0.8, 0.15, 0.7), bevel=0.06)
    for x in (1.5, 2.3): b.box(M["quilt"], (x, 0.6, 0.55), (0.15, 0.8, 0.3), bevel=0.05)
    # plants
    for x in (-3.5, 3.5):
        b.cyl(M["roof"], (x, -2.5, 0), 0.22, 0.4, seg=10, r2=0.28)
        for k in range(6): b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (x, -2.5, 0.38), 0.5, 0.18, yaw=k * 60, tilt=35)
    # pictures
    b.box(M["darkwood"], (2.6, D / 2 - 0.03, 1.9), (0.7, 0.04, 0.5)); b.box(M["melonlite"], (2.6, D / 2 - 0.06, 1.9), (0.58, 0.02, 0.38))
    b.ball(M["flower_y"], (2.75, D / 2 - 0.08, 1.98), 0.06)
    # ceiling lamp hanging
    b.cyl(M["darkmetal"], (0.5, 0, 2.3), 0.01, 0.5, seg=4); b.cyl(M["lamp"], (0.5, 0, 2.1), 0.18, 0.2, seg=10, r2=0.05)
    return b.obj("interior")

def room_shell(b, floor_a, floor_b, wall, trim, stone_floor=False):
    W, D, H = 8.0, 6.0, 2.8
    if stone_floor:
        for ix in range(8):
            for iy in range(6):
                b.box(floor_a if (ix + iy) % 2 else floor_b, (-W / 2 + 0.5 + ix, -D / 2 + 0.5 + iy, -0.05), (0.96, 0.96, 0.1), bevel=0.03, jit=0.01)
        b.box(M["stonedark"], (0, 0, -0.12), (W, D, 0.06))
    else:
        for k in range(16):
            b.box(floor_a if k % 2 else floor_b, (-W / 2 + 0.25 + k * 0.5, 0, -0.05), (0.48, D, 0.1))
    b.box(wall, (0, D / 2 + 0.1, H / 2), (W + 0.4, 0.2, H))
    b.box(trim, (0, D / 2 - 0.02, 0.45), (W, 0.06, 0.9))
    b.box(M["darkwood"], (0, D / 2 - 0.05, 0.92), (W, 0.08, 0.06))
    for x in (-W / 2 - 0.1, W / 2 + 0.1):
        b.box(wall, (x, 0, H / 2), (0.2, D, H))
        b.box(trim, (x * 0.99, 0, 0.45), (0.06, D, 0.9))
        b.box(M["darkwood"], (x, D / 2 + 0.1, H / 2), (0.3, 0.3, H + 0.1))
    for x in (-2.5, 2.5):
        b.box(trim, (x, -D / 2 - 0.1, 0.25), (3.4, 0.2, 0.5))
    b.box(M["rug2"], (0, -D / 2 + 0.25, 0.01), (1.3, 0.6, 0.02), bevel=0.01)
    return W, D, H


def back_window(b, x, D, z=1.85, w=1.1, h=0.8):
    b.box(M["darkwood"], (x, D / 2 - 0.02, z), (w + 0.2, 0.12, h + 0.2))
    b.box(M["skysun"], (x, D / 2 - 0.06, z), (w, 0.06, h))
    b.box(M["darkwood"], (x, D / 2 - 0.1, z), (0.06, 0.04, h)); b.box(M["darkwood"], (x, D / 2 - 0.1, z), (w, 0.04, 0.06))


def workshop_interior():
    b = B()
    M.setdefault("plank", mat("plank", "#a8784a"))
    M.setdefault("coal", mat("coal", "#2a2420", 0.9))
    W, D, H = room_shell(b, M["stone"], M["stonedark"], M["plank"], M["darkwood"], stone_floor=True)
    # vertical wall boards on the back wall
    for k in range(16):
        b.box(M["wood"] if k % 2 else M["plank"], (-W / 2 + 0.25 + k * 0.5, D / 2 - 0.0, 1.8), (0.46, 0.05, 1.9))
    back_window(b, 0.9, D, z=1.95, w=1.0, h=0.7)
    # forge (tiles -4..-3 at the back)
    b.box(M["stone"], (-3.1, 2.45, 0.5), (1.7, 1.1, 1.0), bevel=0.06, jit=0.02)
    b.box(M["stonedark"], (-3.1, 2.45, 1.02), (1.5, 0.9, 0.06))
    b.box(M["coal"], (-3.1, 2.4, 1.06), (1.1, 0.6, 0.06), jit=0.02)
    b.box(M["fire"], (-3.1, 2.4, 1.1), (0.8, 0.4, 0.05), jit=0.02)
    for k in range(9):
        b.ball(M["fire"] if k % 3 else M["coal"], (-3.5 + (k % 3) * 0.4, 2.25 + (k // 3) * 0.18, 1.12), 0.09, jit=0.02)
    b.box(M["fire"], (-3.1, 1.88, 0.45), (0.6, 0.04, 0.35))  # glowing firebox mouth
    b.cyl(M["darkmetal"], (-3.1, 2.45, 1.75), 0.8, 0.65, seg=4, rot=(0, 0, 45), r2=0.25)
    b.cyl(M["darkmetal"], (-3.1, 2.6, 2.4), 0.22, 0.6, seg=8)
    # bellows
    b.box(M["leather"], (-2.0, 2.4, 0.55), (0.35, 0.6, 0.22), bevel=0.06)
    b.box(M["wood"], (-2.0, 2.4, 0.68), (0.4, 0.7, 0.04)); b.box(M["wood"], (-2.0, 2.4, 0.42), (0.4, 0.7, 0.04))
    b.cyl(M["darkmetal"], (-2.0, 2.0, 0.55), 0.04, 0.3, seg=6, rot=(90, 0, 0))
    # anvil on a stump (tile -2,-1)
    b.cyl(M["trunk"], (-1.5, 0.5, 0), 0.32, 0.5, seg=10, jit=0.01)
    b.box(M["iron"], (-1.5, 0.5, 0.58), (0.3, 0.22, 0.16), bevel=0.02)
    b.box(M["iron"], (-1.5, 0.5, 0.72), (0.62, 0.26, 0.12), bevel=0.02)
    b.cyl(M["iron"], (-1.88, 0.5, 0.72), 0.07, 0.25, seg=8, rot=(0, -90, 0), r2=0.01)
    b.box(M["darkmetal"], (-1.35, 0.5, 0.81), (0.35, 0.06, 0.04), rot=(0, 0, 20))  # hammer on anvil
    b.box(M["wood"], (-1.2, 0.62, 0.81), (0.04, 0.3, 0.04), rot=(0, 0, 20))
    # quench barrel (tile -4,-1)
    b.cyl(M["wood"], (-3.45, 0.5, 0), 0.36, 0.75, seg=12, r2=0.4)
    for z in (0.12, 0.6): b.cyl(M["darkmetal"], (-3.45, 0.5, z), 0.405, 0.05, seg=12)
    b.cyl(M["water2"], (-3.45, 0.5, 0.7), 0.36, 0.02, seg=12)
    # workbench + pegboard (tiles 0..1 at the back)
    b.box(M["wood"], (1.0, 2.55, 0.86), (2.1, 0.8, 0.1), bevel=0.02)
    for dx in (-0.95, 0.95):
        for dy in (-0.3, 0.3): b.box(M["darkwood"], (1.0 + dx, 2.55 + dy, 0.4), (0.09, 0.09, 0.82))
    b.box(M["darkwood"], (1.0, 2.55, 0.25), (1.9, 0.6, 0.05))
    for k in range(3): b.box(M["plank"], (0.4 + k * 0.08, 2.5, 0.32 + k * 0.06), (1.0, 0.18, 0.05))
    b.box(M["metal"], (0.55, 2.45, 0.93), (0.6, 0.02, 0.12), rot=(0, 0, 10)); b.box(M["wood"], (0.15, 2.38, 0.95), (0.18, 0.06, 0.1))  # saw
    b.box(M["darkmetal"], (1.7, 2.5, 0.98), (0.2, 0.2, 0.14))  # vise
    b.box(M["plank"], (1.3, 2.6, 0.93), (0.5, 0.3, 0.05))
    b.box(M["darkwood"], (1.0, D / 2 - 0.08, 1.45), (2.0, 0.05, 0.8))
    for k in range(5):
        x = 0.25 + k * 0.38
        b.box(M["wood"], (x, D / 2 - 0.14, 1.45), (0.04, 0.04, 0.45))
        b.box(M["iron"] if k % 2 else M["copper"], (x, D / 2 - 0.14, 1.7), (0.16, 0.06, 0.08), bevel=0.01)
    # lumber pile (tile 3, -3..-2)
    for r in range(3):
        for c in range(3 - r):
            b.cyl(M["trunk"], (3.3, 1.6 + c * 0.32 + r * 0.16, 0.16 + r * 0.28), 0.15, 1.3, seg=8, rot=(90, 0, 0), jit=0.01)
    for k in range(4): b.box(M["plank"], (3.4, 2.75, 0.06 + k * 0.08), (0.9, 0.4, 0.07), rot=(0, 0, k * 3))
    # crates (tile 3, 1)
    b.box(M["wood"], (3.3, -1.7, 0.3), (0.6, 0.6, 0.6), bevel=0.03)
    b.box(M["plank"], (3.25, -1.7, 0.75), (0.45, 0.45, 0.3), bevel=0.03, rot=(0, 0, 15))
    # finished goods: a little display of tools on the side wall
    b.box(M["darkwood"], (-W / 2 + 0.05, -0.8, 1.6), (0.05, 1.4, 0.06))
    for k in range(3):
        b.box(M["wood"], (-W / 2 + 0.1, -1.3 + k * 0.5, 1.35), (0.04, 0.04, 0.5))
        b.box(M["copper"], (-W / 2 + 0.12, -1.3 + k * 0.5, 1.62), (0.06, 0.18, 0.1), bevel=0.01)
    # sawdust patches, hanging lamp
    M.setdefault("sawdust", mat("sawdust", "#8a6a48", 1.0))
    for k in range(4): b.cyl(M["sawdust"], (0.5 + k * 0.45, 1.55 - (k % 2) * 0.25, 0.0), 0.16 + (k % 2) * 0.06, 0.008, seg=7, jit=0.03)
    b.cyl(M["darkmetal"], (0.0, 0.0, 2.3), 0.01, 0.5, seg=4); b.cyl(M["lamp"], (0.0, 0.0, 2.1), 0.18, 0.2, seg=10, r2=0.05)
    return b.obj("workshop_interior")


def june_interior():
    b = B()
    M.setdefault("sagepaper", mat("sagepaper", "#b9c9a0"))
    M.setdefault("bookr", mat("bookr", "#a83a32")); M.setdefault("bookg", mat("bookg", "#3f7a4a")); M.setdefault("bookb", mat("bookb", "#3a5a9a")); M.setdefault("booky", mat("booky", "#d8a840"))
    W, D, H = room_shell(b, M["floor"], M["floor2"], M["sagepaper"], M["wainscot"])
    back_window(b, -0.6, D, z=1.95, w=0.9, h=0.65)
    # bookshelf (tiles -4..-3 at the back)
    b.box(M["darkwood"], (-3.2, 2.72, 1.05), (1.6, 0.42, 2.1), bevel=0.02)
    books = [M["bookr"], M["bookg"], M["bookb"], M["booky"], M["cream"]]
    for sh in range(4):
        z = 0.18 + sh * 0.5
        b.box(M["wood"], (-3.2, 2.55, z - 0.05), (1.5, 0.36, 0.04))
        x = -3.9
        k = sh * 3
        while x < -2.55:
            w = 0.07 + ((k * 37) % 5) * 0.015; h = 0.3 + ((k * 13) % 4) * 0.03
            b.box(books[k % 5], (x + w / 2, 2.5, z + h / 2 - 0.03), (w, 0.26, h), rot=(0, 8 if k % 7 == 0 else 0, 0))
            x += w + 0.01; k += 1
    # writing desk with papers and a town map (tiles -2..-1 at the back)
    b.box(M["wood"], (-0.9, 2.55, 0.74), (1.3, 0.7, 0.07), bevel=0.02)
    for dx in (-0.58, 0.58):
        for dy in (-0.28, 0.28): b.box(M["darkwood"], (-0.9 + dx, 2.55 + dy, 0.36), (0.07, 0.07, 0.72))
    b.box(M["paper"], (-1.1, 2.5, 0.79), (0.5, 0.36, 0.01), rot=(0, 0, 6))
    b.box(M["paper"], (-0.6, 2.62, 0.79), (0.3, 0.22, 0.01), rot=(0, 0, -10))
    b.cyl(M["darkwood"], (-0.4, 2.7, 0.78), 0.05, 0.08, seg=8); b.box(M["white"], (-0.38, 2.7, 0.9), (0.02, 0.01, 0.2), rot=(0, 25, 0))
    b.box(M["darkwood"], (-0.9, D / 2 - 0.04, 1.55), (1.0, 0.04, 0.7))  # framed town map
    b.box(M["melonlite"], (-0.9, D / 2 - 0.07, 1.55), (0.88, 0.02, 0.58))
    b.box(M["water2"], (-0.75, D / 2 - 0.08, 1.48), (0.3, 0.01, 0.18)); b.box(M["roof"], (-1.15, D / 2 - 0.08, 1.65), (0.12, 0.01, 0.1))
    b.box(M["purple"], (-0.9, 1.95, 0.45), (0.45, 0.42, 0.08), bevel=0.03)  # desk chair
    b.box(M["darkwood"], (-0.9, 1.75, 0.75), (0.45, 0.06, 0.55))
    # fireplace with kettle (tiles 1..2 at the back)
    b.box(M["stone"], (1.6, 2.7, 0.65), (1.3, 0.6, 1.3), bevel=0.05)
    b.box(M["iron"], (1.6, 2.62, 0.42), (0.72, 0.05, 0.6))
    b.box(M["fire"], (1.6, 2.48, 0.3), (0.42, 0.14, 0.18), bevel=0.04)
    b.box(M["darkwood"], (1.6, 2.6, 1.35), (1.5, 0.7, 0.1))
    b.box(M["stone"], (1.6, 2.85, 2.1), (0.7, 0.3, 1.4))
    b.ball(M["darkmetal"], (1.25, 2.55, 1.5), 0.14, scale=(1, 1, 0.8), smooth=True, uv=(14, 8))
    b.cyl(M["darkmetal"], (1.08, 2.55, 1.52), 0.03, 0.14, seg=6, rot=(0, -50, 0))
    b.box(M["darkwood"], (1.95, 2.7, 1.85), (0.5, 0.04, 0.6))  # portrait of Odell
    b.box(M["skysun"], (1.95, 2.66, 1.85), (0.4, 0.02, 0.5))
    b.ball(M["skin"], (1.95, 2.64, 1.92), 0.08); b.ball(M["greyhair"], (1.95, 2.64, 1.99), 0.07, scale=(1.1, 0.4, 0.6))
    b.box(M["overall"], (1.95, 2.645, 1.72), (0.2, 0.01, 0.14))
    # grandfather clock (tile 3 at the back)
    b.box(M["darkwood"], (3.4, 2.7, 1.0), (0.5, 0.4, 2.0), bevel=0.03)
    b.cyl(M["cream"], (3.4, 2.49, 1.65), 0.17, 0.02, seg=16, rot=(90, 0, 0))
    b.cyl(M["gold"], (3.4, 2.48, 0.9), 0.08, 0.02, seg=12, rot=(90, 0, 0))
    b.box(M["gold"], (3.4, 2.48, 1.15), (0.02, 0.01, 0.45))
    # tea table with teapot and cups (tile 0,-1) and two armchairs
    b.cyl(M["wood"], (0.5, 0.5, 0.0), 0.08, 0.55, seg=8)
    b.cyl(M["wood"], (0.5, 0.5, 0.55), 0.48, 0.05, seg=18)
    b.cyl(M["cream"], (0.5, 0.5, 0.6), 0.38, 0.01, seg=18)
    b.ball(M["white"], (0.5, 0.55, 0.72), 0.12, scale=(1, 1, 0.85), smooth=True, uv=(14, 8))
    b.cyl(M["white"], (0.36, 0.55, 0.72), 0.025, 0.14, seg=6, rot=(0, -55, 0)); b.ball(M["bookb"], (0.5, 0.55, 0.83), 0.03)
    for x in (0.25, 0.75): b.cyl(M["white"], (x, 0.32, 0.6), 0.05, 0.06, seg=10, r2=0.06)
    for x, rot in ((-0.45, 90), (1.45, -90)):
        b.box(M["purple"], (x, 0.5, 0.25), (0.75, 0.75, 0.35), bevel=0.08)
        b.box(M["purple"], (x + (-0.33 if x < 0 else 0.33), 0.5, 0.6), (0.14, 0.75, 0.7), bevel=0.06)
        for dy in (-0.33, 0.33): b.box(M["purple"], (x, 0.5 + dy, 0.48), (0.7, 0.12, 0.25), bevel=0.04)
    # oval rug, plants, cat basket
    b.cyl(M["rug"], (0.5, 0.3, 0.0), 1.6, 0.03, seg=28)
    b.cyl(M["rug2"], (0.5, 0.3, 0.0), 1.25, 0.035, seg=28)
    for x in (-3.5, 3.5):
        b.cyl(M["roof"], (x, -2.4, 0), 0.22, 0.4, seg=10, r2=0.28)
        for k in range(7): b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (x, -2.4, 0.38), 0.55, 0.2, yaw=k * 51, tilt=35)
    b.cyl(M["straw"], (-3.2, 0.2, 0.0), 0.4, 0.18, seg=14, r2=0.45); b.cyl(M["quilt"], (-3.2, 0.2, 0.1), 0.34, 0.06, seg=14)
    b.cyl(M["blue"], (2.9, -0.6, 0), 0.12, 0.3, seg=8)  # umbrella stand
    for k in range(2): b.cyl(M["darkwood"], (2.9 + k * 0.05, -0.6, 0.1), 0.015, 0.75, seg=4, rot=(8 - k * 16, 0, 0))
    b.cyl(M["darkmetal"], (0.5, 0.5, 2.3), 0.01, 0.5, seg=4); b.cyl(M["lamp"], (0.5, 0.5, 2.1), 0.2, 0.2, seg=10, r2=0.06)
    return b.obj("june_interior")


def extra_items():
    """round 13: more dishes and fish"""
    M.setdefault("sunfish", mat("sunfish", "#e8a83a")); M.setdefault("pike", mat("pike", "#5a7a3a")); M.setdefault("icefish", mat("icefish", "#bfe0f0", 0.3))
    M.setdefault("eel", mat("eel", "#3a3a4a", 0.4)); M.setdefault("chowder", mat("chowder", "#f0dca0")); M.setdefault("sorbet", mat("sorbet", "#f8a0b0", 0.4))
    M.setdefault("cake", mat("cake", "#e8b070")); M.setdefault("icing", mat("icing", "#fff4e8"))

    def plate(b, bowl=False):
        if bowl:
            b.cyl(M["plate"], (0, 0, 0), 0.13, 0.12, seg=14, r2=0.18, smooth=True)
        else:
            b.cyl(M["plate"], (0, 0, 0), 0.17, 0.03, seg=16, r2=0.21, smooth=True)
    # carrot cake
    b = B(); plate(b); b.cyl(M["cake"], (0, 0, 0.03), 0.13, 0.12, seg=16, smooth=True); b.cyl(M["icing"], (0, 0, 0.15), 0.135, 0.03, seg=16, smooth=True)
    for k in range(5): b.ball(M["carrot"], (math.cos(k * 1.26) * 0.08, math.sin(k * 1.26) * 0.08, 0.19), 0.025, scale=(1, 1, 1.6), smooth=True)
    b.obj("item_carrotcake")
    # corn chowder
    b = B(); plate(b, True); b.cyl(M["chowder"], (0, 0, 0.1), 0.165, 0.02, seg=14)
    for k in range(9): b.ball(M["corn"], (math.cos(k * 0.7) * 0.1 * (k % 3) / 2, math.sin(k * 0.7) * 0.1 * (k % 3) / 2, 0.125), 0.02, smooth=True)
    b.ball(M["potato"], (0.05, -0.04, 0.12), 0.03); b.leaf(M["cropleaf"], (-0.04, 0.03, 0.12), 0.05, 0.03, yaw=60, tilt=80)
    b.obj("item_cornchowder")
    # tomato soup
    b = B(); plate(b, True); b.cyl(M["tomato"], (0, 0, 0.1), 0.165, 0.02, seg=14); b.ball(M["white"], (0.0, 0.0, 0.12), 0.05, scale=(1.6, 1, 0.15))
    for k in range(3): b.leaf(M["cropleaf"], (0.02, 0.02, 0.125), 0.05, 0.03, yaw=k * 120, tilt=85)
    b.obj("item_tomatosoup")
    # kale & garlic saute
    b = B(); plate(b)
    for k in range(9): b.leaf(M["kale"] if k % 2 else M["kale2"], (0, 0, 0.04), 0.12, 0.09, yaw=k * 40, tilt=75)
    for k in range(4): b.ball(M["garlic"], (math.cos(k * 1.6) * 0.06, math.sin(k * 1.6) * 0.06, 0.07), 0.022, smooth=True)
    b.obj("item_kalesaute")
    # melon sorbet
    b = B(); b.cyl(M["glass"], (0, 0, 0), 0.06, 0.1, seg=12, r2=0.04); b.cyl(M["glass"], (0, 0, 0.1), 0.02, 0.06, seg=8); b.cyl(M["glass"], (0, 0, 0.16), 0.13, 0.06, seg=14, r2=0.15)
    for k, (dx, dy, dz) in enumerate(((0, 0, 0.26), (0.06, 0.04, 0.22), (-0.06, -0.03, 0.22))): b.ball(M["sorbet"] if k else M["melonlite"], (dx, dy, dz), 0.07, uv=(12, 8), smooth=True)
    b.leaf(M["cropleaf"], (0.0, 0.0, 0.32), 0.07, 0.04, yaw=20, tilt=40)
    b.obj("item_melonsorbet")
    # trout bake
    b = B(); plate(b)
    b.ball(M["trout"], (0, 0, 0.07), 0.08, scale=(2.2, 0.8, 0.6), uv=(12, 8), smooth=True)
    for k in range(3): b.box(M["darkwood"], (-0.08 + k * 0.08, 0, 0.11), (0.015, 0.12, 0.01))
    for k in range(4): b.ball(M["potato"], (math.cos(k * 1.6 + 0.4) * 0.13, math.sin(k * 1.6 + 0.4) * 0.12, 0.05), 0.03, smooth=True)
    b.ball(M["garlic"], (0.1, 0.06, 0.08), 0.02); b.leaf(M["cropleaf"], (-0.1, -0.05, 0.08), 0.06, 0.03, yaw=10, tilt=80)
    b.obj("item_troutbake")
    # new fish
    for nm, body, sc, sy in (("item_sunfish", "sunfish", 0.85, 0.9), ("item_pike", "pike", 1.3, 0.45), ("item_icefish", "icefish", 0.8, 0.5), ("item_eel", "eel", 1.25, 0.32)):
        b = B()
        b.ball(M[body], (0, 0, 0.1 * sc), 0.12 * sc, scale=(2.0 if body != "eel" else 3.0, 0.55, sy * 1.0 + 0.2), uv=(12, 8), smooth=True)
        b.ball(M["fishbelly"] if body != "eel" else M["eel"], (0, 0, 0.07 * sc), 0.1 * sc, scale=(1.8 if body != "eel" else 2.8, 0.5, 0.6), uv=(12, 8), smooth=True)
        t = bmesh.new(); vs = [t.verts.new(p) for p in [(-0.2 * sc, 0, 0.1 * sc), (-0.36 * sc, 0, 0.22 * sc), (-0.36 * sc, 0, -0.02 * sc)]]; t.faces.new(vs); b._add(t, M[body], Matrix.Identity(4))
        if body != "eel":
            t = bmesh.new(); vs = [t.verts.new(p) for p in [(-0.05 * sc, 0, 0.17 * sc), (0.08 * sc, 0, 0.17 * sc), (-0.08 * sc, 0, 0.27 * sc)]]; t.faces.new(vs); b._add(t, M[body], Matrix.Identity(4))
        ex = 0.17 * sc * (1.45 if body == "eel" else 1)
        b.ball(M["eye"], (ex, -0.055 * sc, 0.12 * sc), 0.022); b.ball(M["eye"], (ex, 0.055 * sc, 0.12 * sc), 0.022)
        if body == "sunfish": b.ball(M["red"], (0.05 * sc, 0, 0.1 * sc), 0.05 * sc, scale=(0.6, 1.15, 0.6))
        if body == "pike":
            for k in range(5): b.ball(M["melonlite"], ((-0.15 + k * 0.08) * sc, 0, 0.12 * sc), 0.025 * sc, scale=(0.6, 1.15, 0.8))
        if body == "icefish":
            for k in range(3): b.ball(M["white"], ((-0.06 + k * 0.07) * sc, 0, 0.15 * sc), 0.02 * sc, scale=(0.6, 1.15, 0.6))
        b.obj(nm)


def mine_room_variant(kind):
    """kind 'ice' (frost & crystal floors) or 'basalt' (magma floors). Same footprint & blocked tiles as mine_room."""
    b = B()
    W, D = 12.0, 9.0
    rr = random.Random(11 if kind == "ice" else 13)
    if kind == "ice":
        M.setdefault("icewall", mat("icewall", "#7f95b8")); M.setdefault("icewall2", mat("icewall2", "#6a7fa6"))
        M.setdefault("icefloor", mat("icefloor", "#9cb0c8", 0.35)); M.setdefault("icefloor2", mat("icefloor2", "#8aa0bc", 0.35))
        M.setdefault("icicle", mat("icicle", "#d8f0ff", 0.1, 0, 0.6))
        wa, wb, fa, fb = M["icewall"], M["icewall2"], M["icefloor"], M["icefloor2"]
    else:
        M.setdefault("basalt", mat("basalt", "#3e3438")); M.setdefault("basalt2", mat("basalt2", "#4a3c3e"))
        M.setdefault("ashfloor", mat("ashfloor", "#4a3a36")); M.setdefault("ashfloor2", mat("ashfloor2", "#3c302c"))
        M.setdefault("lavaglow", mat("lavaglow", "#ff6a1a", 0.6, 0, 3.0))
        wa, wb, fa, fb = M["basalt"], M["basalt2"], M["ashfloor"], M["ashfloor2"]
    for i in range(24):
        for j in range(18):
            x, y = -W / 2 + 0.25 + i * 0.5, -D / 2 + 0.25 + j * 0.5
            b.box(fa if (i * 5 + j * 7) % 6 else fb, (x, y, -0.05 + rr.uniform(-0.02, 0.02)), (0.5, 0.5, 0.1))
    if kind == "ice":
        for k in range(26):
            x = -W / 2 + k * (W / 25)
            b.ball(wb if k % 3 else wa, (x, D / 2 + 0.4, 0.9), 1.1 + rr.uniform(0, 0.4), scale=(0.8, 0.7, 1.7), sub=1, jit=0.1)
        for k in range(20):
            y = -D / 2 + k * (D / 19)
            for sx in (-1, 1): b.ball(wa if k % 2 else wb, (sx * (W / 2 + 0.5), y, 0.7), 0.9 + rr.uniform(0, 0.35), scale=(0.7, 0.8, 1.5), sub=1, jit=0.1)
        # icicles hanging from the back wall, a frozen waterfall to the left of the ladder
        for k in range(34):
            x = -W / 2 + 0.3 + k * (W - 0.6) / 33
            if abs(x) < 0.8: continue
            h = rr.uniform(0.3, 0.9)
            b.cyl(M["icicle"], (x, D / 2 - 0.25 + rr.uniform(-0.1, 0.1), 2.6), 0.06 + rr.uniform(0, 0.04), h, seg=5, r2=0.0, rot=(180, 0, 0))
        for k in range(7):
            b.box(M["icicle"], (-2.4 + k * 0.12, D / 2 - 0.3, 1.3), (0.14, 0.12, 2.6 - abs(k - 3) * 0.2), bevel=0.03)
        b.ball(M["icicle"], (-2.05, D / 2 - 0.5, 0.15), 0.6, scale=(1.4, 0.8, 0.35), sub=2, smooth=True)
        # ice crystals at the corners (same corner tiles as the earth room)
        for (x, y, sc) in [(-5.3, 3.6, 1.7), (5.2, 3.5, 1.5), (-5.4, -3.2, 1.3), (5.3, -3.0, 1.4), (2.2, 3.9, 1.1)]:
            crystal_cluster(b, M["icicle"], (x, y, 0), sc, int(x * 13))
        # a frozen boulder heap where the earth room keeps its mine cart
        for k in range(5): b.ball(wa if k % 2 else wb, (3.0 + rr.uniform(-0.5, 0.5), -1.0 + rr.uniform(-0.5, 0.5), 0.35), 0.45 + rr.uniform(0, 0.2), sub=1, jit=0.08)
        b.ball(M["icicle"], (3.0, -1.0, 0.9), 0.3, scale=(1, 1, 0.5), sub=1)
        # lamps: blue crystal sconces instead of timber beams
        for x in (-3.5, 0.0, 3.5):
            b.box(M["darkmetal"], (x, D / 2 - 0.35, 2.1), (0.16, 0.16, 0.24)); b.box(M["teal_crystal"], (x, D / 2 - 0.35, 2.25), (0.1, 0.1, 0.3))
    else:
        # basalt columns: hexagonal pillars of varying height
        for k in range(30):
            x = -W / 2 + k * (W / 29)
            h = rr.uniform(2.0, 3.4)
            b.cyl(wa if k % 2 else wb, (x, D / 2 + 0.35 + rr.uniform(-0.15, 0.15), 0), 0.24, h, seg=6, rot=(0, 0, rr.uniform(0, 60)))
        for k in range(22):
            y = -D / 2 + k * (D / 21)
            for sx in (-1, 1):
                h = rr.uniform(1.4, 2.6)
                b.cyl(wb if k % 2 else wa, (sx * (W / 2 + 0.35), y, 0), 0.26, h, seg=6, rot=(0, 0, rr.uniform(0, 60)))
        # a glowing lava-fall seam on the back wall
        for k in range(6): b.box(M["lavaglow"], (-3.0 + rr.uniform(-0.1, 0.1), D / 2 + 0.05, 0.4 + k * 0.42), (0.16 + rr.uniform(0, 0.08), 0.1, 0.44), rot=(0, rr.uniform(-12, 12), 0))
        b.box(M["lavaglow"], (-3.0, D / 2 - 0.2, 0.02), (0.9, 0.5, 0.03))
        for (x, y, sc) in [(-5.3, 3.6, 1.6), (5.2, 3.5, 1.5), (-5.4, -3.2, 1.2), (5.3, -3.0, 1.3), (2.2, 3.9, 1.0)]:
            for k in range(3): b.cyl(wa, (x + rr.uniform(-0.3, 0.3), y + rr.uniform(-0.3, 0.3), 0), 0.2, rr.uniform(0.5, 1.3) * sc, seg=6)
            b.box(M["lavaglow"], (x, y, 0.02), (0.5, 0.5, 0.03))
        for k in range(4): b.cyl(wb, (3.0 + rr.uniform(-0.45, 0.45), -1.0 + rr.uniform(-0.45, 0.45), 0), 0.22, rr.uniform(0.6, 1.4), seg=6)
        # iron braziers instead of hanging lamps
        for x in (-3.5, 0.0, 3.5):
            b.cyl(M["darkmetal"], (x, D / 2 - 0.4, 1.6), 0.18, 0.2, seg=8, r2=0.24); b.cyl(M["darkmetal"], (x, D / 2 - 0.4, 1.0), 0.04, 0.6, seg=6)
            b.ball(M["fire"], (x, D / 2 - 0.4, 1.85), 0.14, scale=(1, 1, 1.4), sub=1)
    # the exit ladder (same in every room)
    for sx in (-0.3, 0.3): b.box(M["wood"], (sx, D / 2 - 0.15, 1.6), (0.07, 0.07, 3.2), rot=(-8, 0, 0))
    for k in range(9): b.box(M["wood"], (0, D / 2 - 0.12 + k * 0.02, 0.3 + k * 0.34), (0.6, 0.05, 0.05))
    b.ball(M["skysun"], (0, D / 2 + 0.3, 3.6), 0.5, scale=(1.4, 0.4, 0.6), sub=1)
    for k in range(14):
        x = -W / 2 + k * (W / 13)
        if abs(x) < 1.2: continue
        b.ball(wa, (x, -D / 2 - 0.4, 0.2), 0.55 + rr.uniform(0, 0.2), scale=(1, 0.8, 0.6), sub=1, jit=0.08)
    return b.obj("mine_room_" + kind)


def cow():
    M.setdefault("cowwhite", mat("cowwhite", "#f4efe6")); M.setdefault("cowspot", mat("cowspot", "#5a4030")); M.setdefault("cowpink", mat("cowpink", "#f0a8a0"))
    M.setdefault("horn", mat("horn", "#e8dcc0"))
    root = empty("cow")
    b = B()
    b.ball(M["cowwhite"], (0, 0, 0), 0.38, scale=(0.95, 1.55, 0.85), uv=(14, 10), smooth=True)
    for (x, y, z, r) in [(0.22, 0.25, 0.12, 0.16), (-0.25, -0.2, 0.18, 0.18), (0.18, -0.38, -0.05, 0.12), (-0.2, 0.42, 0.05, 0.12)]:
        b.ball(M["cowspot"], (x * 1.2, y, z), r, scale=(0.5, 1.2, 1.0), uv=(10, 8), smooth=True)
    b.ball(M["cowpink"], (0, 0.25, -0.3), 0.12, scale=(1.2, 1, 0.5), uv=(8, 6), smooth=True)
    b.cyl(M["cowspot"], (0, 0.6, 0.05), 0.03, 0.3, seg=5, rot=(-140, 0, 0))
    bo = b.obj("cow_body", (0, 0, 0.62), root)
    h = B()
    h.ball(M["cowwhite"], (0, 0, 0), 0.22, scale=(0.9, 1.15, 0.9), uv=(12, 8), smooth=True)
    h.ball(M["cowpink"], (0, -0.2, -0.07), 0.13, scale=(1.15, 0.8, 0.75), uv=(10, 8), smooth=True)
    for x in (-0.05, 0.05): h.ball(M["eye"], (x, -0.29, -0.06), 0.018)
    for x in (-0.11, 0.11): h.ball(M["eye"], (x, -0.15, 0.08), 0.03)
    for s in (-1, 1):
        h.cyl(M["horn"], (s * 0.12, 0.02, 0.17), 0.03, 0.12, seg=6, r2=0.008, rot=(0, s * 35, 0))
        h.ball(M["cowwhite"], (s * 0.22, 0.04, 0.06), 0.07, scale=(1.5, 0.5, 0.7), smooth=True)
    h.ball(M["cowspot"], (0.08, 0.04, 0.15), 0.08, scale=(1, 1, 0.5))
    h.obj("cow_head", (0, -0.6, 0.2), bo)
    for k, (x, y) in enumerate([(-0.2, -0.38), (0.2, -0.38), (-0.2, 0.38), (0.2, 0.38)]):
        l = B()
        l.cyl(M["cowwhite"], (0, 0, -0.42), 0.075, 0.42, seg=8)
        l.cyl(M["cowspot"], (0, 0, -0.46), 0.08, 0.07, seg=8)
        l.obj(f"cow_leg{k}", (x, y, 0.44), root)
    return root


def barn():
    M.setdefault("barnred", mat("barnred", "#a8433a")); M.setdefault("barntrim", mat("barntrim", "#f3ead8"))
    b = B()
    W, D, H = 3.6, 3.0, 1.9
    b.box(M["stonedark"], (0, 0, 0.12), (W + 0.3, D + 0.3, 0.24), bevel=0.03)
    b.box(M["barnred"], (0, 0, 0.24 + H / 2), (W, D, H))
    for k in range(13): b.box(M["roofdark"], (-W / 2 + 0.15 + k * (W - 0.3) / 12, -D / 2 - 0.02, 0.24 + H / 2), (0.03, 0.03, H))
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2): b.box(M["barntrim"], (x, y, 0.24 + H / 2), (0.14, 0.14, H + 0.02))
    b.prism(M["roofdark"], (0, 0, 0.24 + H), W + 0.5, D + 0.5, 1.3)
    for x in (-W / 2 - 0.02, W / 2 + 0.02):
        t = bmesh.new()
        vs = [t.verts.new(q) for q in [(x, -D / 2, 0.24 + H), (x, D / 2, 0.24 + H), (x, 0, 0.24 + H + 1.25)]]
        t.faces.new(vs); b._add(t, M["barnred"], Matrix.Identity(4))
    # big double door with the white X braces
    b.box(M["darkwood"], (0, -D / 2 - 0.03, 0.24 + 0.75), (1.5, 0.06, 1.5))
    for s in (-1, 1):
        b.box(M["barntrim"], (s * 0.38, -D / 2 - 0.07, 0.99), (0.08, 0.04, 1.6), rot=(0, s * 38, 0))
        b.box(M["barntrim"], (s * 0.38, -D / 2 - 0.07, 0.99), (0.7, 0.04, 0.08))
    b.box(M["barntrim"], (0, -D / 2 - 0.07, 1.76), (1.6, 0.05, 0.1)); b.box(M["barntrim"], (0, -D / 2 - 0.07, 0.25), (1.6, 0.05, 0.08))
    for y in (-1.2, 1.2): b.ball(M["straw"], (W / 2 + 0.35, y * 0.6, 0.35), 0.35, scale=(1, 1.3, 0.8), sub=1, jit=0.04)
    return b.obj("barn")


def r16_items():
    M.setdefault("milkglass", mat("milkglass", "#f8f8f4", 0.25)); M.setdefault("cheese", mat("cheese", "#f2c84a")); M.setdefault("custard", mat("custard", "#f6dc8a", 0.4))
    M.setdefault("iron", mat("iron_ore", "#a8b0b8", 0.5, 0.6)); M.setdefault("goldore", mat("goldore", "#ffcc3a", 0.35, 0.8))
    b = B(); b.cyl(M["milkglass"], (0, 0, 0), 0.09, 0.22, seg=12, smooth=True); b.cyl(M["milkglass"], (0, 0, 0.22), 0.05, 0.08, seg=10, r2=0.04, smooth=True)
    b.cyl(M["red"], (0, 0, 0.3), 0.045, 0.03, seg=10); b.cyl(M["blue"], (0, 0, 0.09), 0.092, 0.05, seg=12); b.obj("item_milk")
    b = B(); t = bmesh.new()
    vs = [t.verts.new(p) for p in [(0, 0, 0), (0.24, -0.08, 0), (0.24, 0.08, 0), (0, 0, 0.14), (0.24, -0.08, 0.14), (0.24, 0.08, 0.14)]]
    t.faces.new([vs[0], vs[2], vs[1]]); t.faces.new([vs[3], vs[4], vs[5]]); t.faces.new([vs[0], vs[1], vs[4], vs[3]]); t.faces.new([vs[1], vs[2], vs[5], vs[4]]); t.faces.new([vs[2], vs[0], vs[3], vs[5]])
    b._add(t, M["cheese"], Matrix.Translation((-0.12, 0, 0)))
    for (x, y, z) in [(0.05, -0.04, 0.07), (0.1, 0.03, 0.1), (0.0, 0.0, 0.14)]: b.ball(M["butter"], (x, y, z), 0.022)
    b.obj("item_cheese")
    b = B(); b.cyl(M["plate"], (0, 0, 0), 0.13, 0.12, seg=14, r2=0.18, smooth=True); b.cyl(M["custard"], (0, 0, 0.1), 0.165, 0.025, seg=14)
    b.ball(M["crust"], (0.0, 0.0, 0.13), 0.05, scale=(1.6, 1.6, 0.3)); b.ball(M["berry"], (0.04, 0.02, 0.15), 0.025); b.obj("item_custard")
    for nm, m in (("iron", M["iron"]), ("gold", M["goldore"])):
        bb = B(); bb.ball(M["cavewall2"], (0, 0, 0.11), 0.13, sub=1, jit=0.02)
        for k in range(5): bb.ball(m, (math.cos(k * 1.3) * 0.1, math.sin(k * 1.3) * 0.09, 0.15), 0.05, sub=1)
        bb.obj("item_" + nm)
        bb = B(); bb.ball(M["cavewall2"], (0, 0, 0.3), 0.4, scale=(1.1, 1, 0.8), sub=1, jit=0.07)
        r2 = random.Random(5 if nm == "iron" else 9)
        for k in range(8):
            a = r2.uniform(0, 6.28); z = r2.uniform(0.2, 0.55)
            bb.ball(m, (math.cos(a) * 0.33, math.sin(a) * 0.31, z), 0.08, sub=1, jit=0.02)
        bb.obj("ore_" + nm)


def pip_interior():
    b = B()
    M.setdefault("skypaper", mat("skypaper", "#a8cce8")); M.setdefault("crayonr", mat("crayonr", "#e84a3a")); M.setdefault("crayong", mat("crayong", "#4ab84a"))
    M.setdefault("crayonb", mat("crayonb", "#3a7ae8")); M.setdefault("crayony", mat("crayony", "#f2c83a")); M.setdefault("frog", mat("frog", "#6ac84a", 0.6))
    M.setdefault("mattress", mat("mattress", "#f4ead8"))
    W, D, H = room_shell(b, M["floor"], M["floor2"], M["skypaper"], M["wainscot"])
    back_window(b, 0.6, D, z=1.95, w=0.9, h=0.65)
    # painted clouds & stars on the wallpaper
    for (x, z) in ((-2.6, 2.2), (2.2, 2.35), (-0.8, 2.45)):
        for k in range(3): b.ball(M["white"], (x + k * 0.18, D / 2 - 0.02, z + (k % 2) * 0.05), 0.12, scale=(1.3, 0.1, 0.8))
    # bunk bed (tiles 2..3 at the back)
    for z0 in (0.3, 1.35):
        b.box(M["wood"], (2.9, 2.35, z0), (1.6, 1.3, 0.12), bevel=0.02)
        b.box(M["mattress"], (2.9, 2.35, z0 + 0.12), (1.5, 1.2, 0.12), bevel=0.04)
        b.box(M["quilt"] if z0 < 1 else M["quilt2"], (2.9, 2.2, z0 + 0.2), (1.5, 0.9, 0.06), bevel=0.03)
        b.box(M["white"], (2.9, 2.8, z0 + 0.24), (0.7, 0.25, 0.1), bevel=0.04)
    for x in (2.1, 3.7):
        for y in (1.75, 2.95): b.box(M["darkwood"], (x, y, 1.0), (0.1, 0.1, 2.0))
    for k in range(5): b.box(M["darkwood"], (2.05, 1.72, 0.3 + k * 0.28), (0.05, 0.4, 0.05))
    # frog terrarium on a little stand (tile 0 at the back)
    b.box(M["darkwood"], (-0.6, 2.6, 0.35), (0.9, 0.5, 0.7), bevel=0.02)
    b.box(M["glass"], (-0.6, 2.6, 0.95), (0.8, 0.45, 0.5))
    b.box(M["soil"], (-0.6, 2.6, 0.72), (0.76, 0.42, 0.06))
    b.ball(M["frog"], (-0.6, 2.55, 0.83), 0.09, scale=(1.2, 1, 0.75), smooth=True)
    for x in (-0.66, -0.54): b.ball(M["eye"], (x, 2.48, 0.9), 0.022)
    b.ball(M["cropleaf"], (-0.85, 2.65, 0.8), 0.08); b.ball(M["water2"], (-0.4, 2.65, 0.76), 0.08, scale=(1.2, 1, 0.2))
    # toy chest (tile -3 at the back) with toys spilling out
    b.box(M["red"], (-3.0, 2.55, 0.3), (1.0, 0.6, 0.6), bevel=0.04); b.box(M["crayony"], (-3.0, 2.25, 0.6), (1.02, 0.06, 0.08))
    b.box(M["red"], (-3.0, 2.75, 0.75), (1.0, 0.12, 0.4), rot=(-55, 0, 0), bevel=0.03)
    b.ball(M["crayonb"], (-3.3, 2.35, 0.7), 0.1, uv=(10, 8), smooth=True); b.box(M["crayong"], (-2.7, 2.4, 0.68), (0.16, 0.16, 0.16), rot=(20, 10, 30))
    b.ball(M["crayony"], (-2.4, 2.0, 0.1), 0.1, uv=(10, 8), smooth=True)
    # crayon drawings taped all over the left wall
    for k, c in enumerate((M["crayonr"], M["crayong"], M["crayonb"], M["crayony"], M["crayonr"])):
        x = -W / 2 + 0.04; y = -1.8 + k * 0.75; z = 1.45 + (k % 2) * 0.35
        b.box(M["paper"], (x, y, z), (0.02, 0.45, 0.34), rot=(0, 0, 0), bevel=0.0)
        b.ball(c, (x + 0.02, y, z), 0.08, scale=(0.2, 1.2, 1))
        b.box(c, (x + 0.02, y + 0.12, z - 0.1), (0.01, 0.08, 0.12))
    # small table with crayons and a kid's chair (tile 0..1, -1)
    b.cyl(M["wood"], (0.5, 0.5, 0.0), 0.07, 0.45, seg=8); b.cyl(M["wood"], (0.5, 0.5, 0.45), 0.42, 0.05, seg=16)
    b.box(M["paper"], (0.45, 0.5, 0.51), (0.35, 0.28, 0.01), rot=(0, 0, 12))
    for k, c in enumerate((M["crayonr"], M["crayong"], M["crayonb"], M["crayony"])): b.cyl(c, (0.7 + k * 0.04, 0.4, 0.5), 0.015, 0.14, seg=6, rot=(0, 85, k * 20))
    b.box(M["crayonb"], (1.3, 0.5, 0.22), (0.35, 0.35, 0.06), bevel=0.02); b.box(M["crayonb"], (1.45, 0.5, 0.45), (0.06, 0.35, 0.4))
    # mum's knitting chair and basket (tile -3, 0)
    b.box(M["purple"], (-2.9, -0.2, 0.25), (0.75, 0.75, 0.35), bevel=0.08); b.box(M["purple"], (-3.25, -0.2, 0.6), (0.14, 0.75, 0.7), bevel=0.06)
    b.cyl(M["straw"], (-2.2, -0.6, 0.0), 0.2, 0.2, seg=10); b.ball(M["crayonr"], (-2.2, -0.6, 0.22), 0.09); b.ball(M["crayonb"], (-2.12, -0.5, 0.24), 0.07)
    # round rug with a sun on it, plants, a hanging star lamp
    b.cyl(M["rug"], (0.2, -0.4, 0.0), 1.5, 0.03, seg=24); b.cyl(M["crayony"], (0.2, -0.4, 0.0), 0.5, 0.035, seg=18)
    for k in range(8):
        a = k * 45
        b.box(M["crayony"], (0.2 + math.cos(math.radians(a)) * 0.75, -0.4 + math.sin(math.radians(a)) * 0.75, 0.02), (0.3, 0.08, 0.02), rot=(0, 0, a))
    for x in (-3.5, 3.5):
        b.cyl(M["roof"], (x, -2.4, 0), 0.22, 0.4, seg=10, r2=0.28)
        for k in range(6): b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (x, -2.4, 0.38), 0.5, 0.18, yaw=k * 60, tilt=35)
    b.cyl(M["darkmetal"], (0.2, -0.4, 2.3), 0.01, 0.5, seg=4); b.ball(M["lamp"], (0.2, -0.4, 2.0), 0.16, sub=1)
    return b.obj("pip_interior")


def dishes():
    def plate(b, bowl=False):
        if bowl:
            b.cyl(M["plate"], (0, 0, 0), 0.13, 0.12, seg=14, r2=0.18, smooth=True)
        else:
            b.cyl(M["plate"], (0, 0, 0), 0.17, 0.03, seg=16, r2=0.21, smooth=True)
    b = B(); plate(b); b.ball(M["white"], (0, 0, 0.04), 0.13, scale=(1.2, 1, 0.15), smooth=True); b.ball(M["yolk"], (0.02, 0.01, 0.06), 0.055, scale=(1, 1, 0.6), smooth=True)
    b.obj("item_omelet")
    b = B(); plate(b, True)
    for k in range(8): b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (0, 0, 0.1), 0.14, 0.08, yaw=k * 45, tilt=60)
    for k in range(4): b.ball([M["tomato"], M["carrot"], M["turnip"], M["tomato"]][k], (math.cos(k * 1.6) * 0.07, math.sin(k * 1.6) * 0.07, 0.14), 0.035, smooth=True)
    b.obj("item_salad")
    b = B(); plate(b); b.ball(M["potato"], (0, 0, 0.07), 0.12, scale=(1.4, 1, 0.75), smooth=True); b.box(M["butter"], (0, 0, 0.15), (0.06, 0.06, 0.03), rot=(0, 0, 30))
    b.ball(M["cropleaf"], (0.06, 0.04, 0.15), 0.015); b.ball(M["cropleaf"], (-0.05, -0.03, 0.15), 0.015)
    b.obj("item_bakedpotato")
    b = B(); plate(b, True); b.cyl(M["stew"], (0, 0, 0.1), 0.165, 0.02, seg=14)
    for k in range(5): b.ball([M["fish"], M["potato"], M["carrot"], M["fishbelly"], M["cropleaf"]][k], (math.cos(k * 1.3) * 0.08, math.sin(k * 1.3) * 0.08, 0.12), 0.03, smooth=True)
    b.obj("item_fishstew")
    b = B(); plate(b); b.cyl(M["crust"], (0, 0, 0.03), 0.15, 0.06, seg=16, r2=0.14, smooth=True)
    for k in range(9): b.ball(M["berry"] if k % 2 else M["blueberry"], (math.cos(k * 0.7) * 0.08 * (k > 0), math.sin(k * 0.7) * 0.08 * (k > 0), 0.1), 0.03, smooth=True)
    b.obj("item_berrytart")
    b = B(); plate(b, True); b.cyl(M["soup"], (0, 0, 0.1), 0.165, 0.02, seg=14); b.ball(M["white"], (0.03, 0.02, 0.12), 0.04, scale=(1.5, 1, 0.2)); b.leaf(M["cropleaf"], (0.03, 0.02, 0.12), 0.06, 0.04, yaw=30, tilt=80)
    b.obj("item_pumpkinsoup")

def workshop():
    b = B()
    W, D, H = 4.6, 3.4, 2.4
    b.box(M["stonedark"], (0, 0, 0.15), (W + 0.3, D + 0.3, 0.3), bevel=0.04)
    b.box(M["wood"], (0, 0, 0.3 + H / 2), (W, D, H))
    for i in range(12):
        b.box(M["darkwood"], (-W / 2 + 0.2 + i * (W - 0.4) / 11, -D / 2 - 0.03, 0.3 + H / 2), (0.05, 0.04, H))
    b.box(M["darkwood"], (0, -D / 2 - 0.08, 1.2), (1.6, 0.12, 1.8), bevel=0.03)
    b.box(M["wood"], (0, -D / 2 - 0.12, 1.15), (1.4, 0.06, 1.65))
    b.box(M["darkwood"], (0, -D / 2 - 0.15, 1.15), (0.06, 0.04, 1.6))
    for x in (-1.75, 1.75):
        b.box(M["darkwood"], (x, -D / 2 - 0.06, 1.7), (0.7, 0.1, 0.7)); b.box(M["window"], (x, -D / 2 - 0.09, 1.7), (0.55, 0.06, 0.55))
    t = bmesh.new()
    for x in (-W / 2, W / 2):
        vs = [t.verts.new(q) for q in [(x, -D / 2, 0.3 + H), (x, D / 2, 0.3 + H), (x, 0, 0.3 + H + 1.4)]]
        t.faces.new(vs if x > 0 else list(reversed(vs)))
    b._add(t, M["wood"], Matrix.Identity(4))
    tiled_roof(b, W + 0.7, D / 2 + 0.45, 0.3 + H, 1.4, M["slate"], M["slate2"], M["darkwood"], rows=6, cols=12)
    b.box(M["darkwood"], (0, -D / 2 - 0.25, 2.95), (1.7, 0.08, 0.5), bevel=0.02); b.box(M["paper"], (0, -D / 2 - 0.3, 2.95), (1.5, 0.03, 0.36))
    for k in range(5):
        b.cyl(M["wood"], (W / 2 + 0.6, -0.9 + k * 0.08, 0.12 + (k % 2) * 0.2), 0.11, 1.5, seg=7, rot=(90, 0, 0))
    b.box(M["darkwood"], (-W / 2 - 0.7, -0.6, 0.45), (0.9, 0.6, 0.08)); b.box(M["darkwood"], (-W / 2 - 0.7, -0.6, 0.22), (0.8, 0.5, 0.44))
    b.cyl(M["metal"], (-W / 2 - 0.85, -0.6, 0.49), 0.06, 0.04, seg=8); b.box(M["metal"], (-W / 2 - 0.55, -0.6, 0.5), (0.3, 0.05, 0.02))
    b.box(M["stonedark"], (1.4, 0.6, 0.3 + H + 1.0), (0.5, 0.5, 1.3), bevel=0.03); b.box(M["stone"], (1.4, 0.6, 0.3 + H + 1.7), (0.6, 0.6, 0.1))
    b.box(M["stone"], (0, -D / 2 - 0.35, 0.08), (1.8, 0.5, 0.16), bevel=0.03)
    for x in (-1.75, 1.75):
        b.box(M["darkwood"], (x, -D / 2 - 0.22, 1.25), (0.8, 0.22, 0.14))
        for k in range(4): b.ball([M["flower_y"], M["flower_r"]][k % 2], (x - 0.27 + k * 0.18, -D / 2 - 0.22, 1.36), 0.065)
    return b.obj("workshop")

def cottage():
    b = B()
    W, D, H = 3.8, 3.2, 2.2
    b.box(M["stone"], (0, 0, 0.15), (W + 0.3, D + 0.3, 0.3), bevel=0.04)
    b.box(M["bluewall"], (0, 0, 0.3 + H / 2), (W, D, H))
    t = bmesh.new()
    for x in (-W / 2, W / 2):
        vs = [t.verts.new(q) for q in [(x, -D / 2, 0.3 + H), (x, D / 2, 0.3 + H), (x, 0, 0.3 + H + 1.5)]]
        t.faces.new(vs if x > 0 else list(reversed(vs)))
    b._add(t, M["bluewall"], Matrix.Identity(4))
    tiled_roof(b, W + 0.7, D / 2 + 0.45, 0.3 + H, 1.5, M["roofblue"], M["roofblue2"], M["darkwood"], rows=7, cols=12)
    b.box(M["darkwood"], (0, -D / 2 - 0.06, 1.05), (0.9, 0.12, 1.4), bevel=0.03); b.box(M["blue"], (0, -D / 2 - 0.1, 1.02), (0.76, 0.06, 1.28))
    b.ball(M["gold"], (0.25, -D / 2 - 0.15, 1.0), 0.045)
    for x in (-1.2, 1.2):
        b.box(M["wood"], (x, -D / 2 - 0.06, 1.6), (0.75, 0.1, 0.75)); b.box(M["window"], (x, -D / 2 - 0.09, 1.6), (0.58, 0.06, 0.58))
        b.box(M["darkwood"], (x, -D / 2 - 0.22, 1.18), (0.8, 0.22, 0.16))
        for k in range(4): b.ball([M["flower_r"], M["flower_y"], M["flower_b"]][k % 3], (x - 0.27 + k * 0.18, -D / 2 - 0.22, 1.3), 0.07)
    b.box(M["stonedark"], (-1.0, 0.7, 0.3 + H + 1.2), (0.45, 0.45, 1.3), bevel=0.03)
    b.box(M["stone"], (-1.0, 0.7, 0.3 + H + 1.9), (0.55, 0.55, 0.1))
    b.box(M["wood"], (0, -D / 2 - 0.55, 0.22), (1.6, 0.9, 0.12), bevel=0.02)
    b.box(M["stone"], (0, -D / 2 - 1.1, 0.08), (1.0, 0.35, 0.16), bevel=0.03)
    for x in (-0.7, 0.7): b.cyl(M["darkwood"], (x, -D / 2 - 0.9, 0.25), 0.05, 1.75, seg=6)
    b.box(M["roofblue2"], (0, -D / 2 - 0.55, 2.05), (1.9, 1.1, 0.08), rot=(14, 0, 0), bevel=0.02)
    for x in (-1.2, 1.2):
        for sx in (-1, 1): b.box(M["blue"], (x + sx * 0.44, -D / 2 - 0.08, 1.6), (0.14, 0.05, 0.72), bevel=0.01)
    b.box(M["stonedark"], (0, -D / 2 - 0.01, 0.42), (W + 0.02, 0.04, 0.24))
    return b.obj("cottage")

def bench():
    b = B()
    for x in (-0.6, 0.6):
        b.box(M["darkmetal"], (x, 0, 0.2), (0.06, 0.4, 0.4)); b.box(M["darkmetal"], (x, 0.18, 0.55), (0.06, 0.06, 0.5))
    for k in range(3): b.box(M["wood"], (0, -0.12 + k * 0.13, 0.42), (1.5, 0.11, 0.05), bevel=0.01)
    for k in range(2): b.box(M["wood"], (0, 0.21, 0.58 + k * 0.15), (1.5, 0.04, 0.1), bevel=0.01)
    return b.obj("bench")

def fountain():
    b = B()
    b.cyl(M["stone"], (0, 0, 0), 1.2, 0.5, seg=16); b.cyl(M["water2"], (0, 0, 0.42), 1.05, 0.04, seg=16)
    b.cyl(M["stonedark"], (0, 0, 0), 0.25, 1.3, seg=10); b.cyl(M["stone"], (0, 0, 1.1), 0.55, 0.16, seg=12)
    b.cyl(M["water2"], (0, 0, 1.24), 0.48, 0.03, seg=12); b.ball(M["stone"], (0, 0, 1.45), 0.15)
    return b.obj("fountain")

def cat():
    root = empty("cat")
    b = B()
    b.ball(M["carrot"], (0, 0, 0.17), 0.12, scale=(0.85, 1.6, 0.85), uv=(12, 8), smooth=True)
    b.ball(M["white"], (0, -0.1, 0.13), 0.08, scale=(0.8, 1.2, 0.7), uv=(10, 6), smooth=True)
    for x in (-0.06, 0.06):
        for y in (-0.12, 0.13): b.cyl(M["carrot"], (x, y, 0), 0.03, 0.12, seg=6, smooth=True)
    b.cyl(M["carrot"], (0, 0.2, 0.2), 0.025, 0.28, seg=6, rot=(-35, 0, 0), r2=0.018, smooth=True)
    bo = b.obj("cat_body", (0, 0, 0), root)
    h = B()
    h.ball(M["carrot"], (0, 0, 0), 0.1, uv=(12, 8), smooth=True)
    h.ball(M["white"], (0, -0.07, -0.03), 0.055, scale=(1.1, 0.8, 0.8), smooth=True)
    for x in (-0.055, 0.055):
        h.cyl(M["carrot"], (x, 0.0, 0.07), 0.04, 0.07, seg=4, r2=0.0)
        h.ball(M["eye"], (x * 0.8, -0.088, 0.02), 0.018, scale=(1, 0.6, 1.2), smooth=True)
    h.ball(M["cheek"], (0, -0.1, -0.01), 0.012)
    h.obj("cat_head", (0, -0.2, 0.27), bo)
    return root

def june_house():
    b = B()
    W, D, H = 3.6, 3.0, 2.2
    b.box(M["stone"], (0, 0, 0.15), (W + 0.3, D + 0.3, 0.3), bevel=0.04)
    b.box(M["wallpaper"], (0, 0, 0.3 + H / 2), (W, D, H))
    for x in (-W / 2, W / 2):
        b.box(M["darkwood"], (x, -D / 2 - 0.02, 0.3 + H / 2), (0.14, 0.08, H))
    t = bmesh.new()
    for x in (-W / 2, W / 2):
        vs = [t.verts.new(q) for q in [(x, -D / 2, 0.3 + H), (x, D / 2, 0.3 + H), (x, 0, 0.3 + H + 1.4)]]
        t.faces.new(vs if x > 0 else list(reversed(vs)))
    b._add(t, M["wallpaper"], Matrix.Identity(4))
    tiled_roof(b, W + 0.6, D / 2 + 0.45, 0.3 + H, 1.4, M["purpleshawl"], M["skirt"], M["darkwood"], rows=7, cols=11)
    b.box(M["darkwood"], (0, -D / 2 - 0.06, 1.05), (0.9, 0.12, 1.4), bevel=0.03); b.box(M["purple"], (0, -D / 2 - 0.1, 1.02), (0.76, 0.06, 1.28))
    b.ball(M["gold"], (0.25, -D / 2 - 0.15, 1.0), 0.045)
    for x in (-1.1, 1.1):
        b.box(M["darkwood"], (x, -D / 2 - 0.06, 1.55), (0.7, 0.1, 0.7)); b.box(M["window"], (x, -D / 2 - 0.09, 1.55), (0.54, 0.06, 0.54))
        b.box(M["darkwood"], (x, -D / 2 - 0.22, 1.15), (0.75, 0.22, 0.16))
        for k in range(4): b.ball([M["flower_w"], M["flower_r"], M["flower_b"]][k % 3], (x - 0.25 + k * 0.17, -D / 2 - 0.22, 1.27), 0.07)
    b.box(M["darkwood"], (0, -D / 2 - 0.25, 2.25), (1.2, 0.06, 0.3), bevel=0.02)
    b.box(M["gold"], (0, -D / 2 - 0.29, 2.25), (1.0, 0.02, 0.18))
    b.cyl(M["darkwood"], (1.5, -D / 2 - 0.4, 0), 0.04, 2.6, seg=6)
    b.box(M["blue"], (1.82, -D / 2 - 0.4, 2.35), (0.6, 0.02, 0.36))
    b.box(M["stonedark"], (1.0, 0.6, 0.3 + H + 1.1), (0.42, 0.42, 1.2), bevel=0.03)
    b.box(M["stone"], (1.0, 0.6, 0.3 + H + 1.75), (0.52, 0.52, 0.1))
    b.box(M["stone"], (0, -D / 2 - 0.45, 0.1), (1.3, 0.6, 0.2), bevel=0.03)
    b.box(M["skirt"], (0, -D / 2 - 0.4, 1.95), (1.4, 0.75, 0.07), rot=(16, 0, 0), bevel=0.02)
    for x in (-1.1, 1.1):
        for sx in (-1, 1): b.box(M["purpleshawl"], (x + sx * 0.42, -D / 2 - 0.08, 1.55), (0.13, 0.05, 0.68), bevel=0.01)
    b.box(M["stonedark"], (0, -D / 2 - 0.01, 0.42), (W + 0.02, 0.04, 0.24))
    return b.obj("june_house")

def crystal_cluster(b, m, loc, scale=1.0, seed=1):
    rr = random.Random(seed)
    for k in range(5):
        a = rr.uniform(0, 360); t = rr.uniform(5, 35)
        h = rr.uniform(0.25, 0.55) * scale
        b.cyl(m, (loc[0] + rr.uniform(-0.1, 0.1) * scale, loc[1] + rr.uniform(-0.1, 0.1) * scale, loc[2]), 0.07 * scale, h, seg=6, r2=0.0, rot=(t, 0, a))

def mine_entrance():
    b = B()
    rr = random.Random(4)
    for k in range(9):
        a = math.pi * k / 8
        x, z = math.cos(a) * 1.5, math.sin(a) * 1.7
        b.ball(M["cavewall2"] if k % 2 else M["cavewall"], (x, 0.1, z + 0.2), 0.6 + rr.uniform(0, 0.25), scale=(1, 0.9, 0.9), sub=1, jit=0.08)
    for x in (-2.2, 2.2): b.ball(M["cavewall"], (x, 0.3, 0.5), 0.8, scale=(1, 1, 0.8), sub=1, jit=0.1)
    b.ball(M["moss"], (0, 0.2, 2.0), 0.9, scale=(1.4, 0.8, 0.3), sub=1, jit=0.05)
    b.box(M["void"], (0, 0.35, 0.85), (2.0, 0.1, 1.7))
    for x in (-0.95, 0.95): b.box(M["darkwood"], (x, -0.1, 0.85), (0.18, 0.18, 1.7))
    b.box(M["darkwood"], (0, -0.1, 1.75), (2.3, 0.2, 0.2))
    b.box(M["wood"], (0, -0.22, 2.05), (1.2, 0.06, 0.32), bevel=0.02)
    for k in range(5): b.box(M["rail"], (0, -0.6 - k * 0.0, 0.03), (0.08, 1.6, 0.04)) if False else None
    for x in (-0.35, 0.35): b.box(M["rail"], (x, -0.9, 0.03), (0.06, 2.2, 0.05))
    for k in range(5): b.box(M["darkwood"], (0, -0.1 - k * 0.45, 0.01), (0.95, 0.12, 0.04))
    b.box(M["darkmetal"], (1.25, -0.25, 1.35), (0.16, 0.16, 0.24)); b.box(M["lamp"], (1.25, -0.25, 1.35), (0.11, 0.18, 0.18))
    crystal_cluster(b, M["amethyst"], (-1.7, -0.4, 0.0), 1.2, 3)
    return b.obj("mine_entrance")

def mine_room():
    b = B()
    W, D = 12.0, 9.0
    rr = random.Random(8)
    for i in range(24):
        for j in range(18):
            x, y = -W / 2 + 0.25 + i * 0.5, -D / 2 + 0.25 + j * 0.5
            b.box(M["cavefloor"] if (i * 7 + j * 3) % 5 else M["cavefloor2"], (x, y, -0.05 + rr.uniform(-0.02, 0.02)), (0.5, 0.5, 0.1))
    # back and side walls as heaped boulders
    for k in range(26):
        x = -W / 2 + k * (W / 25)
        b.ball(M["cavewall2"] if k % 3 else M["cavewall"], (x, D / 2 + 0.4, 0.9), 1.1 + rr.uniform(0, 0.4), scale=(0.8, 0.7, 1.6), sub=1, jit=0.12)
    for k in range(20):
        y = -D / 2 + k * (D / 19)
        for sx in (-1, 1):
            b.ball(M["cavewall"] if k % 2 else M["cavewall2"], (sx * (W / 2 + 0.5), y, 0.7), 0.9 + rr.uniform(0, 0.35), scale=(0.7, 0.8, 1.4), sub=1, jit=0.12)
    for k in range(14):
        x = -W / 2 + k * (W / 13)
        if abs(x) < 1.2: continue
        b.ball(M["cavewall"], (x, -D / 2 - 0.4, 0.2), 0.55 + rr.uniform(0, 0.2), scale=(1, 0.8, 0.6), sub=1, jit=0.08)
    # support beams
    for x in (-3.5, 0.0, 3.5):
        for sx in (-0.6, 0.6): b.box(M["darkwood"], (x + sx, D / 2 - 0.2, 1.2), (0.16, 0.16, 2.4))
        b.box(M["darkwood"], (x, D / 2 - 0.2, 2.4), (1.5, 0.2, 0.18))
        b.box(M["darkmetal"], (x, D / 2 - 0.35, 2.1), (0.16, 0.16, 0.24)); b.box(M["lamp"], (x, D / 2 - 0.35, 2.1), (0.11, 0.18, 0.18))
    # exit ladder (back centre)
    for sx in (-0.3, 0.3): b.box(M["wood"], (sx, D / 2 - 0.15, 1.6), (0.07, 0.07, 3.2), rot=(-8, 0, 0))
    for k in range(9): b.box(M["wood"], (0, D / 2 - 0.12 + k * 0.02, 0.3 + k * 0.34), (0.6, 0.05, 0.05))
    b.ball(M["skysun"], (0, D / 2 + 0.3, 3.6), 0.5, scale=(1.4, 0.4, 0.6), sub=1)
    # crystal clusters & mine cart
    for (x, y, m, sc) in [(-5.3, 3.6, "amethyst", 1.6), (5.2, 3.5, "teal_crystal", 1.5), (-5.4, -3.2, "teal_crystal", 1.2), (5.3, -3.0, "amethyst", 1.3), (2.2, 3.9, "quartz", 1.0)]:
        crystal_cluster(b, M[m], (x, y, 0), sc, int(x * 10))
    for x in (2.6, 3.4): b.box(M["rail"], (x, 0, 0.03), (0.06, 9.0, 0.05))
    for k in range(10): b.box(M["darkwood"], (3.0, -4.2 + k * 0.9, 0.01), (1.1, 0.12, 0.04))
    b.box(M["darkmetal"], (3.0, -1.0, 0.45), (0.8, 1.1, 0.5), bevel=0.04)
    b.box(M["rock"], (3.0, -1.0, 0.72), (0.65, 0.95, 0.12))
    for yy in (-1.35, -0.65):
        for xx in (2.6, 3.4): b.cyl(M["darkmetal"], (xx, yy, 0.12), 0.12, 0.06, seg=10, rot=(0, 90, 0))
    return b.obj("mine_room")

def ore_nodes():
    b = B(); b.ball(M["cavewall2"], (0, 0, 0.3), 0.38, scale=(1.1, 1, 0.8), sub=1, jit=0.07)
    rr = random.Random(2)
    for k in range(6):
        a = rr.uniform(0, 6.28); z = rr.uniform(0.2, 0.5)
        b.ball(M["copper"], (math.cos(a) * 0.34, math.sin(a) * 0.32, z), 0.105, sub=1, jit=0.02)
    b.obj("ore_copper")
    b = B(); b.ball(M["cavewall"], (0, 0, 0.12), 0.32, scale=(1.2, 1, 0.45), sub=1, jit=0.05)
    crystal_cluster(b, M["quartz"], (0, 0, 0.1), 1.1, 5); b.obj("node_quartz")
    b = B(); b.ball(M["cavewall"], (0, 0, 0.12), 0.32, scale=(1.2, 1, 0.45), sub=1, jit=0.05)
    crystal_cluster(b, M["amethyst"], (0, 0, 0.1), 1.2, 6); b.obj("node_amethyst")
    b = B(); b.ball(M["cavewall2"], (0, 0, 0.3), 0.4, scale=(1.1, 1, 0.8), sub=1, jit=0.09); b.ball(M["cavewall"], (0.25, -0.2, 0.18), 0.22, sub=1, jit=0.04); b.obj("cave_rock")
    # items
    b = B(); b.ball(M["cavewall2"], (0, 0, 0.11), 0.13, sub=1, jit=0.02)
    for k in range(4): b.ball(M["copper"], (math.cos(k * 1.6) * 0.1, math.sin(k * 1.6) * 0.09, 0.15), 0.05, sub=1)
    b.obj("item_copper")
    b = B(); crystal_cluster(b, M["quartz"], (0, 0, 0), 1.0, 7); b.obj("item_quartz")
    b = B(); crystal_cluster(b, M["amethyst"], (0, 0, 0), 1.0, 8); b.obj("item_amethyst")
    b = B(); crystal_cluster(b, M["ruby"], (0, 0, 0), 1.0, 9); b.obj("item_ruby")
    b = B(); b.ball(M["cavewall"], (0, 0, 0.12), 0.32, scale=(1.2, 1, 0.45), sub=1, jit=0.05); crystal_cluster(b, M["ruby"], (0, 0, 0.1), 1.2, 10); b.obj("node_ruby")
    b = B(); b.cyl(M["void"], (0, 0, 0.0), 0.42, 0.03, seg=12)
    for k in range(8): a = k * 45; b.ball(M["cavewall2"], (math.cos(math.radians(a)) * 0.5, math.sin(math.radians(a)) * 0.5, 0.05), 0.14, sub=1, jit=0.03)
    for sx in (-0.12, 0.12): b.box(M["wood"], (sx, 0, 0.25), (0.04, 0.04, 0.6), rot=(20, 0, 0))
    for k in range(3): b.box(M["wood"], (0, -0.05 + k * 0.08, 0.1 + k * 0.18), (0.26, 0.04, 0.03))
    b.obj("mine_hole")
    b = B(); b.ball(M["cavewall2"], (0, 0, 0.26), 0.34, scale=(1.1, 1, 0.85), sub=1, jit=0.06)
    for k in range(5): b.ball(M["amethyst"] if k % 2 else M["teal_crystal"], (math.cos(k * 1.3) * 0.3, math.sin(k * 1.3) * 0.28, 0.2 + (k % 3) * 0.08), 0.05, sub=1)
    b.obj("node_geode")
    root = empty("bat")
    bb = B(); bb.ball(M["crow"], (0, 0, 0), 0.09, scale=(1, 1.3, 1), uv=(10, 8), smooth=True)
    for x in (-0.04, 0.04): bb.ball(M["ruby"], (x, -0.09, 0.03), 0.015)
    for x in (-0.05, 0.05): bb.cyl(M["crow"], (x, 0, 0.07), 0.02, 0.05, seg=4, r2=0)
    bb.obj("bat_body", (0, 0, 0), root)
    for side, sx in (("L", -1), ("R", 1)):
        w = B(); t = bmesh.new()
        vs = [t.verts.new(q) for q in [(0, -0.05, 0), (sx * 0.3, -0.12, 0.02), (sx * 0.26, 0.08, 0), (sx * 0.12, 0.06, 0)]]
        t.faces.new(vs if sx > 0 else list(reversed(vs))); w._add(t, M["crow"], Matrix.Identity(4))
        w.obj("bat_wing" + side, (0, 0, 0), root)

def bed_sign():
    b = B()
    b.box(M["darkwood"], (0, 0, 0.6), (0.12, 0.12, 1.2))
    b.box(M["wood"], (0, -0.05, 1.05), (1.0, 0.08, 0.5), bevel=0.03)
    return b.obj("signpost")

# ================================================================ NATURE
def crown(lb, c, R, mats, rr, n=10):
    lb.ball(mats[0], c, R * 0.82, sub=2, smooth=True, jit=R * 0.03)
    for k in range(n):
        th = rr.uniform(0, 2 * math.pi); ph = rr.uniform(-0.35, 1.25)
        d = R * 0.72
        p = (c[0] + math.cos(th) * math.cos(ph) * d, c[1] + math.sin(th) * math.cos(ph) * d, c[2] + math.sin(ph) * d * 0.85)
        r = R * rr.uniform(0.36, 0.52)
        m = mats[2] if ph > 0.75 else (mats[1] if rr.random() < 0.45 else mats[0])
        lb.ball(m, p, r, sub=2, smooth=True, jit=r * 0.05)

def tree_oak(name, leafm, scale=1.0, seed=1):
    rr = random.Random(seed)
    random.seed(seed)
    b = B()
    b.cyl(M["trunk"], (0, 0, 0), 0.3 * scale, 2.1 * scale, seg=8, r2=0.2 * scale, jit=0.015, smooth=True)
    for a in range(5):
        ang = a * 72 + rr.uniform(-15, 15)
        b.box(M["trunk"], (math.cos(math.radians(ang)) * 0.28 * scale, math.sin(math.radians(ang)) * 0.28 * scale, 0.08),
              (0.4 * scale, 0.14 * scale, 0.16), rot=(0, -15, ang), bevel=0.04)
    b.cyl(M["trunk"], (0.12, 0, 1.4 * scale), 0.09 * scale, 0.9 * scale, seg=6, rot=(0, 40, 0), smooth=True)
    b.cyl(M["trunk"], (-0.1, 0.05, 1.5 * scale), 0.08 * scale, 0.8 * scale, seg=6, rot=(-10, -38, 0), smooth=True)
    # a branching crown (visible in winter when the leaves fall)
    for k in range(7):
        ang = k * 51 + rr.uniform(-12, 12); tilt = rr.uniform(32, 55); z0 = (1.7 + rr.uniform(0, 0.8)) * scale
        L = rr.uniform(0.9, 1.4) * scale
        b.cyl(M["trunk"], (0, 0, z0), 0.065 * scale, L, seg=5, r2=0.025 * scale, rot=(tilt, 0, ang), smooth=True)
        ex = math.sin(math.radians(tilt)) * L
        tx, ty, tz = -math.sin(math.radians(ang)) * ex * 0.6, math.cos(math.radians(ang)) * ex * 0.6, z0 + math.cos(math.radians(tilt)) * L * 0.6
        for j in (-1, 1):
            b.cyl(M["trunk"], (tx, ty, tz), 0.03 * scale, L * 0.5, seg=4, r2=0.01, rot=(tilt * 0.6, 0, ang + j * 40), smooth=True)
    b.cyl(M["trunk"], (0, 0, 2.0 * scale), 0.09 * scale, 1.5 * scale, seg=6, r2=0.03 * scale, smooth=True)
    lb = B()
    mats = [leafm, M["leaf2"] if leafm is not M["leaf2"] else M["leaf"], M["leaf_hi"]]
    S = scale
    crown(lb, (0, 0, 2.75 * S), 1.15 * S, mats, rr, 12)
    crown(lb, (0.75 * S, 0.25 * S, 2.3 * S), 0.75 * S, mats, rr, 7)
    crown(lb, (-0.7 * S, -0.15 * S, 2.35 * S), 0.78 * S, mats, rr, 7)
    crown(lb, (0.05 * S, -0.7 * S, 2.25 * S), 0.7 * S, mats, rr, 6)
    crown(lb, (0.1 * S, 0.7 * S, 2.3 * S), 0.7 * S, mats, rr, 6)
    trunk = b.obj(name)
    lb.obj(name + "_leaves", parent=trunk)
    return trunk

def tree_pine(name, scale=1.0, seed=2):
    random.seed(seed)
    b = B()
    b.cyl(M["trunk"], (0, 0, 0), 0.25 * scale, 1.2 * scale, seg=7, r2=0.18 * scale)
    lb = B()
    for i, (z, r, h) in enumerate([(0.9, 1.4, 1.6), (1.8, 1.1, 1.4), (2.6, 0.8, 1.2), (3.3, 0.5, 1.0)]):
        lb.cyl(M["leafpine"], (0, 0, z * scale), r * scale, h * scale, seg=14, r2=0.05, jit=0.03 * scale, smooth=True)
        lb.cyl(M["leaf2"], (0, 0, z * scale - 0.02), r * scale * 1.02, 0.12 * scale, seg=14, r2=r * scale * 0.9, smooth=True)
    t = b.obj(name)
    lb.obj(name + "_leaves", parent=t)
    return t

def fruit_tree():
    t = tree_oak("tree_fruit", M["leaf"], 0.85, seed=5)
    b = B()
    random.seed(3)
    for i in range(10):
        a = random.uniform(0, math.tau)
        r = random.uniform(0.7, 1.1)
        b.ball(M["red"], (math.cos(a) * r * 0.85, math.sin(a) * r * 0.85, random.uniform(1.8, 2.8) * 0.85), 0.11, sub=1)
    b.obj("tree_fruit_apples", parent=t)
    return t

def stump():
    b = B()
    b.cyl(M["trunk"], (0, 0, 0), 0.4, 0.45, seg=8, jit=0.02)
    b.cyl(M["paper"], (0, 0, 0.45), 0.33, 0.02, seg=8)
    for a in range(4):
        ang = a * 90 + 20
        b.box(M["trunk"], (math.cos(math.radians(ang)) * 0.38, math.sin(math.radians(ang)) * 0.38, 0.07), (0.35, 0.14, 0.14), rot=(0, -10, ang))
    return b.obj("stump")

def rock(name, r=0.38, seed=3, m1="rock", m2="rock2"):
    random.seed(seed)
    b = B()
    b.ball(M[m1], (0, 0, r * 0.42), r, scale=(1.15, 1.0, 0.72), sub=1, jit=r * 0.16)
    b.ball(M[m2], (r * 0.55, -r * 0.3, r * 0.28), r * 0.48, scale=(1, 1, 0.8), sub=1, jit=r * 0.12)
    b.ball(M["moss"], (-r * 0.25, r * 0.2, r * 0.74), r * 0.38, scale=(1.2, 1.0, 0.25), sub=1, jit=r * 0.05)
    b.ball(M[m2], (-r * 0.6, r * 0.4, r * 0.15), r * 0.25, sub=1, jit=r * 0.08)
    return b.obj(name)

def branch():
    b = B()
    b.cyl(M["trunk"], (-0.35, 0, 0.09), 0.08, 0.75, seg=6, rot=(0, 90, 10))
    b.cyl(M["trunk"], (0.0, 0.05, 0.08), 0.05, 0.35, seg=5, rot=(0, 70, 60))
    b.ball(M["leaf"], (0.3, 0.06, 0.14), 0.09, sub=1)
    return b.obj("branch")

def weed(seed=4):
    random.seed(seed)
    b = B()
    for i in range(9):
        b.leaf(M["weed"] if i % 2 else M["cropleaf2"], (0, 0, 0), random.uniform(0.25, 0.42), 0.09, yaw=i * 40 + random.uniform(-10, 10), tilt=random.uniform(20, 45))
    return b.obj("weed")

def bush(seed=6):
    random.seed(seed)
    b = B()
    rr = random.Random(seed)
    for p, r in [((0, 0, 0.4), 0.55), ((0.4, 0.1, 0.35), 0.4), ((-0.4, 0, 0.32), 0.42)]:
        b.ball(M["bush"], p, r, sub=2, jit=0.03, smooth=True)
        for k in range(4):
            a = rr.uniform(0, 6.28)
            b.ball(M["bushhi"] if k % 2 else M["bush"], (p[0] + math.cos(a) * r * 0.6, p[1] + math.sin(a) * r * 0.6, p[2] + r * rr.uniform(0.1, 0.6)), r * 0.45, sub=2, smooth=True)
    for i in range(6):
        a = random.uniform(0, math.tau)
        b.ball(M["flower_w"] if i % 2 else M["flower_r"], (math.cos(a) * 0.5, math.sin(a) * 0.35, random.uniform(0.4, 0.8)), 0.06)
    return b.obj("bush")

def flowers(name, m, seed=8):
    random.seed(seed)
    b = B()
    for i in range(5):
        x, y = random.uniform(-0.3, 0.3), random.uniform(-0.3, 0.3)
        h = random.uniform(0.2, 0.35)
        b.cyl(M["stem"], (x, y, 0), 0.015, h, seg=4)
        for k in range(5):
            a = k * 72
            b.ball(m, (x + math.cos(math.radians(a)) * 0.05, y + math.sin(math.radians(a)) * 0.05, h), 0.04, scale=(1, 1, 0.5))
        b.ball(M["flower_y"], (x, y, h + 0.01), 0.03)
        b.leaf(M["cropleaf"], (x, y, 0.02), 0.15, 0.06, yaw=random.uniform(0, 360), tilt=40)
    return b.obj(name)

def mushroom():
    b = B()
    b.cyl(M["white"], (0, 0, 0), 0.06, 0.18, seg=6)
    b.ball(M["mushroom"], (0, 0, 0.18), 0.14, scale=(1, 1, 0.6), sub=1)
    b.cyl(M["white"], (0.15, 0.08, 0), 0.04, 0.11, seg=6)
    b.ball(M["mushroom"], (0.15, 0.08, 0.11), 0.09, scale=(1, 1, 0.6), sub=1)
    return b.obj("mushroom")

def lily():
    b = B()
    b.cyl(M["cropleaf"], (0, 0, 0), 0.32, 0.02, seg=10)
    b.ball(M["flower_w"], (0.1, 0.05, 0.05), 0.08, scale=(1, 1, 0.6))
    return b.obj("lilypad")

def reeds():
    b = B()
    random.seed(9)
    for i in range(7):
        x, y = random.uniform(-0.25, 0.25), random.uniform(-0.25, 0.25)
        h = random.uniform(0.6, 1.0)
        b.cyl(M["stalk"], (x, y, 0), 0.02, h, seg=4, rot=(random.uniform(-8, 8), random.uniform(-8, 8), 0))
        if i % 2 == 0:
            b.cyl(M["seedhead"], (x, y, h * 0.8), 0.04, 0.18, seg=6)
    return b.obj("reeds")

# ================================================================ CROPS
def sprout():
    b = B()
    b.leaf(M["cropleaf"], (0, 0, 0), 0.14, 0.08, yaw=0, tilt=35)
    b.leaf(M["cropleaf"], (0, 0, 0), 0.14, 0.08, yaw=180, tilt=35)
    b.cyl(M["stem"], (0, 0, 0), 0.012, 0.06, seg=4)
    return b.obj("crop_sprout")

def seeds_mound():
    b = B()
    random.seed(2)
    M.setdefault("seedtag", mat("seedtag", "#ffffff"))
    b.ball(M["soil"], (0, 0, -0.02), 0.2, scale=(1.3, 1.1, 0.35), sub=2, jit=0.015, smooth=True)
    for i in range(5):
        b.ball(M["straw"], (random.uniform(-0.1, 0.1), random.uniform(-0.08, 0.08), 0.05), 0.03, scale=(1, 0.7, 0.55))
    b.cyl(M["wood"], (0.17, 0.1, 0), 0.012, 0.32, seg=5, rot=(0, 6, 0))
    b.box(M["seedtag"], (0.18, 0.1, 0.27), (0.1, 0.012, 0.07), bevel=0.005)
    return b.obj("crop_seed")

def leafy(b, n, L, W, m=None, tilt=(30, 55)):
    for i in range(n):
        b.leaf(m or (M["cropleaf"] if i % 2 else M["cropleaf2"]), (0, 0, 0), L * random.uniform(0.85, 1.1), W,
               yaw=i * (360 / n) + random.uniform(-12, 12), tilt=random.uniform(*tilt))

def crops():
    random.seed(21)
    # turnip
    b = B(); leafy(b, 4, 0.25, 0.12); b.obj("crop_turnip_1")
    b = B(); leafy(b, 6, 0.38, 0.16); b.obj("crop_turnip_2")
    b = B(); leafy(b, 7, 0.45, 0.18, tilt=(20, 45))
    b.ball(M["turnip"], (0, 0, 0.08), 0.17, scale=(1, 1, 0.9), uv=(10, 7), smooth=True)
    b.ball(M["purple"], (0, 0, 0.16), 0.15, scale=(1, 1, 0.55), uv=(10, 7), smooth=True)
    b.obj("crop_turnip_3")
    # carrot
    for st, (n, L) in enumerate([(5, 0.22), (8, 0.36), (10, 0.48)], 1):
        b = B()
        for i in range(n):
            a = i * 360 / n
            b.leaf(M["cropleaf2"], (0, 0, 0), L, 0.07, yaw=a, tilt=random.uniform(10, 30))
        if st == 3:
            b.cyl(M["carrot"], (0, 0, -0.02), 0.09, 0.12, seg=8, r2=0.07, smooth=True)
        b.obj(f"crop_carrot_{st}")
    # tomato
    for st in (1, 2, 3):
        b = B()
        h = [0.35, 0.75, 0.95][st - 1]
        b.cyl(M["wood"], (0.08, 0.08, 0), 0.025, h + 0.25, seg=4)
        b.cyl(M["stem"], (0, 0, 0), 0.025, h, seg=5)
        for k in range(int(4 + st * 3)):
            z = h * (0.25 + 0.75 * k / (4 + st * 3))
            b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (0, 0, z), 0.22 + 0.04 * st, 0.13, yaw=k * 137, tilt=random.uniform(40, 70))
        if st >= 2:
            for k in range(6 if st == 3 else 3):
                a = k * 113
                b.ball(M["tomato"] if st == 3 else M["tomatog"], (math.cos(math.radians(a)) * 0.13, math.sin(math.radians(a)) * 0.13, h * (0.35 + 0.1 * (k % 4))), 0.075 if st == 3 else 0.05, uv=(8, 6), smooth=True)
        b.obj(f"crop_tomato_{st}")
    # pumpkin
    for st in (1, 2, 3):
        b = B()
        leafy(b, 3 + st * 2, 0.22 + st * 0.08, 0.2, tilt=(50, 75))
        if st >= 2:
            sc = 0.12 if st == 2 else 0.33
            mm = M["tomatog"] if st == 2 else M["pumpkin"]
            for k in range(8):
                a = k * 45
                b.ball(mm, (math.cos(math.radians(a)) * sc * 0.45 + 0.08, math.sin(math.radians(a)) * sc * 0.45 - 0.05, sc * 0.75), sc * 0.62, scale=(1, 1, 0.85), uv=(10, 8), smooth=True)
            b.cyl(M["stem"], (0.08, -0.05, sc * 1.35), 0.035, 0.14, seg=5, rot=(15, 0, 0))
        b.obj(f"crop_pumpkin_{st}")
    # corn
    for st in (1, 2, 3):
        b = B()
        h = [0.5, 1.2, 1.7][st - 1]
        b.cyl(M["stalk"], (0, 0, 0), 0.04, h, seg=6)
        for k in range(3 + st * 2):
            z = h * (0.12 + 0.8 * k / (3 + st * 2))
            b.leaf(M["husk"] if k % 2 else M["cropleaf"], (0, 0, z), 0.4 + 0.1 * st, 0.09, yaw=k * 160, tilt=random.uniform(45, 70))
        if st == 3:
            for a in (40, 220):
                b.cyl(M["corn"], (math.cos(math.radians(a)) * 0.08, math.sin(math.radians(a)) * 0.08, h * 0.5), 0.06, 0.28, seg=8, rot=(0, 25 if a == 40 else -25, 0), r2=0.04, smooth=True)
                b.leaf(M["husk"], (math.cos(math.radians(a)) * 0.08, math.sin(math.radians(a)) * 0.08, h * 0.47), 0.3, 0.1, yaw=a - 90, tilt=20)
            b.cyl(M["straw"], (0, 0, h), 0.02, 0.25, seg=4)
        b.obj(f"crop_corn_{st}")
    # sunflower
    for st in (1, 2, 3):
        b = B()
        h = [0.45, 1.1, 1.6][st - 1]
        b.cyl(M["stem"], (0, 0, 0), 0.035, h, seg=6)
        for k in range(2 + st * 2):
            z = h * (0.15 + 0.7 * k / (2 + st * 2))
            b.leaf(M["cropleaf"], (0, 0, z), 0.25 + 0.05 * st, 0.17, yaw=k * 150, tilt=random.uniform(50, 70))
        if st >= 2:
            head = T((0, -0.05, h), (65, 0, 0))
            r = 0.1 if st == 2 else 0.2
            hb = B()
            hb.cyl(M["seedhead"] if st == 3 else M["cropleaf2"], (0, 0, 0), r, 0.06, seg=12)
            if st == 3:
                for k in range(14):
                    a = k * 360 / 14
                    hb.leaf(M["petal"], (-math.sin(math.radians(a)) * r * 0.75, math.cos(math.radians(a)) * r * 0.75, 0.03), 0.17, 0.09, yaw=a, tilt=95)
            hb.bm.transform(head) if False else bmesh.ops.transform(hb.bm, matrix=head, verts=hb.bm.verts)
            me = bpy.data.meshes.new("t"); hb.bm.to_mesh(me); hb.bm.free()
            n = len(b.bm.faces); b.bm.from_mesh(me); bpy.data.meshes.remove(me); b.bm.faces.ensure_lookup_table()
            for mm in hb.mats:
                if mm not in b.mats:
                    b.mats.append(mm)
            # material indices: remap
            for f in b.bm.faces[n:]:
                f.material_index = b.mats.index(hb.mats[f.material_index])
        b.obj(f"crop_sunflower_{st}")
    # strawberry
    for st in (1, 2, 3):
        b = B()
        leafy(b, 3 + st * 2, 0.16 + st * 0.05, 0.13, tilt=(40, 65))
        if st >= 2:
            for k in range(3 if st == 2 else 6):
                a = k * 70
                b.ball(M["berry"] if st == 3 else M["white"], (math.cos(math.radians(a)) * 0.15, math.sin(math.radians(a)) * 0.15, 0.06), 0.05, scale=(1, 1, 1.2), uv=(7, 5), smooth=True)
        b.obj(f"crop_strawberry_{st}")
    # cauliflower
    for st in (1, 2, 3):
        b = B(); leafy(b, 4 + st * 2, 0.2 + st * 0.08, 0.16, tilt=(25, 55))
        if st == 3:
            for k in range(9):
                a = k * 40
                b.ball(M["cauli"], (math.cos(math.radians(a)) * 0.07 * (k > 0), math.sin(math.radians(a)) * 0.07 * (k > 0), 0.16 + (0.03 if k == 0 else 0)), 0.09, sub=2, smooth=True)
        b.obj(f"crop_cauliflower_{st}")
    # potato
    for st in (1, 2, 3):
        b = B(); leafy(b, 5 + st * 2, 0.18 + st * 0.06, 0.12, tilt=(30, 60))
        if st == 3:
            for k in range(4):
                a = k * 90 + 20
                b.ball(M["flower_w"], (math.cos(math.radians(a)) * 0.12, math.sin(math.radians(a)) * 0.12, 0.3), 0.04)
            b.ball(M["potato"], (0.1, -0.08, 0.02), 0.08, scale=(1.3, 1, 0.8), jit=0.01)
        b.obj(f"crop_potato_{st}")
    # melon
    for st in (1, 2, 3):
        b = B(); leafy(b, 3 + st * 2, 0.22 + st * 0.07, 0.2, tilt=(55, 75))
        if st >= 2:
            sc = 0.1 if st == 2 else 0.26
            b.ball(M["melon"], (0.05, -0.05, sc * 0.75), sc, scale=(1.15, 1, 0.9), uv=(14, 10), smooth=True)
            if st == 3:
                for k in range(6):
                    b.ball(M["melonlite"], (0.05, -0.05, sc * 0.75), sc * 1.01, scale=(1.16, 0.18, 0.91), rot=(0, 0, k * 30), uv=(14, 10), smooth=True)
        b.obj(f"crop_melon_{st}")
    # blueberry bush
    for st in (1, 2, 3):
        b = B()
        rr = random.Random(st)
        for k in range(3 + st * 2):
            a = rr.uniform(0, 6.28); d = rr.uniform(0, 0.12)
            b.ball(M["bush"] if k % 2 else M["bushhi"], (math.cos(a) * d, math.sin(a) * d, 0.1 + st * 0.06 + rr.uniform(0, 0.1)), 0.08 + st * 0.03, sub=2, smooth=True)
        if st == 3:
            for k in range(14):
                a = rr.uniform(0, 6.28); d = rr.uniform(0.12, 0.2)
                b.ball(M["blueberry"], (math.cos(a) * d, math.sin(a) * d, rr.uniform(0.15, 0.38)), 0.035, sub=1, smooth=True)
        b.obj(f"crop_blueberry_{st}")
    # eggplant
    for st in (1, 2, 3):
        b = B(); h = [0.3, 0.55, 0.65][st - 1]
        b.cyl(M["stem"], (0, 0, 0), 0.025, h, seg=5)
        for k in range(3 + st * 2):
            b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (0, 0, h * (0.3 + 0.7 * k / (3 + st * 2))), 0.2 + st * 0.04, 0.14, yaw=k * 137, tilt=60)
        if st >= 2:
            for k in range(2 if st == 2 else 4):
                a = k * 95
                b.ball(M["eggplant"] if st == 3 else M["cropleaf2"], (math.cos(math.radians(a)) * 0.12, math.sin(math.radians(a)) * 0.12, h * 0.45), 0.06 if st == 3 else 0.035, scale=(1, 1, 1.9), uv=(10, 8), smooth=True)
        b.obj(f"crop_eggplant_{st}")
    # beet
    for st in (1, 2, 3):
        b = B()
        for k in range(3 + st * 2):
            b.leaf(M["cropleaf2"] if k % 2 else M["cropleaf"], (0, 0, 0), 0.18 + st * 0.08, 0.12, yaw=k * 81, tilt=30)
        if st == 3:
            b.ball(M["beet"], (0, 0, 0.06), 0.13, scale=(1, 1, 0.85), uv=(12, 8), smooth=True)
        b.obj(f"crop_beet_{st}")
    # kale
    for st in (1, 2, 3):
        b = B()
        for k in range(4 + st * 2):
            b.leaf(M["kale"] if k % 2 else M["kale2"], (0, 0, 0.02), 0.16 + st * 0.08, 0.16, yaw=k * 137, tilt=25 + (k % 3) * 12)
            if st == 3: b.ball(M["kale"], (math.cos(math.radians(k * 137)) * 0.18, math.sin(math.radians(k * 137)) * 0.18, 0.22), 0.07, scale=(1, 1, 0.6), sub=1, jit=0.02)
        b.obj(f"crop_kale_{st}")
    # garlic
    for st in (1, 2, 3):
        b = B()
        for k in range(3 + st):
            b.leaf(M["cropleaf"], (0, 0, 0), 0.25 + st * 0.08, 0.05, yaw=k * 90 + 20, tilt=10 + k * 3)
        if st == 3:
            b.ball(M["garlic"], (0, 0, 0.05), 0.1, scale=(1, 1, 0.8), uv=(10, 8), smooth=True)
            b.cyl(M["garlic"], (0, 0, 0.1), 0.03, 0.08, seg=6, r2=0.01)
        b.obj(f"crop_garlic_{st}")
    # green beans on a trellis
    for st in (1, 2, 3):
        b = B(); h = [0.4, 0.9, 1.15][st - 1]
        for x in (-0.18, 0.18): b.cyl(M["wood"], (x, 0, 0), 0.02, h + 0.25, seg=4)
        b.box(M["wood"], (0, 0, h + 0.2), (0.4, 0.03, 0.03))
        b.cyl(M["stem"], (0, 0, 0), 0.02, h, seg=5)
        for k in range(4 + st * 3):
            b.leaf(M["cropleaf"] if k % 2 else M["cropleaf2"], (0, 0, h * (0.2 + 0.8 * k / (4 + st * 3))), 0.16, 0.11, yaw=k * 140, tilt=60)
        if st >= 2:
            for k in range(3 if st == 2 else 7):
                a = k * 100
                b.cyl(M["bean"] if st == 3 else M["cropleaf2"], (math.cos(math.radians(a)) * 0.12, math.sin(math.radians(a)) * 0.12, h * (0.3 + 0.08 * k)), 0.022, 0.18 if st == 3 else 0.08, seg=5, rot=(160, 0, a), smooth=True)
        b.obj(f"crop_bean_{st}")
    # dead crop
    b = B(); leafy(b, 4, 0.25, 0.1, m=M["seedhead"], tilt=(70, 85)); b.obj("crop_dead")

# ================================================================ ITEMS (held / dropped / icons)
def items():
    b = B(); b.ball(M["turnip"], (0, 0, 0.12), 0.13, scale=(1, 1, 0.9), uv=(12, 8), smooth=True)
    b.ball(M["purple"], (0, 0, 0.17), 0.12, scale=(1, 1, 0.55), uv=(12, 8), smooth=True)
    for i in range(3): b.leaf(M["cropleaf"], (0, 0, 0.24), 0.2, 0.1, yaw=i * 120, tilt=20)
    b.obj("item_turnip")
    b = B(); b.cyl(M["carrot"], (0, 0, 0.0), 0.012, 0.36, seg=8, r2=0.075, smooth=True)
    for i in range(5): b.leaf(M["cropleaf2"], (0, 0, 0.35), 0.22, 0.07, yaw=i * 72, tilt=25)
    o = b.obj("item_carrot"); o.rotation_euler = (0, math.radians(-35), 0)
    b = B(); b.ball(M["tomato"], (0, 0, 0.12), 0.13, scale=(1, 1, 0.85), uv=(12, 8), smooth=True)
    for i in range(5): b.leaf(M["cropleaf2"], (0, 0, 0.22), 0.08, 0.05, yaw=i * 72, tilt=80)
    b.obj("item_tomato")
    b = B()
    for k in range(8):
        a = k * 45
        b.ball(M["pumpkin"], (math.cos(math.radians(a)) * 0.06, math.sin(math.radians(a)) * 0.06, 0.13), 0.12, scale=(1, 1, 0.9), uv=(10, 8), smooth=True)
    b.cyl(M["stem"], (0, 0, 0.22), 0.025, 0.1, seg=5)
    b.obj("item_pumpkin")
    b = B(); b.cyl(M["corn"], (0, 0, 0.0), 0.07, 0.38, seg=10, r2=0.045, smooth=True)
    b.leaf(M["husk"], (0, 0, 0.0), 0.3, 0.12, yaw=0, tilt=12); b.leaf(M["husk"], (0, 0, 0.0), 0.3, 0.12, yaw=180, tilt=12)
    o = b.obj("item_corn")
    b = B(); b.cyl(M["seedhead"], (0, 0, 0), 0.12, 0.05, seg=12)
    for k in range(14): b.leaf(M["petal"], (-math.sin(math.radians(k * 360 / 14)) * 0.09, math.cos(math.radians(k * 360 / 14)) * 0.09, 0.03), 0.12, 0.07, yaw=k * 360 / 14, tilt=95)
    b.obj("item_sunflower")
    b = B()
    for k in range(3):
        b.ball(M["berry"], (-0.08 + k * 0.08, (k % 2) * 0.06, 0.07), 0.06, scale=(1, 1, 1.25), uv=(8, 6), smooth=True)
        b.leaf(M["cropleaf"], (-0.08 + k * 0.08, (k % 2) * 0.06, 0.14), 0.05, 0.04, yaw=k * 90, tilt=80)
    b.obj("item_strawberry")
    b = B(); b.cyl(M["wood"], (0, -0.06, 0.08), 0.08, 0.4, seg=7, rot=(0, 90, 0)); b.cyl(M["wood"], (0, 0.08, 0.08), 0.08, 0.4, seg=7, rot=(0, 90, 8))
    b.cyl(M["wood"], (0, 0.01, 0.2), 0.08, 0.4, seg=7, rot=(0, 90, -6)); b.cyl(M["paper"], (0.2, 0.01, 0.2), 0.065, 0.01, seg=7, rot=(0, 90, -6))
    b.obj("item_wood")
    b = B(); b.ball(M["rock"], (0, 0, 0.1), 0.15, scale=(1.1, 1, 0.8), jit=0.025); b.ball(M["rock2"], (0.12, 0.05, 0.06), 0.08, jit=0.015)
    b.obj("item_stone")
    b = B()
    for i in range(7): b.leaf(M["fiber"], (0, 0, 0), 0.35, 0.06, yaw=-30 + i * 10, tilt=random.uniform(55, 80))
    b.cyl(M["straw"], (0, 0.05, 0.03), 0.05, 0.05, seg=6, rot=(90, 0, 0))
    b.obj("item_fiber")
    b = B(); b.ball(M["egg"], (0, 0, 0.11), 0.1, scale=(0.85, 0.85, 1.15), uv=(12, 8), smooth=True); b.obj("item_egg")
    for nm, m1 in (("item_fish_a", M["fish"]), ("item_fish_b", M["fish2"])):
        b = B()
        b.ball(m1, (0, 0, 0.1), 0.12, scale=(2.0, 0.55, 0.9), uv=(12, 8), smooth=True)
        b.ball(M["fishbelly"], (0, 0, 0.07), 0.1, scale=(1.8, 0.5, 0.6), uv=(12, 8), smooth=True)
        t = bmesh.new()
        vs = [t.verts.new(p) for p in [(-0.2, 0, 0.1), (-0.36, 0, 0.22), (-0.36, 0, -0.02)]]
        t.faces.new(vs); b._add(t, m1, Matrix.Identity(4))
        t = bmesh.new()
        vs = [t.verts.new(p) for p in [(-0.05, 0, 0.17), (0.08, 0, 0.17), (-0.08, 0, 0.27)]]
        t.faces.new(vs); b._add(t, m1, Matrix.Identity(4))
        b.ball(M["eye"], (0.17, -0.055, 0.12), 0.022); b.ball(M["eye"], (0.17, 0.055, 0.12), 0.022)
        b.obj(nm)
    b = B(); b.ball(M["red"], (0, 0, 0.12), 0.12, uv=(12, 8), smooth=True); b.cyl(M["trunk"], (0, 0, 0.22), 0.012, 0.07, seg=4)
    b.leaf(M["cropleaf"], (0, 0, 0.26), 0.1, 0.06, yaw=30, tilt=70); b.obj("item_apple")
    b = B(); b.cyl(M["white"], (0, 0, 0), 0.04, 0.12, seg=6); b.ball(M["mushroom"], (0, 0, 0.12), 0.11, scale=(1, 1, 0.6)); b.obj("item_mushroom")
    # seed packet
    b = B(); b.box(M["paper"], (0, 0, 0.18), (0.26, 0.05, 0.34), bevel=0.01); b.box(M["paper"], (0, 0, 0.37), (0.24, 0.03, 0.05), rot=(0, 0, 0))
    b.obj("item_seeds")
    b = B()
    for k in range(9):
        a = k * 40
        b.ball(M["cauli"], (math.cos(math.radians(a)) * 0.07 * (k > 0), math.sin(math.radians(a)) * 0.07 * (k > 0), 0.16), 0.08, sub=2, smooth=True)
    for k in range(5): b.leaf(M["cropleaf2"], (0, 0, 0.04), 0.16, 0.1, yaw=k * 72, tilt=55)
    b.obj("item_cauliflower")
    b = B()
    for k in range(7): b.leaf(M["kale"] if k % 2 else M["kale2"], (0, 0, 0.02), 0.22, 0.15, yaw=k * 51, tilt=35)
    b.obj("item_kale")
    b = B(); b.ball(M["garlic"], (0, 0, 0.1), 0.12, scale=(1, 1, 0.85), uv=(12, 8), smooth=True); b.cyl(M["garlic"], (0, 0, 0.18), 0.035, 0.12, seg=6, r2=0.01)
    for k in range(6): b.ball(M["paper"], (math.cos(k * 1.05) * 0.09, math.sin(k * 1.05) * 0.09, 0.1), 0.05, scale=(0.8, 0.8, 1.3), smooth=True)
    b.obj("item_garlic")
    b = B()
    for k in range(4): b.cyl(M["bean"], (-0.12 + k * 0.08, 0, 0.03), 0.025, 0.3, seg=6, rot=(0, 80, 10 * k), smooth=True)
    b.obj("item_bean")
    b = B(); b.ball(M["potato"], (0, 0, 0.1), 0.12, scale=(1.35, 1, 0.8), jit=0.012); b.obj("item_potato")
    b = B(); b.ball(M["melon"], (0, 0, 0.15), 0.16, scale=(1.2, 1, 0.95), uv=(14, 10), smooth=True)
    for k in range(6): b.ball(M["melonlite"], (0, 0, 0.15), 0.161, scale=(1.21, 0.18, 0.96), rot=(0, 0, k * 30), uv=(14, 10), smooth=True)
    b.obj("item_melon")
    b = B()
    for k in range(7):
        a = k * 51
        b.ball(M["blueberry"], (math.cos(math.radians(a)) * 0.07 * (k > 0), math.sin(math.radians(a)) * 0.07 * (k > 0), 0.06 + 0.05 * (k == 0)), 0.055, sub=2, smooth=True)
    b.obj("item_blueberry")
    b = B(); b.ball(M["eggplant"], (0, 0, 0.1), 0.09, scale=(2.2, 1, 1), uv=(12, 8), smooth=True); b.cyl(M["stem"], (0.2, 0, 0.1), 0.04, 0.07, seg=6, rot=(0, 90, 0)); b.obj("item_eggplant")
    b = B(); b.ball(M["beet"], (0, 0, 0.11), 0.12, uv=(12, 8), smooth=True)
    for k in range(3): b.leaf(M["cropleaf"], (0, 0, 0.2), 0.18, 0.09, yaw=k * 120, tilt=20)
    b.obj("item_beet")
    for nm, body, sc in (("item_catfish", "catfish", 1.15), ("item_trout", "trout", 1.0), ("item_perch", "perch", 0.85), ("item_koi", "koi", 1.05)):
        b = B()
        b.ball(M[body], (0, 0, 0.1 * sc), 0.12 * sc, scale=(2.0, 0.55, 0.9), uv=(12, 8), smooth=True)
        b.ball(M["fishbelly"], (0, 0, 0.07 * sc), 0.1 * sc, scale=(1.8, 0.5, 0.6), uv=(12, 8), smooth=True)
        t = bmesh.new(); vs = [t.verts.new(p) for p in [(-0.2 * sc, 0, 0.1 * sc), (-0.36 * sc, 0, 0.22 * sc), (-0.36 * sc, 0, -0.02 * sc)]]; t.faces.new(vs); b._add(t, M[body], Matrix.Identity(4))
        t = bmesh.new(); vs = [t.verts.new(p) for p in [(-0.05 * sc, 0, 0.17 * sc), (0.08 * sc, 0, 0.17 * sc), (-0.08 * sc, 0, 0.27 * sc)]]; t.faces.new(vs); b._add(t, M[body], Matrix.Identity(4))
        b.ball(M["eye"], (0.17 * sc, -0.055 * sc, 0.12 * sc), 0.022); b.ball(M["eye"], (0.17 * sc, 0.055 * sc, 0.12 * sc), 0.022)
        if body == "catfish":
            for y in (-1, 1): b.cyl(M["seedhead"], (0.22 * sc, y * 0.04, 0.08 * sc), 0.008, 0.16, seg=4, rot=(y * 60, 70, 0))
        if body == "koi":
            for q in ((0.05, 0, 0.17), (-0.1, 0, 0.12), (0.14, 0, 0.14)): b.ball(M["koiorange"], tuple(v * sc for v in q), 0.06 * sc, scale=(1.4, 1.1, 0.6), smooth=True)
        if body in ("perch", "trout"):
            for k in range(4): b.ball(M["seedhead"] if body == "perch" else M["stem"], ((-0.1 + k * 0.08) * sc, 0, 0.14 * sc), 0.03 * sc, scale=(0.5, 1.1, 1.6), smooth=True)
        b.obj(nm)
    # crow
    b = B(); b.ball(M["crow"], (0, 0, 0.15), 0.12, scale=(1.5, 0.9, 0.9), uv=(10, 8), smooth=True); b.ball(M["crow"], (0.16, 0, 0.24), 0.08, uv=(10, 8), smooth=True)
    b.cyl(M["darkmetal"], (0.22, 0, 0.23), 0.025, 0.08, seg=5, r2=0, rot=(0, 90, 0)); b.ball(M["white"], (0.2, -0.05, 0.26), 0.015); b.ball(M["white"], (0.2, 0.05, 0.26), 0.015)
    for y in (-1, 1): b.box(M["crow"], (-0.02, y * 0.11, 0.17), (0.26, 0.05, 0.1), rot=(y * 15, 0, 0))
    b.box(M["crow"], (-0.22, 0, 0.17), (0.16, 0.1, 0.03)); b.cyl(M["beak"], (0, 0, 0), 0.01, 0.06, seg=4)
    b.obj("crow")
    # backpack
    b = B(); b.box(M["darkwood"], (0, 0, 0.22), (0.34, 0.2, 0.42), bevel=0.06); b.box(M["wood"], (0, -0.12, 0.17), (0.26, 0.08, 0.2), bevel=0.04)
    b.box(M["red"], (0, 0, 0.42), (0.36, 0.22, 0.1), bevel=0.04); b.box(M["gold"], (0, -0.17, 0.2), (0.06, 0.02, 0.05))
    for x in (-0.1, 0.1): b.box(M["darkwood"], (x, 0.12, 0.25), (0.05, 0.04, 0.36))
    b.obj("item_backpack")
    b = B(); b.cyl(M["straw"], (0, 0, 0), 0.14, 0.26, seg=10, r2=0.12, smooth=True, jit=0.008); b.cyl(M["straw"], (0, 0, 0.26), 0.12, 0.06, seg=10, r2=0.05, smooth=True)
    b.cyl(M["darkwood"], (0, 0, 0.28), 0.06, 0.03, seg=8); b.box(M["cropleaf"], (0, -0.13, 0.12), (0.12, 0.02, 0.1)); b.ball(M["soil"], (0, 0, 0.33), 0.05, sub=1)
    b.obj("item_fertilizer")
    # sprinkler
    b = B(); b.cyl(M["darkmetal"], (0, 0, 0), 0.18, 0.08, seg=8); b.cyl(M["metal"], (0, 0, 0.08), 0.04, 0.22, seg=6)
    for k in range(4): b.cyl(M["metal"], (0, 0, 0.3), 0.022, 0.16, seg=5, rot=(90, 0, k * 90))
    b.ball(M["blue"], (0, 0, 0.3), 0.05)
    b.obj("item_sprinkler")
    # tools  (handle along Z, head up top)
    b = B(); b.cyl(M["wood"], (0, 0, 0), 0.03, 0.9, seg=6); b.box(M["darkmetal"], (0.06, 0, 0.9), (0.14, 0.05, 0.05)); b.box(M["metal"], (0.14, 0, 0.8), (0.03, 0.24, 0.2), bevel=0.01); b.obj("tool_hoe")
    b = B(); b.cyl(M["wood"], (0, 0, 0), 0.032, 0.75, seg=6); b.box(M["metal"], (0.1, 0, 0.75), (0.24, 0.04, 0.2), bevel=0.01); b.box(M["darkmetal"], (-0.02, 0, 0.75), (0.08, 0.08, 0.1)); b.obj("tool_axe")
    b = B(); b.cyl(M["wood"], (0, 0, 0), 0.032, 0.75, seg=6); b.cyl(M["metal"], (-0.25, 0, 0.78), 0.035, 0.5, seg=6, rot=(0, 90, 0), r2=0.01)
    b.cyl(M["metal"], (0.25, 0, 0.78), 0.035, 0.25, seg=6, rot=(0, -90, 0), r2=0.035) if False else b.cyl(M["metal"], (0.0, 0, 0.78), 0.035, 0.25, seg=6, rot=(0, 90, 0), r2=0.008)
    b.box(M["darkmetal"], (0, 0, 0.78), (0.08, 0.08, 0.1)); b.obj("tool_pickaxe")
    b = B(); b.cyl(M["wood"], (0, 0, 0), 0.03, 0.85, seg=6)
    for k in range(6):
        b.box(M["metal"], (0.05 + k * 0.06, 0, 0.86 - k * k * 0.008), (0.07, 0.02, 0.07 - k * 0.006), rot=(0, -k * 6, 0))
    b.obj("tool_scythe")
    b = B(); b.cyl(M["metal"], (0, 0, 0), 0.16, 0.26, seg=10, smooth=False, r2=0.14); b.cyl(M["metal"], (0.12, 0, 0.05), 0.03, 0.3, seg=6, rot=(0, 50, 0))
    b.cyl(M["darkmetal"], (0.32, 0, 0.24), 0.05, 0.04, seg=6, rot=(0, 50, 0)); b.box(M["darkmetal"], (-0.18, 0, 0.18), (0.04, 0.04, 0.22))
    b.box(M["darkmetal"], (-0.1, 0, 0.3), (0.18, 0.04, 0.04))
    b.cyl(M["blue"], (0, 0, 0.12), 0.165, 0.05, seg=10)
    o = b.obj("tool_can")
    b = B(); b.cyl(M["wood"], (0, 0, 0), 0.025, 1.2, seg=6, r2=0.012); b.cyl(M["darkmetal"], (0, 0.04, 0.25), 0.06, 0.06, seg=8, rot=(90, 0, 0))
    b.cyl(M["red"], (0, 0, 0.0), 0.03, 0.2, seg=6); b.obj("tool_rod")

# ================================================================ CHARACTERS
def character(name, hair, top, bottom, hat=False, dress=False, apron=False, beard=False, hairstyle="short", skin=None, bandana=None, cap=None, stripes=None, suspenders=None, apron_mat=None, scale=1.0, glasses=False, beanie=None, scarf=None, shawl=None):
    SK = skin or M["skin"]
    root = empty(name)
    scale *= 1.1
    root.scale = (scale, scale, scale)
    # body pivot ~ hips at z=0.45
    body = B()
    if dress:
        body.cyl(top, (0, 0, -0.08), 0.26, 0.5, seg=10, r2=0.17, smooth=True)
    else:
        body.cyl(bottom, (0, 0, -0.05), 0.2, 0.2, seg=10, r2=0.19, smooth=True)
        body.cyl(top, (0, 0, 0.13), 0.2, 0.3, seg=10, r2=0.17, smooth=True)
    if apron:
        body.box(apron_mat or M["apron"], (0, -0.19, 0.15), (0.26, 0.03, 0.4))
        if apron_mat:
            body.box(apron_mat, (0, -0.17, 0.38), (0.2, 0.03, 0.12))
            body.box(M["darkwood"], (0, 0, 0.02), (0.42, 0.42, 0.06))
    if stripes:
        for z in (0.08, 0.18, 0.28):
            body.cyl(stripes, (0, 0, z), 0.199 - (z - 0.13) * 0.1, 0.045, seg=10, smooth=True)
    if scarf:
        body.cyl(scarf, (0, 0, 0.36), 0.2, 0.09, seg=12, smooth=True)
        body.box(scarf, (0.08, -0.18, 0.22), (0.08, 0.04, 0.25), rot=(0, 10, 0))
    if shawl:
        body.cyl(shawl, (0, 0, 0.26), 0.215, 0.18, seg=12, r2=0.2, smooth=True)
        body.box(shawl, (0, -0.19, 0.24), (0.12, 0.04, 0.12), rot=(0, 0, 45))
        body.ball(M["gold"], (0, -0.21, 0.27), 0.025)
    if suspenders:
        for x in (-0.09, 0.09):
            body.box(suspenders, (x, -0.17, 0.2), (0.04, 0.04, 0.3))
            body.box(suspenders, (x, 0.17, 0.2), (0.04, 0.04, 0.3))
    if bottom is M["overall"] and not dress:
        body.box(M["overall"], (0, -0.17, 0.25), (0.22, 0.05, 0.18))
        for x in (-0.09, 0.09):
            body.box(M["overall"], (x, -0.12, 0.38), (0.04, 0.18, 0.04), rot=(30, 0, 0))
            body.ball(M["gold"], (x, -0.19, 0.31), 0.022)
    bo = body.obj(name + "_body", (0, 0, 0.45), root)
    head = B()
    head.ball(SK, (0, 0, 0.22), 0.25, uv=(16, 10), smooth=True)
    for x in (-0.095, 0.095):
        head.ball(M["eye"], (x, -0.222, 0.215), 0.047, scale=(0.9, 0.5, 1.35), uv=(10, 8), smooth=True)
        head.ball(M["white"], (x + 0.016, -0.25, 0.245), 0.016, uv=(6, 4), smooth=True)
        head.ball(M["cheek"], (x * 1.45, -0.2, 0.15), 0.035, scale=(1, 0.4, 0.6), uv=(8, 6), smooth=True)
    head.box(M["eye"], (0, -0.243, 0.12), (0.07, 0.02, 0.012), rot=(0, 0, 0), bevel=0.005)
    head.ball(SK, (0, -0.25, 0.17), 0.03, uv=(6, 4), smooth=True)
    for x in (-0.25, 0.25):
        head.ball(SK, (x, 0, 0.2), 0.05, scale=(0.5, 1, 1), uv=(6, 4), smooth=True)
    # hair
    head.ball(hair, (0, 0.03, 0.29), 0.265, scale=(1.03, 1.0, 0.85), uv=(16, 10), smooth=True)
    head.box(hair, (0, -0.17, 0.39), (0.4, 0.12, 0.1), rot=(-20, 0, 0), bevel=0.04)
    if hairstyle == "bun":
        head.ball(hair, (0, 0.18, 0.46), 0.11, uv=(10, 6), smooth=True)
    if hairstyle == "long":
        head.box(hair, (0, 0.14, 0.05), (0.42, 0.14, 0.42), bevel=0.06)
    if beard:
        head.ball(hair, (0, -0.15, 0.06), 0.2, scale=(1.25, 0.85, 1.05), uv=(12, 8), smooth=True)
        head.ball(hair, (0, -0.19, -0.08), 0.15, scale=(1.1, 0.8, 1.0), uv=(12, 8), smooth=True)
        head.ball(hair, (0, -0.23, 0.13), 0.07, scale=(1.8, 0.6, 0.6), uv=(10, 6), smooth=True)
    if bandana:
        head.cyl(bandana, (0, 0.02, 0.33), 0.262, 0.07, seg=16, smooth=True, rot=(-12, 0, 0))
        head.ball(bandana, (0.05, 0.27, 0.36), 0.06, scale=(1.4, 0.6, 0.8), smooth=True)
    if glasses:
        for x in (-0.09, 0.09):
            head.cyl(M["darkmetal"], (x, -0.235, 0.22), 0.06, 0.015, seg=12, rot=(90, 0, 0))
            head.cyl(M["glasslens"], (x, -0.24, 0.22), 0.05, 0.01, seg=12, rot=(90, 0, 0))
        head.box(M["darkmetal"], (0, -0.24, 0.23), (0.06, 0.01, 0.015))
    if beanie:
        head.ball(beanie, (0, 0.02, 0.36), 0.27, scale=(1.02, 1.02, 0.8), uv=(14, 8), smooth=True)
        head.cyl(beanie, (0, 0.02, 0.27), 0.272, 0.08, seg=16, smooth=True)
        head.ball(beanie, (0, 0.02, 0.6), 0.06, smooth=True)
    if cap:
        head.ball(cap, (0, 0.02, 0.33), 0.265, scale=(1.02, 1.02, 0.7), uv=(14, 8), smooth=True)
        head.box(cap, (0, 0.3, 0.3), (0.3, 0.2, 0.04), rot=(-10, 0, 0), bevel=0.02)
    if hat:
        head.cyl(M["hat"], (0, 0.03, 0.39), 0.33, 0.035, seg=16, smooth=True, rot=(-10, 0, 0))
        head.cyl(M["hat"], (0, 0.04, 0.41), 0.22, 0.18, seg=14, r2=0.19, smooth=True, rot=(-10, 0, 0))
        head.cyl(M["hatband"], (0, 0.04, 0.43), 0.215, 0.05, seg=14, smooth=True, rot=(-10, 0, 0))
    hd = head.obj(name + "_head", (0, 0, 0.42), bo)
    hd.scale = (1.16, 1.16, 1.16)
    for s, side in ((-1, "L"), (1, "R")):
        a = B()
        a.cyl(top, (0, 0, -0.14), 0.065, 0.16, seg=8, smooth=True)
        a.cyl(SK, (0, 0, -0.27), 0.055, 0.13, seg=8, smooth=True)
        a.ball(SK, (0, 0, -0.29), 0.06, uv=(8, 6), smooth=True)
        a.obj(f"{name}_arm{side}", (s * 0.23, 0, 0.33), bo)
        l = B()
        l.cyl(bottom if not dress else SK, (0, 0, -0.32), 0.075, 0.32, seg=8, smooth=True)
        l.box(M["boot"], (0, -0.04, -0.36), (0.15, 0.22, 0.1), bevel=0.04)
        l.obj(f"{name}_leg{side}", (s * 0.1, 0, 0.42), root)
    return root

def chicken():
    root = empty("chicken")
    b = B()
    b.ball(M["chicken"], (0, 0, 0), 0.22, scale=(1.0, 1.25, 0.95), uv=(12, 8), smooth=True)
    b.ball(M["chicken"], (0, 0.24, 0.1), 0.12, scale=(1, 1.2, 1.3), rot=(-30, 0, 0), uv=(8, 6), smooth=True)
    for s in (-1, 1):
        b.ball(M["chicken"], (s * 0.2, 0.02, 0.02), 0.12, scale=(0.4, 1.1, 0.8), uv=(8, 6), smooth=True)
    bo = b.obj("chicken_body", (0, 0, 0.3), root)
    h = B()
    h.ball(M["chicken"], (0, 0, 0), 0.13, uv=(10, 8), smooth=True)
    h.cyl(M["beak"], (0, -0.12, -0.0), 0.04, 0.08, seg=6, r2=0.0, rot=(90, 0, 0))
    h.box(M["comb"], (0, 0.0, 0.13), (0.03, 0.12, 0.08), bevel=0.012)
    h.ball(M["comb"], (0, -0.1, -0.07), 0.03, scale=(0.6, 0.6, 1.2))
    for x in (-0.07, 0.07):
        h.ball(M["eye"], (x, -0.09, 0.03), 0.02)
    h.obj("chicken_head", (0, -0.22, 0.25), bo)
    for s, side in ((-1, "L"), (1, "R")):
        l = B()
        l.cyl(M["beak"], (0, 0, -0.18), 0.02, 0.18, seg=5)
        l.box(M["beak"], (0, -0.04, -0.18), (0.07, 0.1, 0.02))
        l.obj(f"chicken_leg{side}", (s * 0.08, 0, 0.2), root)
    return root

# ================================================================ TERRAIN PROPS
def soil_tile():
    b = B()
    b.box(M["soil"], (0, 0, 0.03), (0.96, 0.96, 0.08), bevel=0.04, jit=0.0)
    return b.obj("soil_tile")

def path_stone():
    b = B()
    random.seed(4)
    for i in range(4):
        x, y = (i % 2 - 0.5) * 0.48, (i // 2 - 0.5) * 0.48
        b.cyl(M["rock2"], (x + random.uniform(-0.04, 0.04), y + random.uniform(-0.04, 0.04), 0), random.uniform(0.18, 0.22), 0.05, seg=7, jit=0.02)
    return b.obj("path_stone")

def crate():
    b = B()
    b.box(M["wood"], (0, 0, 0.3), (0.6, 0.6, 0.6), bevel=0.02)
    for z in (0.08, 0.52):
        b.box(M["darkwood"], (0, 0, z), (0.62, 0.62, 0.08))
    b.box(M["darkwood"], (0, -0.31, 0.3), (0.08, 0.02, 0.6), rot=(0, 45, 0))
    return b.obj("crate")

def barrel():
    b = B()
    b.cyl(M["wood"], (0, 0, 0), 0.3, 0.8, seg=12, r2=0.3)
    b.ball(M["wood"], (0, 0, 0.4), 0.34, scale=(1, 1, 1.25), uv=(12, 6)) if False else None
    for z in (0.12, 0.66):
        b.cyl(M["darkmetal"], (0, 0, z), 0.315, 0.05, seg=12)
    b.cyl(M["darkwood"], (0, 0, 0.8), 0.27, 0.02, seg=12)
    return b.obj("barrel")

def haybale():
    b = B()
    b.cyl(M["straw"], (0, 0, 0.35), 0.38, 0.8, seg=12, rot=(90, 0, 0))
    return b.obj("haybale")

def scarecrow():
    b = B()
    b.cyl(M["wood"], (0, 0, 0), 0.05, 1.8, seg=6)
    b.cyl(M["wood"], (-0.6, 0, 1.35), 0.04, 1.2, seg=6, rot=(0, 90, 0))
    b.cyl(M["shirt"], (0, 0, 0.8), 0.24, 0.6, seg=8, r2=0.2)
    b.cyl(M["shirt"], (-0.55, 0, 1.35), 0.08, 1.1, seg=6, rot=(0, 90, 0))
    b.ball(M["paper"], (0, 0, 1.65), 0.2, uv=(10, 8))
    for x in (-0.07, 0.07):
        b.box(M["eye"], (x, -0.19, 1.68), (0.05, 0.02, 0.05), rot=(0, 45, 0))
    b.cyl(M["hat"], (0, 0, 1.77), 0.32, 0.03, seg=12)
    b.cyl(M["hat"], (0, 0, 1.79), 0.16, 0.18, seg=10, r2=0.04)
    for k in range(5):
        b.leaf(M["straw"], (-1.1, 0, 1.35), 0.15, 0.06, yaw=-90 + k * 30 - 60, tilt=80)
    return b.obj("scarecrow")

# ================================================================ BUILD ALL
built = []
built.append(house()); built.append(shipping_bin()); built.append(shop_stall()); built.append(well())
built.append(workshop()); built.append(cottage()); built.append(bench()); built.append(fountain())
built.append(cat()); built.append(june_house()); built.append(mine_entrance()); built.append(mine_room()); built.append(mine_room_variant('ice')); built.append(mine_room_variant('basalt')); built.append(cow()); built.append(barn())
ore_nodes()
built.append(notice_board()); built.append(planter()); built.append(lute()); built.append(interior()); built.append(workshop_interior()); built.append(june_interior()); built.append(pip_interior())
built.append(fence()); built.append(lamp_post()); built.append(mailbox()); built.append(coop()); built.append(bed_sign())
built.append(tree_oak("tree_oak", M["leaf"], 1.0, seed=1)); built.append(tree_oak("tree_oak2", M["leaf2"], 1.15, seed=4))
built.append(tree_pine("tree_pine", 1.0, 2)); built.append(fruit_tree()); built.append(stump())
built.append(rock("rock", 0.36, 3)); built.append(rock("boulder", 0.7, 5, "rock", "stonedark"))
built.append(branch()); built.append(weed()); built.append(bush()); built.append(mushroom()); built.append(lily()); built.append(reeds())
built.append(flowers("flowers_r", M["flower_r"], 1)); built.append(flowers("flowers_b", M["flower_b"], 2)); built.append(flowers("flowers_y", M["flower_y"], 3))
built.append(sprout()); built.append(seeds_mound())
n0 = len(COL.objects)
crops()
items()
dishes()
extra_items()
r16_items()
built.append(character("player", M["hair"], M["shirt"], M["overall"], hat=True))
built.append(character("npc_hazel", M["npc_hair"], M["npc_dress"], M["npc_dress"], dress=True, apron=True, hairstyle="bun"))
built.append(character("npc_tobias", M["npc2_hair"], M["npc2_shirt"], M["npc2_pants"], beard=True, hat=False, suspenders=M["darkmetal"]))
built.append(character("npc_mira", M["mira_hair"], M["cream"], M["npc2_pants"], apron=True, apron_mat=M["leather"], skin=M["skin2"], bandana=M["teal"]))
built.append(character("npc_june", M["greyhair"], M["cream"], M["skirt"], dress=True, hairstyle="bun", glasses=True, shawl=M["purpleshawl"]))
built.append(character("npc_felix", M["auburn"], M["jacket"], M["npc2_pants"], beanie=M["beanie"], scarf=M["scarf"]))
built.append(character("npc_pip", M["pip_hair"], M["yellow"], M["overall"], cap=M["red"], stripes=M["blue"], scale=0.78))
built.append(chicken())
built.append(soil_tile()); built.append(path_stone()); built.append(crate()); built.append(barrel()); built.append(haybale()); built.append(scarecrow())

# layout top-level objects in a grid so the scene can be previewed
tops = [o for o in COL.objects if o.parent is None]
for o in tops:
    rot = o.rotation_euler.copy()
    place(o, 3 if not o.name.startswith(("house", "shop", "coop", "workshop", "cottage", "interior", "june_house", "mine_room")) else 14)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in COL.objects:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False)
print("exported", len(tops), "models,", len(COL.objects), "objects ->", OUT)
print(sorted(o.name for o in tops))
