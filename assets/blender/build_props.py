"""Genera los props de "Intruso en la Red" (PROYECTO.md 3.2) en la escena abierta de Blender.

Uso (dentro de Blender, con assets/blender/props.blend abierto):
    exec(open(r"<ruta>/build_props.py", encoding="utf-8").read(), {"EXPORT": True})

Convenciones (iguales que robot.glb):
- Metros. Blender Z arriba; el exportador glTF lo pasa a Y arriba. El frente de cada prop mira a -Y
  en Blender, que en glTF es +Z.
- Cada asset tiene un nodo raíz vacío con el nombre del asset (p. ej. `Rack`) con origen en la base,
  centrado en X/Y. Excepción: `Piso` tiene la cara superior en Z=0 (la losa va hacia abajo) para que
  los robots, con origen en los pies, queden apoyados en y=0.
- Rejilla de 2 m: piso 2x2, pared 2 m (largo en X) x 2.5 m de alto x 0.2 m de grosor; la puerta usa
  la misma huella que la pared.
- Materiales con nombre para el código: `StatusLight` (luces de estado, emisivo turquesa),
  `Screen` (pantalla de la terminal, UV 0-1), `Button` (botón de emergencia).
"""
import bpy, bmesh, math, os, random
from mathutils import Matrix, Vector

G = globals()
EXPORT = G.get("EXPORT", False)
# Carpeta de salida: client/public/models del proyecto (o la variable MODELS_DIR si existe).
try:
    _HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # ejecutado como texto dentro de Blender: se toma la carpeta del .blend
    _HERE = os.path.dirname(bpy.data.filepath) or os.getcwd()
OUT_DIR = os.environ.get("MODELS_DIR") or os.path.normpath(os.path.join(_HERE, "..", "..", "client", "public", "models"))
scene = bpy.context.scene

# ---------------------------------------------------------------- collections
def get_col(name, parent=None):
    parent = parent or scene.collection
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in [x.name for x in parent.children]:
        parent.children.link(c)
    return c

COL_PROPS = get_col("COL_Props")

# ---------------------------------------------------------------- materials
def hexrgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return (*[(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c], 1.0)

def make_mat(name, hexcol, rough=0.7, emit=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = hexrgb(hexcol)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = 0.0
    if emit > 0:
        b.inputs["Emission Color"].default_value = hexrgb(hexcol)
        b.inputs["Emission Strength"].default_value = emit
    else:
        b.inputs["Emission Strength"].default_value = 0.0
    m.diffuse_color = hexrgb(hexcol)
    return m

MATS = {
    "body": make_mat("Body", "#EDE6DA", 0.75),        # plástico crema (igual que el robot)
    "dark": make_mat("Dark", "#2F343B", 0.6),         # carbón (igual que el robot)
    "metal": make_mat("Metal", "#B4BBC4", 0.45),      # gris claro
    "port": make_mat("Port", "#15181C", 0.8),         # huecos / puertos
    "wood": make_mat("Wood", "#D9BC92", 0.7),         # madera clara
    "wall": make_mat("Wall", "#F3F0EB", 0.85),
    "floor": make_mat("Floor", "#DEDAD2", 0.8),
    "floor_edge": make_mat("FloorEdge", "#C3BEB4", 0.8),
    "glass": make_mat("Glass", "#A9C3CF", 0.2),
    "status": make_mat("StatusLight", "#39D6C3", 0.4, emit=2.0),
    "button": make_mat("Button", "#F36B6B", 0.4, emit=0.6),
    "hazard": make_mat("Hazard", "#FFB84D", 0.6),
    "cable_blue": make_mat("Cable_Blue", "#3B82F6", 0.6),
    "cable_yellow": make_mat("Cable_Yellow", "#F5C518", 0.6),
    "cable_green": make_mat("Cable_Green", "#46C26B", 0.6),
    "cable_purple": make_mat("Cable_Purple", "#9B5DE5", 0.6),
}

# Terminal screen: dark navy with log lines (default texture; the game can swap it)
W, H = 256, 160
img = bpy.data.images.get("T_Terminal_Screen") or bpy.data.images.new("T_Terminal_Screen", W, H, alpha=False)
if tuple(img.size) != (W, H):
    img.scale(W, H)
rnd = random.Random(7)
bg, hdr = (0.006, 0.016, 0.026, 1), hexrgb("#1E5F66")
tq, dim, amb = hexrgb("#39D6C3"), hexrgb("#1D6E66"), hexrgb("#FFB84D")
rows = {}
y = H - 30
while y > 10:
    rows[y] = (rnd.randint(60, 220), amb if rnd.random() < 0.12 else (tq if rnd.random() < 0.6 else dim))
    y -= 14
px = [0.0] * (W * H * 4)
for yy in range(H):
    for xx in range(W):
        c = bg
        if yy >= H - 16:
            c = hdr
        else:
            for ry, (ln, col) in rows.items():
                if ry <= yy < ry + 5 and 14 <= xx < 14 + ln and (xx - 14) % 34 < 30:
                    c = col
        i = (yy * W + xx) * 4
        px[i:i + 4] = c
img.pixels.foreach_set(px); img.update(); img.pack()

m = bpy.data.materials.get("Screen") or bpy.data.materials.new("Screen")
m.use_nodes = True
nt = m.node_tree; b = nt.nodes.get("Principled BSDF")
tex = nt.nodes.get("ScreenTex") or nt.nodes.new("ShaderNodeTexImage")
tex.name = "ScreenTex"; tex.image = img; tex.location = (-400, 0)
nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
b.inputs["Emission Strength"].default_value = 1.5
b.inputs["Roughness"].default_value = 0.35
m.diffuse_color = (0.02, 0.04, 0.06, 1)
MATS["screen"] = m

# ---------------------------------------------------------------- geometry helpers
class Part:
    def __init__(self, name):
        self.name, self.bm, self.keys = name, bmesh.new(), []

    def add(self, tmp, mat):
        if mat not in self.keys:
            self.keys.append(mat)
        mi = self.keys.index(mat)
        vmap = {v: self.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            nf = self.bm.faces.new([vmap[v] for v in f.verts]); nf.material_index = mi; nf.smooth = False
        tmp.free()
        return self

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

def tbox_tilt(sx, sy, sz, base, tilt_y=0.0, tilt_x=0.0):
    """box standing on `base`, rotated around its base point"""
    bm = tbox(sx, sy, sz, (0, 0, sz / 2))
    R = Matrix.Rotation(math.radians(tilt_x), 3, 'X') @ Matrix.Rotation(math.radians(tilt_y), 3, 'Y')
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=R)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(base))
    return bm

def tcyl(r1, r2, depth, loc, seg=8, axis='Z', rot_z=0.0, sxy=(1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r1, radius2=r2,
                          depth=depth, matrix=Matrix.Rotation(rot_z, 4, 'Z'))
    for v in bm.verts:
        v.co.x *= sxy[0]; v.co.y *= sxy[1]
    if axis == 'X':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    elif axis == 'Y':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(loc))
    return bm

def tplane_front(w, h, center):
    """quad facing -Y with verts ordered for UV 0-1 (u: left->right seen from front)"""
    cx, cy, cz = center
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(c) for c in ((cx - w / 2, cy, cz - h / 2), (cx + w / 2, cy, cz - h / 2),
                                            (cx + w / 2, cy, cz + h / 2), (cx - w / 2, cy, cz + h / 2))])
    return bm

def remove_tree(name):
    ob = bpy.data.objects.get(name)
    if not ob:
        return
    for c in list(ob.children_recursive) + [ob]:
        data = c.data
        bpy.data.objects.remove(c, do_unlink=True)
        if data is not None and data.users == 0 and isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)

class Asset:
    def __init__(self, name, file):
        remove_tree(name)
        self.name, self.file = name, file
        self.col = get_col("COL_" + name, COL_PROPS)
        self.root = bpy.data.objects.new(name, None)
        self.root.empty_display_type = 'PLAIN_AXES'; self.root.empty_display_size = 0.25
        self.col.objects.link(self.root)
        self.world = {name: Vector((0, 0, 0))}

    def mesh(self, part, pivot=(0, 0, 0), parent=None, uv_front=None):
        parent = parent or self.root
        bmesh.ops.translate(part.bm, verts=part.bm.verts, vec=-Vector(pivot))
        bmesh.ops.remove_doubles(part.bm, verts=part.bm.verts, dist=1e-5)
        if part.name in bpy.data.objects:
            remove_tree(part.name)
        if part.name in bpy.data.meshes:
            bpy.data.meshes.remove(bpy.data.meshes[part.name])
        me = bpy.data.meshes.new(part.name)
        part.bm.to_mesh(me); part.bm.free()
        for k in part.keys:
            me.materials.append(MATS[k])
        ob = bpy.data.objects.new(part.name, me)
        self.col.objects.link(ob)
        ob.parent = parent
        ob.location = Vector(pivot) - self.world[parent.name]
        self.world[part.name] = Vector(pivot)
        if uv_front:  # (w, h) planar UV over local X/Z, 0-1
            w, h = uv_front
            uv = me.uv_layers.new(name="UVMap")
            for loop in me.loops:
                co = me.vertices[loop.vertex_index].co
                uv.data[loop.index].uv = ((co.x + w / 2) / w, (co.z + h / 2) / h)
        return ob

    def export(self):
        os.makedirs(OUT_DIR, exist_ok=True)
        bpy.ops.object.select_all(action='DESELECT')
        for o in [self.root] + list(self.root.children_recursive):
            o.select_set(True)
        bpy.context.view_layer.objects.active = self.root
        path = os.path.join(OUT_DIR, self.file)
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                                  export_apply=False, export_animations=False, export_materials='EXPORT',
                                  export_image_format='AUTO', export_cameras=False, export_lights=False,
                                  export_extras=False, export_draco_mesh_compression_enable=False)
        bpy.ops.object.select_all(action='DESELECT')
        return path

    def tris(self):
        return sum(sum(len(p.vertices) - 2 for p in o.data.polygons)
                   for o in self.root.children_recursive if o.type == 'MESH')

ASSETS = []

# ================================================================= RACK (2.0 m)
a = Asset("Rack", "rack.glb")
p = Part("Rack_Body")
RW, RD, RH = 0.62, 0.95, 2.0
p.add(tbox(RW, RD, RH - 0.06, (0, 0, 0.06 + (RH - 0.06) / 2), bevel=0.015), "dark")     # cabinet
p.add(tbox(RW - 0.04, RD - 0.04, 0.06, (0, 0, 0.03)), "port")                          # plinth
for sx in (1, -1):
    p.add(tbox(0.012, RD - 0.08, RH - 0.2, (sx * (RW / 2 + 0.004), 0, 1.03)), "body")  # side panels
p.add(tbox(RW - 0.06, RD - 0.1, 0.012, (0, 0, RH + 0.004)), "body")                    # top panel
units = [(0.16 + i * 0.205, 0.17) for i in range(8)]
for z, h in units:
    p.add(tbox(RW - 0.1, 0.03, h - 0.02, (0, -RD / 2 - 0.012, z + h / 2), bevel=0.006), "metal")  # server face
    p.add(tbox(0.26, 0.01, 0.05, (-0.08, -RD / 2 - 0.03, z + h / 2)), "port")                       # vent
a.mesh(p)
p = Part("Rack_Lights")
for z, h in units:
    for dx in (0.15, 0.2):
        p.add(tbox(0.03, 0.012, 0.022, (dx, -RD / 2 - 0.032, z + h / 2 + 0.03)), "status")
p.add(tbox(RW - 0.12, 0.012, 0.025, (0, -RD / 2 - 0.006, RH - 0.06)), "status")       # top status bar
a.mesh(p)
ASSETS.append(a)

# ================================================================= SWITCH (SW-CORE)
a = Asset("Switch", "switch.glb")
p = Part("Switch_Body")
p.add(tbox(0.9, 0.55, 0.85, (0, 0, 0.425), bevel=0.02), "body")                       # cabinet
p.add(tbox(0.86, 0.51, 0.04, (0, 0, 0.87)), "dark")                                    # top plate
p.add(tbox(0.78, 0.4, 0.13, (0, -0.02, 0.955), bevel=0.012), "dark")                   # switch unit
p.add(tbox(0.6, 0.02, 0.06, (0, -0.276, 0.55)), "port")                                # cable slot
for sx in (1, -1):
    p.add(tbox(0.36, 0.015, 0.4, (sx * 0.2, -0.28, 0.27), bevel=0.01), "metal")       # cabinet doors
PORTS = [(-0.33 + i * 0.06, z) for z in (0.935, 0.975) for i in range(12)]
for x, z in PORTS:
    p.add(tbox(0.04, 0.012, 0.028, (x, -0.222, z)), "port")
CABLES = [("cable_blue", 0), ("cable_yellow", 3), ("cable_green", 7), ("cable_purple", 10)]
for mat, i in CABLES:
    x, z = PORTS[i]
    p.add(tbox(0.022, 0.06, 0.022, (x, -0.255, z)), mat)                               # plug out
    p.add(tbox(0.022, 0.022, z - 0.55, (x * 0.85, -0.285, 0.55 + (z - 0.55) / 2)), mat)  # drop to slot
a.mesh(p)
p = Part("Switch_Lights")
for i in range(12):
    p.add(tbox(0.018, 0.01, 0.012, (-0.33 + i * 0.06, -0.222, 1.0)), "status")
p.add(tbox(0.05, 0.01, 0.05, (0.36, -0.222, 0.955)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= ROUTER
a = Asset("Router", "router.glb")
p = Part("Router_Body")
p.add(tbox(0.5, 0.4, 0.85, (0, 0, 0.425), bevel=0.02), "body")                         # pedestal
p.add(tbox(0.46, 0.36, 0.03, (0, 0, 0.865)), "dark")
p.add(tbox(0.42, 0.26, 0.08, (0, 0, 0.92), bevel=0.02, taper_top=(0.96, 0.92)), "body") # router shell
p.add(tbox(0.4, 0.01, 0.03, (0, -0.131, 0.915)), "dark")                               # front strip
for x, ty in ((-0.16, -18), (0, 0), (0.16, 18)):
    p.add(tbox_tilt(0.025, 0.025, 0.26, (x, 0.1, 0.95), tilt_y=ty, tilt_x=-8), "dark")  # antennas
p.add(tbox(0.3, 0.015, 0.25, (0, -0.205, 0.45), bevel=0.01), "metal")                  # pedestal panel
a.mesh(p)
p = Part("Router_Lights")
for i in range(5):
    p.add(tbox(0.022, 0.01, 0.014, (-0.12 + i * 0.06, -0.137, 0.915)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= TERMINAL (desk + monitor)
a = Asset("Terminal", "terminal.glb")
p = Part("Desk")
DW, DD, DH = 1.4, 0.7, 0.75
p.add(tbox(DW, DD, 0.05, (0, 0, DH - 0.025), bevel=0.01), "wood")                     # desk top
for sx in (1, -1):
    p.add(tbox(0.05, DD - 0.08, DH - 0.05, (sx * (DW / 2 - 0.06), 0, (DH - 0.05) / 2)), "metal")  # slab legs
p.add(tbox(DW - 0.17, 0.03, 0.3, (0, DD / 2 - 0.08, DH - 0.2)), "body")                # modesty panel
p.add(tbox(0.46, 0.16, 0.02, (0, -0.16, DH + 0.01), bevel=0.005), "dark")              # keyboard
p.add(tbox(0.07, 0.11, 0.02, (0.33, -0.16, DH + 0.01), bevel=0.005), "dark")           # mouse
a.mesh(p)
p = Part("Monitor")
MZ, MY = DH + 0.36, 0.14
p.add(tbox(0.24, 0.17, 0.015, (0, MY + 0.02, DH + 0.0075)), "dark")                    # stand base
p.add(tbox(0.05, 0.035, 0.2, (0, MY + 0.05, DH + 0.11)), "dark")                       # neck
p.add(tbox(0.64, 0.045, 0.42, (0, MY, MZ), bevel=0.012), "dark")                       # housing
p.add(tbox(0.2, 0.012, 0.012, (0, MY - 0.026, MZ - 0.193)), "status")                  # power led strip
mon = a.mesh(p)
SW_, SH_ = 0.58, 0.3625
p = Part("Screen").add(tplane_front(SW_, SH_, (0, MY - 0.0235, MZ + 0.01)), "screen")
a.mesh(p, pivot=(0, MY - 0.0235, MZ + 0.01), parent=mon, uv_front=(SW_, SH_))
ASSETS.append(a)

# ================================================================= MESA DE JUNTAS
a = Asset("MesaJuntas", "mesa_juntas.glb")
p = Part("Mesa")
p.add(tcyl(1.0, 1.0, 0.06, (0, 0, 0.72), seg=20, sxy=(1.5, 0.7)), "wood")              # elliptical top 3.0 x 1.4
p.add(tcyl(0.92, 0.92, 0.012, (0, 0, 0.755), seg=20, sxy=(1.5, 0.7)), "wood")
p.add(tcyl(1.0, 1.0, 0.012, (0, 0, 0.684), seg=20, sxy=(1.5, 0.7)), "dark")            # underside rim
for x in (-0.85, 0.85):
    p.add(tcyl(0.11, 0.11, 0.66, (x, 0, 0.36), seg=8), "dark")                          # columns
    p.add(tcyl(0.34, 0.3, 0.04, (x, 0, 0.02), seg=8, sxy=(1, 0.8)), "dark")             # feet
p.add(tcyl(0.24, 0.24, 0.004, (0, 0, 0.763), seg=12), "dark")                           # button spot
a.mesh(p)
ASSETS.append(a)

# ================================================================= BOTON DE EMERGENCIA (sits on table top)
a = Asset("BotonEmergencia", "boton_emergencia.glb")
p = Part("Boton_Base")
p.add(tcyl(0.17, 0.16, 0.05, (0, 0, 0.025), seg=12), "dark")
p.add(tcyl(0.15, 0.145, 0.025, (0, 0, 0.0625), seg=12), "hazard")
p.add(tcyl(0.115, 0.11, 0.035, (0, 0, 0.0925), seg=12), "body")
a.mesh(p)
p = Part("Button")                                                                         # press: move down
p.add(tcyl(0.085, 0.085, 0.035, (0, 0, 0.1275), seg=12), "button")
p.add(tcyl(0.085, 0.045, 0.03, (0, 0, 0.16), seg=12), "button")
a.mesh(p, pivot=(0, 0, 0.11))
ASSETS.append(a)

# ================================================================= PISO (2 x 2, top at z=0)
a = Asset("Piso", "piso.glb")
bm = tbox(2.0, 2.0, 0.1, (0, 0, -0.05), bevel=0.012)
p = Part("Piso_Slab")
p.add(bm, "floor")
a_ob = a.mesh(p)
# bevel faces / sides -> FloorEdge (seam line on the grid)
a_ob.data.materials.append(MATS["floor_edge"])
for poly in a_ob.data.polygons:
    if poly.normal.z < 0.99:
        poly.material_index = 1
ASSETS.append(a)

# ================================================================= PARED (2 x 0.2 x 2.5)
a = Asset("Pared", "pared.glb")
p = Part("Pared_Wall")
p.add(tbox(2.0, 0.2, 2.5 - 0.04, (0, 0, (2.5 - 0.04) / 2)), "wall")
p.add(tbox(2.0, 0.22, 0.1, (0, 0, 0.05)), "dark")                                      # baseboard
p.add(tbox(2.0, 0.22, 0.04, (0, 0, 2.48)), "metal")                                    # top cap
a.mesh(p)
ASSETS.append(a)

# ================================================================= PUERTA (fits a 2 m wall slot)
a = Asset("Puerta", "puerta.glb")
OW, OH = 1.0, 2.1  # hueco de 1 m: cada hoja (0.49 m) cabe en su pilar (0.5 m) al abrirse
p = Part("Puerta_Frame")
# El muro empieza INSET metros detrás del marco negro: si la cara del muro y la del marco
# quedan en el mismo plano, la GPU las alterna en franjas al moverse (z-fighting).
INSET = 0.02
for sx in (1, -1):
    x0 = OW / 2 + INSET                                                                 # borde interior del pilar (dentro del marco)
    cx = sx * (1.0 + x0) / 2
    pw = 1.0 - x0
    p.add(tbox(pw, 0.2, 2.46, (cx, 0, 1.23)), "wall")                                  # pillars
    p.add(tbox(pw, 0.22, 0.1, (cx, 0, 0.05)), "dark")                                  # baseboards
    p.add(tbox(0.06, 0.24, OH, (sx * (OW / 2 + 0.03), 0, OH / 2)), "dark")             # jambs
hb = OH + INSET                                                                         # el muro de arriba empieza dentro del dintel
p.add(tbox(OW + 2 * INSET, 0.2, 2.46 - hb, (0, 0, hb + (2.46 - hb) / 2)), "wall")      # header
p.add(tbox(OW + 0.12, 0.24, 0.06, (0, 0, OH + 0.03)), "dark")                          # lintel
p.add(tbox(2.0, 0.22, 0.04, (0, 0, 2.48)), "metal")                                    # top cap
p.add(tbox(OW, 0.04, 0.012, (0, 0, 0.006)), "dark")                                    # floor track
a.mesh(p)
p = Part("Puerta_Light")
for sy in (1, -1):
    p.add(tbox(0.36, 0.02, 0.06, (0, sy * 0.125, OH + 0.16)), "status")
a.mesh(p)
for side, sx in (("L", -1), ("R", 1)):
    p = Part(f"Door_{side}")                                                             # slide along X to open
    cx = sx * OW / 4
    p.add(tbox(OW / 2 - 0.01, 0.06, OH - 0.02, (cx, 0, (OH - 0.02) / 2 + 0.01)), "body")
    p.add(tbox(0.12, 0.07, 0.9, (cx - sx * 0.12, 0, 1.25)), "glass")                    # window strip
    p.add(tbox(0.03, 0.075, 0.3, (cx - sx * (OW / 4 - 0.05), 0, 1.0)), "dark")          # handle edge
    a.mesh(p, pivot=(cx, 0, 0))
ASSETS.append(a)

# ---------------------------------------------------------------- layout for review (does not affect export: root at origin)
SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        x.export()
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
