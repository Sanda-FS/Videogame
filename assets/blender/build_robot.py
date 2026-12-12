"""Genera el robot de mantenimiento de "Intruso en la Red" en la escena abierta de Blender.

Uso (dentro de Blender):  exec(open(r"<ruta>/build_robot.py", encoding="utf-8").read())

Convenciones para Three.js:
- Escala en metros, altura total ~1.0 m, origen del nodo raíz `Robot` en los pies.
- El robot mira a -Y en Blender, que el exportador glTF convierte a +Z (frente de glTF / three.js).
- Nodos: Robot > Leg_L, Leg_R, Body > Head > Screen, Arm_L, Arm_R. Cada pieza tiene su pivote
  en la articulación (cadera, cuello, hombro) para animarla rotándola por código.
- Materiales: Body, Dark, TeamColor (color de equipo, se cambia en el juego), Screen (cara: UV 0-1,
  textura base T_Robot_Screen 256x160 en baseColor + emissive).
"""
import bpy, bmesh, math
from mathutils import Matrix, Vector

P = dict(
    fin_len=(0.29, 0.26), fin_w=(0.135, 0.125), fin_thick=0.05,
    eye_hw=15, eye_hh=40, eye_r=12, eye_x=(0.35, 0.65),
    screen_w=0.39, screen_h=0.245, screen_emit=2.0,
)
P.update(globals().get("ROBOT_PARAMS", {}))

scene = bpy.context.scene

def get_col(name, parent):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in [x.name for x in parent.children]:
        parent.children.link(c)
    return c

col_robot = get_col("COL_Robot", scene.collection)

# ---------- Materials ----------
def hexrgb(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return (*[(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c], 1.0)

def make_mat(name, hexcol, rough=0.7):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hexrgb(hexcol)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = 0.0
    m.diffuse_color = hexrgb(hexcol)
    return m

M_BODY = make_mat("Body", "#EDE6DA", 0.75)
M_DARK = make_mat("Dark", "#2F343B", 0.6)
M_TEAM = make_mat("TeamColor", "#3B82F6", 0.5)

# Default face texture: two vertical turquoise eyes on near-black
W, H = 256, 160
img = bpy.data.images.get("T_Robot_Screen") or bpy.data.images.new("T_Robot_Screen", W, H, alpha=False)
if tuple(img.size) != (W, H):
    img.scale(W, H)
bg, eye = (0.010, 0.016, 0.024, 1.0), hexrgb("#39D6C3")

def in_rr(x, y, cx, cy, hw, hh, r):
    dx = max(abs(x - cx) - (hw - r), 0); dy = max(abs(y - cy) - (hh - r), 0)
    return dx * dx + dy * dy <= r * r

px = [0.0] * (W * H * 4)
for y in range(H):
    for x in range(W):
        c = bg
        for ex in P["eye_x"]:
            if in_rr(x + 0.5, y + 0.5, W * ex, H * 0.5, P["eye_hw"], P["eye_hh"], P["eye_r"]):
                c = eye
        i = (y * W + x) * 4
        px[i:i + 4] = c
img.pixels.foreach_set(px)
img.update()
img.pack()

M_SCREEN = bpy.data.materials.get("Screen") or bpy.data.materials.new("Screen")
M_SCREEN.use_nodes = True
nt = M_SCREEN.node_tree
b = nt.nodes.get("Principled BSDF")
tex = nt.nodes.get("ScreenTex") or nt.nodes.new("ShaderNodeTexImage")
tex.name = "ScreenTex"; tex.image = img; tex.location = (-400, 0); tex.interpolation = 'Linear'
nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
b.inputs["Emission Strength"].default_value = P["screen_emit"]
b.inputs["Roughness"].default_value = 0.35
M_SCREEN.diffuse_color = (0.02, 0.03, 0.04, 1)

MATS = {"body": M_BODY, "dark": M_DARK, "team": M_TEAM, "screen": M_SCREEN}

# ---------- Geometry helpers ----------
class Part:
    def __init__(self, name, keys):
        self.name, self.keys, self.bm = name, keys, bmesh.new()

    def add(self, tmp, mat):
        mi = self.keys.index(mat); vmap = {v: self.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            nf = self.bm.faces.new([vmap[v] for v in f.verts]); nf.material_index = mi; nf.smooth = False
        tmp.free()

def tbox(sx, sy, sz, loc, bevel=0.0, taper_top=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        x, y, z = v.co
        if taper_top and z > 0:
            x *= taper_top[0]; y *= taper_top[1]
        v.co = Vector((x * sx, y * sy, z * sz))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=bm.verts[:] + bm.edges[:], offset=bevel, segments=1,
                        affect='EDGES', profile=0.5, clamp_overlap=True)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(loc))
    return bm

def tcyl(r1, r2, depth, loc, seg=8, axis='Z', rot_z=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2,
                          depth=depth, matrix=Matrix.Rotation(rot_z, 4, 'Z'))
    if axis == 'X':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(loc))
    return bm

def tfin(base, length, width, thick, tilt_y_deg):
    """Crystal leaf (flattened bipyramid), base at `base`, tip along +Z tilted around Y."""
    bm = bmesh.new()
    bo, tp = bm.verts.new((0, 0, 0)), bm.verts.new((0, 0, length))
    mz = length * 0.40
    l, r = bm.verts.new((-width / 2, 0, mz)), bm.verts.new((width / 2, 0, mz))
    f, k = bm.verts.new((0, -thick / 2, mz)), bm.verts.new((0, thick / 2, mz))
    for a, c in ((l, f), (f, r), (r, k), (k, l)):
        bm.faces.new((bo, c, a)); bm.faces.new((tp, a, c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(tilt_y_deg), 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(base))
    return bm

WORLD = {"Robot": Vector((0, 0, 0))}

def finish(part, pivot, parent):
    bmesh.ops.translate(part.bm, verts=part.bm.verts, vec=-Vector(pivot))
    bmesh.ops.remove_doubles(part.bm, verts=part.bm.verts, dist=1e-5)
    old = bpy.data.objects.get(part.name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    if part.name in bpy.data.meshes:
        bpy.data.meshes.remove(bpy.data.meshes[part.name])
    me = bpy.data.meshes.new(part.name)
    part.bm.to_mesh(me); part.bm.free()
    for k in part.keys:
        me.materials.append(MATS[k])
    ob = bpy.data.objects.new(part.name, me)
    col_robot.objects.link(ob)
    ob.parent = parent
    ob.location = Vector(pivot) - WORLD[parent.name]
    WORLD[part.name] = Vector(pivot)
    return ob

# ---------- Root ----------
for n in ["Robot", "Leg_L", "Leg_R", "Body", "Head", "Screen", "Arm_L", "Arm_R"]:
    if n in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[n], do_unlink=True)
root = bpy.data.objects.new("Robot", None)
root.empty_display_type = 'PLAIN_AXES'; root.empty_display_size = 0.2
col_robot.objects.link(root)

# ---------- Legs (pivot at hip) ----------
for side, sx in (("L", 1), ("R", -1)):
    x = 0.095 * sx
    p = Part(f"Leg_{side}", ["body", "dark", "team"])
    p.add(tbox(0.13, 0.15, 0.13, (x, 0.0, 0.155), bevel=0.02), "body")
    p.add(tbox(0.10, 0.11, 0.05, (x, 0.0, 0.215)), "dark")
    p.add(tbox(0.15, 0.21, 0.085, (x, -0.025, 0.0425), bevel=0.025, taper_top=(0.85, 0.8)), "team")
    finish(p, (x, 0.0, 0.235), root)

# ---------- Body (pivot at hips) ----------
p = Part("Body", ["body", "dark", "team"])
p.add(tbox(0.31, 0.235, 0.24, (0, 0, 0.355), bevel=0.03, taper_top=(1.18, 1.12)), "body")   # torso
p.add(tbox(0.30, 0.225, 0.055, (0, 0, 0.235), bevel=0.012), "dark")                          # belt
p.add(tbox(0.11, 0.02, 0.075, (0, -0.135, 0.37), bevel=0.008), "dark")                       # chest badge
p.add(tbox(0.25, 0.11, 0.22, (0, 0.175, 0.37), bevel=0.025), "dark")                         # backpack
p.add(tbox(0.13, 0.012, 0.03, (0, 0.233, 0.42)), "team")                                     # backpack light
p.add(tcyl(0.085, 0.085, 0.08, (0, 0, 0.5)), "dark")                                         # neck
p.add(tcyl(0.215, 0.19, 0.07, (0, 0, 0.488), rot_z=math.pi / 8), "team")                     # scarf ring
bm = bmesh.new()                                                                              # bandana tip
a = [bm.verts.new(c) for c in ((-0.09, -0.205, 0.47), (0.09, -0.205, 0.47), (0.0, -0.175, 0.37))]
c2 = [bm.verts.new(c) for c in ((-0.08, -0.165, 0.47), (0.08, -0.165, 0.47), (0.0, -0.15, 0.38))]
bm.faces.new(a); bm.faces.new(c2[::-1])
for i in range(3):
    j = (i + 1) % 3
    bm.faces.new((a[j], a[i], c2[i], c2[j]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
p.add(bm, "team")
body = finish(p, (0.0, 0.0, 0.235), root)

# ---------- Head (pivot at neck) ----------
p = Part("Head", ["body", "dark", "team"])
p.add(tbox(0.52, 0.44, 0.38, (0, 0, 0.695), bevel=0.06), "body")                            # shell
p.add(tbox(P["screen_w"] + 0.05, 0.03, P["screen_h"] + 0.045, (0, -0.215, 0.685), bevel=0.02), "dark")  # bezel
for sx in (1, -1):
    p.add(tcyl(0.085, 0.085, 0.05, (0.27 * sx, 0.01, 0.68), axis='X'), "dark")             # ear pods
    p.add(tcyl(0.045, 0.045, 0.02, (0.30 * sx, 0.01, 0.68), axis='X'), "team")             # ear light
p.add(tfin((-0.03, 0.02, 0.855), P["fin_len"][0], P["fin_w"][0], P["fin_thick"], -14), "team")  # fin upright
p.add(tfin((0.035, 0.03, 0.855), P["fin_len"][1], P["fin_w"][1], P["fin_thick"], 55), "team")   # fin leaning +X
head = finish(p, (0.0, 0.0, 0.50), body)

# ---------- Screen (own node, UV 0-1 over the face) ----------
SW, SH, SY, SZ = P["screen_w"], P["screen_h"], -0.2315, 0.685
p = Part("Screen", ["screen"])
bm = bmesh.new()
bm.faces.new([bm.verts.new(c) for c in ((-SW / 2, SY, SZ - SH / 2), (SW / 2, SY, SZ - SH / 2),
                                        (SW / 2, SY, SZ + SH / 2), (-SW / 2, SY, SZ + SH / 2))])
p.add(bm, "screen")
scr = finish(p, (0, SY, SZ), head)
uv = scr.data.uv_layers.new(name="UVMap")
for loop in scr.data.loops:
    co = scr.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = ((co.x + SW / 2) / SW, (co.z + SH / 2) / SH)

# ---------- Arms (pivot at shoulder) ----------
for side, sx in (("L", 1), ("R", -1)):
    p = Part(f"Arm_{side}", ["body", "dark", "team"])
    p.add(tbox(0.13, 0.17, 0.085, (0.25 * sx, 0, 0.445), bevel=0.025), "team")   # shoulder pad
    p.add(tbox(0.085, 0.10, 0.13, (0.25 * sx, 0, 0.345), bevel=0.015), "body")   # arm
    p.add(tbox(0.10, 0.115, 0.08, (0.25 * sx, -0.005, 0.245), bevel=0.02), "dark")  # hand
    finish(p, (0.235 * sx, 0.0, 0.445), body)

ROBOT_TRIS = sum(sum(len(pl.vertices) - 2 for pl in o.data.polygons)
                 for o in col_robot.objects if o.type == 'MESH')
