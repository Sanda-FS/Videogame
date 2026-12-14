"""Genera los muebles de la recepción (lobby) de "Intruso en la Red": sala de espera y fachada de cristal.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_lobby.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza los helpers y materiales de build_props.py (igual que build_site.py): misma paleta y nombres.

Convenciones (iguales que build_props.py):
- Metros. Blender Z arriba; glTF Y arriba. El frente de cada asset mira a -Y en Blender (+Z en glTF).
- Un nodo raíz vacío con el nombre del asset, con origen en la base y centrado en X/Y.
  Excepción `Letrero`: origen en la base de su ESPALDA (la cara que va contra la pared), frente a +Z.
- Muebles a escala de robot (miden 0.9 m): asiento a 0.28 m, respaldo a 0.6 m, mesa a 0.3 m.
- `ParedCristal` mide lo mismo que pared.glb (2 m en X, 0.2 de grueso, 2.5 de alto). El vidrio va en su
  propio nodo (`ParedCristal_Glass`, material `WindowGlass` con alfa 0.22) para que el juego lo dibuje
  aparte (transparente, sin escribir profundidad).

Modelos: pared_cristal, puerta_cristal (entrada principal, hojas abatibles), sillon, butaca, mesa_centro, tapete, planta, letrero.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_EXPORT = G.get("EXPORT", False)
try:
    _LOBBY_FILE = os.path.abspath(__file__)
except NameError:
    _LOBBY_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_lobby.py")
_PROPS_FILE = os.path.join(os.path.dirname(_LOBBY_FILE), "build_props.py")

# --- helpers y materiales de build_props.py (sin exportar sus props) ---
G["EXPORT"] = False
G["__file__"] = _PROPS_FILE
exec(compile(open(_PROPS_FILE, encoding="utf-8").read(), _PROPS_FILE, "exec"), G)
G["__file__"] = _LOBBY_FILE
EXPORT = _EXPORT

for _x in ASSETS:                       # quita de la escena los props de build_props.py
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Lobby")
ASSETS = []

# --- materiales nuevos (los demás vienen de build_props.py) ---
MATS["fabric"] = make_mat("Fabric", "#5B6573", 0.95)          # tela gris carbón (sillón)
MATS["fabric_light"] = make_mat("FabricLight", "#9AA3AE", 0.95)  # tela gris perla (butacas)
MATS["accent"] = make_mat("Accent", "#39D6C3", 0.8)          # cojines turquesa (sin brillo)
MATS["rug"] = make_mat("Rug", "#D4D7DB", 1.0)
MATS["rug_border"] = make_mat("RugBorder", "#2E8F86", 1.0)
MATS["leaf"] = make_mat("Leaf", "#4E9F62", 0.8)
MATS["leaf_dark"] = make_mat("LeafDark", "#357A4A", 0.8)
MATS["soil"] = make_mat("Soil", "#4A3A2C", 1.0)
MATS["walnut"] = make_mat("Walnut", "#8A6A4A", 0.6)          # madera oscura (detalles)

g = bpy.data.materials.get("WindowGlass") or bpy.data.materials.new("WindowGlass")
g.use_nodes = True
_b = g.node_tree.nodes.get("Principled BSDF")
_b.inputs["Base Color"].default_value = hexrgb("#A7DCE4")
_b.inputs["Roughness"].default_value = 0.05
_b.inputs["Alpha"].default_value = 0.22
if hasattr(g, "surface_render_method"):
    g.surface_render_method = 'BLENDED'
else:
    g.blend_method = 'BLEND'
g.diffuse_color = (*hexrgb("#A7DCE4")[:3], 0.22)
MATS["window_glass"] = g


def soft(sx, sy, sz, loc, r=0.03):
    """caja con bordes redondeados (cojines, tapizado)"""
    return tbox(sx, sy, sz, loc, bevel=r)


def leaf(length, width, base, yaw, tilt):
    """hoja alargada y plana (4 lados, punta arriba) que nace en `base`, inclinada `tilt` grados"""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=4, radius1=width / 2, radius2=0.004,
                          depth=length, matrix=Matrix.Translation((0, 0, length / 2)))
    for v in bm.verts:
        v.co.y *= 0.25                                                    # plana
    R = Matrix.Rotation(math.radians(yaw), 3, 'Z') @ Matrix.Rotation(math.radians(tilt), 3, 'X')
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=R)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(base))
    return bm


def text_mesh(body, size, center, depth=0.012, align='CENTER'):
    """texto (fuente por defecto) como malla, de pie en el plano XZ mirando a -Y"""
    cu = bpy.data.curves.new("tmp_text", type='FONT')
    cu.body = body
    cu.size = size
    cu.extrude = depth / 2
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.resolution_u = 2
    ob = bpy.data.objects.new("tmp_text", cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    ob.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(center))
    bmesh.ops.dissolve_limit(bm, angle_limit=0.02, verts=bm.verts, edges=bm.edges)
    return bm


# ================================================================= PARED DE CRISTAL (tramo de 2 m, igual que pared.glb)
a = Asset("ParedCristal", "pared_cristal.glb")
L, T, H = 2.0, 0.2, 2.5
p = Part("ParedCristal_Frame")
p.add(tbox(L, 0.22, 0.1, (0, 0, 0.05)), "dark")                                  # zoclo (igual que pared.glb)
p.add(tbox(L, 0.16, 0.06, (0, 0, 0.13)), "metal")                                # riel inferior
p.add(tbox(L, 0.22, 0.12, (0, 0, H - 0.06)), "metal")                            # cabezal (tapa)
p.add(tbox(L, 0.12, 0.05, (0, 0, 2.08)), "dark")                                 # travesaño (claraboya)
for x, w in ((-L / 2 + 0.0175, 0.035), (0, 0.06), (L / 2 - 0.0175, 0.035)):     # parteluces (medios en los extremos)
    p.add(tbox(w, 0.12, H - 0.28, (x, 0, 0.16 + (H - 0.28) / 2)), "dark")
a.mesh(p)
p = Part("ParedCristal_Glass")
p.add(tbox(L - 0.02, 0.02, 2.24, (0, 0, 0.16 + 1.12)), "window_glass")          # una hoja continua (atrás de los parteluces)
a.mesh(p)
ASSETS.append(a)

# ================================================================= PUERTA DE CRISTAL abatible (tramo de 2 m, entrada principal)
# Mismo perfil que ParedCristal. Hueco de 1 m al centro (DOOR_OPENING del juego) con dos hojas de vidrio
# que abren HACIA DENTRO (+Y en Blender = -Z en glTF). `Door_L` y `Door_R` tienen el origen en su bisagra
# (x = -0.48 / +0.48, un poco hacia dentro); para abrir: Door_L.rotation.y = +π/2, Door_R.rotation.y = -π/2.
# A los lados, dos paños fijos de vidrio. El vidrio de cada hoja es un hijo aparte (material WindowGlass).
a = Asset("PuertaCristal", "puerta_cristal.glb")
OW, OH, HY = 1.0, 2.055, 0.05          # hueco, alto de las hojas (hasta el travesaño), bisagra hacia dentro
p = Part("PuertaCristal_Frame")
for sx in (-1, 1):
    cx = sx * (OW / 2 + 0.06 + (1 - OW / 2 - 0.06) / 2)
    ln = 1 - OW / 2 - 0.06
    p.add(tbox(ln, 0.22, 0.1, (cx, 0, 0.05)), "dark")                                  # zoclo de los paños fijos
    p.add(tbox(ln, 0.16, 0.06, (cx, 0, 0.13)), "metal")                                # riel inferior
    p.add(tbox(0.06, 0.14, H - 0.06, (sx * (OW / 2 + 0.03), 0, (H - 0.06) / 2)), "dark")  # jambas
    p.add(tbox(0.035, 0.12, H - 0.28, (sx * (1 - 0.0175), 0, 0.16 + (H - 0.28) / 2)), "dark")  # medio parteluz del extremo
p.add(tbox(2.0, 0.22, 0.12, (0, 0, H - 0.06)), "metal")                                 # cabezal
p.add(tbox(2.0, 0.14, 0.05, (0, 0, OH + 0.025)), "dark")                                # travesaño (dintel de las hojas)
p.add(tbox(OW, 0.2, 0.01, (0, 0, 0.005)), "metal")                                      # umbral
frame = a.mesh(p)
p = Part("PuertaCristal_Glass")
for sx in (-1, 1):
    p.add(tbox(1 - OW / 2 - 0.08, 0.02, OH - 0.16, (sx * (OW / 2 + 0.06 + (1 - OW / 2 - 0.06) / 2), 0, 0.16 + (OH - 0.16) / 2)), "window_glass")
p.add(tbox(1.98, 0.02, H - 0.12 - OH - 0.05, (0, 0, OH + 0.05 + (H - 0.12 - OH - 0.05) / 2)), "window_glass")  # claraboya
a.mesh(p)
p = Part("Puerta_Light")                                                                 # barra de estado sobre el hueco
for sy in (1, -1):
    p.add(tbox(0.36, 0.02, 0.03, (0, sy * 0.075, OH + 0.025)), "status")
a.mesh(p)
LW = OW / 2 - 0.02                                                                       # ancho de cada hoja
for side, sx in (("L", -1), ("R", 1)):
    hx = sx * (OW / 2 - 0.02)                                                            # bisagra
    d = -sx                                                                              # la hoja va de la bisagra hacia el centro
    p = Part(f"Door_{side}")
    p.add(tbox(0.04, 0.04, OH - 0.03, (hx + d * 0.02, HY, (OH - 0.03) / 2 + 0.01)), "dark")          # larguero de la bisagra
    p.add(tbox(0.04, 0.04, OH - 0.03, (hx + d * (LW - 0.02), HY, (OH - 0.03) / 2 + 0.01)), "dark")   # larguero del centro
    p.add(tbox(LW, 0.04, 0.05, (hx + d * LW / 2, HY, OH - 0.045)), "dark")                          # riel superior
    p.add(tbox(LW, 0.042, 0.12, (hx + d * LW / 2, HY, 0.07)), "metal")                              # zoclo de la hoja
    p.add(tbox(0.025, 0.16, 0.7, (hx + d * (LW - 0.09), HY, 1.0)), "metal")                         # jaladera (por los dos lados)
    hoja = a.mesh(p, pivot=(hx, HY, 0))
    p = Part(f"Door_{side}_Glass")
    p.add(tbox(LW - 0.08, 0.012, OH - 0.2, (hx + d * LW / 2, HY, 0.13 + (OH - 0.2) / 2)), "window_glass")
    a.mesh(p, pivot=(hx, HY, 0), parent=hoja)
ASSETS.append(a)

# ================================================================= SILLÓN de 3 plazas 1.8 x 0.75
a = Asset("Sillon", "sillon.glb")
W, D = 1.8, 0.75
FY = -D / 2
p = Part("Sillon_Body")
for x in (-W / 2 + 0.1, W / 2 - 0.1):
    for y in (FY + 0.1, -FY - 0.1):
        p.add(tbox(0.05, 0.05, 0.07, (x, y, 0.035)), "walnut")                   # patas
p.add(soft(W, D, 0.14, (0, 0, 0.07 + 0.07), 0.02), "fabric")                     # base tapizada
p.add(soft(W, 0.18, 0.44, (0, -FY - 0.09, 0.14 + 0.22), 0.035), "fabric")       # respaldo
for s in (-1, 1):
    p.add(soft(0.16, D, 0.28, (s * (W / 2 - 0.08), 0, 0.14 + 0.14), 0.035), "fabric")  # brazos
SW = (W - 0.32) / 3
for i in (-1, 0, 1):
    p.add(soft(SW - 0.02, D - 0.22, 0.08, (i * SW, FY + (D - 0.22) / 2 + 0.02, 0.25), 0.03), "fabric")  # asientos
    p.add(tbox_tilt(SW - 0.04, 0.1, 0.26, (i * SW, -FY - 0.24, 0.27), tilt_x=-10), "fabric")         # cojines del respaldo
for s in (-1, 1):
    p.add(tbox_tilt(0.24, 0.08, 0.22, (s * (W / 2 - 0.32), -FY - 0.32, 0.29), tilt_x=-14, tilt_y=s * 8), "accent")  # cojines turquesa
a.mesh(p)
ASSETS.append(a)

# ================================================================= BUTACA 0.9 x 0.75
a = Asset("Butaca", "butaca.glb")
W, D = 0.9, 0.75
FY = -D / 2
p = Part("Butaca_Body")
for x in (-W / 2 + 0.08, W / 2 - 0.08):
    for y in (FY + 0.08, -FY - 0.08):
        p.add(tbox(0.045, 0.045, 0.07, (x, y, 0.035)), "walnut")
p.add(soft(W, D, 0.14, (0, 0, 0.14), 0.02), "fabric_light")
p.add(soft(W, 0.17, 0.42, (0, -FY - 0.085, 0.14 + 0.21), 0.035), "fabric_light")
for s in (-1, 1):
    p.add(soft(0.14, D, 0.26, (s * (W / 2 - 0.07), 0, 0.14 + 0.13), 0.035), "fabric_light")
p.add(soft(W - 0.3, D - 0.21, 0.08, (0, FY + (D - 0.21) / 2 + 0.02, 0.25), 0.03), "fabric_light")
p.add(tbox_tilt(0.3, 0.08, 0.22, (0, -FY - 0.25, 0.29), tilt_x=-14), "accent")
a.mesh(p)
ASSETS.append(a)

# ================================================================= MESA DE CENTRO 1.1 x 0.6 x 0.3
a = Asset("MesaCentro", "mesa_centro.glb")
W, D, H = 1.1, 0.6, 0.3
p = Part("MesaCentro_Body")
p.add(tbox(W, D, 0.045, (0, 0, H - 0.0225), bevel=0.012), "wood")               # cubierta de madera clara
p.add(tbox(W - 0.06, D - 0.06, 0.01, (0, 0, H + 0.004)), "walnut")              # chapa al centro (dos tonos)
for x in (-W / 2 + 0.06, W / 2 - 0.06):                                           # base de trineo de metal oscuro
    p.add(tbox(0.035, D - 0.1, 0.03, (x, 0, 0.015)), "dark")
    p.add(tbox(0.035, 0.035, H - 0.06, (x, 0, 0.03 + (H - 0.06) / 2)), "dark")
    p.add(tbox(0.035, D - 0.1, 0.025, (x, 0, H - 0.055)), "dark")
p.add(tbox(W - 0.16, D - 0.16, 0.02, (0, 0, 0.1)), "glass")                      # repisa de vidrio
# encima: dos libros y un cuenco turquesa
p.add(tbox(0.26, 0.19, 0.03, (-0.26, 0.02, H + 0.024), bevel=0.003), "body")
p.add(tbox(0.22, 0.16, 0.025, (-0.25, 0.03, H + 0.052), bevel=0.003), "dark")
p.add(tcyl(0.09, 0.06, 0.06, (0.24, -0.04, H + 0.04), seg=8), "accent")
p.add(tbox(0.14, 0.12, 0.015, (-0.1, -0.2, 0.12)), "body")                       # revista en la repisa
a.mesh(p)
ASSETS.append(a)

# ================================================================= TAPETE 3.0 x 2.2 (casi plano)
a = Asset("Tapete", "tapete.glb")
W, D = 3.0, 2.2
p = Part("Tapete_Body")
p.add(tbox(W, D, 0.01, (0, 0, 0.006)), "rug_border")
p.add(tbox(W - 0.24, D - 0.24, 0.004, (0, 0, 0.0125)), "rug")
p.add(tbox(W - 0.5, D - 0.5, 0.002, (0, 0, 0.0155)), "rug_border")               # filete interior
p.add(tbox(W - 0.56, D - 0.56, 0.002, (0, 0, 0.0165)), "rug")
a.mesh(p)
ASSETS.append(a)

# ================================================================= PLANTA en maceta (Ø 0.42, ~1.15 m)
a = Asset("Planta", "planta.glb")
p = Part("Planta_Body")
p.add(tcyl(0.17, 0.21, 0.42, (0, 0, 0.21), seg=8, rot_z=math.pi / 8), "dark")    # maceta
p.add(tcyl(0.215, 0.215, 0.03, (0, 0, 0.42), seg=8, rot_z=math.pi / 8), "metal") # borde
p.add(tcyl(0.19, 0.19, 0.01, (0, 0, 0.41), seg=8, rot_z=math.pi / 8), "soil")
leaves = [  # (largo, ancho, yaw, inclinación, verde)
    (0.85, 0.17, 0, 8, "leaf"), (0.78, 0.16, 72, 14, "leaf_dark"), (0.82, 0.17, 144, 10, "leaf"),
    (0.76, 0.16, 216, 16, "leaf_dark"), (0.8, 0.17, 288, 12, "leaf"),
    (0.6, 0.15, 36, 28, "leaf"), (0.58, 0.15, 108, 30, "leaf_dark"), (0.62, 0.15, 180, 26, "leaf"),
    (0.58, 0.15, 252, 32, "leaf_dark"), (0.6, 0.15, 324, 28, "leaf"),
]
for ln, wd, yaw, tilt, col in leaves:
    r = 0.05
    base = (r * math.sin(math.radians(yaw)), -r * math.cos(math.radians(yaw)), 0.41)
    p.add(leaf(ln, wd, base, yaw, tilt), col)
a.mesh(p)
ASSETS.append(a)

# ================================================================= LETRERO con el logo 2.4 x 0.9 (va en la pared)
a = Asset("Letrero", "letrero_logo.glb")
W, H, T = 2.4, 0.9, 0.05
p = Part("Letrero_Body")
p.add(tbox(W, T, H, (0, -T / 2, H / 2)), "walnut")                               # tablero
for i in range(11):                                                               # listones verticales
    x = -W / 2 + 0.11 + i * (W - 0.22) / 10
    p.add(tbox(0.06, 0.02, H - 0.08, (x, -T - 0.01, H / 2)), "wood")
p.add(tbox(1.82, 0.03, 0.6, (0.23, -T - 0.035, H / 2)), "dark")               # placa oscura del texto
p.add(text_mesh("INTRUSO EN LA RED", 0.15, (0.23, -T - 0.056, H / 2 + 0.07), depth=0.012), "body")
p.add(text_mesh("CENTRO DE DATOS", 0.08, (0.23, -T - 0.056, H / 2 - 0.13), depth=0.008), "metal")
a.mesh(p)
p = Part("Letrero_Lights")                                                       # icono: tres nodos en red
nodes = [(-0.92, 0.62), (-1.08, 0.3), (-0.76, 0.3)]
for (x1, z1), (x2, z2) in ((nodes[0], nodes[1]), (nodes[0], nodes[2]), (nodes[1], nodes[2])):
    ln = math.hypot(x2 - x1, z2 - z1)
    ang = math.atan2(z2 - z1, x2 - x1)
    bm = tbox(ln, 0.01, 0.022, (0, 0, 0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-ang, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(((x1 + x2) / 2, -T - 0.055, (z1 + z2) / 2)))
    p.add(bm, "status")
for x, z in nodes:
    p.add(tcyl(0.055, 0.055, 0.02, (x, -T - 0.06, z), seg=8, axis='Y'), "status")
p.add(tbox(W - 0.1, 0.01, 0.015, (0, -T - 0.03, 0.03)), "status")                # luz rasante abajo
a.mesh(p)
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: todo junto, como en el juego
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 3) * 2.6, 0, 0))

# ---------------------------------------------------------------- export
SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("LOBBY_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
