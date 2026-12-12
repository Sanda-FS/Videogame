import * as THREE from 'three';
import { buildWorld, buildLights, updateDoors, wallFade } from './scene/world.js';
import { loadAssets } from './scene/assets.js';
import { createIsoCamera } from './scene/camera.js';
import { createFirstPerson, buildCeiling } from './scene/firstPerson.js';
import { SPAWN, roomAt } from './scene/mapData.js';
import { createRobot, moveWithCollisions } from './player/robot.js';
import { createControls } from './player/controls.js';
import { createRemotePlayers } from './player/remotePlayers.js';
import { createNet } from './net/client.js';
import { createLobby } from './ui/lobby.js';
import { createGameUi } from './ui/gameUi.js';
import { createTaskModal } from './ui/taskModal.js';
import { createMeeting } from './ui/meeting.js';

const SPEED = 4; // m/s
const INTERACT_RANGE = 1.6;
const HIJACK_RANGE = 1.6;
const REPORT_RANGE = 2.2;
const MOVE_SEND_MS = 200; // PROYECTO.md: posición cada 200 ms, solo si se movió
const MIN_PLAYERS = 1; // humanos mínimos (el servidor decide; esto solo es para el botón)
const FILL_TO = 4; // al empezar, el servidor completa la sala con bots hasta 4
const TICK_MS = 1000; // el host avisa al servidor cada segundo (bots, sabotajes, reuniones)
const SAB_HOTKEYS = { 1: 'S_WEB_DOWN', 2: 'S_PHISHING', 3: 'S_PORT_OPEN' };

// ---------- Escena ----------
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#eef3f7');

const iso = createIsoCamera();
const lights = buildLights(scene);
const assets = await loadAssets();
const world = buildWorld(scene, assets);

const hud = {
  room: document.getElementById('hud-room-name'),
  interact: document.getElementById('hud-interact'),
  interactText: document.getElementById('hud-interact-text'),
  sala: document.getElementById('hud-sala'),
  salaCode: document.getElementById('hud-sala-code'),
  salaCount: document.getElementById('hud-sala-count'),
};

const template = assets.robot;
const remotes = createRemotePlayers(scene, template);

// Vista: 'iso' (isométrica) o 'fp' (primera persona). Se cambia con V.
const robotHeight = new THREE.Box3().setFromObject(template).max.y;
const fp = createFirstPerson({ canvas, eyeHeight: robotHeight * 0.8 });
const ceiling = buildCeiling(scene);
let view = 'iso';
const crosshair = document.getElementById('crosshair');
const lookHint = document.getElementById('look-hint');

iso.follow(new THREE.Vector3(SPAWN.x, 0, SPAWN.z), 0, true);
document.getElementById('loading').remove();

// ---------- Estado ----------
const state = {
  youId: null,
  code: null,
  hostId: null,
  status: null, // lobby | playing | meeting | ended
  player: null, // mi robot
  alive: true,
  frozenUntil: 0,
  role: null,
  tasks: [],
  hijackReadyAt: 0,
  sabotageReadyAt: 0,
  wipeReadyAt: 0,
  sabotage: null, // sabotaje activo (vista pública)
  compromised: 0,
  players: new Map(), // id -> { label, nickname, color, alive }
  offset: 0, // reloj del servidor - reloj local
  lastSent: { x: NaN, z: NaN, rot: NaN, room: null },
  lastSentAt: 0,
  forceSend: false,
};
const serverNow = () => Date.now() + state.offset;
const isFrozen = () => state.frozenUntil > serverNow();
const canAct = () => state.status === 'playing' && state.alive && !isFrozen();

// ---------- UI ----------
const net = createNet();
const taskModal = createTaskModal();
const gameUi = createGameUi({
  onStart: () => net.send('startGame'),
  onReturnToLobby: () => net.send('returnToLobby'),
  onAddBot: () => net.send('addBot'),
  onRemoveBot: () => net.send('removeBot'),
  onSabotage: (type) => trySabotage(type),
  onWipe: () => tryWipe(),
});
const meeting = createMeeting({
  onVote: (targetId) => net.send('vote', { targetId }),
  onChat: (text) => net.send('chat', { text }),
  onTimeout: () => net.send('meetingTimeout'),
});
const lobby = createLobby({
  async onCreate(nickname) {
    if (await ensureConnected()) net.send('createRoom', { nickname });
  },
  async onJoin(nickname, roomCode) {
    if (await ensureConnected()) net.send('joinRoom', { nickname, roomCode });
  },
});

let nearest = null; // consola / botón cercano
let hijackTarget = null;
let reportTarget = null;

const controls = createControls({
  onInteract() {
    if (!state.player || !nearest || taskModal.isOpen || meeting.isOpen) return;
    if (state.status === 'lobby') return gameUi.toast('La partida todavía no empieza');
    if (!canAct()) return;

    // Durante un sabotaje, sus consolas sirven para arreglarlo
    const sab = state.sabotage;
    if (sab && sab.consoles.includes(nearest.id)) {
      controls.clear();
      holdConsole = nearest.id;
      lastHoldAt = 0;
      return taskModal.openSabotage(sab, {
        onFix: (answer) => net.send('fixSabotage', { type: sab.type, consoleId: nearest.id, answer }),
      });
    }
    if (nearest.kind === 'emergency') {
      if (sab?.critical) return gameUi.toast('Primero arreglen el sabotaje crítico');
      return net.send('callMeeting', { reason: 'button' });
    }
    if (nearest.kind === 'server') return gameUi.toast(`${nearest.id}: monitoreando…`);

    const task = state.tasks.find((t) => t.id === nearest.id);
    if (!task) return gameUi.toast('No tienes tareas en esta consola');
    if (task.done) return gameUi.toast('Ya hiciste esta tarea');
    controls.clear();
    if (state.role === 'hacker') return taskModal.open(task, { fake: true });
    taskModal.open(task, {
      onAnswer: (answer) => net.send('completeTask', { taskId: task.id, answer }),
    });
  },
  onHijack() {
    if (state.role !== 'hacker' || !canAct() || !hijackTarget) return;
    if (serverNow() < state.hijackReadyAt) return gameUi.toast('El secuestro se está recargando');
    net.send('hijack', { targetId: hijackTarget.id });
  },
  onReport() {
    if (!canAct() || !reportTarget) return;
    net.send('callMeeting', { reason: 'report', targetId: reportTarget.id });
  },
  onToggleView() {
    setView(view === 'iso' ? 'fp' : 'iso');
  },
  onHotkey(n) {
    if (n === 4) tryWipe();
    else trySabotage(SAB_HOTKEYS[n]);
  },
});

function setView(next) {
  view = next;
  localStorage.setItem('intruso.view', view);
  const isFp = view === 'fp';
  if (isFp) fp.enable(state.player?.yaw ?? 0);
  else fp.disable();
  ceiling.visible = isFp;
  if (state.player) state.player.root.visible = state.alive && !isFp;
  applySpriteDepth();
  crosshair.classList.toggle('hidden', !isFp);
  document.body.classList.toggle('fp', isFp);
  if (state.player) iso.follow(state.player.root.position, 0, true);
}

// En primera persona los carteles de nombre no se ven a través de las paredes
// y se achican (de cerca, en perspectiva, se veían enormes).
const FP_SPRITE_SCALE = 0.45;
function applySpriteDepth() {
  const isFp = view === 'fp';
  scene.traverse((o) => {
    if (!o.isSprite) return;
    o.userData.baseScale ??= o.scale.clone();
    o.scale.copy(o.userData.baseScale).multiplyScalar(isFp && o.parent !== scene ? FP_SPRITE_SCALE : 1);
    o.material.depthTest = isFp;
  });
}

canvas.addEventListener('click', () => {
  if (view === 'fp' && !taskModal.isOpen && !meeting.isOpen) fp.lock();
});

let holdConsole = null; // consola de S_WEB_DOWN que estoy sosteniendo
let lastHoldAt = 0;

function trySabotage(type) {
  if (state.role !== 'hacker' || !canAct() || !type) return;
  if (state.sabotage) return gameUi.toast('Ya hay un sabotaje en curso');
  if (serverNow() < state.sabotageReadyAt) return gameUi.toast('El sabotaje se está recargando');
  net.send('sabotage', { type });
}

function tryWipe() {
  if (state.role !== 'hacker' || !canAct()) return;
  if (serverNow() < state.wipeReadyAt) return gameUi.toast('Borrar logs se está recargando');
  net.send('wipeLogs');
}

// El host le da "cuerda" al servidor: Lambda no tiene temporizadores (ver handlers/bots.js).
setInterval(() => {
  if (state.youId && state.hostId === state.youId && (state.status === 'playing' || state.status === 'meeting')) {
    net.send('tick');
  }
}, TICK_MS);

async function ensureConnected() {
  try {
    await net.connect();
    return true;
  } catch (err) {
    lobby.showError(`${err.message}. ¿Está corriendo el servidor? (npm --prefix server run dev)`);
    return false;
  }
}

// ---------- Mensajes del servidor ----------
const syncClock = (msg) => {
  if (typeof msg.now === 'number') state.offset = msg.now - Date.now();
};

net.on('error', (msg) => (state.player ? gameUi.toast(msg.message) : lobby.showError(msg.message)));
net.on('notice', (msg) => gameUi.toast(msg.message, 3500));

net.on('roomState', (msg) => {
  syncClock(msg);
  const me = msg.players.find((p) => p.id === msg.you);
  if (!state.player) {
    state.player = createRobot(template, { color: me.color, name: `${me.nickname} (tú) · ${me.label}` });
    state.player.root.position.set(me.x, 0, me.z);
    state.player.setYaw(me.rot);
    scene.add(state.player.root);
    iso.follow(state.player.root.position, 0, true);
    lobby.hide();
    history.replaceState(null, '', `?sala=${msg.code}`);
  }

  const prevStatus = state.status;
  state.youId = msg.you;
  state.code = msg.code;
  state.hostId = msg.hostId;
  state.status = msg.status;
  state.compromised = msg.compromised ?? 0;
  state.sabotage = msg.sabotage ?? null;
  state.players = new Map(msg.players.map((p) => [p.id, p]));
  state.alive = me.alive !== false;
  state.frozenUntil = me.frozenUntil ?? 0;
  state.player.root.visible = state.alive && view !== 'fp';

  const added = remotes.sync(msg.players, msg.you, serverNow());
  if (added.length) {
    state.forceSend = true;
    applySpriteDepth();
  }

  // Al empezar o volver a la sala, todos aparecen en su lugar de la mesa
  const reseat = (prevStatus === 'lobby' && msg.status === 'playing') || (prevStatus === 'ended' && msg.status === 'lobby');
  if (reseat) teleportAll(msg.players);

  if (msg.status === 'lobby' && prevStatus && prevStatus !== 'lobby') resetMatchUi();

  hud.sala.classList.remove('hidden');
  hud.salaCode.textContent = msg.code;
  hud.salaCount.textContent = `${msg.players.length}/8 robots`;
  gameUi.lobby({
    status: msg.status,
    isHost: msg.hostId === msg.you,
    count: msg.players.length,
    bots: msg.players.filter((p) => p.isBot).length,
    minPlayers: MIN_PLAYERS,
    fillTo: FILL_TO,
  });
});

net.on('roleAssigned', (msg) => {
  syncClock(msg);
  state.role = msg.role;
  state.tasks = msg.tasks;
  gameUi.tasks(state.role, state.tasks);
  gameUi.revealRole(state.role);
});

net.on('taskProgress', (msg) => gameUi.progress(msg.done, msg.total));

net.on('taskResult', (msg) => {
  if (taskModal.taskId !== msg.taskId) return;
  if (msg.taskId.startsWith('S_')) return taskModal.showResult(false, msg.reason, { hold: msg.hold });
  taskModal.showResult(msg.ok, msg.reason);
  if (msg.ok) {
    const t = state.tasks.find((x) => x.id === msg.taskId);
    if (t) t.done = true;
    gameUi.tasks(state.role, state.tasks);
  }
});

net.on('playerFrozen', (msg) => {
  syncClock(msg);
  if (msg.id === state.youId) {
    state.frozenUntil = msg.until;
    taskModal.close();
    controls.clear();
  } else {
    remotes.setFrozenUntil(msg.id, msg.until);
  }
});

net.on('hackerState', (msg) => {
  syncClock(msg);
  state.hijackReadyAt = msg.hijackReadyAt;
  state.sabotageReadyAt = msg.sabotageReadyAt;
  state.wipeReadyAt = msg.wipeReadyAt;
  state.compromised = msg.compromised;
});

net.on('botPlan', (msg) => remotes.setPlan(msg.id, msg.points));

const SAB_ICON = { S_WEB_DOWN: '🔥', S_PHISHING: '📧', S_PORT_OPEN: '🔓' };
net.on('sabotageStarted', (msg) => {
  syncClock(msg);
  state.sabotage = msg.sabotage;
  const sab = msg.sabotage;
  if (sab.type === 'S_PHISHING') {
    const m = sab.data.email;
    gameUi.toast(`📧 Correo nuevo de ${m.from}: «${m.subject}». ¿Phishing? ${sab.hint}.`, 6000);
  } else {
    gameUi.toast(`${SAB_ICON[sab.type]} ${sab.label}: ${sab.hint}`, 4500);
  }
});

net.on('sabotageEnded', (msg) => {
  syncClock(msg);
  const type = state.sabotage?.type ?? msg.sabotageType;
  state.sabotage = null;
  state.compromised = msg.compromised;
  if (taskModal.taskId === msg.sabotageType) {
    if (msg.fixed) taskModal.showResult(true, null, { okText: '✔ ¡Sabotaje resuelto!' });
    else taskModal.close();
  }
  holdConsole = null;
  const who = msg.by ? state.players.get(msg.by) : null;
  if (msg.fixed) gameUi.toast(`✔ ${who?.label ?? 'Alguien'} resolvió el sabotaje`);
  else if (type === 'S_PHISHING') gameUi.toast('✖ Nadie reportó el phishing: robaron credenciales de SRV-MAIL', 4500);
});

net.on('meetingStarted', (msg) => {
  syncClock(msg);
  state.status = 'meeting';
  state.frozenUntil = 0;
  state.sabotage = null;
  holdConsole = null;
  taskModal.close();
  controls.clear();
  teleportAll(msg.positions);
  for (const p of msg.positions) remotes.setFrozenUntil(p.id, 0);
  meeting.open(msg, state.players, state.youId);
});

net.on('chatMessage', (msg) => meeting.chat(msg.id, msg.text));
net.on('voteCast', (msg) => meeting.voteCast(msg.voterId));

net.on('voteResult', (msg) => {
  syncClock(msg);
  meeting.close();
  const p = msg.expelledId ? state.players.get(msg.expelledId) : null;
  gameUi.toast(
    p
      ? `${p.label} (${p.nickname}) fue expulsado. ${msg.wasHacker ? 'Era el hacker.' : 'No era el hacker.'}`
      : 'Nadie fue expulsado (empate o se saltó el voto).',
    4500,
  );
});

net.on('gameOver', (msg) => {
  syncClock(msg);
  state.status = 'ended';
  meeting.close();
  taskModal.close();
  gameUi.gameOver(msg, state.hostId === state.youId, state.youId);
});

net.on('playerMoved', (msg) => remotes.moved(msg));

net.on('disconnected', () => {
  if (!state.player) return;
  scene.remove(state.player.root);
  state.player = null;
  state.status = null;
  remotes.clear();
  meeting.close();
  taskModal.close();
  resetMatchUi();
  gameUi.lobby({ status: null });
  hud.sala.classList.add('hidden');
  lobby.show();
  lobby.showError('Se perdió la conexión con el servidor');
});

function teleportAll(list) {
  for (const p of list) {
    if (p.id === state.youId) {
      state.player.root.position.set(p.x, 0, p.z);
      state.player.setYaw(p.rot);
      fp.setYaw(p.rot);
      iso.follow(state.player.root.position, 0, true);
    } else {
      remotes.teleport(p.id, p.x, p.z, p.rot);
    }
  }
  state.forceSend = true;
}

function resetMatchUi() {
  state.role = null;
  state.tasks = [];
  state.frozenUntil = 0;
  state.sabotage = null;
  gameUi.tasks(null, []);
  gameUi.hideProgress();
  gameUi.hideGameOver();
  gameUi.banner(null);
}

function sendMoveIfNeeded(now) {
  if (!state.player || now - state.lastSentAt < MOVE_SEND_MS) return;
  const p = state.player.root.position;
  const rot = Math.round(state.player.yaw * 100) / 100;
  const room = roomAt(p.x, p.z)?.id ?? null;
  const s = state.lastSent;
  const changed =
    Math.abs(p.x - s.x) > 0.01 || Math.abs(p.z - s.z) > 0.01 || rot !== s.rot || room !== s.room;
  if (!changed && !state.forceSend) return;
  const msg = { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100, rot, room };
  net.send('move', msg);
  state.lastSent = msg;
  state.lastSentAt = now;
  state.forceSend = false;
}

// ---------- Bucle ----------
const raycaster = new THREE.Raycaster();
const camDir = new THREE.Vector3();
const eye = new THREE.Vector3();
const move = new THREE.Vector3();
const clock = new THREE.Clock();

function tick(now) {
  const dt = Math.min(clock.getDelta(), 0.05);
  const player = state.player;
  const sNow = serverNow();

  if (player) {
    player.setFrozen(state.frozenUntil > sNow);
    const canMove =
      state.alive && !player.frozen && !taskModal.isOpen && !meeting.isOpen && state.status !== 'meeting';
    const a = canMove ? controls.axis() : { x: 0, y: 0 };
    const isFp = view === 'fp';
    if (isFp) {
      // W/S adelante-atrás y A/D de lado, según hacia dónde miras
      move.set(0, 0, 0).addScaledVector(fp.right(), a.x).addScaledVector(fp.forward(), a.y);
      if (!player.frozen) player.setYaw(fp.yaw);
    } else {
      move.set(0, 0, 0).addScaledVector(iso.right, a.x).addScaledVector(iso.forward, a.y);
    }
    const moving = move.lengthSq() > 0;
    if (moving) {
      move.normalize();
      if (!isFp) player.face(move, dt);
      moveWithCollisions(player.root.position, move.clone().multiplyScalar(SPEED * dt), world.colliders);
    }
    player.animate(dt, moving ? 1 : 0);
    iso.follow(player.root.position, dt);
    if (isFp) fp.follow(player.root.position);
    if (canMove) sendMoveIfNeeded(now);
    // Con una ventana abierta se suelta el ratón
    if (isFp && (taskModal.isOpen || meeting.isOpen)) fp.unlock();
    lookHint.classList.toggle('hidden', !isFp || fp.locked || taskModal.isOpen || meeting.isOpen);
  }
  remotes.update(dt, sNow);
  meeting.tick(sNow);
  keepHolding(sNow);
  updateAlarm(sNow);

  const robotPositions = [...remotes.positions()];
  if (player && state.alive) robotPositions.push(player.root.position);
  updateDoors(world.doors, robotPositions, dt);
  updateWallFade(dt);
  updateHud(sNow);

  renderer.render(scene, view === 'fp' ? fp.camera : iso.camera);
  requestAnimationFrame(tick);
}

// Si alguna pared tapa al robot (rayos hacia la cámara a varias alturas), se abre en las
// paredes un hueco suave a su alrededor (ver wallFade en world.js).
const FADE_RAYS = [0.25, 0.6, 1.0]; // alturas desde las que se busca una pared que lo tape
const FADE_RADIUS = new THREE.Vector2(1.2, 1.45); // radios del hueco en metros
const FADE_FRONT = 0.25; // solo se desvanece lo que está al menos así de cerca de la cámara
const fadePoint = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const bufferSize = new THREE.Vector2();

function updateWallFade(dt) {
  const amount = wallFade.amount;
  if (!state.player || view !== 'iso') {
    amount.value = 0;
    return;
  }
  const cam = iso.camera;
  cam.getWorldDirection(camDir);
  toCamera.copy(camDir).negate();
  let hidden = false;
  for (const y of FADE_RAYS) {
    eye.copy(state.player.root.position).setY(y);
    raycaster.set(eye, toCamera);
    if (raycaster.intersectObjects(world.walls, true).length) {
      hidden = true;
      break;
    }
  }
  const target = hidden ? 0.75 : 0; // 0.75 = opacidad 0.25 en el centro del hueco
  amount.value += (target - amount.value) * Math.min(1, dt * 10);
  if (Math.abs(target - amount.value) < 0.005) amount.value = target;
  if (amount.value === 0) return;

  renderer.getDrawingBufferSize(bufferSize);
  const center = fadePoint.copy(state.player.root.position).setY(0.6).project(cam);
  wallFade.center.value.set((center.x * 0.5 + 0.5) * bufferSize.x, (center.y * 0.5 + 0.5) * bufferSize.y);
  const pxPerMeter = (bufferSize.y * cam.zoom) / (cam.top - cam.bottom);
  wallFade.radius.value.copy(FADE_RADIUS).multiplyScalar(pxPerMeter);
  // Profundidad (0..1) de un punto FADE_FRONT m delante del robot, y la transición
  // de otros 0.3 m hacia la cámara
  const depthAt = (dist) =>
    fadePoint.copy(state.player.root.position).setY(0.6).addScaledVector(camDir, -dist).project(cam).z * 0.5 + 0.5;
  const near = depthAt(FADE_FRONT);
  wallFade.depth.value = near;
  wallFade.soft.value = Math.max(1e-6, near - depthAt(FADE_FRONT + 0.3));
}

// S_WEB_DOWN: mientras la ventana está abierta, sigo sosteniendo la consola.
function keepHolding(sNow) {
  if (!holdConsole || state.sabotage?.type !== 'S_WEB_DOWN' || taskModal.taskId !== 'S_WEB_DOWN') return;
  if (sNow - lastHoldAt < 1000) return;
  lastHoldAt = sNow;
  net.send('fixSabotage', { type: 'S_WEB_DOWN', consoleId: holdConsole });
}

// Luces de alarma: S_WEB_DOWN pone rojo todo el mapa; los otros, las consolas afectadas.
const baseHemi = lights.hemi.color.clone();
const alarmColor = new THREE.Color('#ff9a9a');
const statusLights = world.interactables
  .filter((it) => it.object.userData.statusMaterial)
  .map((it) => {
    const mat = it.object.userData.statusMaterial;
    return { id: it.id, mat, color: mat.color.clone(), emissive: mat.emissive?.clone() };
  });
const CORAL = new THREE.Color('#f36b6b');
const AMBER = new THREE.Color('#ffb84d');
let alarmOn = false;
function updateAlarm(sNow) {
  const sab = state.status === 'playing' ? state.sabotage : null;
  const blink = (Math.sin(sNow / 180) + 1) / 2;
  if (!sab && !alarmOn) return;
  alarmOn = !!sab;
  lights.hemi.color.copy(baseHemi);
  if (sab?.type === 'S_WEB_DOWN') lights.hemi.color.lerp(alarmColor, 0.25 + blink * 0.35);
  for (const l of statusLights) {
    const hit = sab && (sab.type === 'S_WEB_DOWN' || sab.consoles.includes(l.id));
    const c = hit ? (sab.critical ? CORAL : AMBER) : null;
    l.mat.color.copy(c ?? l.color);
    if (l.emissive) {
      if (c) l.mat.emissive.copy(c).multiplyScalar(0.4 + blink * 0.8);
      else l.mat.emissive.copy(l.emissive);
    }
  }
}

let lastRoomId;
function updateHud(sNow) {
  if (!state.player) {
    nearest = null;
    hud.interact.classList.add('hidden');
    gameUi.action(null);
    return;
  }
  const p = state.player.root.position;
  const room = roomAt(p.x, p.z);
  if ((room?.id ?? null) !== lastRoomId) {
    lastRoomId = room?.id ?? null;
    hud.room.textContent = room ? room.name : 'Pasillo';
  }

  // Consola o botón más cercano
  nearest = null;
  if (state.alive) {
    let best = INTERACT_RANGE;
    for (const it of world.interactables) {
      if (view === 'fp' && !fp.inFront(p, it.object.position.x, it.object.position.z)) continue;
      const d = Math.hypot(it.object.position.x - p.x, it.object.position.z - p.z) - it.reach;
      if (d < best) {
        best = d;
        nearest = it;
      }
    }
  }
  hud.interact.classList.toggle('hidden', !nearest || meeting.isOpen);
  if (nearest) hud.interactText.textContent = nearest.label;

  // Robots cercanos: a quién secuestrar o reportar
  hijackTarget = null;
  reportTarget = null;
  let bestHijack = HIJACK_RANGE;
  let bestReport = REPORT_RANGE;
  if (state.status === 'playing' && state.alive) {
    for (const r of remotes.entries(sNow)) {
      if (!r.alive) continue;
      if (view === 'fp' && !fp.inFront(p, r.position.x, r.position.z)) continue;
      const d = Math.hypot(r.position.x - p.x, r.position.z - p.z);
      if (r.frozen && d < bestReport) {
        bestReport = d;
        reportTarget = r;
      }
      if (!r.frozen && d < bestHijack) {
        bestHijack = d;
        hijackTarget = r;
      }
    }
  }
  const label = (id) => state.players.get(id)?.label ?? 'robot';
  const cooldown = state.hijackReadyAt - sNow;
  if (meeting.isOpen || isFrozen()) gameUi.action(null);
  else if (reportTarget) gameUi.action('R', `Reportar a ${label(reportTarget.id)} (congelado)`);
  else if (state.role === 'hacker' && hijackTarget)
    gameUi.action('Q', cooldown > 0 ? `Secuestrar sesión (${Math.ceil(cooldown / 1000)} s)` : `Secuestrar a ${label(hijackTarget.id)}`);
  else gameUi.action(null);

  if (state.role === 'hacker') {
    gameUi.hacker({
      compromised: state.compromised,
      cooldownLeft: cooldown,
      sabotageLeft: state.sabotageReadyAt - sNow,
      wipeLeft: state.wipeReadyAt - sNow,
      sabotageActive: !!state.sabotage,
    });
  }

  // Avisos
  if (state.status === 'playing' || state.status === 'meeting') {
    const sab = state.status === 'playing' ? state.sabotage : null;
    if (isFrozen() && state.alive) gameUi.banner(`Sesión secuestrada: congelado ${Math.ceil((state.frozenUntil - sNow) / 1000)} s`);
    else if (sab) {
      const left = Math.max(0, Math.ceil((sab.deadline - sNow) / 1000));
      gameUi.banner(`${SAB_ICON[sab.type]} ${sab.label} · ${left} s · ${sab.hint}`, sab.critical ? 'crit' : 'warn');
    } else if (!state.alive) gameUi.banner('Fuiste expulsado: ahora solo observas', 'info');
    else gameUi.banner(null);
  } else {
    gameUi.banner(null);
  }
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  iso.resize();
  fp.resize();
});

if (import.meta.env.DEV) window.__game = { state, remotes, world, renderer, net, fp, iso, setView: (v) => setView(v) };

hud.room.textContent = 'Oficina';
if (localStorage.getItem('intruso.view') === 'fp') setView('fp');
requestAnimationFrame(tick);
