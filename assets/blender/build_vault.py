"""Modelos de la Bóveda de credenciales de "Intruso en la Red" (cuarto `boveda`, detrás de MDF / Red).

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models):
    blender -b --factory-startup --python-expr "EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_vault.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza los helpers y materiales de build_props.py (igual que build_site.py), así que la paleta y
los nombres de material son los mismos. Solo exporta los .glb de abajo.

Convenciones: metros, Z arriba en Blender (Y arriba en glTF); el frente mira a -Y (+Z en glTF);
nodo raíz vacío con el nombre del asset, origen en la base y centrado en X/Y.
Materiales que el código busca por nombre: `StatusLight` (luces; se ponen rojas si comprometen el
servidor) y `Screen` (pantallas, UV 0-1).

Modelos:
- boveda.glb  (2.4 x 0.6 x 2.0) pared de cajas fuertes digitales con la consola de la tarea T_VAULT.
- hsm.glb     (0.8 x 0.9 x 1.6) gabinete de seguridad con 3 HSM (módulos que guardan las llaves
              maestras); es el servidor VAULT-HSM del cuarto.
- lector.glb  (0.16 x 0.05 x 1.1) lector de gafete con teclado, en la pared junto a la puerta.
"""
import bpy, os

G = globals()
_EXPORT = G.get("EXPORT", False)
try:
    _VAULT_FILE = os.path.abspath(__file__)
except NameError:
    _VAULT_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_vault.py")
_PROPS_FILE = os.path.join(os.path.dirname(_VAULT_FILE), "build_props.py")

# --- helpers y materiales de build_props.py (sin exportar sus props) ---
G["EXPORT"] = False
G["__file__"] = _PROPS_FILE
exec(compile(open(_PROPS_FILE, encoding="utf-8").read(), _PROPS_FILE, "exec"), G)
G["__file__"] = _VAULT_FILE
EXPORT = _EXPORT

for _x in ASSETS:                       # quita de la escena los props de build_props.py
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Vault")
ASSETS = []

MATS["steel"] = make_mat("Steel", "#8C96A3", 0.35)        # acero de las cajas fuertes
MATS["vault_dark"] = make_mat("VaultDark", "#262B33", 0.5)
MATS["gold"] = make_mat("Gold", "#D9A441", 0.4)            # chapas / llaves


def screen(a, name, w, h, center, parent):
    """pantalla `Screen` (plano mirando a -Y, UV 0-1) como hijo de `parent`"""
    p = Part(name).add(tplane_front(w, h, center), "screen")
    return a.mesh(p, pivot=center, parent=parent, uv_front=(w, h))


# ================================================================= BÓVEDA (cajas fuertes digitales) 2.4 x 0.6 x 2.0
a = Asset("Boveda", "boveda.glb")
W, D, H = 2.4, 0.6, 2.0
FY = -D / 2
p = Part("Boveda_Body")
p.add(tbox(W - 0.04, D - 0.04, 0.1, (0, 0, 0.05)), "vault_dark")                           # zócalo
p.add(tbox(W, D, H - 0.1, (0, 0, 0.1 + (H - 0.1) / 2), bevel=0.012), "vault_dark")         # cuerpo
p.add(tbox(W + 0.04, D + 0.04, 0.06, (0, 0, H + 0.03), bevel=0.008), "steel")              # cornisa
# Dos bloques de cajas (3 columnas x 6 filas a cada lado de la consola)
CELL = 0.29
lights = Part("Boveda_Lights")
for side in (-1, 1):
    x0 = side * (0.36 + 1.5 * CELL)                                                         # centro del bloque
    for c in range(3):
        for r in range(6):
            x = x0 + (c - 1) * CELL
            z = 0.28 + r * CELL
            p.add(tbox(CELL - 0.018, 0.024, CELL - 0.018, (x, FY - 0.01, z)), "steel")  # puerta
            p.add(tbox(0.05, 0.012, 0.07, (x + 0.07, FY - 0.028, z)), "vault_dark")    # teclado
            p.add(tbox(0.016, 0.03, 0.016, (x - 0.08, FY - 0.03, z + 0.08)), "gold")                # chapa
            lights.add(tbox(0.022, 0.008, 0.01, (x + 0.07, FY - 0.035, z + 0.055)), "status")       # LED
# Columna central: consola de la bóveda (pantalla, lector de tarjeta, teclado) y puerta grande
p.add(tbox(0.6, 0.03, H - 0.25, (0, FY - 0.012, 0.12 + (H - 0.25) / 2), bevel=0.006), "steel")
SZ = 1.38
p.add(tbox(0.46, 0.02, 0.32, (0, FY - 0.035, SZ), bevel=0.004), "vault_dark")               # marco de la pantalla
p.add(tbox(0.3, 0.06, 0.04, (0, FY - 0.05, 1.12)), "vault_dark")                            # repisa del teclado
for i in range(3):                                                                           # teclas sobre la repisa
    p.add(tbox(0.06, 0.02, 0.012, (-0.075 + i * 0.075, FY - 0.05, 1.146)), "metal")
p.add(tbox(0.12, 0.02, 0.16, (0, FY - 0.035, 0.93), bevel=0.004), "vault_dark")             # lector de tarjeta
p.add(tbox(0.08, 0.008, 0.012, (0, FY - 0.048, 0.98)), "port")                              # ranura
# Volante de la puerta grande (abajo de la consola)
p.add(tcyl(0.17, 0.17, 0.03, (0, FY - 0.04, 0.5), seg=12, axis='Y'), "steel")
p.add(tcyl(0.05, 0.05, 0.07, (0, FY - 0.07, 0.5), seg=8, axis='Y'), "gold")
for ang in (0, 60, 120):                                                                     # 3 rayos del volante
    spoke = tbox(0.03, 0.02, 0.4, (0, 0, 0))
    bmesh.ops.rotate(spoke, verts=spoke.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(ang), 3, 'Y'))
    bmesh.ops.translate(spoke, verts=spoke.verts, vec=Vector((0, FY - 0.09, 0.5)))
    p.add(spoke, "metal")
body = a.mesh(p)
screen(a, "Boveda_Screen", 0.4, 0.26, (0, FY - 0.0465, SZ), body)
lights.add(tbox(0.4, 0.01, 0.018, (0, FY - 0.046, SZ + 0.2)), "status")                     # barra de estado
lights.add(tbox(0.03, 0.01, 0.03, (0.04, FY - 0.046, 1.03)), "status")                      # LED del lector
a.mesh(lights)
ASSETS.append(a)

# ================================================================= HSM (gabinete de seguridad) 0.8 x 0.9 x 1.6
a = Asset("Hsm", "hsm.glb")
W, D, H = 0.8, 0.9, 1.6
FY = -D / 2
p = Part("Hsm_Body")
p.add(tbox(W - 0.04, D - 0.04, 0.08, (0, 0, 0.04)), "port")                                 # zócalo
p.add(tbox(W, D, H - 0.08, (0, 0, 0.08 + (H - 0.08) / 2), bevel=0.01), "vault_dark")        # gabinete
p.add(tbox(W - 0.2, D - 0.2, 0.01, (0, 0, H + 0.005)), "port")                             # ventilación
# Marco de la puerta con ventana (los HSM se ven adentro)
p.add(tbox(W - 0.06, 0.02, H - 0.2, (0, FY - 0.008, 0.08 + (H - 0.2) / 2 + 0.02)), "steel")
p.add(tbox(W - 0.18, 0.012, 0.95, (0, FY - 0.02, 0.92)), "port")                            # hueco de la ventana
lights = Part("Hsm_Lights")
for i, z in enumerate((0.58, 0.86, 1.14)):                                                   # 3 módulos HSM (2U)
    p.add(tbox(W - 0.22, 0.02, 0.16, (0, FY - 0.03, z), bevel=0.004), "body")               # frente del HSM
    p.add(tbox(0.16, 0.01, 0.07, (-0.12, FY - 0.042, z + 0.01)), "vault_dark")              # LCD
    p.add(tcyl(0.022, 0.022, 0.02, (0.17, FY - 0.045, z), seg=8, axis='Y'), "gold")         # cerradura
    p.add(tbox(0.06, 0.01, 0.03, (0.06, FY - 0.042, z - 0.04)), "port")                     # puerto de tarjeta
    lights.add(tbox(0.03, 0.008, 0.012, (0.06, FY - 0.048, z + 0.04)), "status")
    lights.add(tbox(0.14, 0.008, 0.012, (-0.12, FY - 0.048, z - 0.05)), "status")
# Sello contra manipulación (franja ámbar) y manija
p.add(tbox(W - 0.1, 0.014, 0.04, (0, FY - 0.022, 1.48)), "hazard")
p.add(tbox(0.03, 0.04, 0.24, (W / 2 - 0.08, FY - 0.035, 0.9)), "metal")
p.add(tbox(0.09, 0.02, 0.12, (W / 2 - 0.08, FY - 0.025, 1.08), bevel=0.003), "vault_dark")  # teclado de la puerta
lights.add(tbox(0.04, 0.01, 0.012, (W / 2 - 0.08, FY - 0.037, 1.16)), "status")
a.mesh(p)
a.mesh(lights)
ASSETS.append(a)

# ================================================================= LECTOR de gafete (en la pared) 0.16 x 0.05 x 1.1
a = Asset("Lector", "lector.glb")
p = Part("Lector_Body")
p.add(tbox(0.16, 0.03, 0.26, (0, 0.01, 0.97), bevel=0.006), "vault_dark")                   # placa
p.add(tbox(0.12, 0.012, 0.1, (0, -0.011, 1.03), bevel=0.004), "body")                       # zona de la tarjeta
for i in range(3):
    for j in range(3):
        p.add(tbox(0.028, 0.01, 0.018, (-0.036 + i * 0.036, -0.01, 0.9 - j * 0.026)), "metal")  # teclado
a.mesh(p)
lights = Part("Lector_Lights")
lights.add(tbox(0.08, 0.008, 0.012, (0, -0.012, 1.1)), "status")
a.mesh(lights)
ASSETS.append(a)

# ---------------------------------------------------------------- export
SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        x.export()
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("VAULT_SUMMARY", SUMMARY)
