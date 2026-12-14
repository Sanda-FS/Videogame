"""Genera los modelos del NOC / SOC de "Intruso en la Red": consola en media luna, relojes de zonas horarias,
pantallas del videowall, letrero «Días sin incidentes», torreta de alerta, pizarrón de incidentes, teléfono rojo,
estante de manuales y puesto del jefe de turno.

Uso (Blender en segundo plano; MODELS_DIR es opcional, por defecto client/public/models; BLEND_OUT guarda la escena):
    blender -b --factory-startup --python-expr "import bpy; bpy.ops.wm.read_homefile(use_empty=True); EXPORT=True; \
        __file__=r'<ruta>/assets/blender/build_soc.py'; \
        exec(compile(open(__file__, encoding='utf-8').read(), __file__, 'exec'))"

Reutiliza helpers y materiales de build_office.py (que trae los de build_lobby.py y build_props.py): los ejecuta sin
exportar y borra sus modelos.

Convenciones (iguales que build_props.py): metros, Blender Z arriba, frente a -Y en Blender (+Z en glTF), nodo raíz
con el nombre del asset. Lo que va en la pared tiene el origen en la base de su ESPALDA.
Excepción: `ConsolaNoc` tiene el origen en el CENTRO del arco (se coloca pegado al videowall); la mesa queda hacia
-Y en Blender (+Z en glTF) entre los radios R_IN y R_OUT, y los operadores miran hacia el origen.
Relojes: las manecillas `Reloj_<n>_H` / `Reloj_<n>_M` (n = 0..3, de izquierda a derecha) giran sobre el eje de la
carátula (Z en glTF) y apuntan a las 12 cuando su rotación es 0.
Torreta: `Torreta_Spin` gira sobre Y (glTF); su material `AlertLamp` se enciende desde el juego.
"""
import bpy, bmesh, os, math
from mathutils import Matrix, Vector

G = globals()
_SOC_EXPORT = G.get("EXPORT", False)
try:
    _SOC_FILE = os.path.abspath(__file__)
except NameError:
    _SOC_FILE = os.path.join(os.path.dirname(bpy.data.filepath) or os.getcwd(), "build_soc.py")
_OFFICE_FILE = os.path.join(os.path.dirname(_SOC_FILE), "build_office.py")

_soc_blend_out = os.environ.pop("BLEND_OUT", None)
G["EXPORT"] = False
G["__file__"] = _OFFICE_FILE
exec(compile(open(_OFFICE_FILE, encoding="utf-8").read(), _OFFICE_FILE, "exec"), G)
G["__file__"] = _SOC_FILE
EXPORT = _SOC_EXPORT
if _soc_blend_out:
    os.environ["BLEND_OUT"] = _soc_blend_out

for _x in ASSETS:
    remove_tree(_x.name)
for _c in list(COL_PROPS.children):
    bpy.data.collections.remove(_c)
bpy.data.collections.remove(COL_PROPS)
for _me in [m for m in bpy.data.meshes if m.users == 0]:
    bpy.data.meshes.remove(_me)

COL_PROPS = get_col("COL_Soc")
ASSETS = []

# --- materiales nuevos ---
MATS["desk_top"] = make_mat("DeskTop", "#E9ECEF", 0.6)
MATS["board"] = make_mat("Whiteboard", "#FBFBFB", 0.35)
MATS["green"] = make_mat("SignGreen", "#2E9E5B", 0.6)
MATS["phone_red"] = make_mat("PhoneRed", "#D23B2F", 0.4)
MATS["clock_face"] = make_mat("ClockFace", "#FAFAF7", 0.6)
MATS["binder_blue"] = make_mat("BinderBlue", "#3D6FD1", 0.7)
MATS["binder_red"] = make_mat("BinderRed", "#D9534F", 0.7)
MATS["binder_green"] = make_mat("BinderGreen", "#3FA672", 0.7)
MATS["binder_yellow"] = make_mat("BinderYellow", "#F2C14E", 0.7)
MATS["alert_lamp"] = make_mat("AlertLamp", "#FF3B30", 0.4, emit=0.4)


# ---------------------------------------------------------------- texturas de pantallas
def paint_soc_screen(x, y):
    c = hexc("#0E1726")
    if y > 0.88:
        return hexc("#1F3B63")                                         # barra
    if 0.05 < x < 0.48 and 0.45 < y < 0.82:                           # gráfica de líneas
        v = 0.6 + 0.12 * math.sin(x * 40) + 0.05 * math.sin(x * 97)
        if abs(y - v) < 0.025:
            return hexc("#39D6C3")
        if abs(y - (v - 0.15)) < 0.02:
            return hexc("#F2A541")
        return hexc("#132238")
    if 0.55 < x < 0.95 and 0.45 < y < 0.82:                           # barras
        k = int((x - 0.55) / 0.4 * 6)
        h = 0.5 + (k * 37 % 30) / 100
        if (x - 0.55) / 0.4 * 6 % 1 < 0.7 and y < h + 0.15:
            return hexc("#4C8DF6") if k != 3 else hexc("#E05252")
        return hexc("#132238")
    if 0.05 < x < 0.95 and 0.08 < y < 0.38:                           # tabla de eventos
        row = int((y - 0.08) / 0.3 * 5)
        if (y - 0.08) / 0.3 * 5 % 1 < 0.55 and x < 0.2 + (row * 23 % 50) / 100:
            return hexc("#E05252") if row == 2 else hexc("#7E8FA8")
    return c


LANDS = [(0.18, 0.62, 0.11, 0.16), (0.27, 0.3, 0.06, 0.16), (0.5, 0.66, 0.06, 0.1), (0.53, 0.42, 0.07, 0.17),
         (0.7, 0.62, 0.16, 0.13), (0.82, 0.28, 0.06, 0.06)]
ARCS = [((0.2, 0.6), (0.52, 0.68)), ((0.72, 0.6), (0.27, 0.35)), ((0.53, 0.45), (0.8, 0.3)), ((0.7, 0.68), (0.2, 0.66))]


def paint_mapa(x, y):
    c = hexc("#0B1A2C")
    if (x * 24) % 1 < 0.04 or (y * 12) % 1 < 0.04:
        c = hexc("#10233A")                                            # retícula
    for cx, cy, rx, ry in LANDS:                                       # continentes
        if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1:
            c = hexc("#1F6F5C")
    for (ax, ay), (bx, by) in ARCS:                                    # arcos de ataque
        for k in range(60):
            t = k / 59
            px_ = ax + (bx - ax) * t
            py_ = ay + (by - ay) * t + 0.18 * math.sin(math.pi * t)
            if abs(x - px_) < 0.006 and abs(y - py_) < 0.012:
                c = hexc("#FF5A4E") if t > 0.6 else hexc("#F2A541")
        if (x - bx) ** 2 + ((y - by) * 0.55) ** 2 < 0.0004:
            c = hexc("#39D6C3")                                        # bloqueado en destino
    if y > 0.9:
        c = hexc("#1F3B63")
        if 0.03 < x < 0.4 and 0.93 < y < 0.97:
            c = hexc("#E8EEF6")
    return c


def paint_graficas(x, y):
    c = hexc("#0E1726")
    for i, (y0, col) in enumerate(((0.66, "#39D6C3"), (0.36, "#4C8DF6"), (0.06, "#F2A541"))):
        if y0 < y < y0 + 0.26 and 0.06 < x < 0.94:
            v = y0 + 0.1 + 0.08 * math.sin(x * (14 + i * 9) + i) + 0.03 * math.sin(x * 63)
            if y < v:
                return mix(hexc(col), hexc("#0E1726"), 0.55)
            if abs(y - v) < 0.012:
                return hexc(col)
            return hexc("#132238")
    return c


MATS["soc_screen"] = image_mat("SocScreen", "T_Soc_Screen", 128, 80, painter(paint_soc_screen), emit=0.8)
MATS["mapa_screen"] = image_mat("MapaScreen", "T_Mapa_Screen", 192, 104, painter(paint_mapa), emit=0.9)
MATS["graficas_screen"] = image_mat("GraficasScreen", "T_Graficas_Screen", 96, 104, painter(paint_graficas), emit=0.9)


# ---------------------------------------------------------------- helpers
def at(r, ang):
    """punto del arco: ang en radianes desde -Y (glTF +Z), positivo hacia +X"""
    return Vector((r * math.sin(ang), -r * math.cos(ang), 0))


def arc_prism(r0, r1, a0, a1, z0, z1, seg=12):
    """prisma curvo entre radios r0..r1 y ángulos a0..a1"""
    bm = bmesh.new()
    rows = []
    for i in range(seg + 1):
        a = a0 + (a1 - a0) * i / seg
        p0, p1 = at(r0, a), at(r1, a)
        rows.append([bm.verts.new((p0.x, p0.y, z0)), bm.verts.new((p1.x, p1.y, z0)),
                     bm.verts.new((p1.x, p1.y, z1)), bm.verts.new((p0.x, p0.y, z1))])
    for i in range(seg):
        a, b = rows[i], rows[i + 1]
        for k in range(4):
            bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(list(reversed(rows[0])))
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def turn(bm, ang, about=(0, 0, 0)):
    bmesh.ops.rotate(bm, verts=bm.verts, cent=about, matrix=Matrix.Rotation(ang, 3, 'Z'))
    return bm


def text_back(body, size, center, depth=0.004):
    """texto que se lee desde +Y (la espalda del asset)"""
    bm = text_mesh(body, size, (0, 0, 0), depth=depth)
    turn(bm, math.pi)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(center))
    return bm


# ================================================================= CONSOLA EN MEDIA LUNA (origen en el centro del arco)
a = Asset("ConsolaNoc", "consola_noc.glb")
R_IN, R_OUT, H = 4.0, 4.75, 0.72
SPAN = math.radians(33)
STATIONS = [math.radians(d) for d in (-24.75, -8.25, 8.25, 24.75)]
p = Part("ConsolaNoc_Body")
p.add(arc_prism(R_IN, R_OUT, -SPAN, SPAN, H - 0.04, H, seg=16), "desk_top")              # cubierta
p.add(arc_prism(R_IN, R_IN + 0.05, -SPAN, SPAN, 0.04, H - 0.04, seg=16), "dark")         # frente hacia el videowall
p.add(arc_prism(R_IN - 0.005, R_IN + 0.06, -SPAN, SPAN, 0.0, 0.05, seg=16), "port")      # zoclo
p.add(arc_prism(R_IN - 0.006, R_IN, -SPAN + 0.01, SPAN - 0.01, 0.3, 0.33, seg=16), "status")  # tira de luz
for ang in (-SPAN + 0.01, SPAN - 0.01):                                                  # costados
    p.add(turn(tbox(0.04, R_OUT - R_IN, H - 0.04, (0, -(R_IN + R_OUT) / 2, (H - 0.04) / 2)), ang), "dark")
for ang in (-0.29, 0.0, 0.29):                                                          # patas del lado de los operadores
    p.add(turn(tbox(0.05, 0.05, H - 0.04, (0, -(R_OUT - 0.08), (H - 0.04) / 2)), ang), "dark")
body = a.mesh(p)
for i, ang in enumerate(STATIONS):
    # cada puesto: dos monitores, teclado, ratón y una luz de estado; se arma en local y se gira
    st = Part(f"ConsolaNoc_Puesto{i}")
    for mx in (-0.27, 0.27):
        st.add(tbox(0.2, 0.14, 0.015, (mx, 0.12, H + 0.008)), "dark")
        st.add(tbox(0.05, 0.03, 0.18, (mx, 0.15, H + 0.1)), "dark")
        st.add(tbox(0.52, 0.04, 0.33, (mx, 0.12, H + 0.33), bevel=0.006), "dark")
    st.add(tbox(0.42, 0.14, 0.018, (0, -0.2, H + 0.009)), "dark")
    st.add(tbox(0.05, 0.08, 0.02, (0.3, -0.2, H + 0.01)), "dark")
    st.add(tbox(0.06, 0.06, 0.03, (-0.5, -0.12, H + 0.015)), "status")
    ob = a.mesh(st, pivot=(0, 0, 0))
    ob.location = at(R_IN + 0.35, ang)
    ob.rotation_euler.z = ang
    for k, mx in enumerate((-0.27, 0.27)):
        sc = Part(f"ConsolaNoc_Puesto{i}_Screen{k}")
        sc.add(tplane_front(0.48, 0.29, (mx, 0.098, H + 0.33)), "soc_screen")
        scr = a.mesh(sc, pivot=(mx, 0.098, H + 0.33), parent=ob, uv_front=(0.48, 0.29))
ASSETS.append(a)

# ================================================================= RELOJES (4 en fila, 3.4 m; origen en la espalda)
a = Asset("Relojes", "relojes.glb")
CITIES = ["CIUDAD DE MÉXICO", "NUEVA YORK", "LONDRES", "TOKIO"]
CR, CY = 0.3, 0.62                 # radio de la carátula y altura de su centro sobre el origen
p = Part("Relojes_Body")
for i, city in enumerate(CITIES):
    cx = -1.275 + i * 0.85
    p.add(tcyl(CR, CR, 0.05, (cx, -0.025, CY), seg=24, axis='Y'), "dark")                   # aro
    p.add(tcyl(CR - 0.03, CR - 0.03, 0.006, (cx, -0.053, CY), seg=24, axis='Y'), "clock_face")
    for h in range(12):                                                                   # marcas de las horas
        ang = h * math.pi / 6
        L = 0.05 if h % 3 == 0 else 0.025
        rr = CR - 0.06 - L / 2
        bm = tbox(0.014 if h % 3 == 0 else 0.008, 0.004, L, (0, 0, 0))
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Y'))
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((cx + rr * math.sin(ang), -0.058, CY + rr * math.cos(ang))))
        p.add(bm, "dark")
    p.add(tbox(0.74, 0.012, 0.12, (cx, -0.006, 0.18)), "dark")                              # placa con la ciudad
    p.add(text_mesh(city, 0.045 if len(city) > 10 else 0.06, (cx, -0.014, 0.18), depth=0.003), "clock_face")
a.mesh(p)
for i in range(4):
    cx = -1.275 + i * 0.85
    h = Part(f"Reloj_{i}_H")
    h.add(tbox(0.03, 0.008, 0.15, (cx, -0.064, CY + 0.06)), "dark")
    a.mesh(h, pivot=(cx, -0.064, CY))
    m = Part(f"Reloj_{i}_M")
    m.add(tbox(0.018, 0.008, 0.23, (cx, -0.072, CY + 0.1)), "alert")
    a.mesh(m, pivot=(cx, -0.072, CY))
    c = Part(f"Reloj_{i}_Centro")
    c.add(tcyl(0.02, 0.02, 0.02, (cx, -0.075, CY), seg=8, axis='Y'), "dark")
    a.mesh(c)
ASSETS.append(a)


# ================================================================= PANTALLAS DEL VIDEOWALL (origen en la espalda, base de la pantalla)
def screen_asset(name, file, w, hgt, mat):
    a = Asset(name, file)
    p = Part(f"{name}_Body")
    p.add(tbox(w, 0.06, hgt, (0, -0.03, hgt / 2), bevel=0.008), "dark")
    p.add(tbox(0.12, 0.012, 0.02, (w / 2 - 0.12, -0.061, 0.03)), "status")
    body = a.mesh(p)
    s = Part(f"{name}_Screen")
    s.add(tplane_front(w - 0.08, hgt - 0.08, (0, -0.061, hgt / 2)), mat)
    a.mesh(s, pivot=(0, -0.061, hgt / 2), parent=body, uv_front=(w - 0.08, hgt - 0.08))
    ASSETS.append(a)


screen_asset("PantallaMapa", "pantalla_mapa.glb", 2.4, 1.3, "mapa_screen")
screen_asset("PantallaGraficas", "pantalla_graficas.glb", 1.2, 1.3, "graficas_screen")

# ================================================================= «DÍAS SIN INCIDENTES» 0.8 x 0.55 (origen en la espalda)
a = Asset("DiasSinIncidentes", "dias_sin_incidentes.glb")
W, HH = 0.8, 0.55
p = Part("DiasSinIncidentes_Body")
p.add(tbox(W, 0.025, HH, (0, -0.0125, HH / 2), bevel=0.006), "board")
p.add(tbox(W - 0.04, 0.004, 0.14, (0, -0.027, HH - 0.1)), "green")
p.add(text_mesh("DÍAS SIN INCIDENTES", 0.042, (0, -0.031, HH - 0.1), depth=0.003), "board")
p.add(tbox(0.5, 0.004, 0.24, (0, -0.027, 0.2)), "dark")
p.add(text_mesh("127", 0.16, (0, -0.031, 0.2), depth=0.004), "status")
p.add(text_mesh("RÉCORD: 412", 0.03, (0, -0.031, 0.045), depth=0.002), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= TORRETA DE ALERTA (de pared; origen en la espalda)
a = Asset("Torreta", "torreta.glb")
p = Part("Torreta_Body")
p.add(tbox(0.12, 0.02, 0.1, (0, -0.01, 0.05)), "dark")                                    # placa
p.add(tbox(0.04, 0.1, 0.03, (0, -0.07, 0.03)), "dark")                                    # brazo
p.add(tcyl(0.06, 0.06, 0.04, (0, -0.13, 0.06), seg=12), "dark")                           # base
p.add(tcyl(0.055, 0.045, 0.1, (0, -0.13, 0.13), seg=12), "alert_lamp")                    # domo
p.add(tcyl(0.045, 0.02, 0.03, (0, -0.13, 0.195), seg=12), "alert_lamp")
a.mesh(p)
s = Part("Torreta_Spin")
s.add(tbox(0.07, 0.012, 0.06, (0, -0.13 - 0.02, 0.13)), "board")                           # espejo que gira
s.add(tbox(0.02, 0.02, 0.08, (0, -0.13, 0.13)), "metal")
a.mesh(s, pivot=(0, -0.13, 0.13))
ASSETS.append(a)

# ================================================================= PIZARRÓN DE INCIDENTES 1.8 x 0.95 (origen en la espalda)
a = Asset("PizarronIncidentes", "pizarron_incidentes.glb")
W, HH = 1.8, 0.95
p = Part("PizarronIncidentes_Body")
p.add(tbox(W, 0.03, HH, (0, -0.015, HH / 2)), "metal")
p.add(tbox(W - 0.05, 0.004, HH - 0.05, (0, -0.032, HH / 2)), "board")
p.add(tbox(W - 0.2, 0.06, 0.03, (0, -0.06, 0.0)), "metal")                                  # charola de plumones
for k, col in enumerate(("binder_red", "binder_blue", "dark")):
    p.add(tcyl(0.012, 0.012, 0.11, (-0.5 + k * 0.14, -0.06, 0.025), seg=6, axis='X'), col)
cols = [("ABIERTO", -0.58), ("EN CURSO", 0.0), ("CERRADO", 0.58)]
for t, cx in cols:
    p.add(text_mesh(t, 0.05, (cx, -0.036, HH - 0.09), depth=0.002), "dark")
    p.add(tbox(0.5, 0.003, 0.006, (cx, -0.035, HH - 0.14)), "dark")
for cx in (-0.29, 0.29):
    p.add(tbox(0.006, 0.003, HH - 0.12, (cx, -0.035, (HH - 0.12) / 2 + 0.03)), "dark")
notes = [(-0.66, 0.62, "note_yellow"), (-0.48, 0.5, "note_pink"), (-0.64, 0.36, "note_yellow"),
         (-0.08, 0.62, "note_pink"), (0.1, 0.46, "note_yellow"),
         (0.5, 0.64, "cable_green"), (0.68, 0.5, "cable_green"), (0.5, 0.34, "cable_green"), (0.7, 0.2, "cable_green")]
for nx, nz, col in notes:
    p.add(tbox(0.13, 0.006, 0.12, (nx, -0.038, nz)), col)
    p.add(tbox(0.08, 0.002, 0.008, (nx, -0.042, nz + 0.02)), "dark")
    p.add(tbox(0.06, 0.002, 0.008, (nx, -0.042, nz - 0.01)), "dark")
a.mesh(p)
ASSETS.append(a)

# ================================================================= TELÉFONO ROJO 0.22 x 0.18
a = Asset("TelefonoRojo", "telefono_rojo.glb")
p = Part("TelefonoRojo_Body")
p.add(tbox(0.22, 0.18, 0.05, (0, 0, 0.025), bevel=0.01, taper_top=(0.85, 0.85)), "phone_red")
p.add(tbox(0.2, 0.05, 0.03, (0, 0.04, 0.065), bevel=0.01), "phone_red")                   # auricular
for sx in (-1, 1):
    p.add(tbox(0.05, 0.06, 0.035, (sx * 0.08, 0.04, 0.06), bevel=0.008), "phone_red")
p.add(tbox(0.09, 0.06, 0.004, (0, -0.04, 0.052)), "board")                                 # teclas
for k in range(3):
    p.add(tbox(0.016, 0.012, 0.004, (-0.025 + k * 0.025, -0.04, 0.056)), "dark")
p.add(tcyl(0.008, 0.008, 0.06, (0.12, 0.04, 0.03), seg=6, axis='X'), "dark")               # cable en espiral
a.mesh(p)
ASSETS.append(a)

# ================================================================= ESTANTE DE MANUALES 0.9 x 0.35 x 1.4
a = Asset("EstanteManuales", "estante_manuales.glb")
W, D, HH = 0.9, 0.35, 1.4
p = Part("EstanteManuales_Body")
for sx in (-1, 1):
    p.add(tbox(0.03, D, HH, (sx * (W / 2 - 0.015), 0, HH / 2)), "wood")
p.add(tbox(W, 0.02, HH, (0, D / 2 - 0.01, HH / 2)), "wood")                                # fondo
shelves = (0.03, 0.47, 0.92, 1.385)
for z in shelves:
    p.add(tbox(W - 0.06, D - 0.02, 0.03, (0, -0.01, z)), "wood")
bcols = ["binder_blue", "binder_red", "binder_green", "binder_yellow", "binder_blue", "dark"]
for s, z in enumerate(shelves[:3]):
    x = -W / 2 + 0.06
    k = s
    while x < W / 2 - 0.12:
        wdt = 0.06 + (k % 3) * 0.01
        p.add(tbox(wdt, 0.26, 0.32, (x + wdt / 2, -0.03, z + 0.015 + 0.16)), bcols[k % len(bcols)])
        p.add(tbox(wdt * 0.6, 0.002, 0.06, (x + wdt / 2, -0.161, z + 0.015 + 0.2)), "board")  # etiqueta del lomo
        x += wdt + 0.008
        k += 1
p.add(tbox(0.7, 0.012, 0.11, (0, -D / 2 - 0.004, 1.48)), "dark")                            # letrero arriba
p.add(tbox(0.04, 0.012, 0.1, (-0.3, -D / 2 + 0.005, 1.43)), "dark")
p.add(tbox(0.04, 0.012, 0.1, (0.3, -D / 2 + 0.005, 1.43)), "dark")
p.add(text_mesh("RUNBOOKS · DRP", 0.05, (0, -D / 2 - 0.012, 1.48), depth=0.003), "board")
a.mesh(p)
ASSETS.append(a)

# ================================================================= PUESTO DEL JEFE DE TURNO: tarima 1.8 x 1.3 x 0.1 y escritorio (frente -Y)
a = Asset("JefeTurno", "jefe_turno.glb")
RW, RD, RH = 1.8, 1.3, 0.1
H = RH + 0.72
p = Part("JefeTurno_Body")
p.add(tbox(RW, RD, RH, (0, 0, RH / 2), bevel=0.01), "metal")                               # tarima
p.add(tbox(RW - 0.02, 0.02, 0.02, (0, -RD / 2 + 0.002, RH - 0.012)), "hazard")              # orilla amarilla
dy = 0.25                                                                                   # escritorio hacia +Y (el frente es la silla)
p.add(tbox(1.4, 0.7, 0.04, (0, dy, H - 0.02), bevel=0.006), "desk_top")
p.add(tbox(1.36, 0.03, 0.68, (0, dy + 0.33, RH + 0.34)), "dark")                            # faldón (mira al NOC)
for sx in (-1, 1):
    p.add(tbox(0.04, 0.66, 0.68, (sx * 0.68, dy, RH + 0.34)), "dark")
p.add(tbox(1.3, 0.004, 0.04, (0, dy + 0.348, RH + 0.5)), "status")                          # tira de luz
p.add(text_back("JEFE DE TURNO", 0.055, (0, dy + 0.352, RH + 0.33)), "board")
MZ = H + 0.3
for k, ang in enumerate((-0.35, 0.0, 0.35)):                                                # tres monitores en abanico
    cx = (k - 1) * 0.42
    bm = tbox(0.42, 0.035, 0.27, (0, 0, 0), bevel=0.005)
    turn(bm, ang)
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((cx, dy + 0.2 + abs(k - 1) * -0.06, MZ)))
    p.add(bm, "dark")
    p.add(tbox(0.04, 0.03, 0.2, (cx, dy + 0.23 + abs(k - 1) * -0.06, H + 0.1)), "dark")
p.add(tbox(0.42, 0.14, 0.018, (0, dy - 0.15, H + 0.009)), "dark")
p.add(tbox(0.18, 0.13, 0.03, (0.5, dy - 0.12, H + 0.015)), "dark")                          # radio
p.add(tcyl(0.035, 0.03, 0.09, (-0.55, dy - 0.1, H + 0.045), seg=8), "accent")               # taza
body = a.mesh(p)
for k, ang in enumerate((-0.35, 0.0, 0.35)):
    cx = (k - 1) * 0.42
    s = Part(f"JefeTurno_Screen{k}")
    s.add(tplane_front(0.38, 0.23, (0, 0, 0)), "soc_screen")
    ob = a.mesh(s, pivot=(0, 0, 0), parent=body, uv_front=(0.38, 0.23))
    ob.location = Vector((cx + 0.0195 * math.sin(ang), dy + 0.2 + abs(k - 1) * -0.06 - 0.0195 * math.cos(ang), MZ))
    ob.rotation_euler.z = ang
ASSETS.append(a)

# ---------------------------------------------------------------- vista previa: en fila
for i, x in enumerate(ASSETS):
    x.root.location = Vector(((i - 4) * 2.4, 6 if x.name == "ConsolaNoc" else 0, 0))

SUMMARY = {x.name: {"file": x.file, "tris": x.tris()} for x in ASSETS}
if EXPORT:
    for x in ASSETS:
        loc = x.root.location.copy()
        x.root.location = Vector((0, 0, 0))
        x.export()
        x.root.location = loc
        SUMMARY[x.name]["bytes"] = os.path.getsize(os.path.join(OUT_DIR, x.file))
print("SOC_SUMMARY", SUMMARY)
_out = os.environ.get("BLEND_OUT")
if _out:
    bpy.ops.wm.save_as_mainfile(filepath=_out, compress=True)
