import * as THREE from 'three';
import {
  ROOMS, PROPS, WALL_H, WALL_T, BOUNDS, MEETING_TABLE, DOOR_OPENING,
  wallBoxes, wallTiles, wallJoints, footprint,
} from './mapData.js';
import { cloneWithOwnMaterials, findMaterial, instanceModel } from './assets.js';

// Arma el mapa con los modelos de Blender (assets/blender/, ver loadAssets).

export function buildWorld(scene, assets) {
  const walls = []; // piezas que se desvanecen si tapan al jugador
  const doors = []; // puertas corredizas
  const interactables = [];
  const colliders = wallBoxes();

  // Suelo exterior
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: '#dfe6ec', roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.11;
  ground.receiveShadow = true;
  scene.add(ground);

  // Pisos: una losa de 2×2 m por casilla, teñida según el cuarto (instanciado)
  const tiles = [];
  for (const room of ROOMS) {
    for (let x = room.x1 + 1; x < room.x2; x += 2) {
      for (let z = room.z1 + 1; z < room.z2; z += 2) tiles.push({ x, z, color: room.floor });
    }
  }
  scene.add(instanceModel(assets.piso, tiles));

  // Paredes y puertas (una pieza por tramo de 2 m)
  for (const t of wallTiles()) {
    const piece = cloneWithOwnMaterials(t.door ? assets.puerta : assets.pared);
    piece.position.set(t.x, 0, t.z);
    piece.rotation.y = t.rotY;
    prepareFade(piece);
    scene.add(piece);
    walls.push(piece);
    if (t.door) {
      const left = piece.getObjectByName('Door_L');
      const right = piece.getObjectByName('Door_R');
      doors.push({
        x: t.x, z: t.z, left, right,
        baseL: left?.position.x ?? -0.25,
        baseR: right?.position.x ?? 0.25,
        // Cada hoja recorre su propio ancho (= medio hueco) y queda dentro del pilar
        slide: DOOR_OPENING / 2,
        rotY: t.rotY,
        open: 0,
        near: false,
      });
    }
  }

  // Postes en esquinas y uniones: tapan el hueco de 0.2 × 0.2 donde terminan dos tramos.
  // Mismo perfil que la pared (cuerpo 0.2, zoclo y tapa 0.22) con 1 mm de diferencia: el
  // cuerpo queda 1 mm adentro de las paredes y el zoclo y la tapa 1 mm afuera. Así ninguna
  // cara comparte plano con otra (parpadeo) y no sobresale ningún escalón visible.
  const wallMat = findMaterial(assets.pared, 'Wall') ?? new THREE.MeshStandardMaterial({ color: '#f3f0eb' });
  const darkMat = findMaterial(assets.pared, 'Dark') ?? new THREE.MeshStandardMaterial({ color: '#1f2a37' });
  const metalMat = findMaterial(assets.pared, 'Metal') ?? new THREE.MeshStandardMaterial({ color: '#c9d3dd' });
  const CAP_Y = WALL_H - 0.04; // la tapa de pared.glb va de 2.46 a 2.50
  const postParts = [
    // [ancho, desde, hasta, material]
    [WALL_T - 0.002, 0, CAP_Y, wallMat],
    [0.222, 0, 0.101, darkMat],
    [0.222, CAP_Y - 0.001, WALL_H + 0.001, metalMat],
  ].map(([w, y0, y1, mat]) => [new THREE.BoxGeometry(w, y1 - y0, w), mat, (y0 + y1) / 2]);
  for (const j of wallJoints()) {
    const post = new THREE.Group();
    for (const [geo, mat, y] of postParts) {
      const m = new THREE.Mesh(geo, mat.clone());
      m.position.y = y;
      m.castShadow = true;
      m.receiveShadow = true;
      post.add(m);
    }
    post.position.set(j.x, 0, j.z);
    prepareFade(post);
    scene.add(post);
    walls.push(post);
  }

  // Etiqueta en el piso + rack de cada cuarto
  for (const room of ROOMS) {
    const label = floorLabel(room.name.toUpperCase());
    label.position.set((room.x1 + room.x2) / 2, 0.01, room.z1 + 2.6);
    scene.add(label);

    const s = room.server;
    const rack = cloneWithOwnMaterials(assets.rack);
    rack.position.set(s.x, 0, s.z);
    rack.rotation.y = s.rotY;
    rack.userData.statusMaterial = findMaterial(rack, 'StatusLight');
    const tag = textSprite(s.id, { bg: 'rgba(31,42,55,0.85)', fg: '#ffffff', size: 40 });
    tag.position.y = 2.45;
    tag.scale.multiplyScalar(0.9);
    rack.add(tag);
    scene.add(rack);

    colliders.push(footprint(s.x, s.z, 0.62, 0.95, s.rotY));
    interactables.push({
      kind: 'server', id: s.id, roomId: room.id, object: rack,
      label: `Revisar ${s.id}`, reach: 0.6,
    });
  }

  // Consolas de tareas
  for (const p of PROPS) {
    const prop = cloneWithOwnMaterials(assets[p.model]);
    prop.position.set(p.x, 0, p.z);
    prop.rotation.y = p.rotY;
    prop.userData.statusMaterial = findMaterial(prop, 'StatusLight');
    scene.add(prop);
    colliders.push(footprint(p.x, p.z, p.w, p.d, p.rotY));
    interactables.push({
      kind: 'task', id: p.task, object: prop, label: p.label,
      reach: Math.max(p.w, p.d) / 2,
    });
  }

  // Mesa de juntas + botón de emergencia
  const table = assets.mesa_juntas.clone(true);
  table.position.set(MEETING_TABLE.x, 0, MEETING_TABLE.z);
  const button = cloneWithOwnMaterials(assets.boton_emergencia);
  button.position.set(0, 0.763, 0);
  table.add(button);
  table.userData.button = button.getObjectByName('Button');
  scene.add(table);
  colliders.push({ x: MEETING_TABLE.x, z: MEETING_TABLE.z, w: MEETING_TABLE.w - 0.2, d: MEETING_TABLE.d - 0.2 });
  interactables.push({ kind: 'emergency', id: 'BOTON', object: table, label: 'Botón de emergencia', reach: 1 });

  return { walls, doors, interactables, colliders };
}

// Desvanecido de paredes: un hueco suave alrededor del robot, calculado por píxel en el
// shader. Así todas las piezas (tramos, postes, puertas) se desvanecen juntas y por igual,
// sin bordes opacos entre una pieza y la de al lado. Solo afecta lo que queda entre la
// cámara y el robot. main.js mueve estos valores cada cuadro (updateWallFade).
export const wallFade = {
  center: { value: new THREE.Vector2() }, // centro del hueco, en píxeles del lienzo
  radius: { value: new THREE.Vector2(1, 1) }, // radios del hueco, en píxeles
  depth: { value: 0 }, // profundidad (0..1) a partir de la cual ya no se desvanece
  soft: { value: 0.001 }, // transición suave en profundidad
  amount: { value: 0 }, // 0 = sin hueco; 0.75 = opacidad 0.25 en el centro
};

const FADE_PARS = /* glsl */ `
uniform vec2 uFadeCenter;
uniform vec2 uFadeRadius;
uniform float uFadeDepth;
uniform float uFadeSoft;
uniform float uFadeAmount;
`;
const FADE_FRAGMENT = /* glsl */ `
{
  float fadeR = length((gl_FragCoord.xy - uFadeCenter) / uFadeRadius);
  float fadeIn = 1.0 - smoothstep(0.55, 1.0, fadeR);
  float fadeFront = smoothstep(0.0, uFadeSoft, uFadeDepth - gl_FragCoord.z);
  diffuseColor.a *= 1.0 - uFadeAmount * fadeIn * fadeFront;
}
`;

function addFade(m) {
  if (m.userData.wallFade) return;
  m.userData.wallFade = true;
  m.side = THREE.FrontSide;
  m.transparent = true; // siempre: con opacidad 1 se ve igual que opaca
  m.depthWrite = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uFadeCenter = wallFade.center;
    shader.uniforms.uFadeRadius = wallFade.radius;
    shader.uniforms.uFadeDepth = wallFade.depth;
    shader.uniforms.uFadeSoft = wallFade.soft;
    shader.uniforms.uFadeAmount = wallFade.amount;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FADE_PARS}`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>\n${FADE_FRAGMENT}`);
  };
  m.customProgramCacheKey = () => 'wallFade';
}

// Pasada previa de profundidad: cada malla de pared tiene una gemela que solo escribe
// profundidad y se dibuja antes que todas las paredes (renderOrder 1 < 2). Al dibujar el
// color, solo pasa la cara más cercana a la cámara: lo desvanecido se ve como una sola
// capa, sin las caras internas (zoclo dentro del muro, extremos de cada tramo, postes).
// Lo opaco (robots, muebles, piso) ya se dibujó antes y se ve a través.
const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, depthWrite: true });
const noRaycast = () => {};

function prepareFade(piece) {
  const meshes = [];
  piece.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  for (const o of meshes) {
    o.userData.fadeRoot = piece;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) addFade(m);
    o.renderOrder = 2;
    const twin = new THREE.Mesh(o.geometry, depthOnly);
    twin.renderOrder = 1;
    twin.raycast = noRaycast;
    twin.castShadow = false;
    twin.receiveShadow = false;
    o.add(twin); // hijo: sigue a las hojas de las puertas al moverse
  }
}

// Abre las puertas cuando hay un robot cerca.
// Distancias en ejes de la puerta: `along` sobre la pared y `across` atravesándola.
// Abre a menos de OPEN_* y cierra solo pasado CLOSE_*: así no titubea si alguien
// se queda justo en el borde.
const OPEN_ALONG = 1.1;
const OPEN_ACROSS = 1.8;
const CLOSE_ALONG = 1.4;
const CLOSE_ACROSS = 2.2;

export function updateDoors(doors, positions, dt) {
  for (const door of doors) {
    const alongX = Math.abs(Math.cos(door.rotY)) > 0.5; // pared a lo largo de X
    const [maxAlong, maxAcross] = door.near ? [CLOSE_ALONG, CLOSE_ACROSS] : [OPEN_ALONG, OPEN_ACROSS];
    let near = false;
    for (const p of positions) {
      const dx = Math.abs(p.x - door.x);
      const dz = Math.abs(p.z - door.z);
      const along = alongX ? dx : dz;
      const across = alongX ? dz : dx;
      if (along < maxAlong && across < maxAcross) {
        near = true;
        break;
      }
    }
    door.near = near;
    // Velocidad constante con suavizado al inicio y al final (sin el "frenón" exponencial)
    const step = dt * (near ? 3.2 : 2.2);
    door.open = near ? Math.min(1, door.open + step) : Math.max(0, door.open - step);
    const e = door.open * door.open * (3 - 2 * door.open);
    if (door.left) door.left.position.x = door.baseL - door.slide * e;
    if (door.right) door.right.position.x = door.baseR + door.slide * e;
  }
}

function floorLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(31,42,55,0.28)';
  ctx.font = 'bold 76px system-ui, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export function textSprite(text, { bg = '#ffffff', fg = '#1f2a37', size = 36 } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `bold ${size}px system-ui, Segoe UI, sans-serif`;
  const w = Math.ceil(ctx.measureText(text).width) + size;
  const h = Math.ceil(size * 1.6);
  canvas.width = w;
  canvas.height = h;
  ctx.font = `bold ${size}px system-ui, Segoe UI, sans-serif`;
  ctx.fillStyle = bg;
  roundRect(ctx, 0, 0, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  sprite.renderOrder = 10;
  const scale = 0.006;
  sprite.scale.set(w * scale, h * scale, 1);
  return sprite;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function buildLights(scene) {
  const hemi = new THREE.HemisphereLight('#ffffff', '#c9d3dd', 1.6);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff6ea', 2.2);
  sun.position.set(-8, 20, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = BOUNDS.minX - 4;
  s.right = BOUNDS.maxX + 4;
  s.top = BOUNDS.maxZ + 6;
  s.bottom = BOUNDS.minZ - 6;
  s.near = 1;
  s.far = 60;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun);
  return { sun, hemi };
}
