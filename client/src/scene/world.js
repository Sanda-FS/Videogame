import * as THREE from 'three';
import {
  ROOMS, PROPS, WALL_H, WALL_T, BOUNDS, BUILDING, insideBuilding, MEETING_TABLE, DOOR_OPENING,
  wallBoxes, wallTiles, wallJoints, footprint,
  EQUIPMENT, RACKS, COLD_AISLE, NOC_SCREEN, ENTRANCE, ENTRANCE_BLOCK, TURNSTILE_BLOCK, LOBBY, OFFICE,
  COLD_DOORS, COLD_ROOF, SALA_FRIA, SOC, RED, BOVEDA, ENERGIA, RESPALDOS,
} from './mapData.js';
import { cloneWithOwnMaterials, findMaterial, instanceModel } from './assets.js';
import { buildExterior } from './exterior.js';
import { buildOverhead } from './overhead.js';

// Arma el mapa con los modelos de Blender (assets/blender/, ver loadAssets).

export function buildWorld(scene, assets) {
  const walls = []; // piezas que se desvanecen si tapan al jugador
  const doors = []; // puertas corredizas (y la de cristal de la entrada, abatible)
  const interactables = [];
  const colliders = wallBoxes();
  const entranceBlock = { ...ENTRANCE_BLOCK };
  const turnstileBlock = { ...TURNSTILE_BLOCK };
  colliders.push(entranceBlock, turnstileBlock);

  // Exterior: pasto, calle, barda con caseta, estacionamiento, parque (exterior.js)
  const exterior = buildExterior(scene);
  colliders.push(...exterior.colliders);
  interactables.push(...exterior.interactables);

  // Techo invisible que solo proyecta sombra: el techo de verdad solo se ve en primera persona
  // (buildCeiling), pero el sol no debe entrar en ninguna vista. Adentro alumbran las lámparas.
  // Una caja por cada parte del edificio (cuerpo principal y recepción).
  const roofMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  for (const r of BUILDING) {
    const roofShadow = new THREE.Mesh(new THREE.BoxGeometry(r.x2 - r.x1 + 0.3, 0.1, r.z2 - r.z1 + 0.3), roofMat);
    roofShadow.position.set((r.x1 + r.x2) / 2, WALL_H + 0.08, (r.z1 + r.z2) / 2);
    roofShadow.castShadow = true;
    roofShadow.name = 'RoofShadow';
    scene.add(roofShadow);
  }

  // Pisos: una losa de 2×2 m por casilla, teñida según el cuarto (instanciado)
  // La sala fría usa piso técnico elevado (piso_tecnico.glb) si existe.
  const tiles = [];
  const raised = [];
  for (const room of ROOMS) {
    const list = room.id === 'servidores' && assets.piso_tecnico ? raised : tiles;
    // Losas de 2 m; si el cuarto mide un número impar de metros (oficina y NOC miden 15),
    // la última columna es media losa (escala 0.5 en X) para no dejar un hueco junto a la pared.
    for (let x0 = room.x1; x0 < room.x2; x0 += 2) {
      const sx = Math.min(2, room.x2 - x0) / 2;
      const x = x0 + sx;
      for (let z = room.z1 + 1; z < room.z2; z += 2) {
        // Piso técnico girado 90°: la fila perforada corre a lo largo de X, así queda una justo
        // en el pasillo frío (z = -5) y entre filas queda losa lisa para el rótulo del cuarto.
        list.push(list === raised ? { x, z, sx, rotY: Math.PI / 2, color: '#ffffff' } : { x, z, sx, color: room.floor });
      }
    }
  }
  scene.add(instanceModel(assets.piso, tiles));
  if (raised.length) scene.add(instanceModel(assets.piso_tecnico, raised));

  // Paredes y puertas (una pieza por tramo de 2 m)
  for (const t of wallTiles()) {
    const entrance = t.x === ENTRANCE.x && t.z === ENTRANCE.z;
    // Fachada del lobby: tramos de cristal (pared_cristal.glb) y, en la entrada principal, puerta
    // de cristal con hojas abatibles que abren hacia dentro (puerta_cristal.glb), si existen.
    const swing = entrance && !!assets.puerta_cristal;
    const model = swing ? assets.puerta_cristal : t.door ? assets.puerta : (t.glass && assets.pared_cristal) || assets.pared;
    const piece = cloneWithOwnMaterials(model);
    piece.position.set(t.x, 0, t.z);
    piece.rotation.y = t.rotY;
    piece.scale.x = t.len / 2; // tramo corto al final de un muro que no mide múltiplo de 2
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
        swing, // abatible: las hojas giran en su bisagra hacia dentro (-Z de la pieza) en vez de correr
        rotY: t.rotY,
        open: 0,
        near: false,
        entrance,
        locked: entrance, // la entrada principal se abre solo al llegar en la Visita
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
    const at = LABEL_AT[room.id];
    const label = floorLabel(room.name.toUpperCase(), at?.halo);
    label.position.set((room.x1 + room.x2) / 2, 0.012, at?.z ?? room.z1 + 2.6);
    if (at?.scale) label.scale.setScalar(at.scale);
    scene.add(label);

    const s = room.server;
    if (!s) continue; // la recepción no tiene servidor
    const rack = cloneWithOwnMaterials(assets[s.model ?? 'rack'] ?? assets.rack); // la bóveda usa hsm.glb
    rack.position.set(s.x, 0, s.z);
    rack.rotation.y = s.rotY;
    rack.userData.statusMaterial = findMaterial(rack, 'StatusLight');
    const tag = textSprite(s.id, { bg: 'rgba(31,42,55,0.85)', fg: '#ffffff', size: 40 });
    tag.position.y = s.tagY ?? 2.45;
    tag.scale.multiplyScalar(0.9);
    rack.add(tag);
    scene.add(rack);

    colliders.push(footprint(s.x, s.z, s.w ?? 0.62, s.d ?? 0.95, s.rotY));
    interactables.push({
      kind: 'server', id: s.id, roomId: room.id, object: rack,
      label: `Revisar ${s.id}`, reach: 0.6, info: s.info ?? (s.id === 'SRV-BACKUP' ? 'respaldo' : 'server_rack'),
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
      info: p.task === 'T_FIREWALL' ? 'firewall' : p.model === 'terminal' ? 'terminal' : p.model,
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
  interactables.push({ kind: 'emergency', id: 'BOTON', object: table, label: 'Botón de emergencia', reach: 1, info: 'emergencia' });

  // ---------- Sala fría: dos filas de racks con el pasillo frío en medio ----------
  const racks = new Map();
  for (const r of RACKS) {
    const rack = cloneWithOwnMaterials(assets.rack);
    rack.position.set(r.x, 0, r.z);
    rack.rotation.y = r.rotY;
    rack.userData.statusMaterial = findMaterial(rack, 'StatusLight');
    scene.add(rack);
    racks.set(r.id, rack);
    colliders.push(footprint(r.x, r.z, 0.62, 0.95, r.rotY));
    interactables.push({ kind: 'rack', id: r.id, roomId: 'servidores', object: rack, label: `Revisar rack ${r.id}`, reach: 0.45, info: 'rack' });
  }
  const aisle = new THREE.Mesh(
    new THREE.PlaneGeometry(COLD_AISLE.x2 - COLD_AISLE.x1, COLD_AISLE.z2 - COLD_AISLE.z1),
    new THREE.MeshBasicMaterial({ color: '#7cc4ff', transparent: true, opacity: 0.22, depthWrite: false }),
  );
  aisle.rotation.x = -Math.PI / 2;
  aisle.position.set((COLD_AISLE.x1 + COLD_AISLE.x2) / 2, 0.015, (COLD_AISLE.z1 + COLD_AISLE.z2) / 2);
  scene.add(aisle);
  const aisleLabel = floorLabel('PASILLO FRÍO');
  aisleLabel.scale.setScalar(0.35);
  aisleLabel.position.set(0, 0.02, (COLD_AISLE.z1 + COLD_AISLE.z2) / 2);
  scene.add(aisleLabel);
  // Contención del pasillo frío: techo y puertas corredizas de vidrio (contencion_*.glb, opcionales).
  // Las puertas abren solas igual que las del edificio; `aisle` = no se bloquean en la Visita.
  if (assets.contencion_techo) {
    const roof = assets.contencion_techo.clone(true);
    roof.position.set(COLD_ROOF.x, COLD_ROOF.y, COLD_ROOF.z);
    prepareGlass(roof);
    scene.add(roof);
  }
  if (assets.contencion_puerta) {
    for (const [i, c] of COLD_DOORS.entries()) {
      const piece = cloneWithOwnMaterials(assets.contencion_puerta);
      piece.position.set(c.x, 0, c.z);
      piece.rotation.y = c.rotY;
      prepareGlass(piece);
      scene.add(piece);
      const left = piece.getObjectByName('Door_L');
      const right = piece.getObjectByName('Door_R');
      doors.push({
        x: c.x, z: c.z, left, right,
        baseL: left?.position.x ?? -0.54,
        baseR: right?.position.x ?? 0.54,
        slide: 1.0, // cada hoja (1.07 m) corre por fuera, junto al costado del rack
        swing: false, rotY: c.rotY, open: 0, near: false, aisle: true,
      });
      // ficha en la puerta oeste (la que se ve de frente al entrar desde la oficina)
      if (i === 0) interactables.push({ kind: 'equipment', id: 'contencion', roomId: 'servidores', object: piece, label: INFO_LABEL.contencion, reach: 0.9, info: 'contencion' });
    }
  }

  // ---------- Equipos del site (modelo o caja provisional) ----------
  let turnstile = null;
  for (const e of EQUIPMENT) {
    const obj = assets[e.model] ? cloneWithOwnMaterials(assets[e.model]) : e.model === 'tablero' ? buildPanel(e) : placeholderBox(e);
    obj.position.set(e.x, 0, e.z);
    obj.rotation.y = e.rotY;
    if (e.scaleY) obj.scale.y = e.scaleY;
    obj.userData.statusMaterial = findMaterial(obj, 'StatusLight');
    scene.add(obj);
    if (!e.walkThrough) colliders.push(footprint(e.x, e.z, e.w, e.d, e.rotY));
    interactables.push({ kind: 'equipment', id: e.id, roomId: e.room, object: obj, label: INFO_LABEL[e.info] ?? e.id, reach: Math.max(e.w, e.d) / 2, info: e.info });
    if (e.model === 'torniquete') turnstile = { object: obj, left: obj.getObjectByName('Gate_L'), right: obj.getObjectByName('Gate_R'), open: 0, locked: true };
  }

  // ---------- Decoración: sala de espera del lobby y Oficina (café, escritorios, cuadros, plantas) ----------
  // boxes = colisión a mano (la consola curva); infoAt = punto de la ficha si el origen del modelo
  // no está donde uno se para (la consola tiene el origen en el centro del arco, en la pared).
  const socFx = { clocks: [], beacon: null, nextClock: 0 };
  const decor = [
    ...LOBBY.map((f) => ({ ...f, room: 'recepcion' })),
    ...OFFICE.map((f) => ({ ...f, room: 'oficina' })),
    ...SALA_FRIA.map((f) => ({ room: 'servidores', ...f })),
    ...SOC.map((f) => ({ ...f, room: 'soc' })),
    ...RED.map((f) => ({ ...f, room: 'red' })),
    ...BOVEDA.map((f) => ({ room: 'boveda', ...f })),
    ...ENERGIA.map((f) => ({ ...f, room: 'energia' })),
    ...RESPALDOS.map((f) => ({ ...f, room: 'respaldos' })),
  ];
  for (const f of decor) {
    if (!assets[f.model]) continue; // decoración opcional
    const obj = f.ownMaterials ? cloneWithOwnMaterials(assets[f.model]) : assets[f.model].clone(true);
    obj.position.set(f.x, f.y ?? 0, f.z);
    obj.rotation.y = f.rotY;
    if (f.model === 'tapete') obj.traverse((o) => { o.castShadow = false; });
    scene.add(obj);
    if (f.collide) colliders.push(footprint(f.x, f.z, f.w, f.d, f.rotY));
    if (f.boxes) colliders.push(...f.boxes);
    if (f.info) {
      const target = f.infoAt ? new THREE.Object3D() : obj;
      if (f.infoAt) target.position.set(f.infoAt.x, 0, f.infoAt.z);
      interactables.push({ kind: 'equipment', id: f.info, roomId: f.room, object: target, label: INFO_LABEL[f.info] ?? f.info, reach: f.infoAt ? 0.9 : Math.max(f.w, f.d) / 2, info: f.info });
    }
    if (f.model === 'relojes') {
      socFx.clocks = CLOCK_ZONES.map((tz, i) => ({ tz, h: obj.getObjectByName(`Reloj_${i}_H`), m: obj.getObjectByName(`Reloj_${i}_M`) }));
    }
    if (f.model === 'torreta') {
      const lamp = findMaterial(obj, 'AlertLamp');
      if (lamp) lamp.emissive.set('#ff3b30');
      socFx.beacon = { spin: obj.getObjectByName('Torreta_Spin'), lamp, t: 0 };
    }
  }

  // ---------- Pantalla del NOC: se redibuja desde main.js con datos en vivo ----------
  const nocCanvas = document.createElement('canvas');
  nocCanvas.width = 640;
  nocCanvas.height = 320;
  const nocTexture = new THREE.CanvasTexture(nocCanvas);
  nocTexture.colorSpace = THREE.SRGBColorSpace;
  const noc = new THREE.Mesh(new THREE.PlaneGeometry(NOC_SCREEN.w, NOC_SCREEN.h), new THREE.MeshBasicMaterial({ map: nocTexture }));
  noc.position.set(NOC_SCREEN.x, NOC_SCREEN.y, NOC_SCREEN.z);
  scene.add(noc);
  interactables.push({ kind: 'equipment', id: 'NOC', roomId: 'soc', object: noc, label: 'Pantalla del NOC', reach: 1.2, info: 'noc' });

  const unblock = (box) => {
    const i = colliders.indexOf(box);
    if (i >= 0) colliders.splice(i, 1);
  };
  // Visita: abre la entrada principal (quita la tapa y desbloquea la puerta)
  const openEntrance = () => {
    unblock(entranceBlock);
    for (const d of doors) if (d.entrance) d.locked = false;
  };
  // Visita: el guardia de la caseta libera el torniquete perimetral
  const openTurnstile = () => {
    unblock(turnstileBlock);
    if (turnstile) turnstile.locked = false;
  };
  // Visita: las puertas interiores solo abren con credencial y se van desbloqueando por sala.
  // La puerta de la bóveda (12, -10) permanece cerrada en el recorrido: solo personal autorizado.
  const badgeBlocks = new Map();
  const lockInteriorDoors = () => {
    for (const d of doors) {
      if (d.entrance || d.locked || d.aisle) continue;
      d.locked = true;
      d.badge = true;
      d.vault = Math.hypot(d.x - 12, d.z - -10) < 0.5;
      const alongX = Math.abs(Math.cos(d.rotY)) > 0.5;
      const block = { x: d.x, z: d.z, w: alongX ? 1.2 : 0.3, d: alongX ? 0.3 : 1.2 };
      badgeBlocks.set(d, block);
      colliders.push(block);
    }
  };
  const openDoor = (d) => {
    d.locked = false;
    const block = badgeBlocks.get(d);
    if (block) {
      unblock(block);
      badgeBlocks.delete(block);
    }
  };
  const unlockDoorAt = (x, z) => {
    for (const d of doors) {
      if (!d.locked || d.vault) continue;
      if (Math.hypot(d.x - x, d.z - z) < 0.6) openDoor(d);
    }
  };
  const unlockBadgeDoors = () => {
    for (const d of doors) if (d.badge && !d.vault) openDoor(d);
  };

  // ---------- Techos grises (vista de arriba, en partida) ----------
  // Como en los juegos de este tipo: los cuartos donde no estás se ven grises y no se ve quién
  // está adentro. Cada techo es un plano a la altura de los muros; main.js sube o baja su
  // opacidad (updateRoomFog). Llevan el mismo hueco que las paredes alrededor de tu robot.
  const roomCovers = ROOMS.map((room) => {
    const material = new THREE.MeshBasicMaterial({ color: '#6b7685', transparent: true, opacity: 0, depthWrite: false });
    addFade(material);
    material.depthWrite = false;
    const cover = new THREE.Mesh(new THREE.PlaneGeometry(room.x2 - room.x1, room.z2 - room.z1), material);
    cover.rotation.x = -Math.PI / 2;
    cover.position.set((room.x1 + room.x2) / 2, WALL_H + 0.02, (room.z1 + room.z2) / 2);
    cover.renderOrder = 3; // después de las paredes
    cover.raycast = noRaycast;
    cover.visible = false;
    scene.add(cover);
    return { id: room.id, mesh: cover, opacity: 0 };
  });

  return {
    walls, doors, interactables, colliders, racks, turnstile, socFx, openEntrance, openTurnstile, lockInteriorDoors, unlockDoorAt, unlockBadgeDoors, roomCovers,
    fpOnly: [...exterior.fpOnly, buildOverhead(scene)],
    night: exterior.night, // lo que se prende de noche (sky.js)
    noc: { canvas: nocCanvas, ctx: nocCanvas.getContext('2d'), texture: nocTexture },
    // Dispositivo intruso: se pega al frente de un rack durante el sabotaje S_ROGUE
    makeDevice: () => (assets.dispositivo ? cloneWithOwnMaterials(assets.dispositivo) : deviceBox()),
  };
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
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) addFade(m);
    // Vidrio (pared_cristal.glb): sin gemela de profundidad y sin escribir profundidad, y se
    // dibuja después de las paredes (renderOrder 3). Así a través de él se ven el cuarto y sus
    // paredes; si escribiera profundidad, las paredes de atrás (transparentes, renderOrder 2)
    // desaparecerían. Sí proyecta sombra: el sol no entra al lobby, igual que al resto del edificio.
    if (mats.some((m) => m.name === 'WindowGlass')) {
      for (const m of mats) m.depthWrite = false;
      o.renderOrder = 3;
      o.raycast = noRaycast; // el vidrio no tapa al robot: no abre el hueco en las paredes
      continue;
    }
    o.renderOrder = 2;
    const twin = new THREE.Mesh(o.geometry, depthOnly);
    twin.renderOrder = 1;
    twin.raycast = noRaycast;
    twin.castShadow = false;
    twin.receiveShadow = false;
    o.add(twin); // hijo: sigue a las hojas de las puertas al moverse
  }
}

// Vidrio de un mueble suelto (contención del pasillo frío): no escribe profundidad, se dibuja
// después de lo opaco, no da sombra y no cuenta para los rayos.
function prepareGlass(piece) {
  piece.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (!mats.some((m) => m.name === 'WindowGlass')) return;
    for (const m of mats) m.depthWrite = false;
    o.renderOrder = 3;
    o.castShadow = false;
    o.raycast = noRaycast;
  });
}

// Rótulos de cuarto que no van en el lugar de siempre (z1 + 2.6). En la sala fría ese lugar
// queda debajo de la fila A de racks: el rótulo va entre la fila B y la pared sur, sobre la
// franja de losas lisas del piso técnico y lo bastante lejos de la pared para verse en iso.
const LABEL_AT = {
  servidores: { z: -2.3, scale: 0.85, halo: true },
};

const INFO_LABEL = {
  crac: 'Aire de precisión (CRAC)', ups: 'UPS y baterías', generador: 'Planta de emergencia',
  recepcion: 'Recepción', torniquete: 'Torniquete de acceso', ats: 'Tablero de transferencia (ATS)',
  lector: 'Lector de gafete de la bóveda', sala_espera: 'Sala de espera',
  cafeteria: 'Rincón del café', tablero_phishing: 'Tablero anti-phishing',
  contencion: 'Contención del pasillo frío', supresion: 'Sistema contra incendios',
  crash_cart: 'Carrito de emergencia', sensor_ambiental: 'Sensor de temperatura y humedad',
  consola_noc: 'Consola del NOC', telefono_rojo: 'Teléfono rojo', mapa_ataques: 'Mapa de ataques',
  torreta: 'Torreta de alerta', dias_sin_incidentes: 'Días sin incidentes', relojes: 'Relojes de zonas horarias',
  pizarron_incidentes: 'Pizarrón de incidentes', runbooks: 'Estante de manuales (runbooks)', jefe_turno: 'Puesto del jefe de turno',
  patch_panel: 'Rack de red y patch panels', piso_cables: 'Cables bajo el piso', diagrama_red: 'Diagrama de la red',
  mapa_puertos: 'Mapa de puertos', proveedores: 'Entrada de los proveedores', fibra: 'Carrete de fibra óptica',
  mesa_red: 'Mesa de trabajo de red', etiquetas: 'Etiquetadora', repuestos: 'Estante de repuestos',
  zona_restringida: 'Zona restringida', puerta_boveda: 'Puerta de la bóveda', camaras: 'Cámaras de seguridad',
  detector_movimiento: 'Detector de movimiento', extintor_co2: 'Extintor de CO2', bitacora: 'Bitácora de acceso',
  regla_dos_personas: 'Regla de dos personas', caja_llaves: 'Caja de llaves con PIN', destruccion_datos: 'Destrucción segura',
  ceremonia_llaves: 'Mesa de ceremonia de llaves',
  baterias: 'Banco de baterías', pdu: 'Tablero PDU', seguridad_electrica: 'Seguridad eléctrica (LOTO)',
  pruebas_generador: 'Pruebas del generador', diagrama_electrico: 'Diagrama eléctrico', medidores: 'Medidores de energía',
  hidrogeno: 'Detector de hidrógeno', lavaojos: 'Lavaojos de emergencia', camara_termica: 'Cámara térmica',
  libreria_cintas: 'Librería de cintas', nas: 'Arreglo de discos (NAS)', rpo_rto: 'RPO y RTO', estante_cintas: 'Estante de cintas',
  regla_321: 'Regla 3-2-1', prueba_restauracion: 'Prueba de restauración', calendario_respaldos: 'Calendario de respaldos',
  caja_ignifuga: 'Caja ignífuga', copia_inmutable: 'Copia inmutable', transporte_cintas: 'Transporte de cintas',
};

// Caja provisional para un equipo cuyo modelo todavía no existe.
function placeholderBox(e) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(e.w, e.h, e.d), new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.7 }));
  box.position.y = e.h / 2;
  box.castShadow = true;
  box.receiveShadow = true;
  const light = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.02), new THREE.MeshStandardMaterial({ name: 'StatusLight', color: '#3ad7c4', emissive: '#3ad7c4', emissiveIntensity: 0.8 }));
  light.position.set(e.w * 0.3, e.h * 0.8, e.d / 2 + 0.01);
  g.add(box, light);
  return g;
}

// Tablero eléctrico (ATS): gabinete gris de dos puertas con pantalla, luces y aviso.
function buildPanel(e) {
  const g = new THREE.Group();
  const m = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  const add = (w, h, d, material, x, y, z) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
    return b;
  };
  add(e.w, e.h, e.d, m(e.color), 0, e.h / 2, 0);
  add(e.w + 0.04, 0.08, e.d + 0.04, m('#2f343b'), 0, 0.04, 0); // zoclo
  add(0.012, e.h - 0.2, 0.01, m('#8d969f'), 0, e.h / 2, e.d / 2 + 0.004); // junta entre puertas
  for (const x of [-0.08, 0.08]) add(0.025, 0.16, 0.03, m('#2f343b'), x, e.h * 0.55, e.d / 2 + 0.015); // manijas
  add(0.26, 0.16, 0.012, m('#10161c', { emissive: '#1e6b61', emissiveIntensity: 0.6 }), -0.3, e.h * 0.72, e.d / 2 + 0.006);
  const warn = add(0.16, 0.14, 0.008, m('#ffb84d'), 0.3, e.h * 0.72, e.d / 2 + 0.004);
  warn.castShadow = false;
  const lights = new THREE.MeshStandardMaterial({ name: 'StatusLight', color: '#39d6c3', emissive: '#39d6c3', emissiveIntensity: 1.5 });
  for (const x of [-0.38, -0.3, -0.22]) add(0.04, 0.04, 0.012, lights, x, e.h * 0.62, e.d / 2 + 0.006);
  return g;
}

function deviceBox() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.03), new THREE.MeshStandardMaterial({ color: '#2f9e44' })));
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.01), new THREE.MeshStandardMaterial({ name: 'StatusLight', color: '#ff4d4d', emissive: '#ff4d4d' }));
  led.position.set(0.03, 0.02, 0.02);
  g.add(led);
  return g;
}

// Torniquete: sus aspas se abren cuando alguien pasa (Gate_L / Gate_R giran en la bisagra).
export function updateTurnstile(t, positions, dt) {
  if (!t?.left || !t?.right) return;
  const o = t.object.position;
  const near = !t.locked && positions.some((p) => Math.abs(p.x - o.x) < 0.9 && Math.abs(p.z - o.z) < 1.1);
  t.open = near ? Math.min(1, t.open + dt * 4) : Math.max(0, t.open - dt * 2.5);
  const k = t.open * t.open * (3 - 2 * t.open);
  t.left.rotation.y = k * (Math.PI / 2);
  t.right.rotation.y = -k * (Math.PI / 2);
}

// Abre las puertas cuando hay un robot cerca.
// Distancias en ejes de la puerta: `along` sobre la pared y `across` atravesándola.
// Abre a menos de OPEN_* y cierra solo pasado CLOSE_*: así no titubea si alguien
// se queda justo en el borde.
const OPEN_ALONG = 1.1;
const OPEN_ACROSS = 1.8;
const CLOSE_ALONG = 1.4;
const CLOSE_ACROSS = 2.2;
const SWING_ANGLE = Math.PI / 2; // puertas abatibles: abiertas quedan pegadas a las jambas

export function updateDoors(doors, positions, dt) {
  for (const door of doors) {
    if (door.locked) continue;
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
    if (door.swing) {
      // puerta_cristal.glb: +90° lleva Door_L hacia -Z (adentro) y -90° a Door_R
      if (door.left) door.left.rotation.y = e * SWING_ANGLE;
      if (door.right) door.right.rotation.y = -e * SWING_ANGLE;
      continue;
    }
    if (door.left) door.left.position.x = door.baseL - door.slide * e;
    if (door.right) door.right.position.x = door.baseR + door.slide * e;
  }
}

// Relojes del NOC (relojes.glb, de izquierda a derecha) y su zona horaria.
const CLOCK_ZONES = ['America/Mexico_City', 'America/New_York', 'Europe/London', 'Asia/Tokyo'];
const clockFormats = new Map();
function minutesIn(tz, date) {
  if (!clockFormats.has(tz)) {
    clockFormats.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }));
  }
  const parts = clockFormats.get(tz).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute') + get('second') / 60;
}

// NOC: mueve las manecillas (una vez por segundo) y gira la torreta mientras hay una alerta.
export function updateSoc(fx, dt, alert) {
  if (!fx) return;
  const now = Date.now();
  if (fx.clocks.length && now >= fx.nextClock) {
    fx.nextClock = now + 1000;
    const date = new Date(now);
    for (const c of fx.clocks) {
      const min = minutesIn(c.tz, date);
      // las manecillas apuntan a las 12 con rotación 0; vistas de frente giran a favor del reloj (-Z)
      if (c.h) c.h.rotation.z = -((min / 60) % 12) / 12 * Math.PI * 2;
      if (c.m) c.m.rotation.z = -(min % 60) / 60 * Math.PI * 2;
    }
  }
  const b = fx.beacon;
  if (!b) return;
  if (alert) {
    b.t += dt;
    if (b.spin) b.spin.rotation.y += dt * 7;
    if (b.lamp) b.lamp.emissiveIntensity = 2.5 + 1.5 * Math.sin(b.t * 14);
  } else if (b.lamp && b.lamp.emissiveIntensity !== 0.25) {
    b.lamp.emissiveIntensity = 0.25;
  }
}

// halo = contorno claro para que se lea sobre losas de dos tonos (piso técnico)
function floorLabel(text, halo = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 76px system-ui, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (halo) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.strokeText(text, 512, 64);
  }
  ctx.fillStyle = halo ? 'rgba(31,42,55,0.42)' : 'rgba(31,42,55,0.28)';
  ctx.fillText(text, 512, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 1),
    // polygonOffset: en primera persona, de lejos, 1 cm sobre el piso no basta y parpadea
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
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

// El sol (o la luna, de noche) se mueve con el ciclo de día (sky.js), que cambia `dir`.
// Va lejos (SUN_DIST) para que las nubes, a ~30 m de altura, queden dentro del cono de sombra.
const SUN_DIST = 90;

export function buildLights(scene) {
  const hemi = new THREE.HemisphereLight('#ffffff', '#c9d3dd', 1.6);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff6ea', 2.2);
  const dir = new THREE.Vector3(-8, 20, 10).normalize(); // del suelo hacia la luz
  sun.position.copy(dir).multiplyScalar(SUN_DIST);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  // Cuadrada y de 40 m: alcanza para todo el edificio (30 × 26 con la recepción; ninguna esquina
  // queda a más de 20 m de su centro) con cualquier dirección del sol
  s.left = -20;
  s.right = 20;
  s.top = 20;
  s.bottom = -20;
  s.near = 1;
  s.far = SUN_DIST * 2;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  // La zona con sombra (40 × 40 m) sigue al jugador, así también hay sombras afuera. Adentro
  // del edificio se centra en el edificio: el techo (roofShadow en buildWorld) lo cubre entero y
  // ningún rincón queda fuera del mapa de sombras (ahí entraría el sol).
  // El centro se redondea a un texel del mapa de sombras para que no tiemblen al caminar.
  const axisX = new THREE.Vector3();
  const axisY = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const origin = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const texelX = (s.right - s.left) / sun.shadow.mapSize.x;
  const texelY = (s.top - s.bottom) / sun.shadow.mapSize.y;
  const center = new THREE.Vector3();
  const CENTER = { x: (BOUNDS.minX + BOUNDS.maxX) / 2, z: (BOUNDS.minZ + BOUNDS.maxZ) / 2 };
  const follow = (p) => {
    const inside = insideBuilding(p.x, p.z, 0.5);
    const pos = inside ? CENTER : p;
    basis.lookAt(dir, origin, up).extractBasis(axisX, axisY, center);
    const lx = pos.x * axisX.x + pos.z * axisX.z;
    const ly = pos.x * axisY.x + pos.z * axisY.z;
    center.set(pos.x, 0, pos.z)
      .addScaledVector(axisX, Math.round(lx / texelX) * texelX - lx)
      .addScaledVector(axisY, Math.round(ly / texelY) * texelY - ly);
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(dir, SUN_DIST);
  };
  return { sun, hemi, dir, follow };
}
