"""Genera los modelos de la Sala fría de "Intruso en la Red": contención del pasillo frío, sistema contra
incendios, carrito de emergencia (crash cart), sensor ambiental y letreros.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_salafria.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_props.py y build_lobby.py (los ejecuta sin exportar y borra sus modelos).

Convenciones (iguales que build_props.py):
- Metros. Blender Z arriba; glTF Y arriba. El frente de cada asset mira a -Y en Blender (+Z en glTF).
- Un nodo raíz vacío con el nombre del asset, con origen en la base y centrado en X/Y.
  Excepción: lo que va en la pared (sensor, letreros) tiene el origen en la base de su ESPALDA.
- `ContencionPuerta`: marco de 2.25 m (X) que cierra un extremo del pasillo frío. `Door_L` y `Door_R`
  son corredizas (se mueven en X, como puerta.glb); su vidrio va en hijos `Door_*_Glass` (WindowGlass).
- `ContencionTecho`: techo de vidrio de 3.2 (X) × 2.25 (Y) con su cara inferior en z = 0 (se coloca a 2.0 m).

Modelos: contencion_puerta, contencion_techo, supresion_incendio, carrito_emergencia, sensor_ambiental,
aviso_comer, aviso_personal.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_SALA_EXPORT = G.get("EXPORT", False)
try:
    _SALA_FILE = os.path.abspath(__file__)
except NameError:
    _SALA_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_salafria.py")
_LOBBY_FILE = os.path.join(os.path.dirname(_SALA_FILE), "build_lobby.py")

_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _LOBBY_FILE
exec(compile(open(_LOBBY_FILE, encoding="utf-8").read(), _LOBBY_FILE, "exec"), G)
G["__file__"] = _SALA_FILE
EXPORT = _SALA_EXPORT
if _blend_out:
    os.environ["BLEND_OUT"] = _blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_SalaFria")
ASSETS = []

MATS["tank_red"] = make_mat("TankRed", "#C8372D", 0.45)
MATS["paper"] = make_mat("Paper", "#FAFAF7", 0.9)
MATS["alert"] = make_mat("Alert", "#E03E3E", 0.6)
MATS["sign_yellow"] = make_mat("SignYellow", "#F5C518", 0.7)
MATS["cold_blue"] = make_mat("ColdBlue", "#4FA3E0", 0.6)


def ring_y(r_out, r_in, depth, center, seg=16, mat_out="alert", mat_in="paper"):
    """aro mirando a -Y: disco exterior y disco interior un poco al frente"""
    cx, cy, cz = center
    return [(tcyl(r_out, r_out, depth, (cx, cy, cz), seg=seg, axis='Y'), mat_out),
            (tcyl(r_in, r_in, depth, (cx, cy - 0.002, cz), seg=seg, axis='Y'), mat_in)]


# ================================================================= CONTENCIÓN: PUERTA CORREDIZA (extremo del pasillo frío)
a = Asset("ContencionPuerta", "contencion_puerta.glb")
W, H = 2.25, 2.0
p = Part("ContencionPuerta_Frame")
for sx in (-1, 1):
    p.add(tbox(0.05, 0.08, H + 0.1, (sx * (W / 2 - 0.025), 0, (H + 0.1) / 2)), "dark")   # postes
p.add(tbox(W, 0.1, 0.1, (0, 0, H + 0.05)), "dark")                                           # cabezal
p.add(tbox(W - 0.1, 0.03, 0.012, (0, 0, 0.006)), "metal")                                    # riel del piso
p.add(text_mesh("PASILLO FRÍO", 0.06, (-0.35, -0.052, H + 0.05), depth=0.004), "paper")
a.mesh(p)
p = Part("ContencionPuerta_Light")
for sy in (-1, 1):
    p.add(tbox(0.3, 0.01, 0.025, (0.75, sy * 0.052, H + 0.05)), "status")
a.mesh(p)
LW = W / 2 - 0.05
for side, sx in (("L", -1), ("R", 1)):
    cx = sx * (LW / 2 + 0.0)
    p = Part(f"Door_{side}")
    p.add(tbox(0.04, 0.03, H - 0.03, (cx - LW / 2 + 0.02, 0.0, (H - 0.03) / 2 + 0.015)), "dark")
    p.add(tbox(0.04, 0.03, H - 0.03, (cx + LW / 2 - 0.02, 0.0, (H - 0.03) / 2 + 0.015)), "dark")
    p.add(tbox(LW, 0.03, 0.05, (cx, 0.0, H - 0.04)), "dark")
    p.add(tbox(LW, 0.032, 0.09, (cx, 0.0, 0.06)), "metal")
    p.add(tbox(0.025, 0.09, 0.5, (cx - sx * (LW / 2 - 0.09), 0.0, 1.0)), "metal")              # jaladera
    p.add(tbox(LW - 0.1, 0.034, 0.05, (cx, 0.0, 1.35)), "cold_blue")                           # franja azul (se ve el vidrio)
    leaf = a.mesh(p, pivot=(cx, 0, 0))
    p = Part(f"Door_{side}_Glass")
    p.add(tbox(LW - 0.08, 0.01, H - 0.17, (cx, 0.0, 0.105 + (H - 0.17) / 2)), "window_glass")
    a.mesh(p, pivot=(cx, 0, 0), parent=leaf)
ASSETS.append(a)

# ================================================================= CONTENCIÓN: TECHO DE VIDRIO 3.2 x 2.25
a = Asset("ContencionTecho", "contencion_techo.glb")
W, D = 3.2, 2.25
p = Part("ContencionTecho_Frame")
for sy in (-1, 1):
    p.add(tbox(W, 0.05, 0.06, (0, sy * (D / 2 - 0.025), 0.03)), "dark")
for i in range(6):
    x = -W / 2 + 0.025 + i * (W - 0.05) / 5
    p.add(tbox(0.04, D, 0.05, (x, 0, 0.025)), "dark")
a.mesh(p)
p = Part("ContencionTecho_Glass")
p.add(tbox(W - 0.04, D - 0.06, 0.01, (0, 0, 0.04)), "window_glass")
a.mesh(p)
ASSETS.append(a)

# ================================================================= SISTEMA CONTRA INCENDIOS (agente limpio) 1.2 x 0.45, ~2.45 m con la tubería
a = Asset("SupresionIncendio", "supresion_incendio.glb")
W, D = 1.2, 0.45
p = Part("SupresionIncendio_Body")
p.add(tbox(W, D, 0.05, (0, 0, 0.025)), "dark")                                                # base
for x in (-0.38, 0.0, 0.38):
    p.add(tcyl(0.16, 0.16, 1.0, (x, 0.02, 0.05 + 0.5), seg=12), "tank_red")                 # cilindro
    p.add(tcyl(0.16, 0.07, 0.12, (x, 0.02, 1.11), seg=12), "tank_red")                      # domo
    p.add(tcyl(0.04, 0.04, 0.1, (x, 0.02, 1.22), seg=8), "dark")                              # válvula
    p.add(tcyl(0.03, 0.03, 0.06, (x, -0.04, 1.2), seg=8, axis='Y'), "metal")                 # manómetro
    p.add(tbox(0.14, 0.01, 0.2, (x, -0.14, 0.75)), "paper")                                  # etiqueta
    p.add(tbox(0.14, 0.011, 0.04, (x, -0.14, 0.82)), "dark")
    p.add(tcyl(0.025, 0.025, 0.16, (x, 0.02, 1.35), seg=6), "metal")                          # al colector
for z in (0.45, 0.85):
    p.add(tbox(W - 0.06, 0.03, 0.04, (0, D / 2 - 0.03, z)), "metal")                          # abrazadera a la pared
p.add(tcyl(0.04, 0.04, W - 0.1, (0, 0.02, 1.43), seg=8, axis='X'), "tank_red")              # colector
p.add(tcyl(0.04, 0.04, 1.05, (0.55, 0.02, 1.43 + 0.52), seg=8), "tank_red")                 # sube al techo
p.add(tbox(0.3, 0.1, 0.36, (-0.38, D / 2 - 0.05, 1.75), bevel=0.01), "tank_red")            # tablero de control
p.add(tbox(0.18, 0.012, 0.08, (-0.38, D / 2 - 0.106, 1.82)), "dark")
p.add(tbox(0.06, 0.02, 0.06, (-0.38, D / 2 - 0.11, 1.66)), "sign_yellow")                    # botón de aborto
p.add(tbox(0.5, 0.01, 0.16, (0.2, D / 2 - 0.006, 1.78)), "sign_yellow")                       # letrero en la pared
p.add(text_mesh("AGENTE LIMPIO", 0.045, (0.2, D / 2 - 0.013, 1.78), depth=0.003), "dark")
a.mesh(p)
p = Part("SupresionIncendio_Lights")
p.add(tbox(0.03, 0.012, 0.03, (-0.44, D / 2 - 0.11, 1.72)), "status")
p.add(tbox(0.03, 0.012, 0.03, (-0.32, D / 2 - 0.11, 1.72)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CARRITO DE EMERGENCIA (crash cart) 0.6 x 0.45
a = Asset("CarritoEmergencia", "carrito_emergencia.glb")
W, D = 0.6, 0.45
p = Part("CarritoEmergencia_Body")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tcyl(0.035, 0.035, 0.03, (sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), 0.035), seg=8, axis='X'), "port")  # rueditas
        p.add(tbox(0.03, 0.03, 0.82, (sx * (W / 2 - 0.03), sy * (D / 2 - 0.03), 0.07 + 0.41)), "metal")             # postes
for z in (0.12, 0.5, 0.86):
    p.add(tbox(W, D, 0.025, (0, 0, z)), "dark")                                               # repisas
p.add(tbox(0.4, 0.3, 0.12, (0, 0.02, 0.19)), "body")                                          # KVM / UPS pequeña
p.add(tbox(0.36, 0.25, 0.08, (0.03, 0, 0.55)), "metal")                                       # caja de cables
p.add(tcyl(0.06, 0.06, 0.05, (-0.18, 0.05, 0.55), seg=8), "cable_blue")                      # rollo de cable
p.add(tbox(0.42, 0.14, 0.018, (0, -0.1, 0.882)), "port")                                      # teclado
p.add(tbox(0.06, 0.08, 0.02, (0.24, -0.1, 0.882)), "dark")                                    # ratón
p.add(tbox(0.04, 0.04, 0.3, (0, 0.16, 0.86 + 0.15)), "dark")                                  # brazo del monitor
p.add(tbox(0.46, 0.04, 0.3, (0, 0.13, 1.25), bevel=0.006), "dark")                            # monitor
p.add(tbox(0.3, 0.02, 0.04, (0, -D / 2 + 0.01, 0.95)), "metal")                               # manija para empujar
a.mesh(p)
p = Part("CarritoEmergencia_Screen")
p.add(tplane_front(0.42, 0.26, (0, 0.108, 1.25)), "screen")
a.mesh(p, pivot=(0, 0.108, 1.25), uv_front=(0.42, 0.26))
ASSETS.append(a)

# ================================================================= SENSOR AMBIENTAL de pared 0.46 x 0.3 (origen en la espalda)
a = Asset("SensorAmbiental", "sensor_ambiental.glb")
W, H, T = 0.46, 0.3, 0.04
p = Part("SensorAmbiental_Body")
p.add(tbox(W, T, H, (0, -T / 2, H / 2), bevel=0.008), "body")
p.add(tbox(W - 0.05, 0.006, H - 0.05, (0, -T - 0.002, H / 2)), "port")                       # pantalla
a.mesh(p)
p = Part("SensorAmbiental_Lights")                                                           # dígitos encendidos
p.add(text_mesh("22.0°C", 0.09, (0.01, -T - 0.007, H / 2 + 0.035), depth=0.003), "status")
p.add(text_mesh("HR 45%", 0.045, (0.01, -T - 0.007, H / 2 - 0.07), depth=0.003), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= AVISO «PROHIBIDO COMER Y BEBER» 0.4 x 0.55 (origen en la espalda)
a = Asset("AvisoComer", "aviso_comer.glb")
W, H, T = 0.4, 0.55, 0.012
p = Part("AvisoComer_Body")
p.add(tbox(W, T, H, (0, -T / 2, H / 2)), "paper")
for bm, m in ring_y(0.15, 0.12, 0.006, (0, -T - 0.003, H - 0.19)):
    p.add(bm, m)
p.add(tbox(0.09, 0.009, 0.11, (0, -T - 0.009, H - 0.2)), "dark")                              # taza
p.add(tbox(0.03, 0.009, 0.05, (0.06, -T - 0.009, H - 0.19)), "dark")
bm = tbox(0.3, 0.008, 0.03, (0, 0, 0))
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(45), 3, 'Y'))
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((0, -T - 0.012, H - 0.19)))
p.add(bm, "alert")                                                                            # diagonal
p.add(text_mesh("PROHIBIDO", 0.045, (0, -T - 0.003, 0.14), depth=0.003), "alert")
p.add(text_mesh("COMER Y BEBER", 0.035, (0, -T - 0.003, 0.075), depth=0.003), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= AVISO «SOLO PERSONAL AUTORIZADO» 0.5 x 0.32 (origen en la espalda)
a = Asset("AvisoPersonal", "aviso_personal.glb")
W, H, T = 0.5, 0.32, 0.012
p = Part("AvisoPersonal_Body")
p.add(tbox(W, T, H, (0, -T / 2, H / 2)), "sign_yellow")
p.add(tbox(W - 0.03, 0.004, H - 0.03, (0, -T - 0.001, H / 2)), "dark")
p.add(tbox(W - 0.05, 0.005, H - 0.05, (0, -T - 0.003, H / 2)), "sign_yellow")
p.add(tbox(0.07, 0.008, 0.06, (-0.17, -T - 0.007, H / 2 - 0.02)), "dark")                     # candado
for bm, m in ring_y(0.03, 0.018, 0.006, (-0.17, -T - 0.006, H / 2 + 0.03), seg=10, mat_out="dark", mat_in="sign_yellow"):
    p.add(bm, m)
p.add(text_mesh("SOLO PERSONAL", 0.04, (0.05, -T - 0.006, H / 2 + 0.035), depth=0.003), "dark")
p.add(text_mesh("AUTORIZADO", 0.04, (0.05, -T - 0.006, H / 2 - 0.035), depth=0.003), "dark")
a.mesh(p)
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: en fila
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 3) * 2.6, 0, 0))

SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("SALA_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
