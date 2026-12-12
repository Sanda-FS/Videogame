// Datos del mapa (5 cuartos). Unidades en metros, rejilla de 2 m.
// Norte = -Z (arriba en el diagrama de PROYECTO.md 3.1).
//
//  ┌────────────┬─────────────┬────────────┐  z = -10
//  │ RESPALDOS  │  SERVIDORES │    RED     │
//  ├────────────┴──────┬──────┴────────────┤  z = 0
//  │      OFICINA      │    SOC / FW       │
//  └───────────────────┴───────────────────┘  z = 10
//  x = -15           x = 0               x = 15

export const WALL_H = 2.5;
export const WALL_T = 0.2;
// Cada puerta ocupa un tramo de 2 m: hueco de 1 m al centro y un pilar de 0.5 m a cada lado
// (puerta.glb). Las hojas corredizas se guardan dentro de los pilares.
export const DOOR_OPENING = 1.0;
const DOOR_PILLAR = (2 - DOOR_OPENING) / 2;

export const BOUNDS = { minX: -15, maxX: 15, minZ: -10, maxZ: 10 };

// floor = tinte que se multiplica sobre el material Floor de piso.glb.
// server = rack del cuarto (rack.glb mide 0.62 × 0.95; rotY 0 = frente hacia +Z).
export const ROOMS = [
  { id: 'respaldos',  name: 'Respaldos',          x1: -15, x2: -5, z1: -10, z2: 0,  floor: '#f1f6fb', server: { id: 'SRV-BACKUP', x: -10,   z: -9.4, rotY: 0 } },
  { id: 'servidores', name: 'Sala de servidores', x1: -5,  x2: 5,  z1: -10, z2: 0,  floor: '#eef4fd', server: { id: 'SRV-WEB',    x: 0,     z: -9.4, rotY: 0 } },
  { id: 'red',        name: 'Cuarto de red',      x1: 5,   x2: 15, z1: -10, z2: 0,  floor: '#eef9f6', server: { id: 'SW-CORE',    x: 10,    z: -9.4, rotY: 0 } },
  { id: 'oficina',    name: 'Oficina',            x1: -15, x2: 0,  z1: 0,   z2: 10, floor: '#ffffff', server: { id: 'SRV-MAIL',   x: -14.4, z: 1.6,  rotY: Math.PI / 2 } },
  { id: 'soc',        name: 'SOC / Firewall',     x1: 0,   x2: 15, z1: 0,   z2: 10, floor: '#f4f2fd', server: { id: 'FW-01',      x: 13,    z: 0.63, rotY: 0 } },
];

// Consolas de tareas (PROYECTO.md 2.4). w × d = huella sin rotar (X × Z).
// Todo va contra paredes norte u oeste: la cámara mira desde el sureste y
// las paredes sur/este taparían lo que esté pegado a ellas.
export const PROPS = [
  { model: 'terminal', task: 'T_RESTART',     label: 'Reiniciar servicio',  x: -4.5,  z: -2,    rotY: Math.PI / 2, w: 1.4, d: 0.7 },
  { model: 'switch',   task: 'T_CABLES',      label: 'Conectar cables',     x: 7.5,   z: -9.55, rotY: 0,           w: 0.9, d: 0.55 },
  { model: 'router',   task: 'T_PING',        label: 'Diagnosticar la red', x: 13,    z: -9.7,  rotY: 0,           w: 0.5, d: 0.4 },
  { model: 'terminal', task: 'T_FIREWALL',    label: 'Configurar firewall', x: 5.5,   z: 0.5,   rotY: 0,           w: 1.4, d: 0.7 },
  { model: 'terminal', task: 'T_BACKUP',      label: 'Hacer respaldo',      x: -14.5, z: -5,    rotY: Math.PI / 2, w: 1.4, d: 0.7 },
  { model: 'terminal', task: 'T_PHISH_CHECK', label: 'Revisar correo',      x: -6,    z: 0.5,   rotY: 0,           w: 1.4, d: 0.7 },
];

// Huella en el suelo de algo rotado en múltiplos de 90°.
export function footprint(x, z, w, d, rotY = 0) {
  const quarter = Math.round(rotY / (Math.PI / 2));
  const swap = Math.abs(quarter) % 2 === 1;
  return { x, z, w: swap ? d : w, d: swap ? w : d };
}

// Tramos de pared. axis 'x' = la pared corre a lo largo de X (en z = at).
// axis 'z' = corre a lo largo de Z (en x = at). doors = huecos [desde, hasta].
export const WALLS = [
  { axis: 'x', at: -10, from: -15, to: 15 },
  { axis: 'x', at: 10,  from: -15, to: 15 },
  { axis: 'z', at: -15, from: -10, to: 10 },
  { axis: 'z', at: 15,  from: -10, to: 10 },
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

// Tramos de 2 m para pared.glb / puerta.glb: [{ x, z, rotY, door }]
export function wallTiles() {
  const tiles = [];
  for (const wall of WALLS) {
    const doors = wall.doors ?? [];
    for (let a = wall.from; a < wall.to; a += 2) {
      const mid = a + 1;
      const door = doors.some(([d1, d2]) => mid > d1 && mid < d2);
      tiles.push(
        wall.axis === 'x'
          ? { x: mid, z: wall.at, rotY: 0, door }
          : { x: wall.at, z: mid, rotY: Math.PI / 2, door },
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
