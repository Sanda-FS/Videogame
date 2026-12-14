import * as THREE from 'three';
import { BOOTH, SITE, TURNSTILE_BLOCK } from './mapData.js';
import { tubePath } from './overhead.js';

// Exterior del site, low-poly y con geometría de Three.js: pasto, banquetas, calle, barda
// perimetral con caseta de vigilancia y torniquete, estacionamiento, condensadoras del aire
// de precisión y un parque con árboles. Casi todo queda al sur y al este del edificio, que
// es lo que alcanza la cámara isométrica (mira desde el sureste).
// Las cosas sólidas agregan su caja a `colliders` (mismo formato que world.js: {x, z, w, d}).

const C = {
  grass: '#b9d59e',
  concrete: '#dcd8d0',
  path: '#e6dfcf',
  asphalt: '#80878f',
  line: '#f7f5ef',
  yellow: '#f2c14e',
  wall: '#f3f0eb',
  dark: '#2f343b',
  metal: '#b4bbc4',
  fence: '#6c7880',
  glass: '#a9c3cf',
  wood: '#d9bc92',
  trunk: '#8d6b4f',
  leaves: ['#8cbc6f', '#77aa60', '#a1c983', '#6e9f62', '#93b86a'],
  bush: ['#7fb366', '#8fc273', '#71a35d'],
  light: '#fff3c4',
  red: '#e5484d',
};

const mats = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats.has(key)) mats.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...opts }));
  return mats.get(key);
}

function mesh(geo, material, x = 0, y = 0, z = 0, { shadow = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

const box = (w, h, d, color, x, y, z, opts) => mesh(new THREE.BoxGeometry(w, h, d), mat(color), x, y, z, opts);

// Generador pseudoaleatorio con semilla: el parque sale igual cada vez.
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildExterior(scene) {
  const group = new THREE.Group();
  group.name = 'Exterior';
  scene.add(group);
  const colliders = [];
  const interactables = [];
  const fpOnly = []; // se ve solo en primera persona (techo de la caseta)
  // Lo que se prende de noche (sky.js): materiales con su brillo de día y de noche
  const night = { emissive: [], pools: null };
  const glow = (material, day, nightValue) => {
    material.emissiveIntensity = day;
    night.emissive.push({ material, day, night: nightValue });
    return material;
  };
  const solid = (x, z, w, d) => colliders.push({ x, z, w, d });

  // ---------- Suelo ----------
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshStandardMaterial({ color: C.grass, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.03;
  grass.receiveShadow = true;
  group.add(grass);

  // Losas: cajas delgadas con la cara de arriba en `top`. Ninguna se encima con otra del
  // mismo nivel (así no hay parpadeo); el asfalto queda 8 mm abajo de la banqueta.
  const slab = (x1, x2, z1, z2, top, color) => {
    const m = mesh(new THREE.BoxGeometry(x2 - x1, 0.06, z2 - z1), mat(color, { flatShading: false }), (x1 + x2) / 2, top - 0.03, (z1 + z2) / 2, { shadow: false });
    group.add(m);
    return m;
  };
  const CONCRETE = 0;
  const ASPHALT = -0.008;
  // Banqueta alrededor del edificio: el cuerpo principal llega a x = ±15, z = ±10 y la recepción
  // sale al frente (x -15 a 0, hasta z = 16; ver BUILDING en mapData.js)
  slab(1.2, 16.2, 10, 11.2, CONCRETE, C.concrete);
  slab(0, 1.2, 10, 17.2, CONCRETE, C.concrete); // lado este de la recepción
  slab(-15, 0, 16, 17.2, CONCRETE, C.concrete); // fachada de la recepción
  slab(-16.2, -5, -11.2, -10, CONCRETE, C.concrete); // atrás (el cuarto de energía sale de x -5 a 5)
  slab(15, 16.2, -17.2, -10, CONCRETE, C.concrete); // lado este de la bóveda
  slab(-6.2, -5, -16, -10, CONCRETE, C.concrete); // al oeste del cuarto de energía
  slab(6, 16.2, -17.2, -16, CONCRETE, C.concrete); // atrás de la bóveda (el patio de energía llega a x = 6)
  slab(-16.2, -15, -10, 17.2, CONCRETE, C.concrete);
  slab(15, 16.2, -10, 10, CONCRETE, C.concrete);
  // Plaza frente a la recepción y andador hasta el torniquete
  slab(-14, -6, 17.2, 21, CONCRETE, C.concrete);
  slab(-11.4, -8.6, 21, SITE.fenceZ + 0.1, CONCRETE, C.concrete);
  // Banquetas de la calle (la de este lado se corta en la entrada de autos)
  slab(-80, 2, SITE.fenceZ + 0.1, SITE.streetZ1, CONCRETE, C.concrete);
  slab(6, 80, SITE.fenceZ + 0.1, SITE.streetZ1, CONCRETE, C.concrete);
  slab(-80, 80, SITE.streetZ2, SITE.streetZ2 + 2, CONCRETE, C.concrete);
  // Calle, entrada de autos y estacionamiento
  slab(-80, 80, SITE.streetZ1, SITE.streetZ2, ASPHALT, C.asphalt);
  // Estacionamiento al este de la plaza (dos filas de cajones y un pasillo) y entrada de autos
  slab(1.2, 14, 13, 25, ASPHALT, C.asphalt);
  slab(2, 6, 25, SITE.streetZ1, ASPHALT, C.asphalt);
  // Andadores del parque
  slab(14, 21.4, 15.2, 16.8, CONCRETE, C.path);
  slab(16.2, 21.4, 5.2, 6.8, CONCRETE, C.path);
  slab(21.4, 23, -16, 16.8, CONCRETE, C.path);

  // ---------- Pintura en el piso ----------
  const paint = (x, z, w, d, color, y = ASPHALT + 0.002) => {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
    );
    p.rotation.x = -Math.PI / 2;
    p.position.set(x, y, z);
    p.receiveShadow = true;
    group.add(p);
  };
  for (let x = 2.8; x <= 12.5; x += 2.4) paint(x, 15.25, 0.1, 4.5, C.line); // cajones, fila de atrás
  for (let x = 7.6; x <= 12.5; x += 2.4) paint(x, 22.75, 0.1, 4.5, C.line); // fila de enfrente (libre la entrada)
  // Paso de cebra frente al torniquete: franjas cortas a lo largo de la calle (paralelas a la
  // línea central), repetidas de banqueta a banqueta. La línea amarilla se corta antes y después.
  const ZEBRA = { x: -10, w: 3, stripe: 0.5, gap: 0.5 };
  const midZ = (SITE.streetZ1 + SITE.streetZ2) / 2;
  const zebraX1 = ZEBRA.x - ZEBRA.w / 2 - 0.6;
  const zebraX2 = ZEBRA.x + ZEBRA.w / 2 + 0.6;
  for (let x = -78; x < 78; x += 4) {
    // tramos de 2 m de la línea central, recortados donde cae el paso peatonal
    for (const [s, e] of [[x, Math.min(x + 2, zebraX1)], [Math.max(x, zebraX2), x + 2]]) {
      if (e - s > 0.05) paint((s + e) / 2, midZ, e - s, 0.14, C.yellow);
    }
  }
  const usable = SITE.streetZ2 - SITE.streetZ1 - 0.5;
  const n = Math.floor((usable + ZEBRA.gap) / (ZEBRA.stripe + ZEBRA.gap));
  const z0 = midZ - ((n - 1) * (ZEBRA.stripe + ZEBRA.gap)) / 2;
  for (let i = 0; i < n; i++) paint(ZEBRA.x, z0 + i * (ZEBRA.stripe + ZEBRA.gap), ZEBRA.w, ZEBRA.stripe, C.line);

  // ---------- Barda perimetral ----------
  const bars = [];
  const posts = [];
  const fence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const ux = (x2 - x1) / len;
    const uz = (z2 - z1) / len;
    for (let a = 0.09; a < len; a += 0.18) bars.push([x1 + ux * a, z1 + uz * a]);
    const n = Math.max(1, Math.round(len / 2.5));
    for (let i = 0; i <= n; i++) posts.push([x1 + ((x2 - x1) * i) / n, z1 + ((z2 - z1) * i) / n]);
    const rotY = Math.atan2(uz, ux);
    for (const y of [0.12, 1.72]) {
      const rail = box(len, 0.05, 0.05, C.fence, (x1 + x2) / 2, y, (z1 + z2) / 2);
      rail.rotation.y = -rotY;
      group.add(rail);
    }
    const alongX = Math.abs(ux) > 0.5;
    solid((x1 + x2) / 2, (z1 + z2) / 2, alongX ? len : 0.2, alongX ? 0.2 : len);
  };
  const F = SITE.fenceZ;
  fence(-30, F, BOOTH.x - BOOTH.w / 2, F);
  fence(BOOTH.x + BOOTH.w / 2, F, TURNSTILE_BLOCK.x - 0.55, F);
  fence(TURNSTILE_BLOCK.x + 0.55, F, 1.4, F);
  fence(6.6, F, 32, F);
  fence(SITE.minX, SITE.minZ, SITE.minX, F);
  fence(SITE.maxX, SITE.minZ, SITE.maxX, F);
  fence(SITE.minX, SITE.minZ, SITE.maxX, SITE.minZ);
  group.add(instanced(new THREE.BoxGeometry(0.035, 1.7, 0.035).translate(0, 0.85, 0), mat(C.fence), bars.map(([x, z]) => ({ x, z }))));
  group.add(instanced(new THREE.BoxGeometry(0.09, 1.9, 0.09).translate(0, 0.95, 0), mat(C.dark), posts.map(([x, z]) => ({ x, z }))));
  // Límites invisibles de la banqueta y la calle (no se puede salir del mapa)
  solid(-30, F + 6.5, 0.4, 13);
  solid(32, F + 6.5, 0.4, 13);
  solid(1, F + 13, 62, 0.4);

  // Pluma de la entrada de autos: también tapa el paso a pie (los peatones van por el torniquete)
  group.add(box(0.32, 1.05, 0.32, C.yellow, 1.6, 0.525, F));
  group.add(box(0.1, 0.8, 0.1, C.dark, 6.05, 0.4, F));
  for (let i = 0; i < 6; i++) group.add(box(0.72, 0.08, 0.08, i % 2 ? C.line : C.red, 1.8 + 0.36 + i * 0.72, 0.92, F));
  solid(4, F, 4.8, 0.3);

  // ---------- Caseta de vigilancia (el guardia verifica tu cita y libera el torniquete) ----------
  const booth = new THREE.Group();
  booth.position.set(BOOTH.x, 0, BOOTH.z);
  const bw = BOOTH.w;
  const bd = BOOTH.d;
  const T = 0.12;
  const glassMat = new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.15, transparent: true, opacity: 0.32, depthWrite: false, emissive: '#ffd89a' });
  glow(glassMat, 0, 0.7); // de noche la caseta se ve encendida por dentro
  // zoclo, cristal y dintel en los cuatro lados. Los lados este y oeste van entre el norte y
  // el sur (sin encimarse) y los postes sobresalen 1 cm: ninguna cara comparte plano con otra.
  const sides = [[bw - 0.02, T, 0, bd / 2 - T / 2], [bw - 0.02, T, 0, -bd / 2 + T / 2], [T, bd - 2 * T, bw / 2 - T / 2, 0], [T, bd - 2 * T, -bw / 2 + T / 2, 0]];
  for (const [w, d, x, z] of sides) {
    booth.add(box(w, 0.8, d, C.wall, x, 0.4, z));
    booth.add(box(w, 0.28, d, C.wall, x, 2.31, z));
    const geo = w > d ? new THREE.BoxGeometry(w - 0.02, 1.37, d * 0.4) : new THREE.BoxGeometry(w * 0.4, 1.37, d - 0.02);
    const g = mesh(geo, glassMat, x, 1.485, z, { shadow: false });
    booth.add(g);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) booth.add(box(0.16, 2.47, 0.16, C.dark, (sx * (bw - 0.14)) / 2, 1.235, (sz * (bd - 0.14)) / 2));
  booth.add(box(0.8, 2.1, 0.05, C.dark, 0.55, 1.05, -bd / 2 - 0.01)); // puerta (lado del predio)
  booth.add(box(1.1, 0.05, 0.36, C.wood, 0, 0.82, bd / 2 + 0.16)); // repisa de la ventanilla (lado de la calle)
  booth.add(box(1.7, 0.6, 0.5, C.wood, 0, 0.3, 0.5)); // escritorio del guardia (a la altura de los robots)
  booth.add(box(0.5, 0.32, 0.05, C.dark, -0.4, 0.78, 0.6)); // monitor de cámaras
  const roof = box(bw + 0.5, 0.14, bd + 0.5, C.dark, 0, 2.52, 0);
  roof.visible = false;
  booth.add(roof);
  fpOnly.push(roof);
  const sign = labelPlane('VIGILANCIA', 1.6, 0.22, '#1f2a37', '#ffffff');
  sign.position.set(0, 2.31, bd / 2 + 0.006);
  booth.add(sign);
  booth.add(cctv(bw / 2 - 0.1, 2.48, bd / 2 - 0.1, Math.PI / 4));
  group.add(booth);
  solid(BOOTH.x, BOOTH.z, BOOTH.w, BOOTH.d);
  interactables.push({ kind: 'equipment', id: 'CASETA', roomId: null, object: booth, label: 'Caseta de vigilancia', reach: 1.3, info: 'caseta' });

  // Panel «Hora del cielo» atrás de la caseta (la pared baja que da al predio, lejos de la
  // calle), del lado izquierdo viendo la caseta de frente (oeste; la puerta queda al otro lado).
  // Va ahí a propósito: queda escondido, no se ve a simple vista. Tres botones, Día, Tarde y
  // Noche. Con E el cielo salta a esa hora y el ciclo sigue desde ahí; la lucecita de arriba
  // marca la hora actual. El cielo no se sincroniza entre jugadores: solo cambia tu pantalla.
  // Los botones van directo en `group` porque main.js mide la distancia con object.position
  // (coordenadas del mundo).
  const PZ = BOOTH.z - bd / 2; // cara de afuera de la pared de atrás (mira al norte, -z)
  const PX = BOOTH.x - 0.6; // entre el poste de la esquina (hasta x -1.05) y la puerta (desde +0.15)
  group.add(box(0.7, 0.56, 0.03, '#1f2a37', PX, 0.42, PZ - 0.015));
  const panelTitle = labelPlane('HORA DEL CIELO', 0.6, 0.075, null, '#ffffff');
  panelTitle.position.set(PX, 0.64, PZ - 0.032);
  panelTitle.rotation.y = Math.PI;
  group.add(panelTitle);
  // Visto desde atrás (mirando al sur) la izquierda es el este (+x): Día, Tarde, Noche
  const SKY_BUTTONS = [
    { phase: 'day', name: 'DÍA', label: 'Hacer de día', color: '#ffc531', dx: 0.22 },
    { phase: 'afternoon', name: 'TARDE', label: 'Hacer de tarde', color: '#ff8a4c', dx: 0 },
    { phase: 'night', name: 'NOCHE', label: 'Hacer de noche', color: '#6f7ff0', dx: -0.22 },
  ];
  for (const b of SKY_BUTTONS) {
    const x = PX + b.dx;
    group.add(box(0.17, 0.15, 0.03, '#334355', x, 0.43, PZ - 0.045, { shadow: false }));
    // de noche los botones brillan un poco (como los de un elevador) para que se vean
    const capMat = glow(new THREE.MeshStandardMaterial({ color: b.color, emissive: b.color, roughness: 0.6, flatShading: true }), 0.05, 0.55);
    const cap = mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.045, 12), capMat, x, 0.43, PZ - 0.075, { shadow: false });
    cap.rotation.x = Math.PI / 2;
    group.add(cap);
    const name = labelPlane(b.name, 0.19, 0.055, null, '#ffffff');
    name.position.set(x, 0.295, PZ - 0.032);
    name.rotation.y = Math.PI;
    group.add(name);
    const led = new THREE.MeshStandardMaterial({ color: '#3a4656', emissive: b.color, emissiveIntensity: 0, roughness: 0.4 });
    group.add(mesh(new THREE.BoxGeometry(0.05, 0.035, 0.025), led, x, 0.555, PZ - 0.04, { shadow: false }));
    interactables.push({ kind: 'sky', id: `CIELO_${b.phase}`, roomId: null, object: cap, label: b.label, reach: 0.5, phase: b.phase, led, ledColor: b.color });
  }

  // Letrero del site, en la banqueta
  const monument = new THREE.Group();
  monument.add(box(3.4, 1.0, 0.36, C.dark, 0, 0.5, 0));
  const text = labelPlane('CENTRO DE DATOS', 3.1, 0.42, null, '#ffffff', 'Visitas: regístrate en la caseta');
  text.position.set(0, 0.55, 0.186);
  monument.add(text);
  monument.position.set(-18.5, 0, F + 1.55);
  group.add(monument);
  solid(-18.5, F + 1.55, 3.4, 0.4);

  // Parada del camión del personal (el lobby espera aquí; ver lobbyPosition en server/game/rooms.js)
  const stop = new THREE.Group();
  stop.position.set(23.3, 0, F);
  const stopGlass = new THREE.MeshStandardMaterial({ color: C.glass, roughness: 0.15, transparent: true, opacity: 0.35, depthWrite: false });
  stop.add(mesh(new THREE.BoxGeometry(3.6, 1.7, 0.04), stopGlass, 0, 1.15, 0.36, { shadow: false })); // vidrio de atrás
  for (const x of [-1.85, 1.85]) {
    stop.add(box(0.08, 2.3, 0.08, C.dark, x, 1.15, 0.36));
    stop.add(box(0.08, 2.3, 0.08, C.dark, x, 1.15, 1.25));
  }
  stop.add(box(4.0, 0.08, 1.2, '#2bb5a3', 0, 2.34, 0.8)); // techo
  const bench = buildBench();
  bench.position.set(0, 0, 0.66);
  stop.add(bench);
  const stopSign = labelPlane('PARADA', 1.2, 0.3, '#2bb5a3', '#ffffff', 'Transporte del personal');
  stopSign.position.set(0, 1.98, 0.39);
  stop.add(stopSign);
  group.add(stop);
  solid(23.3, F + 0.36, 3.8, 0.2);
  solid(23.3, F + 0.66, 1.5, 0.45);

  // Cámaras de seguridad en las esquinas del edificio que dan a la calle
  group.add(cctv(15.12, 2.3, 10.12, Math.PI / 4), cctv(-15.12, 2.3, 16.12, -Math.PI / 4));

  // ---------- Condensadoras del aire de precisión (patio de equipos, lado este) ----------
  slab(16.6, 18.4, -8.2, -0.8, 0.06, C.concrete);
  solid(17.5, -4.5, 1.8, 7.4);
  let middle = null;
  for (const z of [-7, -4.5, -2]) {
    const unit = new THREE.Group();
    unit.add(box(1.1, 0.95, 1.7, '#e8eef4', 0, 0.06 + 0.475, 0));
    for (const fz of [-0.42, 0.42]) {
      unit.add(mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 16), mat(C.dark), 0, 1.025, fz));
      unit.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 8), mat(C.metal), 0, 1.04, fz));
    }
    for (let i = 0; i < 5; i++) unit.add(box(0.02, 0.05, 1.5, C.metal, 0.56, 0.25 + i * 0.14, 0)); // rejilla
    const led = box(0.02, 0.05, 0.1, '#39d6c3', -0.56, 0.85, 0.6, { shadow: false });
    led.material = new THREE.MeshStandardMaterial({ name: 'StatusLight', color: '#39d6c3', emissive: '#39d6c3', emissiveIntensity: 1.5 });
    unit.add(led);
    unit.position.set(17.5, 0, z);
    group.add(unit);
    if (z === -4.5) middle = unit;
  }
  interactables.push({ kind: 'equipment', id: 'CONDENSADORAS', roomId: null, object: middle, label: 'Condensadoras del aire de precisión', reach: 1.2, info: 'condensadores' });
  // Refrigerante: sale de la pared este a 2.3-2.4 m (viene por el techo desde los CRAC de la
  // sala fría, ver overhead.js), corre pegado a la pared y baja a cada condensadora.
  const insul = mat('#2f343b');
  const copper = mat('#c98a5a', { metalness: 0.6, roughness: 0.4 });
  // Dos líneas: aislada (negra, arriba y pegada a la pared) y de cobre (abajo y más afuera).
  // Cada una baja a su propia altura y a su propio lado de la unidad: no se cruzan.
  const lines = [
    { y: 2.4, m: insul, r: 0.04, wx: 15.28, dz: 0.38, low: 0.66 },
    { y: 2.28, m: copper, r: 0.025, wx: 15.44, dz: 0.62, low: 0.48 },
  ];
  for (const l of lines) {
    const zs = [-7, -4.5, -2].map((z) => z + l.dz);
    group.add(tubePath([[15.0, l.y, -9.84], [l.wx, l.y, -9.84], [l.wx, l.y, zs[zs.length - 1]]], l.r, l.m));
    for (const z of zs) group.add(tubePath([[l.wx, l.y, z], [l.wx, l.low, z], [16.95, l.low, z]], l.r, l.m));
  }
  solid(15.33, -5.4, 0.46, 9.0);

  // ---------- Patio de energía (lado norte, detrás del cuarto de energía) ----------
  // Luz normal: CFE → transformador → tubo enterrado → tablero ATS (adentro) → UPS → racks.
  // Si se va la luz, el ATS cambia a la planta de emergencia (la planta está en world.js,
  // EQUIPMENT GEN-1, con su tanque de diésel aquí al lado).
  slab(-6, 6, -20.6, -16, CONCRETE, C.concrete);
  const tank = new THREE.Group();
  const shell = mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.7, 14), mat('#e9edf1'), 0, 0.58, 0);
  shell.rotation.x = Math.PI / 2;
  tank.add(shell);
  for (const z of [-0.55, 0.55]) tank.add(box(0.7, 0.2, 0.12, C.dark, 0, 0.1, z));
  const diesel = labelPlane('DIÉSEL', 0.7, 0.2, '#d9a441', '#1f2a37');
  diesel.position.set(0.425, 0.62, 0);
  diesel.rotation.y = Math.PI / 2;
  tank.add(diesel);
  tank.position.set(-5, 0, -18.6);
  group.add(tank);
  solid(-5, -18.6, 0.9, 1.8);
  group.add(tubePath([[-4.58, 0.25, -18.6], [-3.5, 0.25, -18.6]], 0.02, mat(C.dark))); // línea de combustible

  const trafo = new THREE.Group();
  trafo.add(box(1.3, 1.25, 1.1, '#6f9a78', 0, 0.625, 0));
  trafo.add(box(1.36, 0.06, 1.16, '#5c8466', 0, 1.28, 0));
  for (let i = -2; i <= 2; i++) trafo.add(box(0.16, 0.9, 0.03, '#5c8466', 0.73, 0.6, i * 0.2)); // aletas de enfriamiento
  const warn = labelPlane('ALTO VOLTAJE', 0.9, 0.16, '#ffb84d', '#1f2a37');
  warn.position.set(0, 0.95, 0.553);
  trafo.add(warn);
  trafo.position.set(2.8, 0, -18.6);
  group.add(trafo);
  solid(2.8, -18.6, 1.4, 1.2);
  interactables.push({ kind: 'equipment', id: 'TRAFO', roomId: null, object: trafo, label: 'Transformador (luz de la CFE)', reach: 0.8, info: 'transformador' });

  // Tubos (conduit) de la planta y del transformador hasta el tablero ATS
  const conduit = mat('#8d969f');
  group.add(tubePath([[-2.85, 0.07, -18.05], [-2.85, 0.07, -16.05]], 0.06, conduit));
  group.add(tubePath([[2.8, 0.07, -18.0], [2.8, 0.07, -17.0], [-2.15, 0.07, -17.0], [-2.15, 0.07, -16.05]], 0.06, conduit));
  for (const [x, z] of [[-5.9, -16.6], [5.9, -16.6], [-5.9, -20.4], [5.9, -20.4]]) group.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), mat(C.yellow), x, 0.45, z)); // postes de protección

  // ---------- Estacionamiento: algunos autos ----------
  const cars = [
    { x: 4.0, z: 15.25, color: '#5b8def', rot: 0 },
    { x: 6.4, z: 15.25, color: '#f4f1ea', rot: Math.PI },
    { x: 11.2, z: 15.25, color: '#e76f51', rot: 0 },
    { x: 8.8, z: 22.75, color: '#2a9d8f', rot: Math.PI },
  ];
  const carLights = {
    head: glow(new THREE.MeshStandardMaterial({ color: C.light, emissive: C.light }), 0.1, 1.4),
    tail: glow(new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red }), 0.1, 1.2),
  };
  for (const c of cars) {
    const car = buildCar(c.color, carLights);
    car.position.set(c.x, 0, c.z);
    car.rotation.y = c.rot;
    group.add(car);
    solid(c.x, c.z, 1.9, 4.2);
  }

  // ---------- Bancas y postes de luz ----------
  for (const z of [-10, -2, 10]) {
    const bench = buildBench();
    bench.position.set(20.75, 0, z);
    bench.rotation.y = Math.PI / 2; // mira al andador (+X)
    group.add(bench);
    solid(20.75, z, 0.55, 1.6);
  }
  const lamps = [[-13.6, 19.1], [-6.4, 19.1], [-11.75, 23], [-8.25, 25.5], [14.4, 19], [-21, 30.2], [8.5, 30.2], [17, 30.2], [23.5, -12], [23.5, 0], [23.5, 12], [16.6, 9]];
  const bulbMat = glow(new THREE.MeshStandardMaterial({ color: C.light, emissive: C.light }), 0.6, 3);
  for (const [x, z] of lamps) {
    group.add(buildLamp(x, z, bulbMat));
    solid(x, z, 0.25, 0.25);
  }
  // Charco de luz bajo cada poste (solo de noche): un disco aditivo, todos en una draw call
  night.pools = lightPools(lamps.map(([x, z]) => ({ x: x + 0.2, z })));
  group.add(night.pools);

  // ---------- Arbustos junto a la fachada sur y a la recepción ----------
  const bushes = [];
  for (let x = 1.9; x <= 15.6; x += 1.5) bushes.push({ x, z: 11.85 });
  for (const z of [18, 19.3, 20.6]) bushes.push({ x: -14.8, z }, { x: -5.2, z }); // a los lados de la plaza
  for (const z of [22.5, 24.5, 26]) bushes.push({ x: -12.4, z }, { x: -7.6, z }); // a lo largo del andador
  const rnd = rng(7);
  const bushT = bushes.map((b, i) => ({ ...b, rotY: rnd() * 6, s: 0.8 + rnd() * 0.45, color: C.bush[i % C.bush.length] }));
  group.add(instanced(new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.72, 1).translate(0, 0.3, 0), mat('#ffffff'), bushT));
  for (const b of bushT) solid(b.x, b.z, 0.75 * b.s, 0.75 * b.s);

  // ---------- Árboles ----------
  const trees = scatterTrees(rng(2026));
  const round = trees.filter((t) => t.kind === 0);
  const pine = trees.filter((t) => t.kind === 1);
  const trunkMat = mat(C.trunk);
  const leafMat = mat('#ffffff');
  group.add(instanced(new THREE.CylinderGeometry(0.1, 0.15, 1.2, 6).translate(0, 0.6, 0), trunkMat, round.map((t) => ({ ...t, color: null }))));
  group.add(instanced(new THREE.IcosahedronGeometry(1, 0).scale(0.95, 1.05, 0.95).translate(0, 1.85, 0), leafMat, round));
  group.add(instanced(new THREE.CylinderGeometry(0.09, 0.13, 0.7, 6).translate(0, 0.35, 0), trunkMat, pine.map((t) => ({ ...t, color: null }))));
  group.add(instanced(new THREE.ConeGeometry(0.95, 1.5, 7).translate(0, 1.3, 0), leafMat, pine));
  group.add(instanced(new THREE.ConeGeometry(0.68, 1.15, 7).translate(0, 2.1, 0), leafMat, pine));
  // Solo chocan los que están donde se puede caminar (dentro de la barda o junto a la calle)
  for (const t of trees) if (t.z < 42) solid(t.x, t.z, 0.4 * t.s, 0.4 * t.s);

  return { colliders, interactables, fpOnly, night };
}

// Árboles repartidos con una distancia mínima entre ellos, fuera de caminos y construcciones.
function scatterTrees(rand) {
  const keepOut = [
    [-17.6, 17.6, -12.6, 12.6], // edificio y su banqueta
    [-17.6, 2.4, 12, 18.8], // recepción y su banqueta
    [-16, 1.2, 16, 28.6], // plaza, andador y jardín del frente
    [0.5, 15, 12, 31], // estacionamiento y entrada de autos
    [16, 19.6, -9, 0.2], // condensadoras
    [-7.4, 17.4, -18.4, -12], // cuarto de energía, bóveda y su banqueta
    [-7, 7, -21.6, -15.4], // patio de energía
    [13.6, 24, 4.4, 7.6], [13.6, 22, 14.4, 17.6], [20.4, 24, -17, 17.6], // andadores del parque
    [-15.8, -10.6, 25.6, 29.6], // caseta
    [-21, -16, 28, 31], // letrero
    [-90, 90, 26.8, 41.6], // barda sur, banquetas y calle
  ];
  const zones = [
    { x1: -25, x2: 27, z1: -23, z2: 26.6, gap: 2.5, weight: 5 }, // dentro del predio
    { x1: -45, x2: 45, z1: 42, z2: 60, gap: 3.2, weight: 3 }, // del otro lado de la calle
    { x1: 29, x2: 50, z1: -35, z2: 26.6, gap: 3.4, weight: 2 }, // más allá de la barda este
    { x1: -50, x2: -27, z1: -35, z2: 26.6, gap: 3.4, weight: 1 },
    { x1: -27, x2: 29, z1: -44, z2: SITE.minZ - 1, gap: 3.4, weight: 1 }, // más allá de la barda norte
  ];
  const fenceLines = (x, z) => Math.abs(x - SITE.minX) < 1 || Math.abs(x - SITE.maxX) < 1 || Math.abs(z - SITE.minZ) < 1;
  const trees = [];
  for (const zone of zones) {
    const tries = zone.weight * 260;
    for (let i = 0; i < tries; i++) {
      const x = zone.x1 + rand() * (zone.x2 - zone.x1);
      const z = zone.z1 + rand() * (zone.z2 - zone.z1);
      if (keepOut.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)) continue;
      if (fenceLines(x, z)) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < zone.gap)) continue;
      const kind = rand() < 0.62 ? 0 : 1;
      trees.push({ x, z, kind, rotY: rand() * Math.PI * 2, s: 0.8 + rand() * 0.5, color: C.leaves[Math.floor(rand() * C.leaves.length)] });
    }
  }
  return trees;
}

// Muchas copias de una geometría: [{ x, z, rotY?, s?, color? }]
function instanced(geo, material, list) {
  const inst = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  inst.count = list.length;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  list.forEach((t, i) => {
    q.setFromAxisAngle(up, t.rotY ?? 0);
    const s = t.s ?? 1;
    m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(s, s, s));
    inst.setMatrixAt(i, m);
    if (t.color) inst.setColorAt(i, color.set(t.color));
  });
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.castShadow = true;
  inst.receiveShadow = true;
  return inst;
}

function buildCar(color, lights) {
  const car = new THREE.Group();
  car.add(box(1.8, 0.55, 4.1, color, 0, 0.6, 0));
  car.add(box(1.56, 0.5, 2.1, '#3d4f5c', 0, 1.12, -0.25));
  car.add(box(1.6, 0.07, 1.9, color, 0, 1.4, -0.25));
  for (const sx of [-1, 1]) {
    car.add(mesh(new THREE.BoxGeometry(0.32, 0.12, 0.04), lights.head, sx * 0.6, 0.68, 2.06, { shadow: false }));
    car.add(mesh(new THREE.BoxGeometry(0.32, 0.1, 0.04), lights.tail, sx * 0.6, 0.7, -2.06, { shadow: false }));
    for (const sz of [-1.3, 1.3]) {
      const wheel = mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 10), mat(C.dark), sx * 0.82, 0.33, sz);
      wheel.rotation.z = Math.PI / 2;
      car.add(wheel);
    }
  }
  return car;
}

function buildBench() {
  const b = new THREE.Group();
  b.add(box(1.5, 0.06, 0.45, C.wood, 0, 0.45, 0));
  b.add(box(1.5, 0.32, 0.05, C.wood, 0, 0.72, -0.21));
  for (const x of [-0.62, 0.62]) b.add(box(0.06, 0.45, 0.42, C.dark, x, 0.225, 0));
  return b;
}

function buildLamp(x, z, bulbMat) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.2, 8), mat(C.dark), 0, 1.6, 0));
  g.add(box(0.5, 0.1, 0.22, C.dark, 0.18, 3.22, 0));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.03, 0.16), bulbMat, 0.2, 3.155, 0, { shadow: false }));
  g.position.set(x, 0, z);
  return g;
}

// Discos de luz cálida en el piso (aditivos, con borde suave). La opacidad la sube sky.js.
function lightPools(list) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: tex, color: '#ffb457', transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
  });
  const geo = new THREE.CircleGeometry(3, 20).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
  const pools = new THREE.InstancedMesh(geo, material, list.length);
  const m = new THREE.Matrix4();
  list.forEach((p, i) => pools.setMatrixAt(i, m.makeTranslation(p.x, 0, p.z)));
  pools.visible = false;
  pools.renderOrder = 1;
  return pools;
}

// Cámara de vigilancia: soporte + cuerpo + lente, apuntando hacia rotY.
function cctv(x, y, z, rotY) {
  const g = new THREE.Group();
  g.add(box(0.06, 0.18, 0.06, C.dark, 0, -0.09, 0, { shadow: false }));
  const body = box(0.14, 0.13, 0.32, '#f4f6f8', 0, -0.2, 0.12, { shadow: false });
  body.rotation.x = 0.35;
  g.add(body);
  const lens = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), mat(C.dark), 0, -0.26, 0.29, { shadow: false });
  lens.rotation.x = Math.PI / 2 + 0.35;
  g.add(lens);
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  return g;
}

// Placa con texto (letreros). bg = null deja el fondo transparente.
function labelPlane(text, w, h, bg, fg, sub = null) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.round((1024 * h) / w) * (sub ? 2 : 1);
  const ctx = canvas.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const main = sub ? canvas.height * 0.36 : canvas.height * 0.7;
  ctx.font = `800 ${Math.round(main)}px system-ui, Segoe UI, sans-serif`;
  ctx.fillText(text, 512, sub ? canvas.height * 0.33 : canvas.height / 2, 980);
  if (sub) {
    ctx.globalAlpha = 0.8;
    ctx.font = `600 ${Math.round(canvas.height * 0.2)}px system-ui, Segoe UI, sans-serif`;
    ctx.fillText(sub, 512, canvas.height * 0.75, 980);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(w, sub ? h * 2 : h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: !bg }),
  );
}
