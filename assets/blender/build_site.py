"""Genera los modelos del "site" (centro de datos) de "Intruso en la Red" en la escena de Blender.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models):
    MODELS_DIR="<carpeta>" blender -b --factory-startup --python-expr "EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_site.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza los helpers y materiales de build_props.py (lo ejecuta con EXPORT=False y luego borra sus
props de la escena), así que la paleta y los nombres de material son exactamente los mismos.
Este script NO exporta los props de build_props.py: solo los .glb de abajo.

Convenciones (iguales que build_props.py):
- Metros. Blender Z arriba; glTF Y arriba. El frente de cada asset mira a -Y en Blender (+Z en glTF).
- Un nodo raíz vacío con el nombre del asset, con origen en la base y centrado en X/Y.
  Excepción `PisoTecnico`: cara superior en Z=0 y la losa hacia abajo, igual que `Piso`.
- Materiales que el código busca por nombre: `StatusLight` (luces), `Screen` (pantallas, UV 0-1).
- `Torniquete`: `Gate_L` y `Gate_R` tienen el origen en la bisagra; se abren girando en el eje vertical.

Modelos: crac, ups, torniquete, recepcion, piso_tecnico, dispositivo, disco, generador, extintor.
"""
import bpy, os

G = globals()
_EXPORT = G.get("EXPORT", False)
try:
    _SITE_FILE = os.path.abspath(__file__)
except NameError:
    _SITE_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_site.py")
_PROPS_FILE = os.path.join(os.path.dirname(_SITE_FILE), "build_props.py")

# --- helpers y materiales de build_props.py (sin exportar sus props) ---
G["EXPORT"] = False
G["__file__"] = _PROPS_FILE
exec(compile(open(_PROPS_FILE, encoding="utf-8").read(), _PROPS_FILE, "exec"), G)
G["__file__"] = _SITE_FILE
EXPORT = _EXPORT

for _x in ASSETS:                       # quita de la escena los props de build_props.py
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Site")        # Asset() crea sus colecciones aquí
ASSETS = []

MATS["ext_red"] = make_mat("ExtRed", "#D9483B", 0.45)   # solo el extintor


def screen(a, name, w, h, center, parent):
    """pantalla `Screen` (plano mirando a -Y, UV 0-1) como hijo de `parent`"""
    p = Part(name).add(tplane_front(w, h, center), "screen")
    return a.mesh(p, pivot=center, parent=parent, uv_front=(w, h))


# ================================================================= CRAC (aire de precisión) 1.8 x 0.9 x 2.0
a = Asset("Crac", "crac.glb")
W, D, H = 1.8, 0.9, 2.0
FY = -D / 2                                                                                 # cara frontal
p = Part("Crac_Body")
p.add(tbox(W - 0.04, D - 0.04, 0.08, (0, 0, 0.04)), "dark")                                 # zócalo
p.add(tbox(W, D, H - 0.08, (0, 0, 0.08 + (H - 0.08) / 2), bevel=0.01), "metal")             # gabinete
p.add(tbox(W - 0.2, D - 0.2, 0.01, (0, 0, H + 0.005)), "port")                              # rejilla superior (retorno)
DX = (W - 0.04) / 3
for i in (-1, 0, 1):                                                                         # 3 puertas
    x = i * DX
    p.add(tbox(DX - 0.016, 0.02, 1.34, (x, FY - 0.008, 0.79), bevel=0.004), "body")
    p.add(tbox(0.025, 0.03, 0.22, (x + DX / 2 - 0.06, FY - 0.025, 0.85)), "dark")           # manija
    for z in (0.2, 0.26, 0.32):
        p.add(tbox(0.36, 0.008, 0.025, (x, FY - 0.019, z)), "port")                        # ranuras bajas
p.add(tbox(W - 0.1, 0.02, 0.4, (0, FY - 0.002, 1.73)), "port")                              # hueco de rejillas
for i in range(7):
    p.add(tbox(W - 0.14, 0.03, 0.02, (0, FY - 0.012, 1.565 + i * 0.055)), "metal")          # lamas
SX, SZ = -DX, 1.2
p.add(tbox(0.3, 0.012, 0.2, (SX, FY - 0.024, SZ), bevel=0.003), "dark")                     # marco de la pantalla
body = a.mesh(p)
screen(a, "Crac_Screen", 0.24, 0.15, (SX, FY - 0.0305, SZ), body)
p = Part("Crac_Lights")
p.add(tbox(0.2, 0.01, 0.015, (SX, FY - 0.023, SZ - 0.13)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= UPS + banco de baterías 1.6 x 0.8 x 1.9
a = Asset("Ups", "ups.glb")
W, D, H = 1.6, 0.8, 1.9
FY = -D / 2
p = Part("Ups_Body")
for cx in (-0.4, 0.4):                                                                       # 2 gabinetes
    p.add(tbox(0.75, D - 0.04, 0.07, (cx, 0, 0.035)), "port")                               # zócalo
    p.add(tbox(0.79, D, H - 0.07, (cx, 0, 0.07 + (H - 0.07) / 2), bevel=0.01), "dark")      # gabinete
    p.add(tbox(0.6, D - 0.2, 0.01, (cx, 0, H + 0.005)), "port")                             # ventilación superior
    p.add(tbox(0.71, 0.02, 1.7, (cx, FY - 0.008, 0.97), bevel=0.004), "metal")              # puerta
    hx = cx + 0.3 if cx < 0 else cx - 0.3
    p.add(tbox(0.025, 0.03, 0.26, (hx, FY - 0.025, 1.0)), "dark")                           # manija
# gabinete izquierdo: módulo UPS
UX, SZ = -0.4, 1.45
p.add(tbox(0.36, 0.012, 0.24, (UX, FY - 0.024, SZ), bevel=0.003), "dark")                   # marco LCD
for i in range(4):
    p.add(tbox(0.045, 0.012, 0.03, (UX - 0.09 + i * 0.06, FY - 0.024, 1.27)), "dark")       # botones
for i in range(6):
    p.add(tbox(0.5, 0.008, 0.02, (UX, FY - 0.019, 0.25 + i * 0.06)), "port")                # rejilla baja
# gabinete derecho: baterías (líneas de bandejas + aviso de alto voltaje)
BX = 0.4
for i in range(5):
    p.add(tbox(0.6, 0.008, 0.012, (BX, FY - 0.019, 0.35 + i * 0.25)), "port")
p.add(tbox(0.15, 0.008, 0.13, (BX - 0.1, FY - 0.019, 1.62)), "hazard")                      # placa de aviso
p.add(tbox(0.05, 0.004, 0.07, (BX - 0.1, FY - 0.024, 1.62)), "dark")
body = a.mesh(p)
screen(a, "Ups_Screen", 0.3, 0.19, (UX, FY - 0.0305, SZ), body)
p = Part("Ups_Lights")
p.add(tbox(0.3, 0.01, 0.02, (UX, FY - 0.023, SZ + 0.17)), "status")                         # barra sobre el LCD
for i in range(4):
    p.add(tbox(0.06, 0.01, 0.025, (BX + 0.12, FY - 0.023, 1.53 + i * 0.045)), "status")     # nivel de carga
a.mesh(p)
ASSETS.append(a)

# ================================================================= TORNIQUETE (puertas batientes) 1.0 x 0.4 x 1.0
a = Asset("Torniquete", "torniquete.glb")
PW, PD, PH = 0.2, 0.4, 1.0
p = Part("Torniquete_Body")
for sx in (-1, 1):                                                                           # 2 pedestales
    x = sx * 0.4
    p.add(tbox(PW - 0.02, PD - 0.02, 0.04, (x, 0, 0.02)), "dark")                           # zócalo
    p.add(tbox(PW, PD, 0.93, (x, 0, 0.04 + 0.465), bevel=0.01), "body")                     # cuerpo
    p.add(tbox(PW + 0.01, PD + 0.01, 0.03, (x, 0, PH - 0.015), bevel=0.005), "dark")        # tapa
    p.add(tbox(0.006, PD - 0.06, 0.5, (sx * (0.4 - PW / 2 - 0.001), 0, 0.62)), "metal")  # franja interior
READERS = ((0.4, -1), (-0.4, 1))                                                             # entrada (frente) y salida (atrás)
for x, sy in READERS:
    y = sy * (PD / 2 + 0.0125)
    p.add(tbox(0.12, 0.025, 0.16, (x, y, 0.8), bevel=0.004), "dark")                        # lector de tarjeta
    p.add(tbox(0.07, 0.006, 0.06, (x, y + sy * 0.0145, 0.78)), "body")                      # zona de la tarjeta
a.mesh(p)
p = Part("Torniquete_Lights")
for x, sy in READERS:
    p.add(tbox(0.08, 0.008, 0.015, (x, sy * (PD / 2 + 0.029), 0.855)), "status")
a.mesh(p)
HX, LEAF = 0.285, 0.27                                                                       # bisagra y largo de la hoja
for side, sx in (("L", -1), ("R", 1)):
    p = Part(f"Gate_{side}")
    hinge = (sx * HX, 0, 0)
    cx = sx * (HX - LEAF / 2)
    p.add(tbox(0.03, 0.04, 0.56, (sx * HX, 0, 0.65)), "dark")                               # poste de bisagra
    p.add(tbox(LEAF, 0.02, 0.5, (cx, 0, 0.65)), "glass")                                    # hoja
    p.add(tbox(LEAF, 0.03, 0.02, (cx, 0, 0.91)), "metal")                                   # canto superior
    a.mesh(p, pivot=hinge)
ASSETS.append(a)

# ================================================================= RECEPCION 2.4 x 0.9 x 1.1 (monitor de registro hacia el frente)
a = Asset("Recepcion", "recepcion.glb")
p = Part("Recepcion_Desk")
p.add(tbox(2.3, 0.8, 0.06, (0, 0.03, 0.03)), "dark")                                        # zócalo
p.add(tbox(2.36, 0.06, 1.0, (0, -0.36, 0.56)), "body")                                      # panel frontal
p.add(tbox(2.3, 0.012, 0.1, (0, -0.395, 0.78)), "wood")                                     # franja de madera
for sx in (-1, 1):
    p.add(tbox(0.06, 0.84, 1.0, (sx * 1.15, 0.03, 0.56)), "body")                           # costados
p.add(tbox(2.4, 0.3, 0.04, (0, -0.3, 1.08), bevel=0.008), "wood")                           # repisa alta (visitas)
p.add(tbox(2.24, 0.6, 0.04, (0, 0.15, 0.74), bevel=0.006), "wood")                          # mesa de trabajo
p.add(tbox(0.45, 0.5, 0.66, (-0.85, 0.18, 0.39)), "body")                                   # cajonera
for z in (0.25, 0.5):
    p.add(tbox(0.4, 0.012, 0.2, (-0.85, 0.436, z)), "metal")                                # cajones (lado del personal)
p.add(tbox(0.46, 0.16, 0.02, (0.1, 0.25, 0.77), bevel=0.005), "dark")                       # teclado
a.mesh(p)
MX, MY, MZ = 0.7, -0.27, 1.1 + 0.25
p = Part("Recepcion_Monitor")
p.add(tbox(0.2, 0.14, 0.012, (MX, MY + 0.02, 1.106)), "dark")                               # base
p.add(tbox(0.045, 0.03, 0.12, (MX, MY + 0.045, 1.17)), "dark")                              # cuello
p.add(tbox(0.5, 0.04, 0.32, (MX, MY, MZ), bevel=0.01), "dark")                              # carcasa
mon = a.mesh(p)
screen(a, "Recepcion_Screen", 0.46, 0.27, (MX, MY - 0.0205, MZ + 0.01), mon)
ASSETS.append(a)

# ================================================================= PISO TECNICO 2 x 2 (cara superior en Z=0)
a = Asset("PisoTecnico", "piso_tecnico.glb")
N, T, GAP, PT = 3, 2.0, 0.01, 0.03                    # 3x3 paneles de 0.667 m, junta 1 cm, panel 3 cm
S = T / N
P = S - GAP
PERF = {(1, 0), (1, 1), (1, 2)}                                                             # columna central perforada
p = Part("PisoTecnico_Slab")
p.add(tbox(T, T, 0.1 - PT, (0, 0, -PT - (0.1 - PT) / 2)), "dark")                          # estructura (se ve en las juntas)
for i in range(N):
    for j in range(N):
        cx, cy = -T / 2 + S * (i + 0.5), -T / 2 + S * (j + 0.5)
        if (i, j) not in PERF:
            p.add(tbox(P, P, PT, (cx, cy, -PT / 2), bevel=0.006), "floor")                  # panel liso
            continue
        B, NB, BW = 0.05, 5, 0.018                    # marco, barras por eje, ancho de barra
        p.add(tbox(P - 0.004, P - 0.004, 0.006, (cx, cy, -PT + 0.003)), "port")             # fondo oscuro (aire)
        for sx in (-1, 1):
            p.add(tbox(B, P, PT - 0.006, (cx + sx * (P - B) / 2, cy, -(PT - 0.006) / 2)), "metal")
            p.add(tbox(P - 2 * B, B, PT - 0.006, (cx, cy + sx * (P - B) / 2, -(PT - 0.006) / 2)), "metal")
        L = P - 2 * B
        for k in range(NB):
            o = -L / 2 + L * (k + 1) / (NB + 1)
            p.add(tbox(BW, L, 0.014, (cx + o, cy, -0.007)), "metal")                        # rejilla
            p.add(tbox(L, BW, 0.014, (cx, cy + o, -0.007)), "metal")
ob = a.mesh(p)
ob.data.materials.append(MATS["floor_edge"])                                                # cantos de los paneles lisos
edge_i = len(ob.data.materials) - 1
floor_i = list(ob.data.materials).index(MATS["floor"])
for poly in ob.data.polygons:
    if poly.material_index == floor_i and poly.normal.z < 0.99:
        poly.material_index = edge_i
ASSETS.append(a)

# ================================================================= DISPOSITIVO intruso (tipo Raspberry Pi) ~0.10 x 0.07 x 0.03
# Plano (base en Z=0). El cable sale por el frente (-Y). Para pegarlo al frente de un rack, ver informe.
a = Asset("Dispositivo", "dispositivo.glb")
p = Part("Dispositivo_Body")
p.add(tbox(0.1, 0.07, 0.014, (0, 0, 0.007), bevel=0.003), "dark")                           # carcasa
p.add(tbox(0.092, 0.062, 0.003, (0, 0, 0.0155)), "cable_green")                             # placa
p.add(tbox(0.024, 0.024, 0.004, (-0.012, 0.008, 0.019)), "port")                            # chip
p.add(tbox(0.012, 0.012, 0.003, (0.022, 0.018, 0.0185)), "port")
p.add(tbox(0.018, 0.02, 0.012, (0.028, -0.026, 0.023)), "metal")                            # USB
p.add(tbox(0.022, 0.02, 0.012, (-0.02, -0.026, 0.023)), "metal")                            # ethernet
p.add(tbox(0.013, 0.02, 0.008, (0.028, -0.045, 0.023)), "dark")                             # clavija USB
p.add(tbox(0.006, 0.03, 0.006, (0.028, -0.07, 0.023)), "port")                              # cable
a.mesh(p)
p = Part("Dispositivo_Lights")
p.add(tbox(0.008, 0.008, 0.004, (-0.036, 0.024, 0.019)), "status")
p.add(tbox(0.008, 0.008, 0.004, (-0.024, 0.024, 0.019)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= DISCO hot-swap 0.10 x 0.15 x 0.03 (frente de la bandeja a -Y)
a = Asset("Disco", "disco.glb")
p = Part("Disco_Body")
p.add(tbox(0.096, 0.13, 0.026, (0, 0.002, 0.013)), "metal")                                 # disco
for sx in (-1, 1):
    p.add(tbox(0.006, 0.13, 0.028, (sx * 0.047, 0.002, 0.014)), "dark")                     # rieles de la bandeja
p.add(tbox(0.1, 0.012, 0.03, (0, -0.069, 0.015), bevel=0.002), "dark")                      # frente
p.add(tbox(0.058, 0.006, 0.012, (-0.014, -0.078, 0.016)), "metal")                          # palanca
p.add(tbox(0.04, 0.004, 0.008, (0, 0.069, 0.008)), "port")                                  # conector SATA
a.mesh(p)
p = Part("Disco_Lights")
for z in (0.022, 0.009):
    p.add(tbox(0.007, 0.004, 0.006, (0.038, -0.077, z)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= GENERADOR diésel 2.0 x 1.0 x 1.4 (opcional)
a = Asset("Generador", "generador.glb")
W, D = 2.0, 1.0
FY = -D / 2
p = Part("Generador_Body")
p.add(tbox(W, D, 0.18, (0, 0, 0.09), bevel=0.01), "dark")                                   # base / tanque de diésel
p.add(tbox(W - 0.1, 0.01, 0.04, (0, FY - 0.003, 0.09)), "hazard")                           # franja
p.add(tbox(W - 0.04, D - 0.04, 1.02, (0, 0, 0.18 + 0.51), bevel=0.015), "hazard")           # cabina
p.add(tbox(W - 0.12, D - 0.12, 0.02, (0, 0, 1.21)), "dark")                                 # techo
p.add(tbox(0.55, 0.02, 0.7, (-0.62, FY + 0.012, 0.7)), "port")                              # toma de aire
for i in range(8):
    p.add(tbox(0.51, 0.03, 0.025, (-0.62, FY + 0.006, 0.39 + i * 0.087)), "dark")          # lamas
for x in (-0.25, 0.25):
    p.add(tbox(0.012, 0.012, 0.9, (x, FY + 0.016, 0.7)), "dark")                            # juntas de puertas
    p.add(tbox(0.025, 0.03, 0.18, (x - 0.06, FY + 0.006, 0.75)), "dark")                    # manijas
p.add(tbox(0.4, 0.012, 0.42, (0.62, FY + 0.012, 0.85), bevel=0.004), "dark")                # tablero de control
p.add(tcyl(0.1, 0.1, 0.7, (0.25, 0.18, 1.33), seg=8, axis='X'), "metal")                    # silenciador
for x in (0.0, 0.5):
    p.add(tbox(0.06, 0.06, 0.1, (x, 0.18, 1.25)), "dark")                                   # soportes
p.add(tcyl(0.045, 0.045, 0.2, (0.62, 0.18, 1.33 + 0.1), seg=8), "metal")                    # escape
a.mesh(p)
p = Part("Generador_Lights")
for i in range(3):
    p.add(tbox(0.04, 0.01, 0.03, (0.52 + i * 0.1, FY + 0.003, 0.98)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= EXTINTOR de pared (opcional); la espalda (+Y) va contra la pared
a = Asset("Extintor", "extintor.glb")
import math as _m
p = Part("Extintor_Body")
p.add(tcyl(0.075, 0.075, 0.42, (0, 0, 0.21), seg=8, rot_z=_m.pi / 8), "ext_red")           # cilindro
p.add(tcyl(0.075, 0.035, 0.05, (0, 0, 0.445), seg=8, rot_z=_m.pi / 8), "ext_red")          # hombro
p.add(tcyl(0.02, 0.02, 0.05, (0, 0, 0.495), seg=6), "dark")                                 # válvula
p.add(tbox(0.11, 0.022, 0.014, (0.02, 0, 0.527)), "dark")                                   # manija
p.add(tcyl(0.016, 0.016, 0.01, (0, -0.025, 0.49), seg=8, axis='Y'), "body")                 # manómetro
p.add(tbox(0.016, 0.016, 0.3, (-0.085, 0, 0.33)), "dark")                                   # manguera
p.add(tbox(0.024, 0.024, 0.05, (-0.085, 0, 0.16)), "dark")                                  # boquilla
p.add(tbox(0.09, 0.004, 0.13, (0, -0.071, 0.24)), "body")                                   # etiqueta
p.add(tbox(0.08, 0.012, 0.3, (0, 0.081, 0.27)), "dark")                                     # placa de pared
p.add(tcyl(0.084, 0.084, 0.02, (0, 0, 0.32), seg=8, rot_z=_m.pi / 8), "dark")              # abrazadera
a.mesh(p)
ASSETS.append(a)

# ---------------------------------------------------------------- export
SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        x.export()
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
