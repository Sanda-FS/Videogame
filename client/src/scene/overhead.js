import * as THREE from 'three';
import { WALL_H, ROOMS } from './mapData.js';

// Instalaciones colgadas del techo: solo se ven en primera persona (desde arriba taparían
// todo, igual que el techo). Siguen la lógica de un site real:
//  · Energía (charola negra): acometida → ATS → UPS → filas de racks (por la parte de atrás).
//  · Datos (canaleta amarilla de fibra): MDF → sala fría (por el frente de los racks) y → NOC.
//  · Aire: el CRAC sopla frío bajo el piso técnico; el aire caliente sube en los pasillos
//    calientes, entra por las rejillas del plafón (plenum de retorno) y baja al CRAC por su ducto.
//  · Refrigerante: del CRAC sale por el techo hasta la pared este y de ahí a las condensadoras.
//  · Oficina y NOC: ducto redondo de aire acondicionado normal con difusores.

const UP = new THREE.Vector3(0, 1, 0);
const mats = new Map();
const mat = (color, opts = {}) => {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts }));
  return mats.get(key);
};

// Tubo recto entre dos puntos.
export function tube(a, b, r, material, segments = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, segments), material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

// Tubo por varios puntos [[x, y, z], ...] con codos redondos.
export function tubePath(points, r, material) {
  const g = new THREE.Group();
  const v = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  for (let i = 1; i < v.length; i++) g.add(tube(v[i - 1], v[i], r, material));
  for (let i = 1; i < v.length - 1; i++) {
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), material);
    elbow.position.copy(v[i]);
    g.add(elbow);
  }
  return g;
}

function boxAt(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

// Charola a lo largo de X o Z entre dos puntos del plano (misma altura y).
// kind 'power' = charola de escalera con cables negros; 'data' = canaleta amarilla.
function tray(g, [x1, z1], [x2, z2], y, kind) {
  const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
  const len = Math.abs(alongX ? x2 - x1 : z2 - z1) + 0.3;
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  const W = kind === 'power' ? 0.3 : 0.2;
  const [sx, sz] = alongX ? [len, W] : [W, len];
  const shell = kind === 'power' ? mat('#9aa3ad', { metalness: 0.4 }) : mat('#f2c230');
  // fondo + dos costados (la canaleta de datos se ve como U amarilla)
  g.add(boxAt(sx, 0.012, sz, shell, cx, y, cz));
  const side = (o) => boxAt(alongX ? len : 0.012, 0.07, alongX ? 0.012 : len, shell, cx + (alongX ? 0 : o), y + 0.035, cz + (alongX ? o : 0));
  g.add(side(-W / 2), side(W / 2));
  if (kind === 'power') {
    // peldaños de la escalera y el mazo de cables
    for (let a = -len / 2 + 0.15; a < len / 2; a += 0.3) {
      g.add(boxAt(alongX ? 0.025 : W, 0.015, alongX ? W : 0.025, shell, cx + (alongX ? a : 0), y + 0.012, cz + (alongX ? 0 : a)));
    }
    g.add(boxAt(alongX ? len - 0.02 : W * 0.7, 0.05, alongX ? W * 0.7 : len - 0.02, mat('#24282e'), cx, y + 0.04, cz));
  }
}

export function buildOverhead(scene) {
  const g = new THREE.Group();
  g.name = 'Instalaciones del techo';
  g.visible = false;

  // ---------- Energía: charola de escalera a 2.30 m ----------
  const PY = 2.3;
  const power = [
    [[-12.6, -9.5], [-7, -9.5]], // ATS → UPS
    [[-7, -9.5], [-7, -7.6]],
    [[-7, -7.6], [-2.1, -7.6]], // entra a la sala fría (sobre el pasillo caliente)
    [[-2.1, -7.6], [-2.1, -3.15]],
    [[-2.1, -6.85], [1.6, -6.85]], // fila A, por atrás
    [[-2.1, -3.15], [1.6, -3.15]], // fila B, por atrás
  ];
  for (const [a, b] of power) tray(g, a, b, PY, 'power');
  const cable = mat('#24282e');
  // bajadas: del ATS y la UPS a la charola, y de la charola a cada rack (fuentes A y B)
  g.add(boxAt(0.12, PY - 1.7, 0.1, cable, -12.6, (PY + 1.7) / 2, -9.55));
  g.add(boxAt(0.12, PY - 1.91, 0.1, cable, -7, (PY + 1.91) / 2, -9.5));
  for (const x of [-1.24, -0.62, 0, 0.62, 1.24]) {
    for (const z of [-6.85, -3.15]) g.add(boxAt(0.05, PY - 2.0, 0.05, cable, x, (PY + 2.0) / 2, z));
  }

  // ---------- Datos: canaleta amarilla a 2.42 m ----------
  const DY = 2.42;
  const data = [
    [[7.5, -9.4], [7.5, -5]], // del switch del MDF
    [[7.5, -5], [-2.5, -5]], // cruza a la sala fría por la puerta
    [[-2.5, -6.35], [-2.5, -3.65]],
    [[-2.5, -6.35], [1.6, -6.35]], // fila A, por el frente
    [[-2.5, -3.65], [1.6, -3.65]], // fila B, por el frente
    [[10.9, -9.25], [10.9, 0.6]], // del core al NOC, a un lado del cartel SW-CORE
    [[13, 0.6], [-13.8, 0.6]], // NOC (firewall, pantalla) y oficina (servidor de correo)
  ];
  for (const [a, b] of data) tray(g, a, b, DY, 'data');
  const fiber = mat('#f2c230');
  g.add(boxAt(0.06, DY - 1.0, 0.06, fiber, 7.5, (DY + 1.0) / 2, -9.4));
  // del techo del rack SW-CORE sube por la orilla y cruza a la canaleta (lejos de su cartel)
  g.add(boxAt(0.06, 0.16, 0.06, fiber, 10.25, 2.08, -9.25));
  g.add(boxAt(0.7, 0.06, 0.06, fiber, 10.57, 2.16, -9.25));
  g.add(boxAt(0.06, DY - 2.16, 0.06, fiber, 10.9, (DY + 2.16) / 2, -9.25));
  g.add(boxAt(0.06, DY - 2.0, 0.06, fiber, 13, (DY + 2.0) / 2, 0.75));
  g.add(boxAt(0.06, DY - 2.0, 0.06, fiber, -14.2, (DY + 2.0) / 2, 1.6));
  for (const x of [-1.24, -0.62, 0, 0.62, 1.24]) {
    for (const z of [-6.35, -3.65]) g.add(boxAt(0.03, DY - 2.0, 0.03, fiber, x, (DY + 2.0) / 2, z));
  }

  // ---------- Aire de la sala fría ----------
  // Rejillas de retorno en el plafón, sobre los pasillos calientes (atrás de cada fila)
  const grille = mat('#59626c');
  const frame = mat('#dfe5ea');
  for (const z of [-7.95, -2.05]) {
    for (let x = -1.55; x <= 1.56; x += 0.62) {
      g.add(boxAt(0.58, 0.01, 0.58, frame, x, WALL_H - 0.006, z));
      for (let k = -2; k <= 2; k++) g.add(boxAt(0.5, 0.012, 0.05, grille, x, WALL_H - 0.012, z + k * 0.1));
    }
  }
  // Ducto de retorno de cada CRAC: del plenum del plafón a la toma de arriba del equipo
  const duct = mat('#c9d1d9', { metalness: 0.3, roughness: 0.5 });
  for (const x of [-3.3, 3.3]) {
    g.add(boxAt(1.3, WALL_H - 2.01, 0.6, duct, x, (WALL_H + 2.01) / 2, -9.45));
    for (let k = 0; k < 3; k++) g.add(boxAt(1.32, 0.02, 0.62, mat('#aab4be'), x, 2.1 + k * 0.13, -9.45));
  }

  // ---------- Refrigerante: CRAC → pared este → condensadoras (afuera) ----------
  const insul = mat('#2f343b', { roughness: 0.9 });
  const copper = mat('#c98a5a', { metalness: 0.6, roughness: 0.4 });
  for (const [y, m] of [[2.4, insul], [2.28, copper]]) {
    g.add(tubePath([[-2.5, 2.0, -9.84], [-2.5, y, -9.84], [15.0, y, -9.84]], y === 2.4 ? 0.04 : 0.025, m));
    g.add(tubePath([[4.1, 2.0, -9.84], [4.1, y, -9.84]], y === 2.4 ? 0.04 : 0.025, m));
  }

  // ---------- Oficina y NOC: ducto redondo con difusores ----------
  const hvac = mat('#d7dde3', { metalness: 0.35, roughness: 0.45 });
  for (const [x1, x2] of [[-14.2, -0.5], [0.5, 14.2]]) {
    g.add(tube(new THREE.Vector3(x1, 2.3, 6.8), new THREE.Vector3(x2, 2.3, 6.8), 0.15, hvac, 12));
    for (let x = x1 + 1.5; x < x2 - 1; x += 3.5) {
      g.add(tube(new THREE.Vector3(x, 2.3, 6.8), new THREE.Vector3(x, WALL_H, 6.8), 0.08, hvac));
      g.add(boxAt(0.5, 0.02, 0.5, mat('#f4f6f8'), x, WALL_H - 0.012, 6.8));
      for (let k = -1; k <= 1; k++) g.add(boxAt(0.36, 0.01, 0.03, grille, x, WALL_H - 0.024, 6.8 + k * 0.1));
    }
  }

  // ---------- Detectores de humo (uno o dos por cuarto) ----------
  const detector = mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.15 });
  const led = new THREE.MeshStandardMaterial({ color: '#f36b6b', emissive: '#f36b6b', emissiveIntensity: 1.2 });
  for (const room of ROOMS) {
    const xs = room.x2 - room.x1 > 12 ? [room.x1 + 4, room.x2 - 4] : [(room.x1 + room.x2) / 2 + 1.2];
    for (const x of xs) {
      const z = (room.z1 + room.z2) / 2 + 1.1;
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.04, 14), detector);
      d.position.set(x, WALL_H - 0.02, z);
      g.add(d);
      g.add(boxAt(0.015, 0.01, 0.015, led, x + 0.05, WALL_H - 0.045, z));
    }
  }

  // nada de esto proyecta sombra: está pegado al techo, que ya no la deja pasar
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  scene.add(g);
  return g;
}
