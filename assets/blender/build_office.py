"""Genera los muebles de la Oficina de "Intruso en la Red": rincón de café, escritorios, cuadros y tablero anti-phishing.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_office.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_props.py y build_lobby.py (los ejecuta sin exportar y borra sus modelos).
Las plantas de la Oficina usan planta.glb (build_lobby.py).

Convenciones (iguales que build_props.py):
- Metros. Blender Z arriba; glTF Y arriba. El frente de cada asset mira a -Y en Blender (+Z en glTF).
- Un nodo raíz vacío con el nombre del asset, con origen en la base y centrado en X/Y.
  Excepción: lo que va colgado en la pared (cuadros, tablero) tiene el origen en la base de su ESPALDA.
- Escritorio a la altura de terminal.glb (0.75 m): los robots ya trabajan a esa altura.
- Pantalla del escritorio: material `OfficeScreen` (no `Screen`, para que el juego no la confunda con una consola).

Modelos: cocineta, garrafon, mesa_comida, escritorio, silla_oficina, cuadro_montanas, cuadro_lago,
cuadro_bosque, tablero_phishing.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_OFFICE_EXPORT = G.get("EXPORT", False)
try:
    _OFFICE_FILE = os.path.abspath(__file__)
except NameError:
    _OFFICE_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_office.py")
_LOBBY_FILE = os.path.join(os.path.dirname(_OFFICE_FILE), "build_lobby.py")

# --- helpers y materiales de build_lobby.py (que a su vez trae los de build_props.py), sin exportar ---
_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _LOBBY_FILE
exec(compile(open(_LOBBY_FILE, encoding="utf-8").read(), _LOBBY_FILE, "exec"), G)
G["__file__"] = _OFFICE_FILE
EXPORT = _OFFICE_EXPORT
if _blend_out:
    os.environ["BLEND_OUT"] = _blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Oficina")
ASSETS = []

# --- materiales nuevos ---
MATS["cardboard"] = make_mat("Cardboard", "#C9A574", 0.9)
MATS["crust"] = make_mat("Crust", "#DDA25A", 0.8)
MATS["cheese"] = make_mat("Cheese", "#F2C94C", 0.7)
MATS["pepperoni"] = make_mat("Pepperoni", "#C0392B", 0.7)
MATS["dough"] = make_mat("Dough", "#D9A066", 0.8)
MATS["icing_pink"] = make_mat("IcingPink", "#F28DB2", 0.6)
MATS["icing_choc"] = make_mat("IcingChoc", "#6B3F2A", 0.6)
MATS["apple"] = make_mat("Apple", "#D64545", 0.5)
MATS["banana"] = make_mat("Banana", "#F4D35E", 0.7)
MATS["water"] = make_mat("Water", "#8CC8E8", 0.15)
MATS["tap_red"] = make_mat("TapRed", "#E05252", 0.5)
MATS["tap_blue"] = make_mat("TapBlue", "#3B82F6", 0.5)
MATS["cork"] = make_mat("Cork", "#C49A6C", 1.0)
MATS["paper"] = make_mat("Paper", "#FAFAF7", 0.9)
MATS["note_yellow"] = make_mat("NoteYellow", "#FFE066", 0.9)
MATS["note_pink"] = make_mat("NotePink", "#FF9EBB", 0.9)
MATS["alert"] = make_mat("Alert", "#E03E3E", 0.6)


def image_mat(mat_name, img_name, w, h, paint, emit=0.0):
    """material con una textura pintada por código: paint(x, y) -> (r, g, b) en 0-1 (sRGB)"""
    img = bpy.data.images.get(img_name) or bpy.data.images.new(img_name, w, h, alpha=False)
    if tuple(img.size) != (w, h):
        img.scale(w, h)
    px = [0.0] * (w * h * 4)
    for yy in range(h):
        for xx in range(w):
            r, g_, b = paint(xx / (w - 1), yy / (h - 1))
            i = (yy * w + xx) * 4
            px[i:i + 4] = (r, g_, b, 1.0)
    img.pixels.foreach_set(px)
    img.update()
    img.pack()
    m = bpy.data.materials.get(mat_name) or bpy.data.materials.new(mat_name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.get("Tex") or nt.nodes.new("ShaderNodeTexImage")
    tex.name = "Tex"
    tex.image = img
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.8
    if emit > 0:
        nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emit
    return m


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def srgb2lin(c):
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))


def tri_in(x, y, ax, ay, bx, by, cx, cy):
    d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by)
    d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy)
    d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay)
    neg = d1 < 0 or d2 < 0 or d3 < 0
    pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (neg and pos)


def painter(fn):
    """las funciones de pintura devuelven sRGB; Blender guarda las imágenes en lineal"""
    return lambda x, y: srgb2lin(fn(x, y))


# ---------------------------------------------------------------- paisajes low-poly (cuadros)
def paint_montanas(x, y):
    c = mix(hexc("#F6A96B"), hexc("#7A5BA8"), y)                     # cielo de atardecer
    if (x - 0.72) ** 2 + ((y - 0.62) * 1.33) ** 2 < 0.012:
        c = hexc("#FFE3A3")                                            # sol
    for ax, top, bx, col in ((-0.1, 0.62, 0.55, "#5B4A8C"), (0.3, 0.78, 0.95, "#463A73"), (0.6, 0.55, 1.15, "#6A5A9E")):
        if tri_in(x, y, ax, 0.12, (ax + bx) / 2, top, bx, 0.12):
            c = hexc(col)
            if y > top - 0.1 and tri_in(x, y, (ax + bx) / 2 - 0.08, top - 0.1, (ax + bx) / 2, top, (ax + bx) / 2 + 0.08, top - 0.1):
                c = hexc("#F3EEF8")                                    # nieve
    if y < 0.14:
        c = hexc("#2F2A4A")
    return c


def paint_lago(x, y):
    c = mix(hexc("#BFE6F5"), hexc("#5DB4E0"), y)
    if tri_in(x, y, -0.2, 0.42, 0.25, 0.7, 0.7, 0.42) or tri_in(x, y, 0.35, 0.42, 0.8, 0.62, 1.2, 0.42):
        c = hexc("#7FBF7F")                                            # cerros
    if y < 0.42:
        c = mix(hexc("#3E8FC4"), hexc("#7CC2E6"), y / 0.42)            # lago
        if 0.28 < y < 0.3 and 0.15 < x < 0.6:
            c = hexc("#CDEBF7")                                        # reflejo
    if y < 0.12:
        c = hexc("#5E9E5A")
    for px_, h in ((0.08, 0.3), (0.16, 0.38), (0.86, 0.34), (0.93, 0.27)):
        if tri_in(x, y, px_ - 0.06, 0.1, px_, 0.1 + h, px_ + 0.06, 0.1):
            c = hexc("#2F6B45")                                        # pinos
    return c


def paint_bosque(x, y):
    c = mix(hexc("#2A9D8F"), hexc("#16324F"), y)                     # cielo turquesa a noche
    if (x - 0.22) ** 2 + ((y - 0.75) * 1.33) ** 2 < 0.006:
        c = hexc("#F4F1DE")                                            # luna
    rows = ((0.42, 0.28, "#1D5B4F", 0.11, 0.03), (0.25, 0.3, "#24735F", 0.13, 0.08), (0.05, 0.32, "#3A9672", 0.15, 0.0))
    for base, h, col, step, off in rows:                               # tres filas de pinos
        xx = off - 0.05
        while xx < 1.1:
            if tri_in(x, y, xx - step * 0.55, base, xx, base + h, xx + step * 0.55, base):
                c = hexc(col)
            xx += step
    if y < 0.06:
        c = hexc("#1F4D3E")
    return c


def paint_office_screen(x, y):
    c = hexc("#F5F7FA")
    if y > 0.86:
        return hexc("#2F6FD6")                                         # barra de la app
    if x < 0.2:
        return hexc("#E3E8EF") if y < 0.8 else c                      # menú lateral
    if 0.25 < x < 0.95 and 0.08 < y < 0.8:                             # hoja de cálculo
        gx, gy = (x - 0.25) / 0.7 * 5, (y - 0.08) / 0.72 * 8
        if gx % 1 < 0.04 or gy % 1 < 0.06:
            return hexc("#C8D0DA")
        if int(gy) == 7:
            return hexc("#DDE7F7")
        if (int(gx) * 3 + int(gy) * 5) % 7 == 0:
            return hexc("#BFEDE6")
    return c


MATS["painting_montanas"] = image_mat("Painting_Montanas", "T_Painting_Montanas", 96, 72, painter(paint_montanas))
MATS["painting_lago"] = image_mat("Painting_Lago", "T_Painting_Lago", 96, 72, painter(paint_lago))
MATS["painting_bosque"] = image_mat("Painting_Bosque", "T_Painting_Bosque", 96, 72, painter(paint_bosque))
MATS["office_screen"] = image_mat("OfficeScreen", "T_Office_Screen", 128, 80, painter(paint_office_screen), emit=0.8)


# ================================================================= COCINETA (barra de café) 2.0 x 0.6, encimera a 0.62
a = Asset("Cocineta", "cocineta.glb")
W, D, H = 2.0, 0.6, 0.62
FY = -D / 2
p = Part("Cocineta_Body")
p.add(tbox(W - 0.04, D - 0.06, 0.06, (0, 0.01, 0.03)), "dark")                                 # zoclo
p.add(tbox(W, D - 0.04, H - 0.1, (0, 0.02, 0.06 + (H - 0.1) / 2)), "body")                    # gabinetes
for i in range(4):                                                                              # puertas de madera
    x = -W / 2 + W / 8 + i * W / 4
    p.add(tbox(W / 4 - 0.02, 0.02, H - 0.14, (x, FY + 0.01, 0.06 + (H - 0.1) / 2)), "wood")
    p.add(tbox(0.12, 0.025, 0.018, (x, FY - 0.005, H - 0.12)), "dark")                         # jaladeras
p.add(tbox(W + 0.02, D, 0.04, (0, 0, H - 0.02)), "dark")                                         # encimera
p.add(tbox(W, 0.03, 0.42, (0, -FY - 0.015, H + 0.21)), "paper")                                  # salpicadero (azulejo claro)
p.add(tbox(W, 0.24, 0.035, (0, -FY - 0.12, 1.32)), "wood")                                      # repisa
for i, col in enumerate(("accent", "body", "dark", "accent", "body")):                          # tazas en la repisa
    p.add(tcyl(0.035, 0.03, 0.08, (-0.7 + i * 0.13, -FY - 0.12, 1.377), seg=8), col)
p.add(tbox(0.3, 0.2, 0.18, (0.55, -FY - 0.12, 1.43)), "glass")                                   # frasco de galletas / café en grano
# cafetera de espresso
CX = -0.55
p.add(tbox(0.34, 0.3, 0.3, (CX, 0.02, H + 0.15), bevel=0.015), "metal")
p.add(tbox(0.3, 0.02, 0.1, (CX, -0.14, H + 0.24)), "dark")                                       # panel
p.add(tbox(0.06, 0.06, 0.05, (CX, -0.17, H + 0.17)), "dark")                                     # grupo
p.add(tbox(0.26, 0.1, 0.015, (CX, -0.15, H + 0.01)), "port")                                     # bandeja
p.add(tcyl(0.03, 0.026, 0.05, (CX, -0.15, H + 0.043), seg=8), "paper")                          # taza bajo el grupo
p.add(tbox(0.2, 0.18, 0.03, (CX, 0.04, H + 0.315)), "body")                                       # tazas calentándose arriba
# microondas
p.add(tbox(0.46, 0.34, 0.27, (0.45, 0.04, H + 0.135), bevel=0.01), "body")
p.add(tbox(0.3, 0.012, 0.19, (0.38, -0.135, H + 0.14)), "port")
p.add(tbox(0.08, 0.012, 0.19, (0.62, -0.135, H + 0.14)), "dark")
# tazas sueltas y azucarera
for x, col in ((-0.2, "accent"), (-0.08, "paper")):
    p.add(tcyl(0.032, 0.028, 0.075, (x, -0.12, H + 0.037), seg=8), col)
p.add(tcyl(0.045, 0.045, 0.09, (0.05, 0.05, H + 0.045), seg=8), "glass")
a.mesh(p)
p = Part("Cocineta_Lights")
for x in (-0.64, -0.58):
    p.add(tbox(0.02, 0.01, 0.02, (CX + 0.11 + (x + 0.64), -0.152, H + 0.26)), "status")
a.mesh(p)
ASSETS.append(a)

# ================================================================= GARRAFÓN (despachador de agua) 0.34 x 0.34 x ~1.2
a = Asset("Garrafon", "garrafon.glb")
p = Part("Garrafon_Body")
p.add(tbox(0.34, 0.34, 0.78, (0, 0, 0.39), bevel=0.02), "body")
p.add(tbox(0.22, 0.02, 0.2, (0, -0.17, 0.52)), "port")                                           # hueco de los vasos
p.add(tbox(0.18, 0.12, 0.015, (0, -0.15, 0.43)), "dark")                                         # rejilla
p.add(tbox(0.03, 0.04, 0.04, (-0.05, -0.17, 0.6)), "tap_blue")
p.add(tbox(0.03, 0.04, 0.04, (0.05, -0.17, 0.6)), "tap_red")
p.add(tcyl(0.15, 0.15, 0.32, (0, 0, 0.78 + 0.18), seg=10), "water")                              # garrafón
p.add(tcyl(0.15, 0.06, 0.06, (0, 0, 0.78 + 0.35), seg=10), "water")
p.add(tcyl(0.05, 0.05, 0.04, (0, 0, 0.78 + 0.4), seg=8), "tap_blue")
for i in range(4):                                                                               # vasos apilados al lado
    p.add(tcyl(0.025, 0.02, 0.03, (0.21, -0.05, 0.5 + i * 0.02), seg=6), "paper")
p.add(tbox(0.06, 0.06, 0.02, (0.21, -0.05, 0.49)), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= MESA CON COMIDA 1.2 x 0.7, a 0.45
a = Asset("MesaComida", "mesa_comida.glb")
W, D, H = 1.2, 0.7, 0.45
p = Part("MesaComida_Body")
p.add(tbox(W, D, 0.035, (0, 0, H - 0.0175), bevel=0.008), "wood")
for sx in (-1, 1):
    for sy in (-1, 1):
        p.add(tbox(0.04, 0.04, H - 0.035, (sx * (W / 2 - 0.06), sy * (D / 2 - 0.06), (H - 0.035) / 2)), "dark")
# caja de pizza abierta con pizza
PX = -0.27
p.add(tbox(0.42, 0.42, 0.025, (PX, -0.02, H + 0.0125)), "cardboard")
p.add(tbox_tilt(0.42, 0.42, 0.012, (PX, 0.19, H + 0.025), tilt_x=-80), "cardboard")             # tapa levantada
p.add(tcyl(0.18, 0.18, 0.015, (PX, -0.02, H + 0.032), seg=10), "crust")
p.add(tcyl(0.16, 0.16, 0.006, (PX, -0.02, H + 0.042), seg=10), "cheese")
for dx, dy in ((0.07, 0.05), (-0.06, 0.07), (0.0, -0.08), (-0.09, -0.04), (0.09, -0.06), (0.02, 0.0)):
    p.add(tcyl(0.025, 0.025, 0.006, (PX + dx, -0.02 + dy, H + 0.047), seg=6), "pepperoni")
# caja de donas
DX = 0.28
p.add(tbox(0.36, 0.26, 0.03, (DX, 0.08, H + 0.015)), "paper")
for i, (dx, dy) in enumerate(((-0.1, -0.05), (0.0, -0.05), (0.1, -0.05), (-0.1, 0.06), (0.0, 0.06), (0.1, 0.06))):
    if i == 4:
        continue                                                                                 # ya se comieron una
    x, y = DX + dx, 0.08 + dy
    p.add(tcyl(0.045, 0.045, 0.03, (x, y, H + 0.045), seg=8), "dough")
    p.add(tcyl(0.04, 0.04, 0.008, (x, y, H + 0.062), seg=8), "icing_pink" if i % 2 == 0 else "icing_choc")
    p.add(tcyl(0.013, 0.013, 0.01, (x, y, H + 0.066), seg=6), "port")                          # agujero
# frutero y latas
p.add(tcyl(0.1, 0.06, 0.05, (0.34, -0.2, H + 0.025), seg=8), "accent")
for dx, dy, col in ((-0.03, 0.0, "apple"), (0.03, 0.02, "apple"), (0.0, -0.03, "leaf")):
    p.add(tcyl(0.03, 0.03, 0.05, (0.34 + dx, -0.2 + dy, H + 0.065), seg=6), col)
p.add(tbox_tilt(0.12, 0.03, 0.03, (0.34, -0.17, H + 0.06), tilt_y=20), "banana")
for i, col in enumerate(("tap_red", "accent", "tap_blue")):
    p.add(tcyl(0.025, 0.025, 0.09, (0.02 + i * 0.07, -0.24, H + 0.045), seg=8), col)
p.add(tbox(0.16, 0.12, 0.04, (0.08, 0.2, H + 0.02)), "paper")                                    # servilletas y platos
a.mesh(p)
ASSETS.append(a)

# ================================================================= ESCRITORIO con compu 1.4 x 0.7 x 0.75 (persona en -Y, monitor atrás)
a = Asset("Escritorio", "escritorio.glb")
W, D, H = 1.4, 0.7, 0.75
FY = -D / 2
p = Part("Escritorio_Body")
p.add(tbox(W, D, 0.035, (0, 0, H - 0.0175), bevel=0.006), "body")                               # cubierta blanca
for sx in (-1, 1):                                                                               # patas en marco
    p.add(tbox(0.05, D - 0.08, 0.04, (sx * (W / 2 - 0.07), 0, 0.02)), "dark")
    p.add(tbox(0.05, 0.05, H - 0.06, (sx * (W / 2 - 0.07), 0, (H - 0.06) / 2 + 0.02)), "dark")
p.add(tbox(W - 0.2, 0.02, 0.3, (0, D / 2 - 0.06, H - 0.2)), "wood")                              # faldón de privacidad
# monitor (mirando al frente) con base
MZ = H + 0.36
p.add(tbox(0.2, 0.15, 0.015, (0.05, 0.16, H + 0.008)), "dark")
p.add(tbox(0.05, 0.03, 0.22, (0.05, 0.19, H + 0.12)), "dark")
p.add(tbox(0.68, 0.04, 0.42, (0.05, 0.16, MZ), bevel=0.008), "dark")
# teclado, ratón, taza, papeles, lámpara
p.add(tbox(0.42, 0.14, 0.018, (0.03, -0.1, H + 0.009)), "dark")
p.add(tbox(0.4, 0.12, 0.006, (0.03, -0.1, H + 0.02)), "metal")
p.add(tbox(0.05, 0.08, 0.02, (0.33, -0.1, H + 0.01)), "dark")
p.add(tcyl(0.035, 0.03, 0.08, (-0.5, -0.08, H + 0.04), seg=8), "accent")
p.add(tbox_tilt(0.21, 0.29, 0.004, (-0.42, 0.12, H + 0.002), tilt_y=0), "paper")
p.add(tbox_tilt(0.21, 0.29, 0.004, (-0.4, 0.1, H + 0.006), tilt_y=0), "paper")
p.add(tcyl(0.06, 0.06, 0.015, (0.55, 0.2, H + 0.008), seg=8), "dark")                            # lámpara
p.add(tbox_tilt(0.02, 0.02, 0.32, (0.55, 0.2, H + 0.015), tilt_x=12), "dark")
p.add(tbox_tilt(0.16, 0.08, 0.06, (0.55, 0.13, H + 0.31), tilt_x=60), "accent")
body = a.mesh(p)
p = Part("Escritorio_Screen")
p.add(tplane_front(0.62, 0.36, (0.05, 0.138, MZ)), "office_screen")
a.mesh(p, pivot=(0.05, 0.138, MZ), parent=body, uv_front=(0.62, 0.36))
ASSETS.append(a)

# ================================================================= SILLA DE OFICINA 0.58 x 0.58 (frente -Y), asiento a 0.45
a = Asset("SillaOficina", "silla_oficina.glb")
p = Part("SillaOficina_Body")
for i in range(5):                                                                               # base de estrella
    ang = i * 2 * math.pi / 5
    bm = tbox(0.26, 0.04, 0.03, (0.13, 0, 0.06))
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Z'))
    p.add(bm, "dark")
    p.add(tcyl(0.025, 0.025, 0.04, (0.26 * math.cos(ang), 0.26 * math.sin(ang), 0.02), seg=6), "port")  # rueditas
p.add(tcyl(0.025, 0.025, 0.34, (0, 0, 0.23), seg=8), "metal")                                    # pistón
p.add(soft(0.5, 0.48, 0.08, (0, 0, 0.42), 0.025), "fabric")                                      # asiento
p.add(tbox(0.06, 0.04, 0.28, (0, 0.24, 0.52)), "dark")                                           # brazo del respaldo
p.add(tbox_tilt(0.46, 0.07, 0.42, (0, 0.27, 0.56), tilt_x=-8), "fabric")                        # respaldo
for sx in (-1, 1):
    p.add(tbox(0.04, 0.26, 0.03, (sx * 0.24, -0.02, 0.6)), "dark")                              # descansabrazos
    p.add(tbox(0.03, 0.03, 0.14, (sx * 0.24, 0.06, 0.53)), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= CUADROS 0.9 x 0.65 (paisajes low-poly; origen en la espalda)
for name, file, mat, frame_mat in (("CuadroMontanas", "cuadro_montanas.glb", "painting_montanas", "dark"),
                                   ("CuadroLago", "cuadro_lago.glb", "painting_lago", "wood"),
                                   ("CuadroBosque", "cuadro_bosque.glb", "painting_bosque", "walnut")):
    a = Asset(name, file)
    W, H, T = 0.9, 0.65, 0.035
    p = Part(name + "_Frame")
    p.add(tbox(W, T, 0.05, (0, -T / 2, 0.025)), frame_mat)
    p.add(tbox(W, T, 0.05, (0, -T / 2, H - 0.025)), frame_mat)
    p.add(tbox(0.05, T, H - 0.1, (-W / 2 + 0.025, -T / 2, H / 2)), frame_mat)
    p.add(tbox(0.05, T, H - 0.1, (W / 2 - 0.025, -T / 2, H / 2)), frame_mat)
    p.add(tbox(W - 0.1, 0.01, H - 0.1, (0, -0.005, H / 2)), "paper")                              # paspartú
    fr = a.mesh(p)
    p = Part(name + "_Canvas")
    p.add(tplane_front(W - 0.2, H - 0.2, (0, -0.012, H / 2)), mat)
    a.mesh(p, pivot=(0, -0.012, H / 2), parent=fr, uv_front=(W - 0.2, H - 0.2))
    ASSETS.append(a)

# ================================================================= TABLERO DE CORCHO anti-phishing 1.3 x 0.9 (origen en la espalda)
a = Asset("TableroPhishing", "tablero_phishing.glb")
W, H, T = 1.3, 0.9, 0.04
FY = -T
p = Part("TableroPhishing_Body")
p.add(tbox(W, T, H, (0, -T / 2, H / 2)), "wood")                                                 # marco
p.add(tbox(W - 0.08, 0.01, H - 0.08, (0, FY - 0.004, H / 2)), "cork")
# póster «¿ES PHISHING?»
PXc, PZc = -0.28, 0.45
p.add(tbox(0.56, 0.006, 0.72, (PXc, FY - 0.012, PZc)), "paper")
p.add(tbox(0.56, 0.007, 0.14, (PXc, FY - 0.013, PZc + 0.29)), "alert")
p.add(text_mesh("¿ES PHISHING?", 0.07, (PXc, FY - 0.019, PZc + 0.29), depth=0.004), "paper")
for i, ln in enumerate((0.36, 0.3, 0.38)):                                                     # 3 consejos (renglones)
    z = PZc + 0.13 - i * 0.14
    p.add(tbox(0.045, 0.006, 0.045, (PXc - 0.22, FY - 0.016, z)), "alert")                       # casilla
    p.add(tbox(ln, 0.007, 0.022, (PXc - 0.17 + ln / 2, FY - 0.016, z + 0.012)), "dark")
    p.add(tbox(ln * 0.6, 0.007, 0.016, (PXc - 0.17 + ln * 0.3, FY - 0.016, z - 0.025)), "metal")
# correo impreso con sello de «FALSO»
p.add(tbox_tilt(0.3, 0.006, 0.38, (0.25, FY - 0.012, 0.36), tilt_y=-6), "paper")
for i in range(5):
    p.add(tbox(0.22 - (i % 2) * 0.06, 0.007, 0.018, (0.24, FY - 0.014, 0.66 - i * 0.05)), "metal")
p.add(tbox_tilt(0.24, 0.008, 0.08, (0.27, FY - 0.016, 0.4), tilt_y=14), "alert")
# notas adhesivas y chinchetas
for x, z, col in ((0.47, 0.72, "note_yellow"), (0.5, 0.25, "note_pink"), (0.18, 0.16, "accent"), (-0.55, 0.74, "note_yellow")):
    p.add(tbox(0.12, 0.006, 0.12, (x, FY - 0.011, z)), col)
for x, z in ((PXc, 0.8), (0.25, 0.73), (0.47, 0.77), (0.5, 0.3), (0.18, 0.21), (-0.55, 0.79)):
    p.add(tcyl(0.012, 0.012, 0.015, (x, FY - 0.02, z), seg=6, axis='Y'), "alert")
a.mesh(p)
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: en fila
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 4) * 1.8, 0, 0))

# ---------------------------------------------------------------- export
SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("OFFICE_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
