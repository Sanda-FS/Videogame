// Navegación de los bots: cuartos, puertas y puntos de las consolas (copia del mapa del cliente,
// client/src/scene/mapData.js). Las rutas son listas de puntos con hora de llegada: el cliente
// las anima solo y el servidor no necesita mandar posiciones cada 200 ms.

export const BOT_SPEED = 3; // m/s (los humanos caminan a 4)

export const NAV_ROOMS = {
  respaldos: { x1: -15, x2: -5, z1: -10, z2: 0, center: { x: -10, z: -5 } },
  servidores: { x1: -5, x2: 5, z1: -10, z2: 0, center: { x: 0, z: -5 } },
  red: { x1: 5, x2: 15, z1: -10, z2: 0, center: { x: 10, z: -5 } },
  oficina: { x1: -15, x2: 0, z1: 0, z2: 10, center: { x: -3.5, z: 3 } },
  recepcion: { x1: -15, x2: 0, z1: 10, z2: 16, center: { x: -7.5, z: 13 } },
  soc: { x1: 0, x2: 15, z1: 0, z2: 10, center: { x: 8, z: 5 } },
  energia: { x1: -5, x2: 5, z1: -16, z2: -10, center: { x: 0, z: -13 } },
  boveda: { x1: 5, x2: 15, z1: -16, z2: -10, center: { x: 10, z: -12.6 } },
};

// Puertas: centro y normal (dirección de a → b).
const DOORS = [
  { a: 'oficina', b: 'respaldos', x: -10, z: 0, nx: 0, nz: -1 },
  { a: 'oficina', b: 'servidores', x: -2, z: 0, nx: 0, nz: -1 },
  { a: 'soc', b: 'red', x: 10, z: 0, nx: 0, nz: -1 },
  { a: 'respaldos', b: 'servidores', x: -5, z: -5, nx: 1, nz: 0 },
  { a: 'servidores', b: 'red', x: 5, z: -5, nx: 1, nz: 0 },
  { a: 'oficina', b: 'soc', x: 0, z: 5, nx: 1, nz: 0 },
  { a: 'oficina', b: 'recepcion', x: -10, z: 10, nx: 0, nz: 1 },
  { a: 'servidores', b: 'energia', x: 0, z: -10, nx: 0, nz: -1 },
  { a: 'red', b: 'boveda', x: 12, z: -10, nx: 0, nz: -1 },
];

// Dónde se para un robot para usar cada consola (frente a ella).
export const STANDS = {
  T_RESTART: { x: -3.5, z: -2 },
  T_CABLES: { x: 7.5, z: -8.6 },
  T_PING: { x: 6.3, z: -8.8 },
  T_VAULT: { x: 8.4, z: -14.5 },
  T_FIREWALL: { x: 8.35, z: 1.5 },
  T_BACKUP: { x: -13.5, z: -5 },
  T_PHISH_CHECK: { x: -6, z: 1.5 },
  'SRV-WEB': { x: 1.6, z: -8.3 },
  'SW-CORE': { x: 10, z: -8.3 },
  'VAULT-HSM': { x: 12.6, z: -14.2 },
  'SRV-BACKUP': { x: -10, z: -8.3 },
  'FW-01': { x: 13, z: 1.7 },
  'SRV-MAIL': { x: -13.3, z: 1.6 },
  // Aires de precisión de la sala fría
  'CRAC-1': { x: -3.3, z: -8.3 },
  'CRAC-2': { x: 3.3, z: -8.3 },
  // Tareas de terminal: se hacen en el rack de su servidor
  T_DISK: { x: -10, z: -8.3 },
  T_MINER: { x: 1.6, z: -8.3 },
  T_CRON: { x: -13.3, z: 1.6 },
};
// Racks de la sala fría (filas A y B frente al pasillo frío, z = -5): se revisan desde el pasillo.
export const RACK_ROWS = { A: { z: -6.6, rotY: 0 }, B: { z: -3.4, rotY: Math.PI } };
export const RACK_XS = [-1.24, -0.62, 0, 0.62, 1.24];
for (const [row, r] of Object.entries(RACK_ROWS)) {
  RACK_XS.forEach((x, i) => {
    STANDS[`R-${row}${i + 1}`] = { x, z: r.z > -5 ? -4.75 : -5.25 };
  });
}

// Obstáculos que hay que rodear (cajas ya agrandadas con margen).
const OBSTACLES = [
  { x1: -9.6, x2: -5.4, z1: 3.7, z2: 6.3 }, // mesa de juntas
  { x1: -15, x2: -12.1, z1: 11.4, z2: 14.6 }, // mostrador de la recepción (y la recepcionista)
  { x1: -6.1, x2: 0, z1: 10, z2: 13.25 }, // sala de espera del lobby (sillón, butacas, mesa, plantas: LOBBY)
  { x1: -15, x2: -13.7, z1: 3.0, z2: 8.1 }, // rincón del café de la oficina (barra, garrafón, mesa con comida: OFFICE)
  { x1: -15, x2: -14.0, z1: 9.0, z2: 10 }, // planta de la esquina suroeste de la oficina
  { x1: -4.35, x2: -0.1, z1: 6.3, z2: 8.25 }, // escritorios, sillas y planta del sureste de la oficina
  { x1: -1.0, x2: 0, z1: 0, z2: 1.0 }, // planta de la esquina noreste de la oficina
  { x1: -2.1, x2: 2.1, z1: -7.6, z2: -5.6 }, // fila A de racks (sala fría)
  { x1: -2.1, x2: 2.1, z1: -4.4, z2: -2.4 }, // fila B de racks
  { x1: -4.7, x2: -1.9, z1: -10, z2: -8.5 }, // CRAC-1
  { x1: 1.9, x2: 4.7, z1: -10, z2: -8.5 }, // CRAC-2
  { x1: -5, x2: -4.1, z1: -9.3, z2: -7.5 }, // tanques contra incendios (SALA_FRIA)
  { x1: 4.0, x2: 5, z1: -3.0, z2: -1.6 }, // carrito de emergencia (SALA_FRIA)
  { x1: 1.3, x2: 7.9, z1: 3.3, z2: 5.9 }, // consola en media luna y sus sillas (NOC / SOC)
  { x1: 3.35, x2: 5.85, z1: 6.45, z2: 8.4 }, // puesto del jefe de turno (tarima)
  { x1: 0, x2: 0.75, z1: 8.7, z2: 10 }, // estante de manuales
  { x1: 0, x2: 1.05, z1: 0, z2: 1.05 }, // planta noroeste del SOC
  { x1: 13.95, x2: 15, z1: 0, z2: 1.1 }, // planta noreste del SOC
  { x1: 13.95, x2: 15, z1: 8.9, z2: 10 }, // planta sureste del SOC
  { x1: 14.3, x2: 15, z1: 4.6, z2: 5.4 }, // garrafón del SOC
  { x1: 6.9, x2: 9.95, z1: -7.65, z2: -5.08 }, // fila de racks de red y la losa levantada (MDF / Red)
  { x1: 13.95, x2: 15, z1: -7.45, z2: -6.35 }, // carrete de fibra
  { x1: 13.95, x2: 15, z1: -4.6, z2: -2.6 }, // mesa de trabajo de red
  { x1: 5, x2: 5.75, z1: -2.2, z2: -0.8 }, // estante de repuestos
  { x1: 6.4, x2: 8.8, z1: -13.05, z2: -11.15 }, // mesa de ceremonia de llaves y sus sillas (bóveda)
  { x1: 5, x2: 5.9, z1: -14.15, z2: -12.65 }, // trituradora y caja de destrucción segura
  { x1: 13.2, x2: 14.0, z1: -11.3, z2: -10.3 }, // bitácora de acceso
  { x1: 10.0, x2: 10.6, z1: -10.75, z2: -10 }, // extintor de CO2
  { x1: 2.9, x2: 4.8, z1: -16, z2: -15.15 }, // banco de baterías norte (energía)
  { x1: 4.15, x2: 5, z1: -14.35, z2: -12.45 }, // banco de baterías este
  { x1: -1.35, x2: 0.05, z1: -16, z2: -15.4 }, // tablero PDU
  { x1: 4.2, x2: 5, z1: -11.9, z2: -10.9 }, // lavaojos
  { x1: -4.15, x2: -3.05, z1: -11.25, z2: -10.25 }, // carrito con cámara térmica
  { x1: -13.45, x2: -11.75, z1: -10, z2: -8.75 }, // librería de cintas (respaldos)
  { x1: -9.2, x2: -8.0, z1: -10, z2: -8.85 }, // NAS
  { x1: -7.75, x2: -6.25, z1: -10, z2: -9.25 }, // estante de cintas
  { x1: -15, x2: -14.05, z1: -2.1, z2: -0.3 }, // caja ignífuga y maletines
  { x1: -11.8, x2: -10.5, z1: -10, z2: -9.05 }, // copia inmutable
  { x1: -15, x2: -13.85, z1: -10, z2: -8.7 }, // carrito de transporte de cintas
  { x1: -15, x2: -13.4, z1: -3.85, z2: -1.95 }, // escritorio del operador de respaldos (pared oeste)
  { x1: 0.9, x2: 3.1, z1: -16, z2: -14.8 }, // UPS (cuarto de energía)
  { x1: -3.4, x2: -1.6, z1: -16, z2: -15.2 }, // tablero ATS (la planta de emergencia está afuera)
  { x1: 6.9, x2: 9.9, z1: -16, z2: -14.9 }, // pared de cajas fuertes (bóveda)
  { x1: 11.9, x2: 13.3, z1: -16, z2: -14.6 }, // gabinete de los HSM (bóveda)
];

export function navRoomAt(x, z) {
  for (const [id, r] of Object.entries(NAV_ROOMS)) {
    if (x >= r.x1 && x < r.x2 && z >= r.z1 && z < r.z2) return id;
  }
  return null;
}

// Cuartos a recorrer (BFS por puertas): [{ door, from, to }]
function roomRoute(fromRoom, toRoom) {
  if (fromRoom === toRoom) return [];
  const prev = new Map([[fromRoom, null]]);
  const queue = [fromRoom];
  while (queue.length) {
    const room = queue.shift();
    if (room === toRoom) break;
    for (const door of DOORS) {
      const next = door.a === room ? door.b : door.b === room ? door.a : null;
      if (next && !prev.has(next)) {
        prev.set(next, { room, door });
        queue.push(next);
      }
    }
  }
  const steps = [];
  for (let r = toRoom; prev.get(r); r = prev.get(r).room) {
    steps.unshift({ door: prev.get(r).door, from: prev.get(r).room, to: r });
  }
  return steps;
}

// ¿El segmento cruza la caja? (Liang–Barsky)
function hits(a, b, box) {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const edges = [
    [-dx, a.x - box.x1],
    [dx, box.x2 - a.x],
    [-dz, a.z - box.z1],
    [dz, box.z2 - a.z],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Rodea obstáculos; repite porque un desvío puede toparse con otro obstáculo.
function detour(points) {
  let out = points;
  for (let i = 0; i < 4; i++) {
    const next = detourOnce(out);
    if (next.length === out.length) return next;
    out = next;
  }
  return out;
}

// Inserta esquinas para rodear el primer obstáculo de cada tramo.
function detourOnce(points) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = out[out.length - 1];
    const b = points[i];
    // Solo cuenta si de verdad entra (no si roza el borde) y las esquinas quedan un poco afuera.
    const box = OBSTACLES.find((o) => hits(a, b, shrink(o)));
    if (box) {
      const m = 0.1;
      const corners = [
        { x: box.x1 - m, z: box.z1 - m },
        { x: box.x2 + m, z: box.z1 - m },
        { x: box.x1 - m, z: box.z2 + m },
        { x: box.x2 + m, z: box.z2 + m },
      ];
      // Una esquina visible desde los dos extremos; si no hay, dos esquinas del mismo lado.
      const single = corners
        .filter((c) => !hits(a, c, shrink(box)) && !hits(c, b, shrink(box)))
        .sort((c1, c2) => dist(a, c1) + dist(c1, b) - (dist(a, c2) + dist(c2, b)))[0];
      if (single) out.push(single);
      else {
        const pairs = [
          [corners[0], corners[1]], [corners[1], corners[0]],
          [corners[2], corners[3]], [corners[3], corners[2]],
          [corners[0], corners[2]], [corners[2], corners[0]],
          [corners[1], corners[3]], [corners[3], corners[1]],
        ].filter(([c1, c2]) => !hits(a, c1, shrink(box)) && !hits(c2, b, shrink(box)));
        pairs.sort((p, q) => dist(a, p[0]) + dist(p[1], b) - (dist(a, q[0]) + dist(q[1], b)));
        if (pairs[0]) out.push(...pairs[0]);
      }
    }
    out.push(b);
  }
  return out;
}

const shrink = (b) => ({ x1: b.x1 + 0.05, x2: b.x2 - 0.05, z1: b.z1 + 0.05, z2: b.z2 - 0.05 });

// Ruta de `from` a `to` empezando en `t0`.
// Devuelve { points: [{ x, z, t }], enters: [{ t, room }], arriveAt }
export function planPath(from, to, t0, speed = BOT_SPEED) {
  const fromRoom = navRoomAt(from.x, from.z) ?? 'oficina';
  const toRoom = navRoomAt(to.x, to.z) ?? fromRoom;
  const raw = [{ x: from.x, z: from.z }];
  for (const step of roomRoute(fromRoom, toRoom)) {
    const d = step.door;
    const sign = step.from === d.a ? 1 : -1;
    raw.push({ x: d.x - d.nx * 0.9 * sign, z: d.z - d.nz * 0.9 * sign });
    raw.push({ x: d.x + d.nx * 0.9 * sign, z: d.z + d.nz * 0.9 * sign, enter: step.to });
  }
  raw.push({ x: to.x, z: to.z });

  const pts = detour(raw);
  const points = [];
  const enters = [];
  let t = t0;
  pts.forEach((p, i) => {
    if (i > 0) t += (dist(pts[i - 1], p) / speed) * 1000;
    points.push({ x: round(p.x), z: round(p.z), t: Math.round(t) });
    if (p.enter) enters.push({ t: Math.round(t), room: p.enter });
  });
  return { points, enters, arriveAt: Math.round(t) };
}

// Posición en la ruta a la hora `now`.
export function sampleAt(points, now) {
  if (!points?.length) return null;
  if (now <= points[0].t) return { x: points[0].x, z: points[0].z };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (now <= b.t) {
      const k = b.t === a.t ? 1 : (now - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
    }
  }
  const last = points[points.length - 1];
  return { x: last.x, z: last.z };
}

// Un punto al azar dentro de un cuarto (lejos de paredes y de la mesa).
export function randomSpot(roomId, rand = Math.random) {
  const r = NAV_ROOMS[roomId];
  for (let i = 0; i < 10; i++) {
    const p = { x: r.x1 + 2 + rand() * (r.x2 - r.x1 - 4), z: r.z1 + 2 + rand() * (r.z2 - r.z1 - 4) };
    if (!OBSTACLES.some((o) => p.x > o.x1 && p.x < o.x2 && p.z > o.z1 && p.z < o.z2)) return p;
  }
  return { ...r.center };
}

const round = (v) => Math.round(v * 100) / 100;
