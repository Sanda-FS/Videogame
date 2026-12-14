"""Genera los modelos de la Bóveda de "Intruso en la Red": cámaras, detector de movimiento, extintor de CO2, bitácora,
trituradora y caja de destrucción segura, letrero de la regla de dos personas, caja de llaves con PIN, mesa de
ceremonia de llaves, marco de puerta de bóveda y cinta amarilla y negra en el piso.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_boveda.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_office.py (que trae los de build_lobby.py y build_props.py): los ejecuta sin
exportar y borra sus modelos.

Convenciones (iguales que build_props.py): metros, Blender Z arriba, frente a -Y en Blender (+Z en glTF), nodo raíz
con el nombre del asset y origen en la base. Lo que va en la pared tiene el origen en la base de su ESPALDA.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_BOV_EXPORT = G.get("EXPORT", False)
try:
    _BOV_FILE = os.path.abspath(__file__)
except NameError:
    _BOV_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_boveda.py")
_BOV_OFFICE = os.path.join(os.path.dirname(_BOV_FILE), "build_office.py")

_bov_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _BOV_OFFICE
exec(compile(open(_BOV_OFFICE, encoding="utf-8").read(), _BOV_OFFICE, "exec"), G)
G["__file__"] = _BOV_FILE
EXPORT = _BOV_EXPORT
if _bov_blend_out:
    os.environ["BLEND_OUT"] = _bov_blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Boveda")
ASSETS = []

# --- materiales nuevos ---
MATS["tape_y"] = make_mat("TapeYellow", "#F5C518", 0.6)
MATS["tape_k"] = make_mat("TapeBlack", "#1E1F22", 0.7)
MATS["sign_red"] = make_mat("SignRed", "#C62828", 0.6)
MATS["sign_white"] = make_mat("SignWhite", "#FAFAF7", 0.7)
MATS["ext_red"] = make_mat("ExtRed", "#C8102E", 0.4)
MATS["vault"] = make_mat("VaultSteel", "#8E969E", 0.35)
MATS["vault_dark"] = make_mat("VaultSteelDark", "#4C535B", 0.4)
MATS["brass"] = make_mat("Brass", "#C9A227", 0.35)
MATS["led_red"] = make_mat("LedRed", "#FF2B2B", 0.4, emit=3.0)
MATS["wax"] = make_mat("WaxSeal", "#A3161A", 0.5)
MATS["bin_blue"] = make_mat("BinBlue", "#2F4A6B", 0.6)
MATS["node_blue"] = make_mat("NodeBlue", "#3D6FD1", 0.6)
MATS["node_red"] = make_mat("NodeRed", "#D9534F", 0.6)
MATS["node_teal"] = make_mat("NodeTeal", "#2AA59A", 0.6)


def flat_text(body, size, center, depth=0.002):
    """texto acostado en el piso (lo lee quien lo mira desde -Y)"""
    bm = text_mesh(body, size, (0, 0, 0), depth=depth)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(center))
    return bm


def tape_run(p, x0, y0, x1, y1, width=0.08, seg=0.15, z=0.003):
    """cinta amarilla y negra recta (en el piso) de (x0, y0) a (x1, y1)"""
    L = math.hypot(x1 - x0, y1 - y0)
    n = max(1, round(L / seg))
    ang = math.atan2(y1 - y0, x1 - x0)
    for i in range(n):
        t = (i + 0.5) / n
        bm = tbox(L / n, width, z, (0, 0, 0))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Z'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z / 2)))
        p.add(bm, "tape_y" if i % 2 == 0 else "tape_k")


# ================================================================= CÁMARA DE SEGURIDAD (origen = placa en la pared, a la altura del soporte)
a = Asset("CamaraSeg", "camara_seg.glb")
p = Part("CamaraSeg_Body")
p.add(tbox(0.1, 0.02, 0.14, (0, -0.01, 0)), "body")                                      # placa
p.add(tbox(0.03, 0.16, 0.03, (0, -0.1, 0)), "body")                                      # brazo
bm = tbox(0.09, 0.24, 0.09, (0, 0, 0), bevel=0.01)                                        # cuerpo, inclinado hacia abajo
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-25), 3, 'X'))
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0, -0.25, -0.03)))
p.add(bm, "body")
bm = tbox(0.11, 0.26, 0.012, (0, 0, 0))                                                   # visera
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-25), 3, 'X'))
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0, -0.27, 0.025)))
p.add(bm, "body")
bm = tcyl(0.03, 0.03, 0.012, (0, 0, 0), seg=10, axis='Y')                                 # lente
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-25), 3, 'X'))
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0, -0.368, -0.078)))
p.add(bm, "dark")
a.mesh(p)
l = Part("CamaraSeg_Led")
l.add(tbox(0.014, 0.01, 0.014, (0.03, -0.36, -0.045)), "led_red")
a.mesh(l)
ASSETS.append(a)

# ================================================================= DETECTOR DE MOVIMIENTO (origen = espalda, centro)
a = Asset("DetectorMov", "detector_mov.glb")
p = Part("DetectorMov_Body")
p.add(tbox(0.09, 0.05, 0.12, (0, -0.025, 0), bevel=0.008), "sign_white")
p.add(tbox_tilt(0.07, 0.02, 0.06, (0, -0.055, -0.045), tilt_x=-20), "dark")              # ventana
p.add(tbox(0.01, 0.006, 0.01, (0.03, -0.052, 0.04)), "led_red")
a.mesh(p)
ASSETS.append(a)

# ================================================================= EXTINTOR DE CO2 en el piso, con letrero (origen = espalda, en el piso)
a = Asset("ExtintorCO2", "extintor_co2.glb")
p = Part("ExtintorCO2_Body")
p.add(tbox(0.3, 0.3, 0.03, (0, -0.16, 0.015)), "dark")                                   # base
p.add(tcyl(0.09, 0.09, 0.62, (0, -0.16, 0.34), seg=10), "ext_red")
p.add(tcyl(0.09, 0.04, 0.07, (0, -0.16, 0.685), seg=10), "ext_red")
p.add(tcyl(0.092, 0.092, 0.12, (0, -0.16, 0.45), seg=10), "sign_white")                 # banda
p.add(text_mesh("CO2", 0.06, (0, -0.255, 0.45), depth=0.004), "tape_k")
p.add(tcyl(0.022, 0.022, 0.06, (0, -0.16, 0.74), seg=6), "dark")                         # válvula
p.add(tbox(0.14, 0.03, 0.02, (0.03, -0.16, 0.78)), "dark")                               # manija
p.add(tbox(0.02, 0.02, 0.38, (0.11, -0.16, 0.55)), "dark")                               # manguera
p.add(tcyl(0.025, 0.06, 0.18, (0.11, -0.16, 0.28), seg=8), "dark")                       # corneta
p.add(tbox(0.3, 0.01, 0.3, (0, -0.005, 1.35)), "sign_red")                               # letrero de pared
p.add(text_mesh("EXTINTOR", 0.045, (0, -0.012, 1.41), depth=0.002), "sign_white")
p.add(text_mesh("CO2", 0.08, (0, -0.012, 1.29), depth=0.002), "sign_white")
a.mesh(p)
ASSETS.append(a)

# ================================================================= BITÁCORA DE ACCESO (atril, frente -Y)
a = Asset("Bitacora", "bitacora.glb")
p = Part("Bitacora_Body")
p.add(tbox(0.42, 0.36, 0.03, (0, 0, 0.015)), "dark")
p.add(tbox(0.08, 0.08, 0.95, (0, 0.04, 0.5)), "vault_dark")
p.add(tbox_tilt(0.5, 0.38, 0.03, (0, 0, 1.0), tilt_x=18), "wood")                       # atril inclinado
p.add(tbox_tilt(0.2, 0.28, 0.012, (-0.105, -0.005, 1.035), tilt_x=18), "paper")          # libro abierto
p.add(tbox_tilt(0.2, 0.28, 0.012, (0.105, -0.005, 1.035), tilt_x=18), "paper")
for i in range(6):                                                                          # renglones con firmas
    yy = -0.1 + i * 0.04
    p.add(tbox_tilt(0.15, 0.004, 0.003, (-0.105, yy, 1.045 + yy * 0.33), tilt_x=18), "tape_k")
    if i < 4:
        p.add(tbox_tilt(0.12, 0.004, 0.003, (0.1, yy, 1.045 + yy * 0.33), tilt_x=18), "tape_k")
p.add(tbox_tilt(0.012, 0.14, 0.012, (0.15, -0.06, 1.06), tilt_x=18), "node_blue" if "node_blue" in MATS else "dark")  # pluma
for k in range(5):                                                                          # cadenita
    p.add(tbox(0.006, 0.02, 0.006, (0.23, 0.02 - k * 0.018, 1.0 - k * 0.012)), "metal")
p.add(tbox(0.36, 0.01, 0.1, (0, -0.2, 0.93)), "sign_red")
p.add(text_mesh("BITÁCORA DE ACCESO", 0.032, (0, -0.207, 0.93), depth=0.002), "sign_white")
a.mesh(p)
ASSETS.append(a)

# ================================================================= DESTRUCCIÓN SEGURA: trituradora + caja con candado y discos (1.0 x 0.5, frente -Y)
a = Asset("DestruccionSegura", "destruccion_segura.glb")
p = Part("DestruccionSegura_Body")
x = -0.27                                                                                    # trituradora
p.add(tbox(0.4, 0.32, 0.55, (x, 0, 0.275), bevel=0.01), "vault_dark")
p.add(tbox(0.42, 0.34, 0.12, (x, 0, 0.61), bevel=0.01), "dark")
p.add(tbox(0.26, 0.02, 0.008, (x, 0, 0.672)), "tape_k")                                     # ranura
p.add(tbox(0.04, 0.006, 0.02, (x + 0.15, -0.172, 0.62)), "status")
p.add(tbox(0.2, 0.004, 0.2, (x, -0.162, 0.3)), "glass")                                    # ventanita con tiras de papel
for i in range(5):
    p.add(tbox(0.012, 0.006, 0.16, (x - 0.07 + i * 0.035, -0.158, 0.28)), "paper")
x = 0.25                                                                                     # caja de destrucción segura
p.add(tbox(0.46, 0.46, 0.85, (x, 0, 0.425), bevel=0.012), "bin_blue")
p.add(tbox(0.2, 0.03, 0.01, (x, -0.05, 0.855)), "tape_k")                                  # ranura
p.add(tbox(0.06, 0.03, 0.08, (x, -0.235, 0.7)), "brass")                                   # candado
p.add(tbox(0.36, 0.006, 0.16, (x, -0.232, 0.45)), "sign_white")
p.add(text_mesh("DESTRUCCIÓN", 0.04, (x, -0.236, 0.48), depth=0.002), "sign_red")
p.add(text_mesh("SEGURA", 0.04, (x, -0.236, 0.42), depth=0.002), "sign_red")
for k in range(3):                                                                          # discos viejos encima
    p.add(tbox(0.1, 0.145, 0.026, (x - 0.1 + k * 0.11, 0.08, 0.865 + 0.0), bevel=0.003), "metal")
    p.add(tbox(0.06, 0.004, 0.012, (x - 0.1 + k * 0.11, 0.006, 0.865)), "paper")
a.mesh(p)
ASSETS.append(a)

# ================================================================= LETRERO «REGLA DE DOS PERSONAS» 0.6 x 0.45 (origen = espalda, abajo)
a = Asset("LetreroDosPersonas", "letrero_dos_personas.glb")
p = Part("LetreroDosPersonas_Body")
p.add(tbox(0.6, 0.01, 0.45, (0, -0.005, 0.225)), "sign_white")
p.add(tbox(0.6, 0.012, 0.11, (0, -0.006, 0.395)), "sign_red")
p.add(text_mesh("REGLA DE DOS PERSONAS", 0.034, (0, -0.014, 0.395), depth=0.002), "sign_white")
for sx in (-0.07, 0.07):                                                                    # dos monitos
    p.add(tcyl(0.03, 0.03, 0.006, (sx, -0.012, 0.29), seg=10, axis='Y'), "tape_k")
    p.add(tbox(0.06, 0.006, 0.1, (sx, -0.012, 0.21)), "tape_k")
    p.add(tbox(0.022, 0.006, 0.06, (sx - 0.018, -0.012, 0.13)), "tape_k")
    p.add(tbox(0.022, 0.006, 0.06, (sx + 0.018, -0.012, 0.13)), "tape_k")
p.add(text_mesh("NUNCA ENTRES SOLO", 0.026, (0, -0.012, 0.055), depth=0.002), "sign_red")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CAJA DE LLAVES CON PIN 0.5 x 0.12 x 0.6 (origen = espalda, abajo)
a = Asset("CajaLlaves", "caja_llaves.glb")
p = Part("CajaLlaves_Body")
p.add(tbox(0.5, 0.1, 0.6, (0, -0.05, 0.3), bevel=0.006), "vault")
p.add(tbox(0.4, 0.006, 0.5, (-0.035, -0.1, 0.3)), "vault_dark")                           # fondo
for r in range(3):
    for c in range(4):
        cx, cz = -0.17 + c * 0.09, 0.47 - r * 0.15
        p.add(tbox(0.008, 0.02, 0.008, (cx, -0.105, cz)), "metal")                         # gancho
        p.add(tbox(0.018, 0.006, 0.05, (cx, -0.112, cz - 0.035)), "brass")                 # llave
        if (r * 4 + c) % 5 != 3:
            p.add(tbox(0.03, 0.004, 0.022, (cx, -0.115, cz - 0.075)), ("tape_y", "node_red", "node_blue", "node_teal")[(r + c) % 4] if "node_red" in MATS else "tape_y")
        else:
            p.add(tbox(0.018, 0.004, 0.05, (cx, -0.106, cz - 0.035)), "vault_dark")          # hueco: llave prestada
for sz in (-1, 1):                                                                          # marco de la puerta (abierta al frente)
    p.add(tbox(0.42, 0.012, 0.02, (-0.035, -0.12, 0.3 + sz * 0.25)), "vault_dark")
    p.add(tbox(0.02, 0.012, 0.52, (-0.035 + sz * 0.21, -0.12, 0.3)), "vault_dark")
p.add(tbox(0.07, 0.01, 0.12, (0.2, -0.105, 0.33)), "dark")                                # teclado
for r in range(4):
    for c in range(3):
        p.add(tbox(0.014, 0.004, 0.014, (0.18 + c * 0.02, -0.112, 0.37 - r * 0.022)), "metal")
p.add(tbox(0.012, 0.004, 0.01, (0.2, -0.112, 0.4)), "led_red")
a.mesh(p)
ASSETS.append(a)

# ================================================================= MESA DE CEREMONIA DE LLAVES 1.4 x 0.8 (frente -Y = lado de las sillas)
a = Asset("MesaCeremonia", "mesa_ceremonia.glb")
W, D, H = 1.4, 0.8, 0.75
p = Part("MesaCeremonia_Body")
p.add(tbox(W, D, 0.04, (0, 0, H - 0.02)), "vault")
for sx in (-1, 1):
    p.add(tbox(0.06, D - 0.1, H - 0.04, (sx * (W / 2 - 0.08), 0, (H - 0.04) / 2)), "vault_dark")
p.add(tbox(0.34, 0.24, 0.015, (-0.2, 0.05, H + 0.008)), "dark")                          # laptop (sin red)
p.add(tbox_tilt(0.34, 0.012, 0.22, (-0.2, 0.17, H + 0.015), tilt_x=-12), "dark")
p.add(tbox(0.5, 0.02, 0.02, (0.05, 0.25, H + 0.01)), "cable_blue" if "cable_blue" in MATS else "dark")   # cable de red desconectado
p.add(tbox(0.03, 0.025, 0.02, (0.31, 0.25, H + 0.012)), "glass")
p.add(tbox(0.12, 0.08, 0.06, (0.36, 0.2, H + 0.03)), "tape_y")                            # tarjetita «SIN RED»
p.add(text_mesh("SIN RED", 0.022, (0.36, 0.158, H + 0.03), depth=0.002), "tape_k")
p.add(tbox(0.24, 0.16, 0.008, (0.22, -0.12, H + 0.004)), "paper")                        # sobre sellado
p.add(tcyl(0.025, 0.025, 0.006, (0.22, -0.12, H + 0.01), seg=10), "wax")
for k in range(2):                                                                          # dos tarjetas inteligentes
    p.add(tbox(0.085, 0.054, 0.004, (0.45 + k * 0.1, -0.2, H + 0.002)), "node_blue" if "node_blue" in MATS else "metal")
    p.add(tbox(0.016, 0.012, 0.002, (0.43 + k * 0.1, -0.2, H + 0.005)), "brass")
p.add(tbox(0.2, 0.25, 0.12, (-0.52, -0.05, H + 0.06), bevel=0.01), "vault_dark")          # cajita fuerte
p.add(tcyl(0.025, 0.025, 0.01, (-0.52, -0.178, H + 0.06), seg=10, axis='Y'), "brass")
bm = tbox(0.3, 0.004, 0.1, (0, 0, 0))                                                      # letrero de mesa (tienda)
for sgn in (1, -1):
    b2 = bm.copy()
    bmesh.ops.rotate(b2, verts=b2.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(20 * sgn), 3, 'X'))
    bmesh.ops.translate(b2, verts=b2.verts, vec=Vector((0, -0.25 + sgn * 0.017, H + 0.047)))
    p.add(b2, "sign_white")
bm.free()
p.add(text_mesh("CEREMONIA DE LLAVES", 0.02, (0, -0.29, H + 0.05), depth=0.002), "sign_red")
a.mesh(p)
s = Part("MesaCeremonia_Screen")
s.add(tplane_front(0.3, 0.18, (0, 0, 0)), "screen")
sc = a.mesh(s, pivot=(0, 0, 0), uv_front=(0.3, 0.18))
sc.location = Vector((-0.2, 0.1615, H + 0.12))
sc.rotation_euler.x = math.radians(12)
ASSETS.append(a)

# ================================================================= MARCO DE PUERTA DE BÓVEDA (va sobre una puerta de 1 m; origen = cara del muro, abajo)
a = Asset("PuertaBoveda", "puerta_boveda.glb")
p = Part("PuertaBoveda_Body")
for sx in (-1, 1):
    p.add(tbox(0.24, 0.1, 2.14, (sx * 0.68, -0.05, 1.07), bevel=0.01), "vault")             # jambas gruesas
    for k in range(6):                                                                       # pernos
        p.add(tcyl(0.022, 0.022, 0.03, (sx * 0.68, -0.11, 0.2 + k * 0.35), seg=8, axis='Y'), "vault_dark")
p.add(tbox(1.6, 0.1, 0.3, (0, -0.05, 2.29), bevel=0.01), "vault")                         # cabezal
p.add(tbox(1.3, 0.01, 0.2, (0, -0.105, 2.29)), "sign_red")
p.add(text_mesh("BÓVEDA · ACCESO RESTRINGIDO", 0.05, (0, -0.112, 2.32), depth=0.002), "sign_white")
p.add(text_mesh("SOLO PERSONAL AUTORIZADO", 0.032, (0, -0.112, 2.24), depth=0.002), "sign_white")
# volante en la jamba derecha
WX, WZ = 0.68, 1.15
p.add(tcyl(0.035, 0.035, 0.05, (WX, -0.13, WZ), seg=10, axis='Y'), "brass")
for k in range(4):
    ang = k * math.pi / 4
    bm = tbox(0.2, 0.014, 0.014, (0, 0, 0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((WX, -0.15, WZ)))
    p.add(bm, "brass")
for k in range(16):                                                                         # aro
    a0, a1 = k * math.pi / 8, (k + 1) * math.pi / 8
    x0, z0, x1, z1 = math.cos(a0) * 0.1, math.sin(a0) * 0.1, math.cos(a1) * 0.1, math.sin(a1) * 0.1
    bm = tbox(math.hypot(x1 - x0, z1 - z0) + 0.004, 0.016, 0.016, (0, 0, 0))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.atan2(z1 - z0, x1 - x0), 3, 'Y'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((WX + (x0 + x1) / 2, -0.15, WZ + (z0 + z1) / 2)))
    p.add(bm, "brass")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CINTA EN LA ENTRADA 1.6 x 0.3 + «ALTO · MUESTRA TU GAFETE» pintado (origen = centro de la franja)
a = Asset("CintaEntrada", "cinta_entrada.glb")
p = Part("CintaEntrada_Body")
n = 12
for i in range(n):                                                                          # franjas diagonales (rombos)
    x0 = -0.8 + i * (1.6 / n)
    bm = tbox(1.6 / n, 0.3, 0.003, (x0 + 0.8 / n, 0, 0.0015))
    for v in bm.verts:
        v.co.x += v.co.y * 0.35
    p.add(bm, "tape_y" if i % 2 == 0 else "tape_k")
p.add(tbox(1.72, 0.3, 0.002, (0, 0, 0.001)), "tape_y")                                    # relleno (tapa las puntas)
p.add(flat_text("ALTO · MUESTRA TU GAFETE", 0.09, (0, 0.55, 0.002)), "tape_y")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CINTA ALREDEDOR DE LAS CAJAS FUERTES Y EL HSM 6.6 x 1.3 (origen = centro)
a = Asset("CintaMarco", "cinta_marco.glb")
p = Part("CintaMarco_Body")
CW, CD = 6.6, 1.3
tape_run(p, -CW / 2, -CD / 2, CW / 2, -CD / 2)
tape_run(p, -CW / 2, CD / 2, CW / 2, CD / 2)
tape_run(p, -CW / 2, -CD / 2, -CW / 2, CD / 2)
tape_run(p, CW / 2, -CD / 2, CW / 2, CD / 2)
p.add(flat_text("ZONA RESTRINGIDA", 0.16, (0, -CD / 2 - 0.18, 0.002)), "tape_y")
a.mesh(p)
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: en fila
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 5) * 1.6, 0, 0))

SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("BOV_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
