"""Genera los modelos del cuarto de Energía de "Intruso en la Red": bancos de baterías, tablero PDU con charola,
diagrama eléctrico con medidores, estación de seguridad eléctrica (letrero, guantes y candados LOTO), tapete aislante,
detector de hidrógeno, extractor, lavaojos, carrito con cámara térmica y pizarrón de pruebas del generador.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_energia.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_office.py (que trae los de build_lobby.py y build_props.py): los ejecuta sin
exportar y borra sus modelos.

Convenciones (iguales que build_props.py): metros, Blender Z arriba, frente a -Y en Blender (+Z en glTF), nodo raíz
con el nombre del asset y origen en la base. Lo que va en la pared tiene el origen en la base de su ESPALDA.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_ENE_EXPORT = G.get("EXPORT", False)
try:
    _ENE_FILE = os.path.abspath(__file__)
except NameError:
    _ENE_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_energia.py")
_ENE_OFFICE = os.path.join(os.path.dirname(_ENE_FILE), "build_office.py")

_ene_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _ENE_OFFICE
exec(compile(open(_ENE_OFFICE, encoding="utf-8").read(), _ENE_OFFICE, "exec"), G)
G["__file__"] = _ENE_FILE
EXPORT = _ENE_EXPORT
if _ene_blend_out:
    os.environ["BLEND_OUT"] = _ene_blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Energia")
ASSETS = []

# --- materiales nuevos ---
MATS["battery"] = make_mat("BatteryCase", "#2B2F36", 0.6)
MATS["term_red"] = make_mat("TerminalRed", "#D32F2F", 0.5)
MATS["term_black"] = make_mat("TerminalBlack", "#111214", 0.5)
MATS["copper"] = make_mat("Copper", "#B8733E", 0.35)
MATS["sign_yellow"] = make_mat("SignYellow", "#F5C518", 0.6)
MATS["sign_green"] = make_mat("SignGreenSafety", "#1E8E4E", 0.6)
MATS["sign_white"] = make_mat("SignWhite", "#FAFAF7", 0.7)
MATS["sign_red"] = make_mat("SignRed", "#C62828", 0.6)
MATS["rubber"] = make_mat("RubberMat", "#1B1C1F", 0.95)
MATS["glove"] = make_mat("GloveOrange", "#F57C00", 0.8)
MATS["lock_red"] = make_mat("LockRed", "#E53935", 0.5)
MATS["pegboard"] = make_mat("Pegboard", "#C9B08A", 0.9)
MATS["poster"] = make_mat("Poster", "#FBFBF8", 0.8)
MATS["node_gray"] = make_mat("NodeGray", "#6B7785", 0.6)
MATS["node_blue"] = make_mat("NodeBlue", "#3D6FD1", 0.6)
MATS["node_orange"] = make_mat("NodeOrange", "#EF8A17", 0.6)
MATS["node_green"] = make_mat("NodeGreen", "#2E9E5B", 0.6)
MATS["panel_dark"] = make_mat("PanelDark", "#15191E", 0.5)
MATS["readout"] = make_mat("Readout", "#5CF2B0", 0.4, emit=2.0)
MATS["readout_amber"] = make_mat("ReadoutAmber", "#FFC24A", 0.4, emit=2.0)
MATS["eyewash"] = make_mat("EyewashGreen", "#2FA84F", 0.5)
MATS["cam_yellow"] = make_mat("CamYellow", "#F2B705", 0.5)


def flat_text(body, size, center, depth=0.002):
    """texto acostado en el piso (lo lee quien lo mira desde -Y)"""
    bm = text_mesh(body, size, (0, 0, 0), depth=depth)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(center))
    return bm


def flat_line(x0, z0, x1, z1, th, y, mat_key, p):
    """línea recta en el plano XZ (de pie, mirando a -Y)"""
    L = math.hypot(x1 - x0, z1 - z0)
    bm = tbox(L, 0.003, th, (0, 0, 0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.atan2(z1 - z0, x1 - x0), 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(((x0 + x1) / 2, y, (z0 + z1) / 2)))
    p.add(bm, mat_key)


# ================================================================= BANCO DE BATERÍAS 1.4 x 0.5 x 1.6 (frente -Y)
a = Asset("BancoBaterias", "banco_baterias.glb")
W, D, H = 1.4, 0.5, 1.6
p = Part("BancoBaterias_Body")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.04, 0.04, H, (sx * (W / 2 - 0.02), sy * (D / 2 - 0.02), H / 2)), "dark")
levels = (0.08, 0.6, 1.12)
for z in levels:
    p.add(tbox(W, D, 0.03, (0, 0, z)), "metal")
    for i in range(5):
        x = -0.52 + i * 0.26
        p.add(tbox(0.22, 0.36, 0.3, (x, 0.02, z + 0.165), bevel=0.008), "battery")
        p.add(tbox(0.18, 0.004, 0.07, (x, -0.162, z + 0.2)), "sign_white")                  # etiqueta
        p.add(tcyl(0.016, 0.016, 0.03, (x - 0.06, -0.07, z + 0.33), seg=6), "term_red")
        p.add(tcyl(0.016, 0.016, 0.03, (x + 0.06, -0.07, z + 0.33), seg=6), "term_black")
        if i < 4:
            p.add(tbox(0.16, 0.025, 0.01, (x + 0.13, -0.07, z + 0.35)), "copper")             # puente entre celdas
    p.add(tbox(0.03, 0.03, 0.5, (W / 2 - 0.08, -0.12, z + 0.45)), "term_red")              # cable al siguiente nivel
p.add(tbox(W, D, 0.03, (0, 0, H - 0.015)), "metal")
p.add(tbox(0.9, 0.01, 0.12, (0, -D / 2 - 0.005, H - 0.1)), "sign_yellow")
p.add(text_mesh("BANCO DE BATERÍAS · 480 VCD", 0.04, (0, -D / 2 - 0.012, H - 0.1), depth=0.002), "term_black")
p.add(tbox(0.05, 0.05, 0.35, (-0.3, 0.1, H + 0.17)), "term_red")                           # cables hacia la UPS
p.add(tbox(0.05, 0.05, 0.35, (-0.2, 0.1, H + 0.17)), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= TABLERO PDU con charola al techo (origen = espalda, base del gabinete)
a = Asset("TableroPDU", "tablero_pdu.glb")
TW, TH = 0.9, 1.4
CEIL = 2.5 - 0.6                                                                          # el gabinete va a y = 0.6
p = Part("TableroPDU_Body")
p.add(tbox(TW, 0.25, TH, (0, -0.125, TH / 2), bevel=0.01), "metal")
p.add(tbox(TW - 0.12, 0.01, TH - 0.2, (0, -0.255, TH / 2 - 0.02)), "panel_dark")
for r in range(6):                                                                          # filas de breakers
    for c in range(8):
        on = (r * 8 + c) % 7 != 4
        p.add(tbox(0.06, 0.02, 0.1, (-0.3 + c * 0.085, -0.262, 0.25 + r * 0.17)), "sign_white")
        p.add(tbox(0.022, 0.02, 0.03, (-0.3 + c * 0.085, -0.275, 0.25 + r * 0.17 + (0.02 if on else -0.02))), "term_black")
p.add(tbox(0.5, 0.01, 0.1, (0, -0.258, TH - 0.08)), "sign_yellow")
p.add(text_mesh("PDU-A · 220 V", 0.04, (0, -0.265, TH - 0.08), depth=0.002), "term_black")
# charola: sube del gabinete al techo y corre pegada a la pared hacia la UPS (+X)
p.add(tbox(0.4, 0.08, CEIL - TH, (0, -0.05, TH + (CEIL - TH) / 2)), "metal")
RUN, YC = 2.4, -0.2
p.add(tbox(RUN + 0.2, 0.36, 0.04, (RUN / 2, YC, CEIL - 0.14)), "metal")
for sy in (-1, 1):
    p.add(tbox(RUN + 0.2, 0.02, 0.08, (RUN / 2, YC + sy * 0.18, CEIL - 0.1)), "metal")
for k, col in enumerate(("term_black", "term_red", "term_black", "node_blue")):
    p.add(tbox(0.05, 0.05, CEIL - TH, (-0.12 + k * 0.08, -0.06, TH + (CEIL - TH) / 2)), col)
    p.add(tbox(RUN + 0.1, 0.05, 0.05, (RUN / 2, YC - 0.12 + k * 0.08, CEIL - 0.095)), col)
for k in range(3):                                                                          # soportes a la pared
    p.add(tbox(0.03, 0.2, 0.03, (0.5 + k * 0.9, -0.1, CEIL - 0.17)), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= DIAGRAMA ELÉCTRICO 2.4 x 1.2 (origen = espalda, abajo)
a = Asset("DiagramaElectrico", "diagrama_electrico.glb")
W, HH, YF = 2.4, 1.2, -0.016
p = Part("DiagramaElectrico_Body")
p.add(tbox(W + 0.04, 0.012, HH + 0.04, (0, -0.006, HH / 2)), "dark")
p.add(tbox(W, 0.004, HH, (0, -0.014, HH / 2)), "poster")
p.add(text_mesh("¿DE DÓNDE VIENE LA LUZ?", 0.06, (-0.55, YF - 0.002, HH - 0.09), depth=0.003), "dark")
N = {
    "CFE": ((-0.95, 0.75), "node_gray", 0.34),
    "TRANSFORMADOR": ((-0.95, 0.5), "node_gray", 0.44),
    "GENERADOR": ((-0.3, 0.92), "node_orange", 0.4),
    "ATS": ((-0.3, 0.5), "node_orange", 0.3),
    "UPS": ((0.3, 0.5), "node_green", 0.3),
    "BATERÍAS": ((0.3, 0.22), "node_green", 0.36),
    "PDU": ((0.78, 0.5), "node_blue", 0.3),
    "RACKS": ((0.78, 0.22), "node_blue", 0.34),
}
for n0, n1 in (("CFE", "TRANSFORMADOR"), ("TRANSFORMADOR", "ATS"), ("GENERADOR", "ATS"), ("ATS", "UPS"),
               ("UPS", "BATERÍAS"), ("UPS", "PDU"), ("PDU", "RACKS")):
    (x0, z0), _, _ = N[n0]
    (x1, z1), _, _ = N[n1]
    flat_line(x0, z0, x1, z1, 0.014, YF, "term_black", p)
for name, ((x, z), col, w) in N.items():
    p.add(tbox(w, 0.006, 0.12, (x, YF - 0.004, z)), col)
    p.add(text_mesh(name, 0.04, (x, YF - 0.009, z), depth=0.002), "poster")
p.add(text_mesh("si se va la luz: la UPS aguanta con baterías", 0.028, (0.1, YF - 0.004, 0.08), depth=0.002), "dark")
p.add(text_mesh("y el ATS arranca el generador en segundos", 0.028, (0.1, YF - 0.004, 0.035), depth=0.002), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= MEDIDORES 0.8 x 0.55 (pantalla, origen = espalda, abajo)
a = Asset("Medidores", "medidores.glb")
p = Part("Medidores_Body")
p.add(tbox(0.8, 0.04, 0.55, (0, -0.02, 0.275), bevel=0.01), "panel_dark")
p.add(text_mesh("ENERGÍA DEL SITE", 0.03, (0, -0.043, 0.49), depth=0.002), "sign_white")
rows = (("VOLTAJE", "220 V", "readout"), ("CARGA UPS", "62 %", "readout"), ("BATERÍA", "18 min", "readout_amber"))
for i, (k, v, m) in enumerate(rows):
    z = 0.39 - i * 0.12
    p.add(text_mesh(k, 0.034, (-0.36, -0.043, z), depth=0.002, align='LEFT'), "sign_white")
    p.add(text_mesh(v, 0.05, (0.34, -0.043, z), depth=0.002, align='RIGHT'), m)
a.mesh(p)
ASSETS.append(a)

# ================================================================= ESTACIÓN DE SEGURIDAD: letrero + guantes + candados LOTO (0.9 x 1.1, origen = espalda, abajo)
a = Asset("EstacionSeguridad", "estacion_seguridad.glb")
p = Part("EstacionSeguridad_Body")
p.add(tbox(0.9, 0.01, 0.38, (0, -0.005, 0.9)), "sign_yellow")                              # letrero
p.add(tbox(0.88, 0.012, 0.08, (0, -0.006, 1.05)), "term_black")
p.add(text_mesh("PELIGRO", 0.05, (0, -0.013, 1.05), depth=0.002), "sign_yellow")
p.add(text_mesh("ALTO VOLTAJE", 0.06, (0.08, -0.013, 0.92), depth=0.002), "term_black")
bolt = [(-0.33, 0.99), (-0.27, 0.9), (-0.31, 0.9), (-0.25, 0.79)]                       # rayo
for (x0, z0), (x1, z1) in zip(bolt, bolt[1:]):
    flat_line(x0, z0, x1, z1, 0.025, -0.013, "term_black", p)
p.add(text_mesh("solo personal calificado", 0.026, (0.08, -0.013, 0.8), depth=0.002), "term_black")
p.add(tbox(0.9, 0.02, 0.62, (0, -0.01, 0.35)), "pegboard")                                 # tablero
p.add(text_mesh("BLOQUEO Y ETIQUETADO (LOTO)", 0.03, (0, -0.022, 0.62), depth=0.002), "term_black")
for sx in (-0.3, -0.12):                                                                    # guantes dieléctricos
    p.add(tbox(0.1, 0.03, 0.2, (sx, -0.04, 0.38)), "glove")
    for f in range(4):
        p.add(tbox(0.018, 0.025, 0.07, (sx - 0.036 + f * 0.024, -0.04, 0.24)), "glove")
    p.add(tbox(0.12, 0.035, 0.08, (sx, -0.04, 0.5)), "glove")
for i in range(4):                                                                          # candados con tarjeta
    x = 0.07 + i * 0.1
    p.add(tbox(0.012, 0.012, 0.03, (x, -0.025, 0.52)), "metal")
    p.add(tbox(0.06, 0.025, 0.06, (x, -0.035, 0.47)), "lock_red")
    p.add(tbox(0.05, 0.004, 0.09, (x, -0.05, 0.37)), "sign_white")
    p.add(tbox(0.05, 0.004, 0.02, (x, -0.053, 0.4)), "sign_red")
a.mesh(p)
ASSETS.append(a)

# ================================================================= TAPETE AISLANTE 2.6 x 0.9 (origen = centro)
a = Asset("TapeteAislante", "tapete_aislante.glb")
p = Part("TapeteAislante_Body")
p.add(tbox(2.6, 0.9, 0.012, (0, 0, 0.006)), "rubber")
for sy in (-1, 1):
    p.add(tbox(2.5, 0.04, 0.002, (0, sy * 0.4, 0.013)), "sign_yellow")
p.add(flat_text("TAPETE AISLANTE", 0.09, (0, -0.25, 0.013)), "sign_yellow")
a.mesh(p)
ASSETS.append(a)

# ================================================================= DETECTOR DE HIDRÓGENO (en el techo: el origen es su cara de arriba)
a = Asset("DetectorH2", "detector_h2.glb")
p = Part("DetectorH2_Body")
p.add(tbox(0.18, 0.18, 0.03, (0, 0, -0.015)), "sign_white")
p.add(tbox(0.14, 0.14, 0.08, (0, 0, -0.07), bevel=0.01), "sign_white")
p.add(tbox(0.06, 0.004, 0.03, (0, -0.072, -0.07)), "readout")
p.add(text_mesh("H2", 0.035, (0, -0.073, -0.095), depth=0.002), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= EXTRACTOR DE PARED 0.5 x 0.5 (origen = espalda, abajo)
a = Asset("Extractor", "extractor.glb")
p = Part("Extractor_Body")
p.add(tbox(0.5, 0.08, 0.5, (0, -0.04, 0.25), bevel=0.01), "metal")
p.add(tcyl(0.2, 0.2, 0.01, (0, -0.085, 0.25), seg=16, axis='Y'), "panel_dark")
for k in range(5):
    ang = k * 2 * math.pi / 5
    bm = tbox(0.08, 0.01, 0.17, (0, 0, 0.085))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0, -0.095, 0.25)))
    p.add(bm, "metal")
p.add(tcyl(0.035, 0.035, 0.02, (0, -0.1, 0.25), seg=10, axis='Y'), "dark")
for k in range(5):                                                                          # rejilla
    p.add(tbox(0.44, 0.01, 0.012, (0, -0.11, 0.07 + k * 0.09)), "metal")
a.mesh(p)
ASSETS.append(a)

# ================================================================= LAVAOJOS DE EMERGENCIA (origen = espalda, en el piso)
a = Asset("Lavaojos", "lavaojos.glb")
p = Part("Lavaojos_Body")
p.add(tcyl(0.025, 0.025, 1.0, (0, -0.06, 0.5), seg=8), "eyewash")                         # tubo
p.add(tbox(0.12, 0.04, 0.12, (0, -0.02, 0.85)), "eyewash")
p.add(tcyl(0.17, 0.12, 0.08, (0, -0.2, 1.02), seg=14), "eyewash")                          # tazón
p.add(tcyl(0.15, 0.15, 0.01, (0, -0.2, 1.06), seg=14), "sign_white")
for sx in (-0.06, 0.06):                                                                    # boquillas
    p.add(tcyl(0.02, 0.025, 0.06, (sx, -0.2, 1.09), seg=8), "sign_yellow")
p.add(tbox(0.25, 0.03, 0.03, (0.15, -0.12, 0.98)), "sign_yellow")                          # palanca
p.add(tbox(0.04, 0.05, 0.06, (0.27, -0.12, 0.98)), "sign_yellow")
p.add(tbox(0.36, 0.01, 0.36, (0, -0.005, 1.5)), "sign_green")                             # letrero
p.add(text_mesh("LAVAOJOS", 0.05, (0, -0.012, 1.4), depth=0.002), "sign_white")
p.add(tcyl(0.06, 0.06, 0.004, (0, -0.012, 1.56), seg=12, axis='Y'), "sign_white")         # ojo
p.add(tcyl(0.025, 0.025, 0.004, (0, -0.016, 1.56), seg=10, axis='Y'), "sign_green")
for sx in (-0.04, 0.0, 0.04):                                                               # chorritos
    p.add(tbox(0.008, 0.004, 0.04, (sx, -0.016, 1.64)), "sign_white")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CARRITO CON CÁMARA TÉRMICA 0.6 x 0.45 x 1.0 (frente -Y)
def paint_termica(x, y):
    import math as _m
    v = 0.25 + 0.75 * _m.exp(-(((x - 0.62) / 0.12) ** 2 + ((y - 0.55) / 0.16) ** 2)) + 0.35 * _m.exp(-(((x - 0.28) / 0.1) ** 2 + ((y - 0.4) / 0.25) ** 2))
    v = max(0.0, min(1.0, v))
    stops = [(0.0, "#1B0A5E"), (0.3, "#7A1FA2"), (0.55, "#E53935"), (0.8, "#FFA000"), (1.0, "#FFF59D")]
    for (a0, c0), (a1, c1) in zip(stops, stops[1:]):
        if v <= a1:
            t = (v - a0) / (a1 - a0)
            h0, h1 = hexc(c0), hexc(c1)
            return tuple(h0[i] + (h1[i] - h0[i]) * t for i in range(len(h0)))
    return hexc("#FFF59D")


MATS["termica"] = image_mat("Termica", "T_Termica", 64, 48, painter(paint_termica), emit=1.2)
a = Asset("CarritoTermico", "carrito_termico.glb")
p = Part("CarritoTermico_Body")
for z in (0.15, 0.8):
    p.add(tbox(0.6, 0.45, 0.03, (0, 0, z)), "metal")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.03, 0.03, 0.72, (sx * 0.28, sy * 0.2, 0.47)), "metal")
        p.add(tcyl(0.045, 0.045, 0.03, (sx * 0.25, sy * 0.18, 0.045), seg=8, axis='X'), "term_black")
p.add(tbox(0.03, 0.03, 0.3, (0.28, 0.2, 0.95)), "metal")                                   # manija
p.add(tbox(0.03, 0.42, 0.03, (0.28, 0, 1.09)), "metal")
p.add(tbox(0.12, 0.22, 0.12, (-0.12, 0.0, 0.88), bevel=0.01), "cam_yellow")                 # cámara térmica
p.add(tcyl(0.04, 0.04, 0.03, (-0.12, -0.125, 0.89), seg=10, axis='Y'), "term_black")
p.add(tbox(0.05, 0.06, 0.12, (-0.12, 0.06, 0.78)), "term_black")                            # empuñadura
p.add(tbox(0.04, 0.04, 0.2, (0.12, 0.05, 0.92)), "dark")                                     # soporte de la tableta
p.add(tbox_tilt(0.3, 0.02, 0.21, (0.12, 0.03, 1.0), tilt_x=-15), "term_black")
p.add(tbox(0.4, 0.3, 0.12, (0, 0, 0.23)), "battery")                                        # estuche abajo
a.mesh(p)
s = Part("CarritoTermico_Screen")
s.add(tplane_front(0.26, 0.17, (0, 0, 0)), "termica")
sc = a.mesh(s, pivot=(0, 0, 0), uv_front=(0.26, 0.17))
sc.location = Vector((0.12, 0.0175, 1.1))
sc.rotation_euler.x = math.radians(15)
ASSETS.append(a)

# ================================================================= PIZARRÓN DE PRUEBAS DEL GENERADOR 1.2 x 0.9 (origen = espalda, abajo)
a = Asset("PizarronGenerador", "pizarron_generador.glb")
p = Part("PizarronGenerador_Body")
p.add(tbox(1.24, 0.02, 0.94, (0, -0.01, 0.47)), "metal")
p.add(tbox(1.2, 0.006, 0.9, (0, -0.023, 0.47)), "sign_white")
p.add(text_mesh("PRUEBAS DEL GENERADOR", 0.045, (0, -0.028, 0.86), depth=0.002), "node_blue")
p.add(text_mesh("FECHA", 0.03, (-0.4, -0.028, 0.77), depth=0.002), "term_black")
p.add(text_mesh("MIN", 0.03, (0.05, -0.028, 0.77), depth=0.002), "term_black")
p.add(text_mesh("RESULTADO", 0.03, (0.38, -0.028, 0.77), depth=0.002), "term_black")
flat_line(-0.55, 0.74, 0.55, 0.74, 0.006, -0.027, "term_black", p)
for i, (d, m, ok) in enumerate((("01/SEP", "30", "OK"), ("01/OCT", "30", "OK"), ("01/NOV", "30", "OK"), ("01/DIC", "45", "OK + carga"))):
    z = 0.66 - i * 0.1
    p.add(text_mesh(d, 0.032, (-0.4, -0.028, z), depth=0.002), "term_black")
    p.add(text_mesh(m, 0.032, (0.05, -0.028, z), depth=0.002), "term_black")
    p.add(text_mesh(ok, 0.032, (0.38, -0.028, z), depth=0.002), "node_green")
p.add(text_mesh("próxima: 01/ENE", 0.03, (0, -0.028, 0.2), depth=0.002), "sign_red")
p.add(tbox(1.0, 0.04, 0.025, (0, -0.03, 0.035)), "metal")                                   # repisa de plumones
for k, col in enumerate(("node_blue", "sign_red", "term_black")):
    p.add(tbox(0.12, 0.02, 0.02, (-0.2 + k * 0.17, -0.04, 0.058)), col)
a.mesh(p)
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: en fila
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 5) * 1.7, 0, 0))

SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("ENE_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
