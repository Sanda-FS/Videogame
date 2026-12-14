// Datos del mapa (8 cuartos). Unidades en metros, rejilla de 2 m.
// Norte = -Z (arriba en el diagrama de PROYECTO.md 3.1).
//
//               ┌─────────────┬────────────┐  z = -16 (atrás: patio de la planta)
//               │   ENERGÍA   │   BÓVEDA   │
//  ┌────────────┼─────┤ ├─────┼──────┤ ├───┤  z = -10
//  │ RESPALDOS  │  SERVIDORES │    RED     │
//  ├────────────┴──────┬──────┴────────────┤  z = 0
//  │      OFICINA      │    SOC / FW       │
//  ├────────┤ ├────────┼───────────────────┘  z = 10
//  │     RECEPCIÓN     │
//  └────────┤ ├────────┘                      z = 16 (entrada principal)
//  x = -15           x = 0               x = 15

export const WALL_H = 2.5;
export const WALL_T = 0.2;
// Cada puerta ocupa un tramo de 2 m: hueco de 1 m al centro y un pilar de 0.5 m a cada lado
// (puerta.glb). Las hojas corredizas se guardan dentro de los pilares.
export const DOOR_OPENING = 1.0;
const DOOR_PILLAR = (2 - DOOR_OPENING) / 2;

// El edificio no es un rectángulo: el cuerpo principal más la recepción al frente.
// BUILDING = rectángulos que cubren el edificio (techo, sombra del techo); BOUNDS = su caja.
export const BUILDING = [
  { x1: -15, x2: 15, z1: -10, z2: 10 },
  { x1: -15, x2: 0, z1: 10, z2: 16 },
  { x1: -5, x2: 5, z1: -16, z2: -10 },
  { x1: 5, x2: 15, z1: -16, z2: -10 }, // bóveda de credenciales (zona de alta seguridad)
];
export const BOUNDS = { minX: -15, maxX: 15, minZ: -16, maxZ: 16 };
export function insideBuilding(x, z, margin = 0) {
  return BUILDING.some((r) => x > r.x1 - margin && x < r.x2 + margin && z > r.z1 - margin && z < r.z2 + margin);
}

// floor = tinte que se multiplica sobre el material Floor de piso.glb.
// server = rack del cuarto (rack.glb mide 0.62 × 0.95; rotY 0 = frente hacia +Z).
// La recepción y el cuarto de energía no tienen servidor (server: null): ahí el hacker
// congela pero no compromete nada.
export const ROOMS = [
  { id: 'respaldos',  name: 'Respaldos',          x1: -15, x2: -5, z1: -10, z2: 0,  floor: '#f1f6fb', server: { id: 'SRV-BACKUP', x: -10,   z: -9.4, rotY: 0 } },
  { id: 'servidores', name: 'Sala fría',          x1: -5,  x2: 5,  z1: -10, z2: 0,  floor: '#eef4fd', server: { id: 'SRV-WEB',    x: 1.6,   z: -9.4, rotY: 0 } },
  { id: 'red',        name: 'MDF / Red',          x1: 5,   x2: 15, z1: -10, z2: 0,  floor: '#eef9f6', server: { id: 'SW-CORE',    x: 10,    z: -9.4, rotY: 0 } },
  { id: 'oficina',    name: 'Oficina',            x1: -15, x2: 0,  z1: 0,   z2: 10, floor: '#ffffff', server: { id: 'SRV-MAIL',   x: -14.4, z: 1.6,  rotY: Math.PI / 2 } },
  { id: 'soc',        name: 'NOC / SOC',          x1: 0,   x2: 15, z1: 0,   z2: 10, floor: '#f4f2fd', server: { id: 'FW-01',      x: 13,    z: 0.63, rotY: 0 } },
  { id: 'recepcion',  name: 'Recepción',          x1: -15, x2: 0,  z1: 10,  z2: 16, floor: '#fbf7f0', server: null },
  { id: 'energia',    name: 'Energía',            x1: -5,  x2: 5,  z1: -16, z2: -10, floor: '#f6f4ec', server: null },
  // Bóveda de credenciales: solo se entra desde MDF / Red. Su servidor no es un rack sino el
  // gabinete de los HSM (hsm.glb), donde viven las llaves maestras.
  { id: 'boveda',     name: 'Bóveda',             x1: 5,   x2: 15, z1: -16, z2: -10, floor: '#eceef3',
    server: { id: 'VAULT-HSM', model: 'hsm', x: 12.6, z: -15.45, rotY: 0, w: 0.8, d: 0.9, tagY: 1.95, info: 'hsm' } },
];

// Consolas de tareas (PROYECTO.md 2.4). w × d = huella sin rotar (X × Z).
// Todo va contra paredes norte u oeste: la cámara mira desde el sureste y
// las paredes sur/este taparían lo que esté pegado a ellas.
export const PROPS = [
  { model: 'terminal', task: 'T_RESTART',     label: 'Reiniciar servicio',  x: -4.5,  z: -2,    rotY: Math.PI / 2, w: 1.4, d: 0.7 },
  { model: 'switch',   task: 'T_CABLES',      label: 'Conectar cables',     x: 7.5,   z: -9.55, rotY: 0,           w: 0.9, d: 0.55 },
  { model: 'router',   task: 'T_PING',        label: 'Diagnosticar la red', x: 6.3,   z: -9.7,  rotY: 0,           w: 0.5, d: 0.4 },
  { model: 'terminal', task: 'T_FIREWALL',    label: 'Configurar firewall', x: 8.35,  z: 0.5,   rotY: 0,           w: 1.4, d: 0.7 },
  { model: 'terminal', task: 'T_BACKUP',      label: 'Hacer respaldo',      x: -14.5, z: -5,    rotY: Math.PI / 2, w: 1.4, d: 0.7 },
  { model: 'terminal', task: 'T_PHISH_CHECK', label: 'Revisar correo',      x: -6,    z: 0.5,   rotY: 0,           w: 1.4, d: 0.7 },
  // Pared de cajas fuertes digitales: su consola es la tarea de la bóveda (rotar llaves, permisos)
  { model: 'boveda',   task: 'T_VAULT',       label: 'Bóveda de credenciales', x: 8.4, z: -15.6, rotY: 0,          w: 2.4, d: 0.6 },
];

// Equipos del site (decoración con colisión e información). model = .glb opcional; si no
// existe se dibuja una caja. info = clave en data/site.js. Igual que en server/game/botNav.js.
// scaleY: los muebles a escala humana se achatan para los robots (miden 0.9 m): así el
// mostrador y el torniquete no tapan la vista en primera persona.
export const EQUIPMENT = [
  { id: 'CRAC-1', model: 'crac', info: 'crac', room: 'servidores', x: -3.3, z: -9.45, rotY: 0, w: 1.8, d: 0.9, h: 2.0, color: '#e8eef4' },
  { id: 'CRAC-2', model: 'crac', info: 'crac', room: 'servidores', x: 3.3, z: -9.45, rotY: 0, w: 1.8, d: 0.9, h: 2.0, color: '#e8eef4' },
  { id: 'UPS-1', model: 'ups', info: 'ups', room: 'energia', x: 2, z: -15.5, rotY: 0, w: 1.6, d: 0.8, h: 1.9, color: '#3b4656' },
  // La planta de emergencia va afuera (ruido, escape, diésel), detrás del cuarto de energía; su
  // cable llega por tubo enterrado al tablero de transferencia (ATS), que va adentro.
  { id: 'GEN-1', model: 'generador', info: 'generador', room: null, x: -2.5, z: -18.6, rotY: 0, w: 2.0, d: 1.0, h: 1.4, color: '#d9a441' },
  { id: 'ATS-1', model: 'tablero', info: 'ats', room: 'energia', x: -2.5, z: -15.72, rotY: 0, w: 1.2, d: 0.4, h: 1.7, color: '#cfd6de' },
  { id: 'RECEPCION', model: 'recepcion', info: 'recepcion', room: 'recepcion', x: -13, z: 13, rotY: Math.PI / 2, w: 2.4, d: 0.9, h: 1.1, color: '#c8a77e', scaleY: 0.65 },
  // Afuera, en la barda perimetral (control de acceso perimetral, junto a la caseta). Ver exterior.js.
  // Lector de gafete en la pared de MDF / Red, junto a la puerta de la bóveda
  { id: 'LECTOR-BOV', model: 'lector', info: 'lector', room: 'red', x: 10.85, z: -9.88, rotY: 0, w: 0.16, d: 0.05, h: 1.1, color: '#262b33' },
  { id: 'TORNIQUETE', model: 'torniquete', info: 'torniquete', room: null, x: -10, z: 28, rotY: 0, w: 1.0, d: 0.4, h: 1.0, color: '#9aa6b2', walkThrough: true, scaleY: 0.8 },
];

// Sala de espera de la recepción (lobby), en la parte larga del cuarto, lejos del mostrador y
// del paso entrada → mostrador → puerta de la oficina (x = -10). Solo decoración: no son
// interactivos (salvo info). collide = la huella choca; el tapete se pisa. Los bots rodean
// toda la sala (botNav.js, mismo bloque).
export const LOBBY = [
  { model: 'tapete',      x: -3.4, z: 12.85, rotY: 0, w: 3.0, d: 2.2 },
  { model: 'sillon',      x: -3.4, z: 10.55, rotY: 0, w: 1.8, d: 0.75, collide: true, info: 'sala_espera' },
  { model: 'mesa_centro', x: -3.4, z: 12.3,  rotY: 0, w: 1.1, d: 0.6, collide: true },
  { model: 'butaca',      x: -5.2, z: 12.4,  rotY: Math.PI / 2, w: 0.9, d: 0.75, collide: true },
  { model: 'butaca',      x: -1.6, z: 12.4,  rotY: -Math.PI / 2, w: 0.9, d: 0.75, collide: true },
  { model: 'planta',      x: -0.6, z: 10.6,  rotY: 0.6, w: 0.42, d: 0.42, collide: true },
  { model: 'planta',      x: -5.55, z: 10.55, rotY: 2.1, w: 0.42, d: 0.42, collide: true },
  // Letrero con el logo en la pared de la oficina (cara sur, z = 10.1), sobre el sillón
  { model: 'letrero_logo', x: -3.4, z: 10.105, y: 1.15, rotY: 0, w: 2.4, d: 0.1 },
];

// Oficina (build_office.py). Como el lobby: decoración con collide (huella) e info opcional. Todo
// lejos de la mesa de juntas (los asientos de las reuniones van de x -9.9 a -5.1, z 3.5 a 6.5) y del
// paso entre puertas. Lo colgado va en las paredes que se ven desde la cámara: norte (cara z = 0.1)
// y oeste (cara x = -14.9). Los bots rodean el café, los escritorios y las plantas (botNav.js).
const W_OESTE = -14.895;
const W_NORTE = 0.105;
export const OFFICE = [
  // Rincón del café, contra la pared oeste (el frente mira a +X)
  { model: 'cocineta',    x: -14.6,  z: 4.3,  rotY: Math.PI / 2, w: 2.0, d: 0.6, collide: true, info: 'cafeteria' },
  { model: 'garrafon',    x: -14.7,  z: 5.75, rotY: Math.PI / 2, w: 0.34, d: 0.34, collide: true },
  { model: 'mesa_comida', x: -14.45, z: 7.2,  rotY: Math.PI / 2, w: 1.2, d: 0.7, collide: true },
  { model: 'cuadro_bosque', x: W_OESTE, z: 7.2, y: 1.15, rotY: Math.PI / 2, w: 0.9, d: 0.05 },
  // Pared norte: cuadros y el tablero anti-phishing junto a la compu de «Revisar correo»
  { model: 'cuadro_montanas',  x: -12.3, z: W_NORTE, y: 1.15, rotY: 0, w: 0.9, d: 0.05 },
  { model: 'cuadro_lago',      x: -7.9,  z: W_NORTE, y: 1.15, rotY: 0, w: 0.9, d: 0.05 },
  { model: 'tablero_phishing', x: -4.4,  z: W_NORTE, y: 0.95, rotY: 0, w: 1.3, d: 0.3, info: 'tablero_phishing' },
  // Dos escritorios en la parte libre del sureste: las pantallas miran a la cámara
  { model: 'escritorio',    x: -3.3, z: 7.0,  rotY: 0, w: 1.4, d: 0.7, collide: true },
  { model: 'escritorio',    x: -1.8, z: 7.0,  rotY: 0, w: 1.4, d: 0.7, collide: true },
  { model: 'silla_oficina', x: -3.2, z: 7.65, rotY: Math.PI - 0.25, w: 0.5, d: 0.5, collide: true },
  { model: 'silla_oficina', x: -1.9, z: 7.7,  rotY: Math.PI + 0.3, w: 0.5, d: 0.5, collide: true },
  // Plantas en las esquinas (planta.glb del lobby)
  { model: 'planta', x: -14.45, z: 9.45, rotY: 1.2, w: 0.42, d: 0.42, collide: true },
  { model: 'planta', x: -0.6,   z: 0.6,  rotY: 0.4, w: 0.42, d: 0.42, collide: true },
  { model: 'planta', x: -0.55,  z: 7.0,  rotY: 2.6, w: 0.42, d: 0.42, collide: true },
];

// Racks de la sala fría: dos filas frente a frente con el pasillo frío en medio (z = -5).
export const RACK_ROWS = { A: { z: -6.6, rotY: 0 }, B: { z: -3.4, rotY: Math.PI } };
export const RACK_XS = [-1.24, -0.62, 0, 0.62, 1.24];
export const RACKS = Object.entries(RACK_ROWS).flatMap(([row, r]) =>
  RACK_XS.map((x, i) => ({ id: `R-${row}${i + 1}`, x, z: r.z, rotY: r.rotY })),
);
export const COLD_AISLE = { x1: -1.55, x2: 1.55, z1: -6.12, z2: -3.88 };
// Contención del pasillo frío: puertas corredizas de vidrio en los dos extremos (se abren solas,
// como las del edificio, pero no se bloquean en la Visita) y techo de vidrio sobre los racks.
// rotY: el frente de contencion_puerta.glb (con el letrero) mira hacia afuera del pasillo.
export const COLD_DOORS = [
  { x: -1.6, z: -5, rotY: -Math.PI / 2 },
  { x: 1.6, z: -5, rotY: Math.PI / 2 },
];
export const COLD_ROOF = { x: 0, y: 2.02, z: -5 };

// Decoración de la sala fría (mismo formato que LOBBY). Lo de pared lleva y y su origen está
// en la espalda. El letrero «Solo personal autorizado» va del lado de la oficina, junto a la puerta.
export const SALA_FRIA = [
  { model: 'supresion_incendio', x: -4.675, z: -8.4, rotY: Math.PI / 2, w: 1.2, d: 0.45, collide: true, info: 'supresion' },
  { model: 'carrito_emergencia', x: 4.55,   z: -2.3, rotY: -Math.PI / 2, w: 0.6, d: 0.45, collide: true, info: 'crash_cart' },
  { model: 'sensor_ambiental',   x: -1.7,   z: -9.895, y: 1.45, rotY: 0, w: 0.8, d: 0.3, info: 'sensor_ambiental' },
  { model: 'aviso_comer',        x: -4.895, z: -3.3,   y: 1.15, rotY: Math.PI / 2, w: 0.4, d: 0.05 },
  { model: 'aviso_personal',     x: -0.45,  z: 0.105,  y: 1.4,  rotY: 0, w: 0.5, d: 0.05, room: 'oficina' },
];

// NOC / SOC: consola en media luna frente al videowall (pantalla del NOC + mapa de ataques + gráficas).
// consola_noc.glb tiene el origen en el centro del arco, pegado a la pared norte; los puestos están a
// `stations` (radianes desde +Z) y los operadores miran hacia la pared. Los relojes van en la pared oeste.
export const NOC_CONSOLE = { x: 4.6, z: 0.2, rIn: 4.0, rOut: 4.75, stations: [-24.75, -8.25, 8.25, 24.75].map((d) => (d * Math.PI) / 180) };
const nocAt = (r, a) => ({ x: NOC_CONSOLE.x + r * Math.sin(a), z: NOC_CONSOLE.z + r * Math.cos(a) });
// Colisión de la mesa: una caja por puesto (la caja que envuelve cada tramo de 1.25 × 0.75 girado).
const nocBoxes = NOC_CONSOLE.stations.map((a) => {
  const c = nocAt((NOC_CONSOLE.rIn + NOC_CONSOLE.rOut) / 2, a);
  const [cs, sn] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
  return { x: c.x, z: c.z, w: 2 * (cs * 0.625 + sn * 0.375), d: 2 * (sn * 0.625 + cs * 0.375) };
});
const W_SOC_OESTE = 0.105; // cara interior de la pared x = 0
const W_SOC_NORTE = 0.105; // cara interior de la pared z = 0
const PHONE_ANGLE = (31 * Math.PI) / 180;
export const SOC = [
  { model: 'consola_noc', x: NOC_CONSOLE.x, z: NOC_CONSOLE.z, rotY: 0, w: 1.8, d: 1.8, boxes: nocBoxes, info: 'consola_noc', infoAt: nocAt(4.4, 0) },
  ...NOC_CONSOLE.stations.map((a) => ({ model: 'silla_oficina', ...nocAt(5.15, a), rotY: a + Math.PI, w: 0.5, d: 0.5, collide: true })),
  { model: 'telefono_rojo', ...nocAt(4.45, PHONE_ANGLE), y: 0.72, rotY: PHONE_ANGLE, w: 0.6, d: 0.6, info: 'telefono_rojo' },
  // videowall (a la derecha de la pantalla del NOC) y la torreta de alerta encima
  { model: 'pantalla_mapa',     x: 5.25,  z: W_SOC_NORTE, y: 0.9,  rotY: 0, w: 2.4, d: 0.3, info: 'mapa_ataques' },
  { model: 'pantalla_graficas', x: 7.1,   z: W_SOC_NORTE, y: 0.9,  rotY: 0, w: 1.2, d: 0.3 },
  { model: 'torreta',           x: 3.975, z: W_SOC_NORTE, y: 2.22, rotY: 0, w: 0.6, d: 0.3, info: 'torreta', ownMaterials: true },
  { model: 'dias_sin_incidentes', x: 11.95, z: W_SOC_NORTE, y: 1.35, rotY: 0, w: 0.8, d: 0.3, info: 'dias_sin_incidentes' },
  // pared oeste: relojes, pizarrón y estante de manuales
  { model: 'relojes',             x: W_SOC_OESTE, z: 2.15, y: 1.13, rotY: Math.PI / 2, w: 3.4, d: 0.3, info: 'relojes' },
  { model: 'pizarron_incidentes', x: W_SOC_OESTE, z: 7.4,  y: 0.9,  rotY: Math.PI / 2, w: 1.8, d: 0.3, info: 'pizarron_incidentes' },
  { model: 'estante_manuales',    x: 0.28,        z: 9.35,          rotY: Math.PI / 2, w: 0.9, d: 0.35, collide: true, info: 'runbooks' },
  // puesto del jefe de turno (en su tarima, detrás de la consola) y su silla
  { model: 'jefe_turno',    x: 4.6, z: 7.45, rotY: 0, w: 1.8, d: 1.3, collide: true, info: 'jefe_turno' },
  { model: 'silla_oficina', x: 4.6, z: 7.75, y: 0.1, rotY: Math.PI, w: 0.5, d: 0.5 },
  { model: 'planta',   x: 0.55,  z: 0.55, rotY: 1.2, w: 0.42, d: 0.42, collide: true },
  { model: 'planta',   x: 14.5,  z: 0.6,  rotY: 0.3, w: 0.42, d: 0.42, collide: true },
  { model: 'planta',   x: 14.5,  z: 9.45, rotY: 2.4, w: 0.42, d: 0.42, collide: true },
  { model: 'garrafon', x: 14.7,  z: 5.0,  rotY: -Math.PI / 2, w: 0.34, d: 0.34, collide: true },
];

// MDF / Red (build_red.py): fila de racks de red con su losa levantada, diagrama de la red, mapa de puertos,
// llegada de los dos proveedores, carrete de fibra, mesa de trabajo con etiquetadora y estante de repuestos.
const W_RED_OESTE = 5.105;  // cara interior de la pared x = 5
const W_RED_NORTE = -9.895; // cara interior de la pared z = -10
const W_RED_ESTE = 14.895;  // cara interior de la pared x = 15
export const RED = [
  ...[7.6, 8.4, 9.2].map((x, i) => ({ model: 'rack_red', x, z: -6.95, rotY: 0, w: 0.8, d: 0.8, collide: true, ...(i === 1 ? { info: 'patch_panel' } : {}) })),
  { model: 'piso_levantado', x: 8.4, z: -5.9, rotY: 0, w: 1.0, d: 1.0, collide: true, info: 'piso_cables' },
  { model: 'diagrama_red',   x: W_RED_OESTE, z: -7.9, y: 0.85, rotY: Math.PI / 2, w: 3.0, d: 0.3, info: 'diagrama_red' },
  { model: 'mapa_puertos',   x: 13.9, z: W_RED_NORTE, y: 1.15, rotY: 0, w: 1.0, d: 0.3, info: 'mapa_puertos' },
  { model: 'entrada_proveedores', x: W_RED_ESTE, z: -8.6, y: 0.85, rotY: -Math.PI / 2, w: 1.1, d: 0.3, info: 'proveedores' },
  { model: 'carrete_fibra',  x: 14.5, z: -6.9, rotY: -Math.PI / 2, w: 0.5, d: 0.7, collide: true, info: 'fibra' },
  { model: 'mesa_trabajo_red', x: 14.52, z: -3.6, rotY: -Math.PI / 2, w: 1.6, d: 0.7, collide: true, info: 'mesa_red' },
  { model: 'etiquetadora',   x: 14.3, z: -3.6, y: 0.75, rotY: -Math.PI / 2 + 0.3, w: 0.5, d: 0.5, info: 'etiquetas' },
  { model: 'estante_repuestos', x: 5.32, z: -1.5, rotY: Math.PI / 2, w: 1.0, d: 0.4, collide: true, info: 'repuestos' },
];

// Bóveda (build_boveda.py): cámaras, detector, extintor de CO2, bitácora, destrucción segura, regla de dos personas,
// caja de llaves, mesa de ceremonia de llaves, marco de puerta de bóveda (del lado de MDF / Red) y cinta en el piso.
const W_BOV_OESTE = 5.105;   // cara interior de la pared x = 5
const W_BOV_NORTE = -15.895; // cara interior de la pared z = -16
const W_BOV_ESTE = 14.895;   // cara interior de la pared x = 15
const W_BOV_SUR = -10.105;   // cara interior de la pared z = -10 (la de la puerta)
export const BOVEDA = [
  { model: 'cinta_marco',   x: 10.1, z: -15.2, y: 0.002, rotY: 0, w: 6.6, d: 1.3 },
  { model: 'cinta_entrada', x: 12, z: -10.45, y: 0.002, rotY: 0, w: 1.6, d: 0.3, info: 'zona_restringida', infoAt: { x: 12, z: -10.9 } },
  { model: 'puerta_boveda', x: 12, z: -9.88, rotY: 0, w: 1.6, d: 0.15, info: 'puerta_boveda', room: 'red', infoAt: { x: 12, z: -9.4 } },
  { model: 'camara_seg',    x: W_BOV_OESTE, z: -15.55, y: 2.2, rotY: Math.atan2(1, 0.75), w: 0.4, d: 0.4, info: 'camaras', infoAt: { x: 5.75, z: -15.1 } },
  { model: 'camara_seg',    x: W_BOV_ESTE,  z: -10.45, y: 2.2, rotY: Math.atan2(-1, -0.75), w: 0.4, d: 0.4 },
  { model: 'detector_mov',  x: 14.55, z: W_BOV_NORTE, y: 2.25, rotY: -0.5, w: 0.3, d: 0.3, info: 'detector_movimiento', infoAt: { x: 14.3, z: -15.3 } },
  { model: 'extintor_co2',  x: 10.3, z: W_BOV_SUR, rotY: Math.PI, w: 0.32, d: 0.32, collide: true, info: 'extintor_co2', infoAt: { x: 10.3, z: -10.75 } },
  { model: 'bitacora',      x: 13.6, z: -10.8, rotY: -Math.PI / 2, w: 0.5, d: 0.42, collide: true, info: 'bitacora', infoAt: { x: 13.1, z: -10.8 } },
  { model: 'letrero_dos_personas', x: 10.9, z: W_BOV_NORTE, y: 1.2, rotY: 0, w: 0.6, d: 0.3, info: 'regla_dos_personas', infoAt: { x: 10.9, z: -15.3 } },
  { model: 'caja_llaves',   x: W_BOV_OESTE, z: -11.3, y: 1.05, rotY: Math.PI / 2, w: 0.5, d: 0.3, info: 'caja_llaves', infoAt: { x: 5.65, z: -11.3 } },
  { model: 'destruccion_segura', x: 5.38, z: -13.4, rotY: Math.PI / 2, w: 1.0, d: 0.5, collide: true, info: 'destruccion_datos' },
  { model: 'mesa_ceremonia', x: 7.6, z: -12.3, rotY: 0, w: 1.4, d: 0.8, collide: true, info: 'ceremonia_llaves' },
  { model: 'silla_oficina',  x: 7.25, z: -11.65, rotY: Math.PI, w: 0.5, d: 0.5, collide: true },
  { model: 'silla_oficina',  x: 7.95, z: -11.65, rotY: Math.PI, w: 0.5, d: 0.5, collide: true },
];

// Energía (build_energia.py): bancos de baterías, tablero PDU con charola, diagrama eléctrico y medidores, estación de
// seguridad eléctrica con tapete aislante, detector de hidrógeno y extractor, lavaojos, carrito con cámara térmica
// y pizarrón de pruebas del generador. La UPS y el tablero ATS ya estaban (EQUIPMENT).
const W_ENE_OESTE = -4.895;  // cara interior de la pared x = -5
const W_ENE_NORTE = -15.895; // cara interior de la pared z = -16
const W_ENE_ESTE = 4.895;    // cara interior de la pared x = 5
export const ENERGIA = [
  { model: 'banco_baterias', x: 3.85, z: -15.645, rotY: 0, w: 1.4, d: 0.5, collide: true, info: 'baterias' },
  { model: 'banco_baterias', x: 4.645, z: -13.4, rotY: -Math.PI / 2, w: 1.4, d: 0.5, collide: true },
  { model: 'tablero_pdu',    x: -0.65, z: W_ENE_NORTE, y: 0.6, rotY: 0, w: 0.9, d: 0.3, boxes: [{ x: -0.65, z: -15.77, w: 0.9, d: 0.25 }], info: 'pdu', infoAt: { x: -0.65, z: -15.2 } },
  { model: 'tapete_aislante', x: -1.55, z: -15.05, y: 0.001, rotY: 0, w: 2.6, d: 0.9 },
  { model: 'estacion_seguridad', x: -4.2, z: W_ENE_NORTE, y: 0.6, rotY: 0, w: 0.9, d: 0.3, info: 'seguridad_electrica', infoAt: { x: -4.2, z: -15.3 } },
  { model: 'pizarron_generador', x: 0.5, z: W_ENE_NORTE, y: 0.9, rotY: 0, w: 1.2, d: 0.3, info: 'pruebas_generador', infoAt: { x: 0.5, z: -15.3 } },
  { model: 'diagrama_electrico', x: W_ENE_OESTE, z: -13.3, y: 0.9, rotY: Math.PI / 2, w: 2.4, d: 0.3, info: 'diagrama_electrico' },
  { model: 'medidores', x: W_ENE_OESTE, z: -11.3, y: 1.25, rotY: Math.PI / 2, w: 0.8, d: 0.3, info: 'medidores', infoAt: { x: -4.3, z: -11.3 } },
  { model: 'extractor',   x: 4.3, z: W_ENE_NORTE, y: 1.85, rotY: 0, w: 0.5, d: 0.3 },
  { model: 'detector_h2', x: 3.6, z: -14.6, y: 2.5, rotY: 0, w: 0.2, d: 0.2, info: 'hidrogeno', infoAt: { x: 3.6, z: -14.6 } },
  { model: 'lavaojos', x: W_ENE_ESTE, z: -11.4, rotY: -Math.PI / 2, w: 0.4, d: 0.4, boxes: [{ x: 4.7, z: -11.4, w: 0.4, d: 0.45 }], info: 'lavaojos', infoAt: { x: 4.2, z: -11.4 } },
  { model: 'carrito_termico', x: -3.6, z: -10.75, rotY: Math.PI, w: 0.6, d: 0.45, collide: true, info: 'camara_termica' },
];

// Respaldos (build_respaldos.py): librería de cintas, NAS, estante de cintas, letrero RPO / RTO, cartel 3-2-1,
// pantalla de prueba de restauración, calendario, caja ignífuga con maletines, copia inmutable, carrito de cintas y
// escritorio del operador. La terminal T_BACKUP y el rack SRV-BACKUP ya estaban.
const W_RES_OESTE = -14.895; // cara interior de la pared x = -15
const W_RES_NORTE = -9.895;  // cara interior de la pared z = -10
export const RESPALDOS = [
  { model: 'libreria_cintas', x: -12.6, z: -9.445, rotY: 0, w: 1.2, d: 0.9, collide: true, info: 'libreria_cintas' },
  { model: 'nas_discos',      x: -8.6, z: -9.495, rotY: 0, w: 0.7, d: 0.8, collide: true, info: 'nas' },
  { model: 'letrero_rpo_rto', x: -8.6, z: W_RES_NORTE, y: 1.6, rotY: 0, w: 0.9, d: 0.3, info: 'rpo_rto', infoAt: { x: -8.6, z: -8.7 } },
  { model: 'estante_cintas',  x: -7.0, z: -9.695, rotY: 0, w: 1.0, d: 0.4, collide: true, info: 'estante_cintas' },
  { model: 'cartel_321',      x: W_RES_OESTE, z: -7.7, y: 1.0, rotY: Math.PI / 2, w: 1.4, d: 0.3, info: 'regla_321' },
  { model: 'pantalla_restauracion', x: W_RES_OESTE, z: -5.0, y: 1.45, rotY: Math.PI / 2, w: 0.9, d: 0.3, info: 'prueba_restauracion', infoAt: { x: -13.6, z: -6.0 } },
  { model: 'calendario_respaldos', x: W_RES_OESTE, z: -2.9, y: 1.35, rotY: Math.PI / 2, w: 0.9, d: 0.3, info: 'calendario_respaldos', infoAt: { x: -13.3, z: -2.9 } },
  { model: 'caja_ignifuga',   x: -14.595, z: -1.2, rotY: Math.PI / 2, w: 1.3, d: 0.6, collide: true, info: 'caja_ignifuga' },
  { model: 'copia_inmutable', x: -11.15, z: -9.595, rotY: 0, w: 0.8, d: 0.6, collide: true, info: 'copia_inmutable' },
  { model: 'carrito_cintas',  x: -14.35, z: -9.3, rotY: Math.PI / 2, w: 0.7, d: 0.45, collide: true, info: 'transporte_cintas' },
  { model: 'escritorio',      x: -14.545, z: -2.9, rotY: Math.PI / 2, w: 1.4, d: 0.7, collide: true },
  { model: 'silla_oficina',   x: -13.9, z: -2.9, rotY: -Math.PI / 2, w: 0.5, d: 0.5, collide: true },
];

// Pantalla del NOC (en la pared norte del NOC).
export const NOC_SCREEN = { x: 2.6, z: 0.12, y: 1.55, w: 2.6, h: 1.3 };
// Puerta principal (fachada de la recepción): cerrada en las partidas (ENTRANCE_BLOCK tapa el
// hueco); se abre en la Visita. De la recepción a la oficina se pasa por la puerta de z = 10.
export const ENTRANCE = { x: -10, z: 16 };
export const ENTRANCE_BLOCK = { x: -10, z: 16, w: 1.2, d: 0.3 };
// Visita: llegas a la banqueta, afuera de la barda; el guardia está en la caseta y la
// recepcionista detrás del mostrador.
export const VISIT_SPAWN = { x: -10, z: 29.7 };
export const GUARD_SPOT = { x: -13.9, z: 13, rot: Math.PI / 2 };
export const BOOTH = { x: -13.2, z: 28, w: 2.4, d: 2.0 }; // caseta de vigilancia
export const BOOTH_GUARD = { x: -13.2, z: 27.75, rot: 0 };
// Torniquete perimetral: cerrado hasta que el guardia lo libera (solo se llega en la Visita).
export const TURNSTILE_BLOCK = { x: -10, z: 28, w: 1.1, d: 0.3 };
// Barda del predio y calle (exterior.js). Entre la recepción (z = 16) y la barda quedan 12 m:
// plaza, andador y, a un lado, el estacionamiento con su entrada de autos.
export const SITE = { minX: -26, maxX: 28, minZ: -24, fenceZ: 28, streetZ1: 30.5, streetZ2: 38.5 };

// Huella en el suelo de algo rotado en múltiplos de 90°.
export function footprint(x, z, w, d, rotY = 0) {
  const quarter = Math.round(rotY / (Math.PI / 2));
  const swap = Math.abs(quarter) % 2 === 1;
  return { x, z, w: swap ? d : w, d: swap ? w : d };
}

// Tramos de pared. axis 'x' = la pared corre a lo largo de X (en z = at).
// axis 'z' = corre a lo largo de Z (en x = at). doors = huecos [desde, hasta].
// glass = muro de cristal (pared_cristal.glb): la fachada del lobby, hacia el parque y la calle.
export const WALLS = [
  { axis: 'x', at: -16, from: -5,  to: 5 }, // cuarto de energía (atrás de la sala fría)
  { axis: 'z', at: -5,  from: -16, to: -10 },
  { axis: 'z', at: 5,   from: -16, to: -10 }, // energía | bóveda
  { axis: 'x', at: -16, from: 5,   to: 15 }, // bóveda
  { axis: 'z', at: 15,  from: -16, to: -10 },
  { axis: 'x', at: -10, from: -15, to: 15, doors: [[-1, 1], [11, 13]] }, // sala fría → energía, red → bóveda
  { axis: 'x', at: 10,  from: -15, to: 15, doors: [[-11, -9]] }, // recepción → oficina
  { axis: 'x', at: 16,  from: -15, to: 0,  doors: [[-11, -9]], glass: true }, // entrada principal (ENTRANCE), fachada de cristal
  { axis: 'z', at: -15, from: -10, to: 16 },
  { axis: 'z', at: 15,  from: -10, to: 10 },
  { axis: 'z', at: 0,   from: 10,  to: 16, glass: true }, // lado este de la recepción (cristal)
  { axis: 'x', at: 0,   from: -15, to: 15, doors: [[-11, -9], [-3, -1], [9, 11]] },
  { axis: 'z', at: -5,  from: -10, to: 0,  doors: [[-6, -4]] },
  { axis: 'z', at: 5,   from: -10, to: 0,  doors: [[-6, -4]] },
  { axis: 'z', at: 0,   from: 0,   to: 10, doors: [[4, 6]] },
];

export const MEETING_TABLE = { x: -7.5, z: 5, w: 3.0, d: 1.4 }; // mesa_juntas.glb (elipse)
export const SPAWN = { x: -7.5, z: 7.6 };

export const TEAM_COLORS = [
  '#3b82f6', // azul
  '#ef4444', // rojo
  '#22c55e', // verde
  '#facc15', // amarillo
  '#a855f7', // morado
  '#f97316', // naranja
  '#ec4899', // rosa
  '#06b6d4', // cian
];

export function roomAt(x, z) {
  return ROOMS.find((r) => x >= r.x1 && x < r.x2 && z >= r.z1 && z < r.z2) ?? null;
}

// Tramos de 2 m para pared.glb / puerta.glb: [{ x, z, rotY, door, len }]. Si el muro no mide
// un múltiplo de 2 (la fachada de la recepción mide 15 m), el último tramo es más corto
// (len < 2) y world.js lo encoge: así no se sale de la esquina.
export function wallTiles() {
  const tiles = [];
  for (const wall of WALLS) {
    const doors = wall.doors ?? [];
    for (let a = wall.from; a < wall.to; a += 2) {
      const len = Math.min(2, wall.to - a);
      const mid = a + len / 2;
      const door = len === 2 && doors.some(([d1, d2]) => mid > d1 && mid < d2);
      tiles.push(
        wall.axis === 'x'
          ? { x: mid, z: wall.at, rotY: 0, door, len, glass: !!wall.glass }
          : { x: wall.at, z: mid, rotY: Math.PI / 2, door, len, glass: !!wall.glass },
      );
    }
  }
  return tiles;
}

// Esquinas y uniones donde termina un tramo (para tapar el hueco entre piezas).
export function wallJoints() {
  const key = (x, z) => `${x},${z}`;
  const joints = new Map();
  for (const wall of WALLS) {
    for (const a of [wall.from, wall.to]) {
      const [x, z] = wall.axis === 'x' ? [a, wall.at] : [wall.at, a];
      joints.set(key(x, z), { x, z });
    }
  }
  return [...joints.values()];
}

// Convierte los tramos de pared en cajas {x, z, w, d} (w = tamaño en X, d = en Z).
export function wallBoxes() {
  const boxes = [];
  for (const wall of WALLS) {
    const pieces = [];
    let start = wall.from;
    for (const [a, b] of wall.doors ?? []) {
      pieces.push([start, a + DOOR_PILLAR]); // los pilares del marco también chocan
      start = b - DOOR_PILLAR;
    }
    pieces.push([start, wall.to]);
    for (const [a, b] of pieces) {
      if (b - a <= 0) continue;
      const mid = (a + b) / 2;
      const len = b - a + WALL_T; // cierra las esquinas
      boxes.push(
        wall.axis === 'x'
          ? { x: mid, z: wall.at, w: len, d: WALL_T }
          : { x: wall.at, z: mid, w: WALL_T, d: len },
      );
    }
  }
  return boxes;
}
