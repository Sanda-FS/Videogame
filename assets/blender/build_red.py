"""Genera los modelos del cuarto MDF / Red de "Intruso en la Red": rack de red con patch panels, diagrama de la red,
entrada de proveedores, mesa de trabajo, etiquetadora, estante de repuestos, carrete de fibra, losa levantada del
piso técnico y mapa de puertos.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_red.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_office.py (que trae los de build_lobby.py y build_props.py): los ejecuta sin
exportar y borra sus modelos.

Convenciones (iguales que build_props.py): metros, Blender Z arriba, frente a -Y en Blender (+Z en glTF), nodo raíz
con el nombre del asset y origen en la base. Lo que va en la pared tiene el origen en la base de su ESPALDA.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_RED_EXPORT = G.get("EXPORT", False)
try:
    _RED_FILE = os.path.abspath(__file__)
except NameError:
    _RED_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_red.py")
_RED_OFFICE = os.path.join(os.path.dirname(_RED_FILE), "build_office.py")

_red_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _RED_OFFICE
exec(compile(open(_RED_OFFICE, encoding="utf-8").read(), _RED_OFFICE, "exec"), G)
G["__file__"] = _RED_FILE
EXPORT = _RED_EXPORT
if _red_blend_out:
    os.environ["BLEND_OUT"] = _red_blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Red")
ASSETS = []

# --- materiales nuevos ---
MATS["panel_white"] = make_mat("PanelWhite", "#F2F4F7", 0.6)
MATS["poster"] = make_mat("Poster", "#FBFBF8", 0.8)
MATS["node_blue"] = make_mat("NodeBlue", "#3D6FD1", 0.6)
MATS["node_red"] = make_mat("NodeRed", "#D9534F", 0.6)
MATS["node_teal"] = make_mat("NodeTeal", "#2AA59A", 0.6)
MATS["node_gray"] = make_mat("NodeGray", "#6B7785", 0.6)
MATS["fiber"] = make_mat("Fiber", "#F2C230", 0.5)
MATS["cable_orange"] = make_mat("Cable_Orange", "#F28C28", 0.6)
MATS["pit"] = make_mat("FloorPit", "#2A2E33", 0.9)
MATS["tile"] = make_mat("TileTop", "#DCD8D0", 0.8)
MATS["pegboard"] = make_mat("Pegboard", "#C9B08A", 0.9)
MATS["cone"] = make_mat("Cone", "#FF8A1F", 0.6)
MATS["box_card"] = make_mat("BoxCardboard", "#C9A574", 0.9)
CABLES = ["cable_blue", "cable_yellow", "cable_green", "cable_purple", "cable_orange", "alert"]


def flat_line(x0, z0, x1, z1, th, y, mat_key, p):
    """línea recta en el plano XZ (de pie, mirando a -Y)"""
    L = math.hypot(x1 - x0, z1 - z0)
    bm = tbox(L, 0.003, th, (0, 0, 0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.atan2(z1 - z0, x1 - x0), 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(((x0 + x1) / 2, y, (z0 + z1) / 2)))
    p.add(bm, mat_key)


# ================================================================= RACK DE RED (4 postes abiertos) 0.6 x 0.8 x 2.0, frente -Y
a = Asset("RackRed", "rack_red.glb")
W, D, H = 0.6, 0.8, 2.0
FY = -D / 2 + 0.05
p = Part("RackRed_Body")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.04, 0.04, H, (sx * (W / 2 - 0.02), sy * (D / 2 - 0.02), H / 2)), "dark")
    p.add(tbox(0.04, D, 0.04, (sx * (W / 2 - 0.02), 0, 0.04)), "dark")
    p.add(tbox(0.04, D, 0.04, (sx * (W / 2 - 0.02), 0, H - 0.02)), "dark")
    p.add(tbox(0.1, 0.1, H - 0.2, (sx * (W / 2 + 0.03), FY + 0.02, H / 2)), "dark")            # organizador vertical
for sy in (-1, 1):
    p.add(tbox(W, 0.04, 0.04, (0, sy * (D / 2 - 0.02), H - 0.02)), "dark")
    p.add(tbox(W, 0.04, 0.04, (0, sy * (D / 2 - 0.02), 0.04)), "dark")
# equipos: patch panels (blancos con puertos) y switches (grises con luces), de arriba a abajo
units = []
z = H - 0.18
for k in range(9):
    kind = "patch" if k % 3 != 2 else "switch"
    units.append((z, kind))
    z -= 0.16 if kind == "patch" else 0.2
for z, kind in units:
    h = 0.09 if kind == "patch" else 0.13
    p.add(tbox(W - 0.1, 0.3 if kind == "patch" else 0.45, h, (0, FY + (0.15 if kind == "patch" else 0.22), z)), "panel_white" if kind == "patch" else "metal")
    for i in range(12):
        x = -0.22 + i * 0.04
        p.add(tbox(0.022, 0.004, 0.022, (x, FY - 0.001, z + (0.01 if kind == "patch" else 0.02))), "port")
    if kind == "patch":
        p.add(tbox(W - 0.14, 0.003, 0.012, (0, FY - 0.002, z - 0.03)), "board" if "board" in MATS else "paper")  # tira de etiquetas
p.add(tbox(W + 0.2, 0.25, 0.04, (0, 0, H + 0.06)), "metal")                                     # charola arriba
for k, col in enumerate(CABLES):                                                               # mazo que sube
    p.add(tbox(0.03, 0.03, 0.25, (-0.1 + k * 0.035, 0.05, H + 0.12)), col)
a.mesh(p)
# cables de colores: de cada puerto caen en curva al organizador lateral
c = Part("RackRed_Cables")
for row, (z, kind) in enumerate(units):
    if kind != "patch":
        continue
    for i in range(12):
        x = -0.22 + i * 0.04
        side = -1 if i < 6 else 1
        col = CABLES[(i + row) % len(CABLES)]
        pts = [Vector((x, FY - 0.01, z + 0.01)), Vector((x, FY - 0.05, z - 0.02)),
               Vector((x + side * 0.08, FY - 0.07, z - 0.06)), Vector((side * (W / 2 + 0.01), FY - 0.06, z - 0.08))]
        for a_, b_ in zip(pts, pts[1:]):
            d = b_ - a_
            bm = tcyl(0.006, 0.006, d.length, (0, 0, 0), seg=4)
            q = Vector((0, 0, 1)).rotation_difference(d.normalized())
            bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=q.to_matrix())
            bmesh.ops.translate(bm, verts=bm.verts, vec=(a_ + b_) / 2)
            c.add(bm, col)
        if i % 3 == 0:                                                                           # etiqueta en la punta
            c.add(tbox(0.018, 0.006, 0.012, (x, FY - 0.045, z - 0.015)), "paper")
a.mesh(c)
l = Part("RackRed_Lights")
for z, kind in units:
    if kind == "switch":
        for i in range(0, 12, 2):
            l.add(tbox(0.012, 0.004, 0.01, (-0.22 + i * 0.04, FY - 0.003, z - 0.03)), "status")
a.mesh(l)
ASSETS.append(a)

# ================================================================= DIAGRAMA DE LA RED 3.0 x 1.4 (origen en la espalda)
a = Asset("DiagramaRed", "diagrama_red.glb")
W, HH = 3.0, 1.4
YF = -0.016
p = Part("DiagramaRed_Body")
p.add(tbox(W + 0.04, 0.012, HH + 0.04, (0, -0.006, HH / 2)), "dark")                            # marco
p.add(tbox(W, 0.004, HH, (0, -0.014, HH / 2)), "poster")
p.add(text_mesh("RED DEL SITE", 0.07, (-1.12, YF - 0.002, HH - 0.09), depth=0.003), "dark")
NODES = {
    "INTERNET": ((0.0, 1.24), "node_gray", 0.5),
    "PROVEEDOR A": ((-0.65, 1.02), "node_gray", 0.5),
    "PROVEEDOR B": ((0.65, 1.02), "node_gray", 0.5),
    "FW-01": ((0.0, 0.8), "node_red", 0.42),
    "SW-CORE": ((0.0, 0.58), "node_blue", 0.46),
    "SW-OFICINA": ((-1.0, 0.36), "node_teal", 0.5),
    "SW-SALA FRÍA": ((0.0, 0.36), "node_teal", 0.56),
    "SW-BÓVEDA": ((1.0, 0.36), "node_teal", 0.5),
    "SRV-MAIL": ((-1.0, 0.13), "node_blue", 0.42),
    "SRV-WEB": ((-0.3, 0.13), "node_blue", 0.42),
    "SRV-BACKUP": ((0.3, 0.13), "node_blue", 0.5),
    "VAULT-HSM": ((1.0, 0.13), "node_blue", 0.48),
}
LINKS = [("INTERNET", "PROVEEDOR A"), ("INTERNET", "PROVEEDOR B"), ("PROVEEDOR A", "FW-01"), ("PROVEEDOR B", "FW-01"),
         ("FW-01", "SW-CORE"), ("SW-CORE", "SW-OFICINA"), ("SW-CORE", "SW-SALA FRÍA"), ("SW-CORE", "SW-BÓVEDA"),
         ("SW-OFICINA", "SRV-MAIL"), ("SW-SALA FRÍA", "SRV-WEB"), ("SW-SALA FRÍA", "SRV-BACKUP"), ("SW-BÓVEDA", "VAULT-HSM")]
for n0, n1 in LINKS:
    (x0, z0), _, _ = NODES[n0]
    (x1, z1), _, _ = NODES[n1]
    flat_line(x0, z0, x1, z1, 0.012, YF, "dark", p)
for name, ((x, z), col, w) in NODES.items():
    p.add(tbox(w, 0.006, 0.12, (x, YF - 0.004, z)), col)
    p.add(text_mesh(name, 0.042, (x, YF - 0.009, z), depth=0.002), "poster")
# leyenda
p.add(tbox(0.08, 0.004, 0.05, (1.05, YF - 0.002, 1.25)), "node_red")
p.add(text_mesh("FIREWALL", 0.035, (1.25, YF - 0.004, 1.25), depth=0.002), "dark")
p.add(tbox(0.08, 0.004, 0.05, (1.05, YF - 0.002, 1.15)), "node_teal")
p.add(text_mesh("SWITCH", 0.035, (1.23, YF - 0.004, 1.15), depth=0.002), "dark")
p.add(tbox(0.08, 0.004, 0.05, (1.05, YF - 0.002, 1.05)), "node_blue")
p.add(text_mesh("SERVIDOR", 0.035, (1.25, YF - 0.004, 1.05), depth=0.002), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= ENTRADA DE PROVEEDORES 1.1 de ancho (origen en la espalda, base de las cajas)
a = Asset("EntradaProveedores", "entrada_proveedores.glb")
p = Part("EntradaProveedores_Body")
for k, (x, name, col) in enumerate(((-0.28, "PROVEEDOR A", "node_blue"), (0.28, "PROVEEDOR B", "alert"))):
    p.add(tbox(0.46, 0.16, 0.55, (x, -0.08, 0.275), bevel=0.01), "metal")                       # caja de empalme
    p.add(tbox(0.42, 0.004, 0.08, (x, -0.162, 0.47)), col)
    p.add(text_mesh(name, 0.04, (x, -0.166, 0.47), depth=0.002), "poster")
    p.add(tbox(0.22, 0.004, 0.1, (x, -0.162, 0.25)), "dark")                                    # ventanita
    p.add(tbox(0.03, 0.004, 0.02, (x - 0.06, -0.165, 0.25)), "status")
    p.add(tbox(0.03, 0.004, 0.02, (x + 0.06, -0.165, 0.25)), "status")
    p.add(tcyl(0.035, 0.035, 1.05, (x, -0.06, 0.55 + 0.525), seg=8), "fiber")                    # tubo de fibra al techo
    p.add(tcyl(0.012, 0.012, 0.25, (x + 0.12, -0.12, 0.0), seg=6), "fiber")                       # latiguillo hacia abajo
p.add(tbox(1.1, 0.01, 0.12, (0, -0.005, -0.25)), "hazard")                                          # letrero
p.add(text_mesh("ENTRADA DE FIBRA · 2 RUTAS", 0.04, (0, -0.012, -0.25), depth=0.002), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= MESA DE TRABAJO 1.6 x 0.7 x 0.75 con tablero de herramientas (frente -Y)
a = Asset("MesaTrabajoRed", "mesa_trabajo_red.glb")
W, D, H = 1.6, 0.7, 0.75
p = Part("MesaTrabajoRed_Body")
p.add(tbox(W, D, 0.04, (0, 0, H - 0.02)), "wood")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.05, 0.05, H - 0.04, (sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), (H - 0.04) / 2)), "metal")
p.add(tbox(W - 0.1, D - 0.1, 0.02, (0, 0, 0.15)), "metal")                                      # repisa baja
p.add(tbox(W, 0.03, 0.7, (0, D / 2 - 0.015, H + 0.45)), "pegboard")                              # tablero perforado
for i in range(12):
    for j in range(5):
        p.add(tbox(0.012, 0.004, 0.012, (-0.72 + i * 0.13, D / 2 - 0.032, H + 0.17 + j * 0.13)), "dark")
# herramientas colgadas
p.add(tbox(0.05, 0.02, 0.22, (-0.55, D / 2 - 0.05, H + 0.5)), "alert")                          # ponchadora
p.add(tbox(0.12, 0.02, 0.05, (-0.55, D / 2 - 0.05, H + 0.62)), "dark")
p.add(tbox(0.04, 0.02, 0.18, (-0.35, D / 2 - 0.05, H + 0.48)), "cable_yellow")                   # pinzas
p.add(tbox(0.03, 0.02, 0.2, (-0.25, D / 2 - 0.05, H + 0.5)), "node_blue")                        # desarmador
for k, col in enumerate(("cable_blue", "cable_green", "alert")):                                 # rollos de cable colgados
    p.add(tcyl(0.08, 0.08, 0.03, (0.15 + k * 0.22, D / 2 - 0.06, H + 0.55), seg=10, axis='Y'), col)
# sobre la mesa: carretes, probador, cajón de conectores, laptop
p.add(tcyl(0.12, 0.12, 0.1, (0.55, 0.05, H + 0.05), seg=12), "cable_blue")
p.add(tcyl(0.05, 0.05, 0.11, (0.55, 0.05, H + 0.055), seg=8), "wood")
p.add(tbox(0.12, 0.2, 0.05, (0.25, -0.1, H + 0.025), bevel=0.008), "cable_yellow")             # probador de cables
p.add(tbox(0.08, 0.06, 0.004, (0.25, -0.14, H + 0.052)), "port")
p.add(tbox(0.3, 0.2, 0.08, (-0.3, 0.1, H + 0.04)), "node_gray")                                  # cajón de conectores
for i in range(3):
    p.add(tbox(0.08, 0.004, 0.05, (-0.4 + i * 0.1, -0.002, H + 0.04)), "metal")
p.add(tbox(0.34, 0.24, 0.015, (-0.25, -0.18, H + 0.008)), "dark")                               # laptop
p.add(tbox_tilt(0.34, 0.012, 0.22, (-0.25, -0.06, H + 0.015), tilt_x=-15), "dark")
a.mesh(p)
s = Part("MesaTrabajoRed_Screen")
s.add(tplane_front(0.3, 0.18, (0, 0, 0)), "screen")
sc = a.mesh(s, pivot=(0, 0, 0), uv_front=(0.3, 0.18))
sc.location = Vector((-0.25, -0.0715, H + 0.12))
sc.rotation_euler.x = math.radians(15)
ASSETS.append(a)

# ================================================================= ETIQUETADORA 0.1 x 0.2 x 0.06
a = Asset("Etiquetadora", "etiquetadora.glb")
p = Part("Etiquetadora_Body")
p.add(tbox(0.1, 0.2, 0.05, (0, 0, 0.025), bevel=0.012), "cable_yellow")
p.add(tbox(0.07, 0.06, 0.004, (0, 0.04, 0.051)), "port")                                          # pantallita
p.add(tbox(0.07, 0.07, 0.004, (0, -0.04, 0.051)), "dark")                                         # teclado
p.add(tbox(0.03, 0.06, 0.003, (0, 0.12, 0.03)), "paper")                                          # etiqueta saliendo
a.mesh(p)
ASSETS.append(a)

# ================================================================= ESTANTE DE REPUESTOS 1.0 x 0.4 x 1.5 (frente -Y)
a = Asset("EstanteRepuestos", "estante_repuestos.glb")
W, D, H = 1.0, 0.4, 1.5
p = Part("EstanteRepuestos_Body")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.035, 0.035, H, (sx * (W / 2 - 0.018), sy * (D / 2 - 0.018), H / 2)), "metal")
levels = (0.08, 0.55, 1.02, 1.47)
for z in levels:
    p.add(tbox(W, D, 0.025, (0, 0, z)), "metal")
labels = [["SFP", "CABLES"], ["FUENTES", "DISCOS"], ["CONECT.", "FIBRA"]]
for li, z in enumerate(levels[:3]):
    for bi, lab in enumerate(labels[li]):
        x = -0.23 + bi * 0.46
        hb = 0.28 if li < 2 else 0.25
        p.add(tbox(0.42, 0.32, hb, (x, 0.01, z + 0.0125 + hb / 2)), "box_card")
        p.add(tbox(0.3, 0.004, 0.08, (x, -0.152, z + hb * 0.6)), "paper")
        p.add(text_mesh(lab, 0.04, (x, -0.156, z + hb * 0.6), depth=0.002), "dark")
for k, col in enumerate(("cable_blue", "cable_yellow", "cable_green")):                           # rollos de cable arriba
    p.add(tcyl(0.13, 0.13, 0.05, (-0.3 + k * 0.3, 0, levels[3] + 0.04 + (k % 2) * 0.0), seg=12), col)
    p.add(tcyl(0.07, 0.07, 0.052, (-0.3 + k * 0.3, 0, levels[3] + 0.04), seg=8), "metal")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CARRETE DE FIBRA (eje en X) 0.5 x 0.7, con letrero
a = Asset("CarreteFibra", "carrete_fibra.glb")
R, Wd = 0.35, 0.44
p = Part("CarreteFibra_Body")
for sx in (-1, 1):
    p.add(tcyl(R, R, 0.04, (sx * (Wd / 2 - 0.02), 0, R), seg=16, axis='X'), "wood")
    p.add(tcyl(0.06, 0.06, 0.045, (sx * (Wd / 2 - 0.02), 0, R), seg=8, axis='X'), "dark")
p.add(tcyl(0.25, 0.25, Wd - 0.08, (0, 0, R), seg=16, axis='X'), "fiber")                        # fibra enrollada
p.add(tbox(0.04, 0.5, 0.04, (0, -0.05, 0.02)), "wood")                                             # calzas
p.add(tbox_tilt(0.012, 0.02, 0.22, (0.17, -0.3, 0.16), tilt_x=55), "fiber")                         # punta suelta (abajo, sin tapar el letrero)
# letrero colgado al frente del disco (mira a -Y)
p.add(tbox(0.3, 0.006, 0.16, (0, -R + 0.02, R + 0.05)), "hazard")
p.add(text_mesh("FIBRA", 0.05, (0, -R + 0.015, R + 0.08), depth=0.002), "dark")
p.add(text_mesh("NO DOBLAR", 0.035, (0, -R + 0.015, R + 0.02), depth=0.002), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= LOSA LEVANTADA DEL PISO TÉCNICO 1.0 x 0.9 (hueco de 0.6 con cables)
a = Asset("PisoLevantado", "piso_levantado.glb")
p = Part("PisoLevantado_Body")
p.add(tbox(0.6, 0.6, 0.004, (-0.15, 0, 0.002)), "pit")                                              # hueco (se ve oscuro)
for sx in (-1, 1):
    p.add(tbox(0.6, 0.02, 0.012, (-0.15, sx * 0.3, 0.006)), "metal")                                 # orillas del marco
    p.add(tbox(0.02, 0.6, 0.012, (-0.15 + sx * 0.3, 0, 0.006)), "metal")
for k, col in enumerate(CABLES):                                                                     # mazo de cables que cruza
    p.add(tcyl(0.018, 0.018, 0.6, (-0.15, -0.2 + k * 0.06, 0.012), seg=6, axis='X'), col)
p.add(tcyl(0.02, 0.02, 0.6, (-0.15, 0.2, 0.012), seg=6, axis='X'), "fiber")
bm = tbox(0.6, 0.6, 0.035, (0, 0, 0))                                                              # la losa, recargada
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-70), 3, 'Y'))
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0.33, 0, 0.29)))
p.add(bm, "tile")
p.add(tcyl(0.1, 0.02, 0.3, (0.35, -0.38, 0.15), seg=8), "cone")                                     # cono de aviso
p.add(tbox(0.18, 0.18, 0.02, (0.35, -0.38, 0.01)), "cone")
p.add(tcyl(0.07, 0.05, 0.05, (0.35, -0.38, 0.12), seg=8), "paper")
a.mesh(p)
ASSETS.append(a)

# ================================================================= MAPA DE PUERTOS 1.0 x 0.7 (origen en la espalda)
def paint_puertos(x, y):
    c = hexc("#FBFBF8")
    if y > 0.86:
        return hexc("#2E8F86")
    if 0.04 < x < 0.96 and 0.04 < y < 0.84:
        row = (0.84 - y) / 0.8 * 12
        if row % 1 < 0.08:
            return hexc("#A7B0BA")
        if row < 1:
            return hexc("#DDE7F7")
        for cx in (0.18, 0.42, 0.7):
            if abs(x - cx) < 0.003:
                return hexc("#A7B0BA")
        col = 0 if x < 0.18 else 1 if x < 0.42 else 2 if x < 0.7 else 3
        if row % 1 > 0.35 and row % 1 < 0.65 and (x * 30) % 1 < 0.7 and (int(row) * 7 + col * 3) % 5 != 0:
            return hexc("#4A5563") if col != 3 else hexc(("#3B82F6", "#F5C518", "#46C26B", "#9B5DE5")[int(row) % 4])
    return c


MATS["mapa_puertos"] = image_mat("MapaPuertos", "T_Mapa_Puertos", 120, 84, painter(paint_puertos))
a = Asset("MapaPuertos", "mapa_puertos.glb")
p = Part("MapaPuertos_Body")
p.add(tbox(1.04, 0.01, 0.74, (0, -0.005, 0.37)), "dark")
body = a.mesh(p)
s = Part("MapaPuertos_Sheet")
s.add(tplane_front(1.0, 0.7, (0, -0.012, 0.37)), "mapa_puertos")
a.mesh(s, pivot=(0, -0.012, 0.37), parent=body, uv_front=(1.0, 0.7))
t = Part("MapaPuertos_Title")
t.add(text_mesh("MAPA DE PUERTOS", 0.04, (-0.3, -0.016, 0.69), depth=0.002), "poster")
a.mesh(t)
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: en fila
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 4) * 2.0, 0, 0))

SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("RED_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
