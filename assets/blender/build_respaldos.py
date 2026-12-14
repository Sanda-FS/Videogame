"""Genera los modelos del cuarto de Respaldos de "Intruso en la Red": librería de cintas, cartel de la regla 3-2-1,
caja ignífuga con maletines, calendario de respaldos, arreglo de discos (NAS), estante de cintas, pantalla de prueba de
restauración, copia inmutable, carrito de transporte de cintas y letrero de RPO / RTO.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_respaldos.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_office.py (que trae los de build_lobby.py y build_props.py): los ejecuta sin
exportar y borra sus modelos.

Convenciones (iguales que build_props.py): metros, Blender Z arriba, frente a -Y en Blender (+Z en glTF), nodo raíz
con el nombre del asset y origen en la base. Lo que va en la pared tiene el origen en la base de su ESPALDA.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_RES_EXPORT = G.get("EXPORT", False)
try:
    _RES_FILE = os.path.abspath(__file__)
except NameError:
    _RES_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_respaldos.py")
_RES_OFFICE = os.path.join(os.path.dirname(_RES_FILE), "build_office.py")

_res_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _RES_OFFICE
exec(compile(open(_RES_OFFICE, encoding="utf-8").read(), _RES_OFFICE, "exec"), G)
G["__file__"] = _RES_FILE
EXPORT = _RES_EXPORT
if _res_blend_out:
    os.environ["BLEND_OUT"] = _res_blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Respaldos")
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


MATS["tape_blue"] = make_mat("TapeBlue", "#3B82F6", 0.6)
MATS["tape_green"] = make_mat("TapeGreen", "#46C26B", 0.6)
MATS["tape_purple"] = make_mat("TapePurple", "#9B5DE5", 0.6)
MATS["tape_orange"] = make_mat("TapeOrange", "#F28C28", 0.6)
MATS["case_black"] = make_mat("CaseBlack", "#23262B", 0.7)
MATS["safe"] = make_mat("SafeBeige", "#BDB5A6", 0.5)
MATS["led_amber"] = make_mat("LedAmber", "#FFB020", 0.4, emit=3.0)
MATS["led_green"] = make_mat("LedGreen", "#3DFF8A", 0.4, emit=2.5)
MATS["brass"] = make_mat("Brass", "#C9A227", 0.35)
TAPES = ["tape_blue", "sign_yellow", "tape_green", "tape_purple", "tape_orange", "sign_red"]


# ================================================================= LIBRERÍA DE CINTAS 1.2 x 0.9 x 2.0 (frente -Y)
a = Asset("LibreriaCintas", "libreria_cintas.glb")
W, D, H = 1.2, 0.9, 2.0
FY = -D / 2
p = Part("LibreriaCintas_Body")
p.add(tbox(W, D, H, (0, 0, H / 2), bevel=0.012), "case_black")
p.add(tbox(0.8, 0.01, 1.3, (-0.12, FY - 0.004, 1.05)), "panel_dark")                       # ventana (hueco oscuro)
for r in range(8):                                                                          # cintas en sus ranuras
    for c in range(10):
        if (r * 10 + c) % 9 == 5:
            continue
        p.add(tbox(0.055, 0.012, 0.1, (-0.47 + c * 0.078, FY - 0.01, 0.55 + r * 0.14)), TAPES[(r + c) % len(TAPES)])
p.add(tbox(0.8, 0.02, 0.02, (-0.12, FY - 0.03, 1.69)), "metal")                            # riel del brazo
p.add(tbox(0.02, 0.02, 1.25, (0.05, FY - 0.03, 1.06)), "metal")
p.add(tbox(0.12, 0.06, 0.08, (0.05, FY - 0.05, 1.25)), "sign_yellow")                      # brazo robótico
p.add(tbox(0.06, 0.012, 0.1, (0.05, FY - 0.08, 1.2)), TAPES[0])                             # cinta que lleva
for sx in (-1, 1):                                                                          # marco de la ventana
    p.add(tbox(0.02, 0.02, 1.32, (-0.12 + sx * 0.41, FY - 0.01, 1.05)), "metal")
    p.add(tbox(0.84, 0.02, 0.02, (-0.12, FY - 0.01, 1.05 + sx * 0.66)), "metal")
p.add(tbox(0.18, 0.012, 0.13, (0.45, FY - 0.006, 1.4)), "readout")                         # panel táctil
for i in range(3):
    p.add(tbox(0.02, 0.01, 0.02, (0.4 + i * 0.05, FY - 0.006, 1.25)), "led_green")
p.add(tbox(0.2, 0.012, 0.06, (0.45, FY - 0.006, 0.6)), "panel_dark")                       # ranura de carga
p.add(tbox(1.0, 0.01, 0.1, (0, FY - 0.006, 1.88)), "sign_white")
p.add(text_mesh("LIBRERÍA DE CINTAS · LTO", 0.045, (0, FY - 0.013, 1.88), depth=0.002), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CARTEL 3-2-1 1.4 x 1.0 (origen = espalda, abajo)
a = Asset("Cartel321", "cartel_321.glb")
W, HH, YF = 1.4, 1.0, -0.016
p = Part("Cartel321_Body")
p.add(tbox(W + 0.04, 0.012, HH + 0.04, (0, -0.006, HH / 2)), "dark")
p.add(tbox(W, 0.004, HH, (0, -0.014, HH / 2)), "poster")
p.add(tbox(W, 0.006, 0.18, (0, -0.015, HH - 0.09)), "node_blue")
p.add(text_mesh("REGLA 3-2-1 DE LOS RESPALDOS", 0.055, (0, YF - 0.004, HH - 0.09), depth=0.002), "sign_white")
cols = ((-0.45, "3", "COPIAS", "node_blue"), (0, "2", "MEDIOS", "node_green"), (0.45, "1", "FUERA", "node_orange"))
for x, n, lab, col in cols:
    p.add(tcyl(0.1, 0.1, 0.006, (x, YF - 0.002, 0.62), seg=16, axis='Y'), col)
    p.add(text_mesh(n, 0.12, (x, YF - 0.008, 0.62), depth=0.002), "sign_white")
    p.add(text_mesh(lab, 0.05, (x, YF - 0.004, 0.44), depth=0.002), "term_black")
# iconos
for k in range(3):                                                                          # 3 hojitas
    p.add(tbox(0.07, 0.004, 0.09, (-0.52 + k * 0.07, YF - 0.002 - k * 0.001, 0.25 + k * 0.02)), "sign_white" if k % 2 else "poster")
    p.add(tbox(0.072, 0.003, 0.092, (-0.52 + k * 0.07, YF - 0.0015 - k * 0.001, 0.25 + k * 0.02)), "node_gray")
p.add(tbox(0.12, 0.004, 0.08, (-0.05, YF - 0.002, 0.27)), "node_gray")                       # disco
p.add(tcyl(0.025, 0.025, 0.004, (-0.05, YF - 0.004, 0.27), seg=10, axis='Y'), "sign_white")
p.add(tbox(0.09, 0.004, 0.1, (0.07, YF - 0.002, 0.27)), "term_black")                        # cinta
p.add(tbox(0.06, 0.004, 0.02, (0.07, YF - 0.004, 0.3)), "sign_white")
p.add(tbox(0.16, 0.004, 0.08, (0.45, YF - 0.002, 0.25)), "node_gray")                        # edificio lejos
p.add(tbox(0.06, 0.004, 0.06, (0.45, YF - 0.004, 0.32)), "node_gray")
p.add(text_mesh("en 2 tipos de medio, 1 fuera del edificio", 0.026, (0, YF - 0.004, 0.08), depth=0.002), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CAJA IGNÍFUGA + 2 MALETINES (1.3 x 0.6, frente -Y)
a = Asset("CajaIgnifuga", "caja_ignifuga.glb")
p = Part("CajaIgnifuga_Body")
x = -0.28
p.add(tbox(0.7, 0.6, 0.95, (x, 0, 0.475), bevel=0.02), "safe")
p.add(tbox(0.6, 0.01, 0.85, (x, -0.304, 0.475)), "safe")
p.add(tcyl(0.06, 0.06, 0.03, (x + 0.12, -0.32, 0.6), seg=14, axis='Y'), "metal")          # perilla
p.add(tbox(0.03, 0.04, 0.22, (x + 0.12, -0.33, 0.38)), "metal")                            # manija
p.add(tbox(0.4, 0.006, 0.08, (x - 0.08, -0.312, 0.82)), "sign_red")
p.add(text_mesh("IGNÍFUGA", 0.04, (x - 0.08, -0.318, 0.82), depth=0.002), "sign_white")
p.add(text_mesh("aguanta 2 h de fuego", 0.022, (x - 0.08, -0.316, 0.74), depth=0.002), "term_black")
for k, (xx, z) in enumerate(((0.38, 0.23), (0.38, 0.5))):                                  # maletines apilados
    p.add(tbox(0.5, 0.4, 0.22, (xx, 0, z - 0.11 + 0.02), bevel=0.02), "case_black")
    p.add(tbox(0.16, 0.04, 0.03, (xx, -0.22, z - 0.02)), "metal")
    p.add(tbox(0.3, 0.006, 0.06, (xx, -0.203, z - 0.1)), "sign_yellow")
    p.add(text_mesh("CUSTODIA EXTERNA", 0.022, (xx, -0.207, z - 0.1), depth=0.002), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CALENDARIO DE RESPALDOS 0.9 x 0.75 (origen = espalda, abajo)
a = Asset("CalendarioRespaldos", "calendario_respaldos.glb")
p = Part("CalendarioRespaldos_Body")
p.add(tbox(0.9, 0.01, 0.75, (0, -0.005, 0.375)), "poster")
p.add(tbox(0.9, 0.012, 0.12, (0, -0.006, 0.69)), "node_blue")
p.add(text_mesh("RESPALDOS · DICIEMBRE", 0.04, (0, -0.013, 0.69), depth=0.002), "sign_white")
for c, d in enumerate("DLMMJVS"):
    p.add(text_mesh(d, 0.03, (-0.36 + c * 0.12, -0.012, 0.6), depth=0.002), "term_black")
for r in range(4):
    for c in range(7):
        x, z = -0.36 + c * 0.12, 0.5 - r * 0.12
        full = c == 0
        p.add(tbox(0.1, 0.004, 0.1, (x, -0.011, z)), "node_blue" if full else "sign_white")
        p.add(text_mesh("C" if full else "I", 0.025, (x - 0.025, -0.014, z + 0.025), depth=0.002), "sign_white" if full else "node_gray")
        if r == 2 and c == 4:                                                               # el día que falló
            flat_line(x - 0.03, z - 0.03, x + 0.03, z + 0.03, 0.012, -0.015, "sign_red", p)
            flat_line(x - 0.03, z + 0.03, x + 0.03, z - 0.03, 0.012, -0.015, "sign_red", p)
        elif r < 3 or c < 2:
            flat_line(x - 0.03, z, x - 0.01, z - 0.025, 0.01, -0.015, "node_green", p)
            flat_line(x - 0.01, z - 0.025, x + 0.035, z + 0.025, 0.01, -0.015, "node_green", p)
p.add(text_mesh("C = completo   I = incremental", 0.022, (0, -0.012, 0.025), depth=0.002), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= NAS (arreglo de discos) 0.7 x 0.8 x 1.3 (frente -Y)
a = Asset("NasDiscos", "nas_discos.glb")
W, D, H = 0.7, 0.8, 1.3
FY = -D / 2
p = Part("NasDiscos_Body")
p.add(tbox(W, D, H, (0, 0, H / 2), bevel=0.012), "case_black")
for r in range(8):
    for c in range(2):
        x, z = -0.16 + c * 0.32, 0.18 + r * 0.13
        p.add(tbox(0.28, 0.012, 0.1, (x, FY - 0.006, z)), "metal")
        p.add(tbox(0.2, 0.004, 0.01, (x - 0.02, FY - 0.013, z - 0.02)), "dark")
        amber = r == 5 and c == 1
        p.add(tbox(0.02, 0.006, 0.02, (x + 0.11, FY - 0.014, z + 0.02)), "led_amber" if amber else "led_green")
p.add(tbox(0.5, 0.012, 0.08, (0, FY - 0.006, H - 0.08)), "sign_white")
p.add(text_mesh("NAS-01 · RAID 6", 0.035, (0, FY - 0.013, H - 0.08), depth=0.002), "term_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= ESTANTE DE CINTAS 1.0 x 0.4 x 1.6 con canasta PARA DESTRUIR
a = Asset("EstanteCintas", "estante_cintas.glb")
W, D, H = 1.0, 0.4, 1.6
p = Part("EstanteCintas_Body")
for sx in (-1, 1):
    p.add(tbox(0.03, D, H, (sx * (W / 2 - 0.015), 0, H / 2)), "metal")
levels = (0.06, 0.45, 0.84, 1.23, H - 0.015)
for z in levels:
    p.add(tbox(W, D, 0.025, (0, 0, z)), "metal")
days = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"]
for li, z in enumerate(levels[1:4]):
    for i in range(9):
        x = -0.4 + i * 0.1
        p.add(tbox(0.08, 0.3, 0.26, (x, 0.02, z + 0.0125 + 0.13)), "case_black")
        p.add(tbox(0.06, 0.004, 0.04, (x, -0.132, z + 0.2)), TAPES[(i + li * 2) % len(TAPES)])
        p.add(tbox(0.06, 0.004, 0.05, (x, -0.132, z + 0.1)), "sign_white")
    p.add(tbox(0.3, 0.006, 0.05, (0, -0.2, z - 0.03)), "sign_white")
    p.add(text_mesh(("SEMANA 1", "SEMANA 2", "MENSUAL")[li], 0.026, (0, -0.204, z - 0.03), depth=0.002), "term_black")
p.add(tbox(0.8, 0.34, 0.25, (0, 0.0, 0.2)), "sign_red")                                     # canasta para destruir
p.add(tbox(0.76, 0.3, 0.02, (0, 0.0, 0.33)), "case_black")
for i in range(4):
    p.add(tbox(0.08, 0.12, 0.26, (-0.25 + i * 0.16, 0.02, 0.33), bevel=0.004), "case_black")
p.add(tbox(0.5, 0.006, 0.07, (0, -0.172, 0.2)), "sign_white")
p.add(text_mesh("PARA DESTRUIR", 0.032, (0, -0.177, 0.2), depth=0.002), "sign_red")
a.mesh(p)
ASSETS.append(a)

# ================================================================= PANTALLA DE PRUEBA DE RESTAURACIÓN 0.9 x 0.55 (origen = espalda, abajo)
a = Asset("PantallaRestauracion", "pantalla_restauracion.glb")
p = Part("PantallaRestauracion_Body")
p.add(tbox(0.9, 0.04, 0.55, (0, -0.02, 0.275), bevel=0.01), "panel_dark")
p.add(text_mesh("PRUEBA DE RESTAURACIÓN", 0.035, (0, -0.043, 0.48), depth=0.002), "sign_white")
p.add(text_mesh("SRV-WEB  ·  respaldo de anoche", 0.025, (0, -0.043, 0.41), depth=0.002), "node_gray")
p.add(tbox(0.7, 0.004, 0.05, (0, -0.042, 0.31)), "node_gray")
p.add(tbox(0.7, 0.006, 0.05, (0, -0.043, 0.31)), "led_green")
p.add(text_mesh("OK · 42 min", 0.06, (0, -0.043, 0.19), depth=0.002), "readout")
p.add(text_mesh("archivos verificados: 12 408", 0.024, (0, -0.043, 0.08), depth=0.002), "sign_white")
a.mesh(p)
ASSETS.append(a)

# ================================================================= COPIA INMUTABLE: gabinete con candado y letrero (0.8 x 0.6 x 1.4, frente -Y)
a = Asset("CopiaInmutable", "copia_inmutable.glb")
W, D, H = 0.8, 0.6, 1.4
FY = -D / 2
p = Part("CopiaInmutable_Body")
p.add(tbox(W, D, H, (0, 0, H / 2), bevel=0.012), "metal")
p.add(tbox(W - 0.1, 0.01, H - 0.3, (0, FY - 0.004, 0.62)), "panel_dark")
for k in range(9):                                                                          # malla
    p.add(tbox(0.012, 0.012, H - 0.3, (-0.32 + k * 0.08, FY - 0.012, 0.62)), "metal")
for k in range(3):                                                                          # cintas adentro
    p.add(tbox(0.5, 0.3, 0.08, (0, 0.02, 0.3 + k * 0.3)), "case_black")
    p.add(tbox(0.06, 0.004, 0.04, (-0.15, FY + 0.15, 0.3 + k * 0.3)), TAPES[k])
p.add(tbox(0.1, 0.05, 0.12, (0.28, FY - 0.04, 0.7)), "brass")                              # candado grande
p.add(tbox(0.06, 0.02, 0.06, (0.28, FY - 0.04, 0.8)), "metal")
p.add(tbox(W, 0.01, 0.22, (0, FY - 0.006, H - 0.13)), "node_blue")
p.add(text_mesh("COPIA INMUTABLE", 0.045, (0, FY - 0.013, H - 0.09), depth=0.002), "sign_white")
p.add(text_mesh("DESCONECTADA · NO SE PUEDE BORRAR", 0.022, (0, FY - 0.013, H - 0.18), depth=0.002), "sign_white")
p.add(tbox(0.02, 0.02, 0.4, (-0.36, FY - 0.03, 0.25)), "node_blue")                          # cable de red desconectado
p.add(tbox(0.03, 0.03, 0.04, (-0.36, FY - 0.03, 0.04)), "glass")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CARRITO DE TRANSPORTE DE CINTAS 0.7 x 0.45 x 0.95 (frente -Y)
a = Asset("CarritoCintas", "carrito_cintas.glb")
p = Part("CarritoCintas_Body")
for z in (0.15, 0.5):
    p.add(tbox(0.7, 0.45, 0.025, (0, 0, z)), "metal")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.025, 0.025, 0.45, (sx * 0.33, sy * 0.2, 0.33)), "metal")
        p.add(tcyl(0.045, 0.045, 0.03, (sx * 0.29, sy * 0.17, 0.045), seg=8, axis='X'), "term_black")
p.add(tbox(0.025, 0.025, 0.4, (0.33, 0.2, 0.7)), "metal")
p.add(tbox(0.025, 0.42, 0.025, (0.33, 0, 0.9)), "metal")
p.add(tbox(0.56, 0.38, 0.3, (-0.03, 0, 0.665), bevel=0.012), "tape_orange")               # contenedor
p.add(tbox(0.58, 0.4, 0.04, (-0.03, 0, 0.835)), "tape_orange")
p.add(tbox(0.06, 0.03, 0.07, (-0.03, -0.205, 0.78)), "brass")
p.add(tbox(0.36, 0.006, 0.07, (-0.03, -0.193, 0.64)), "sign_white")
p.add(text_mesh("TRANSPORTE SEGURO", 0.024, (-0.03, -0.197, 0.64), depth=0.002), "term_black")
for i in range(5):                                                                          # cintas en la repisa baja
    p.add(tbox(0.08, 0.3, 0.1, (-0.25 + i * 0.1, 0, 0.215)), "case_black")
a.mesh(p)
ASSETS.append(a)

# ================================================================= LETRERO RPO / RTO 0.9 x 0.5 (origen = espalda, abajo)
a = Asset("LetreroRpoRto", "letrero_rpo_rto.glb")
p = Part("LetreroRpoRto_Body")
p.add(tbox(0.9, 0.012, 0.5, (0, -0.006, 0.25)), "panel_dark")
for k, (sx, big, small, col) in enumerate(((-0.22, "RPO 24 h", "datos que puedes perder", "readout"),
                                           (0.22, "RTO 4 h", "tiempo para volver", "readout_amber"))):
    p.add(text_mesh(big, 0.07, (sx, -0.014, 0.3), depth=0.002), col)
    p.add(text_mesh(small, 0.022, (sx, -0.014, 0.18), depth=0.002), "sign_white")
p.add(tbox(0.004, 0.004, 0.34, (0, -0.014, 0.25)), "node_gray")
p.add(text_mesh("OBJETIVOS DE RECUPERACIÓN", 0.026, (0, -0.014, 0.44), depth=0.002), "sign_white")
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
print("RES_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
