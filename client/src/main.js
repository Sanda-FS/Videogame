import * as THREE from 'three';
import { buildWorld, buildLights, updateDoors, updateTurnstile, updateSoc, wallFade } from './scene/world.js';
import { loadAssets } from './scene/assets.js';
import { createIsoCamera } from './scene/camera.js';
import { createFirstPerson, buildCeiling } from './scene/firstPerson.js';
import { createSky } from './scene/sky.js';
import { buildMountains } from './scene/mountains.js';
import { SPAWN, VISIT_SPAWN, GUARD_SPOT, BOOTH_GUARD, roomAt } from './scene/mapData.js';
import { createRobot, moveWithCollisions, fixRobotTemplate, nameTags, NAME_TAG_Y } from './player/robot.js';
import { createControls } from './player/controls.js';
import { createRemotePlayers } from './player/remotePlayers.js';
import { createNet } from './net/client.js';
import { createLobby } from './ui/lobby.js';
import { createCinematics } from './ui/cinematics.js';
import { createGameUi } from './ui/gameUi.js';
import { createTaskModal } from './ui/taskModal.js';
import { createMeeting } from './ui/meeting.js';
import { createHijackPicker } from './ui/hijackPicker.js';
import { createAreaMap } from './ui/areaMap.js';
import { createInfoCard } from './ui/infoCard.js';
import { createTablet } from './ui/tablet.js';
import { createTour } from './ui/tour.js';
import { createSpeech } from './ui/speech.js';
import { createTheme } from './ui/theme.js';
import { createMusic } from './ui/music.js';
import { createWorldLabels } from './ui/worldLabels.js';
import { createTaskMarkers } from './scene/taskMarkers.js';
import { createVisitorBadge, robotPhoto } from './ui/visitorBadge.js';

const SPEED = 4; // m/s
const INTERACT_RANGE = 1.6;
const REPORT_RANGE = 2.4;
const MOVE_SEND_MS = 100; // posición cada 100 ms, solo si se movió (los demás la interpolan)
const MIN_PLAYERS = 1; // humanos mínimos (el servidor decide; esto solo es para el botón)
const FILL_TO = 4; // al empezar, el servidor completa la sala con bots hasta 4
const TICK_MS = 1000; // el host avisa al servidor cada segundo (bots, sabotajes, reuniones)
const SAB_HOTKEYS = { 1: 'S_WEB_DOWN', 2: 'S_PHISHING', 3: 'S_PORT_OPEN', 5: 'S_COOLING', 6: 'S_ROGUE', 7: 'S_BRUTE' };
const MODE_NAMES = { intruso: 'Intruso', defensa: 'Defensa', visita: 'Visita guiada' };
const COOLING_MS = 60000; // igual que S_COOLING en server/game/sabotage.js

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
scene.background = new THREE.Color('#eef3f7'); // sky.js lo cambia con la hora del día

const iso = createIsoCamera();
const lights = buildLights(scene);
const assets = await loadAssets();
const world = buildWorld(scene, assets);
const sky = createSky(scene, { lights, night: world.night, pixelRatio: renderer.getPixelRatio() });
// Cerros y cordilleras al fondo: solo en primera persona y en el fondo del menú
const mountains = buildMountains(scene);
mountains.group.visible = false;
world.fpOnly.push(mountains.group);

const hud = {
  room: document.getElementById('hud-room-name'),
  interactKey: document.getElementById('hud-help-interact-key'),
  sala: document.getElementById('hud-sala'),
  salaCode: document.getElementById('hud-sala-code'),
  salaCount: document.getElementById('hud-sala-count'),
};

const template = fixRobotTemplate(assets.robot);
const remotes = createRemotePlayers(scene, template);
const cinematics = createCinematics({ scene, iso, template, assets, renderer });
let pendingReveal = false; // la tarjeta del rol espera a que el camión llegue

// Vista: 'iso' (isométrica) o 'fp' (primera persona). Se cambia con V.
const robotHeight = new THREE.Box3().setFromObject(template).max.y;
const fp = createFirstPerson({ canvas, eyeHeight: robotHeight * 0.88 }); // ≈ 1 m: un poco arriba de la pantalla del robot
const ceiling = buildCeiling(scene);

// Fondo de la pantalla de inicio: el site visto desde la calle, un poco en alto (caseta,
// reja, torniquete y la fachada de cristal), con un paneo lento para que se sienta vivo.
const menuCam = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);
const MENU_LOOK = new THREE.Vector3(-8.5, 1.4, 22);
function updateMenuCam(t) {
  menuCam.position.set(-4.5 + Math.sin(t * 0.04) * 1.6, 4.4, 37.5);
  menuCam.lookAt(MENU_LOOK);
}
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
  status: null, // lobby | playing | meeting | ended | visit (sin servidor)
  mode: 'intruso', // intruso | defensa | visita
  endsAt: 0, // Defensa: fin del turno
  wave: 0, // Defensa: número de ataque
  player: null, // mi robot
  alive: true,
  frozenUntil: 0,
  role: null,
  tasks: [],
  hijackReadyAt: 0,
  sabotageReadyAt: 0,
  wipeReadyAt: 0,
  fakeTasksLeft: 2, // hacker: tareas falsas que todavía puede dejar en el log
  sabotage: null, // sabotaje activo (vista pública)
  compromised: 0,
  players: new Map(), // id -> { label, nickname, color, alive }
  offset: 0, // reloj del servidor - reloj local
  lastSent: { x: NaN, z: NaN, rot: NaN, room: null },
  lastSentAt: 0,
  forceSend: false,
  spectateId: null,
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
  onHijack: () => openHijackPicker(),
  onFakeTask: () => tryFakeTask(),
  onSetMode: (mode) => {
    if (state.hostId === state.youId && state.status === 'lobby' && mode !== state.mode) net.send('setMode', { mode });
  },
  onLeave: () => leaveRoom(),
});
const meeting = createMeeting({
  onVote: (targetId) => net.send('vote', { targetId }),
  onChat: (text) => net.send('chat', { text }),
  onTimeout: () => net.send('meetingTimeout'),
});
const infoCard = createInfoCard();
// Tablet del jugador: guía de la visita, «¿Sabías que?» y controles (T la saca o la guarda)
const tablet = createTablet();
createTheme(); // modo claro/oscuro (botón 🌙 en el menú y en la tablet)
const music = createMusic(); // loop de fondo, bajito (botón de la nota o N)
function showInfo(key) {
  // E otra vez sobre el mismo equipo guarda la tablet
  if (tablet.isOpen && infoCard.current === key) {
    tablet.hide();
    return true;
  }
  if (!infoCard.show(key)) return false;
  tablet.show('info');
  return true;
}

const lobby = createLobby({
  async onCreate(nickname, mode) {
    if (await ensureConnected()) net.send('createRoom', { nickname, mode });
  },
  onVisit: (nickname) => startVisit(nickname),
  async onJoin(nickname, roomCode) {
    if (await ensureConnected()) net.send('joinRoom', { nickname, roomCode });
  },
});

let nearest = null; // consola / botón cercano
let reportTarget = null;

// Mapa de áreas (M o botón 🗺️): no bloquea nada; se cierra solo con reuniones y animaciones
const mapButton = document.getElementById('map-toggle');
const areaMap = createAreaMap({ button: mapButton });
mapButton.addEventListener('click', () => tablet.hide());
document.getElementById('tablet-toggle').addEventListener('click', () => areaMap.hide());

// Secuestro remoto: el hacker elige a cualquier robot activo de una lista
const hijackPicker = createHijackPicker({ onPick: (targetId) => net.send('hijack', { targetId }) });
function openHijackPicker() {
  if (state.role !== 'hacker' || !canAct()) return;
  if (serverNow() < state.hijackReadyAt) return gameUi.toast('El secuestro se está recargando');
  const targets = [...state.players.values()].filter((p) => p.id !== state.youId && p.alive !== false);
  if (!targets.length) return gameUi.toast('No queda nadie a quien secuestrar');
  controls.clear();
  hijackPicker.show(targets);
}

const controls = createControls({
  onInteract() {
    if (!state.player || !nearest || taskModal.isOpen || meeting.isOpen) return;
    // Panel de la caseta: Día, Tarde o Noche (solo en tu pantalla; el ciclo sigue desde ahí)
    if (nearest.kind === 'sky') {
      sky.phase(nearest.phase);
      return gameUi.toast(`${nearest.label.replace('Hacer de ', '¡Listo! Ahora es de ')} · solo en tu pantalla`);
    }
    // Fuera de partida (visita o sala de espera), E explica qué es cada equipo
    if (state.status === 'visit' || state.status === 'lobby') {
      if (nearest.info && showInfo(nearest.info)) return;
      return gameUi.toast(state.status === 'lobby' ? 'La partida todavía no empieza' : 'Sigue el marcador azul');
    }
    if (!canAct()) return;

    // Durante un sabotaje, sus consolas (o racks, o aires) sirven para arreglarlo
    const sab = state.sabotage;
    const consoleId = nearest.id;
    if (sab && sab.consoles.includes(consoleId)) {
      controls.clear();
      holdConsole = consoleId;
      lastHoldAt = 0;
      return taskModal.openSabotage(sab, {
        consoleId,
        onFix: (answer) => net.send('fixSabotage', { type: sab.type, consoleId, answer }),
      });
    }
    if (nearest.kind === 'emergency') {
      if (state.mode === 'defensa') return gameUi.toast('En Defensa no hay reuniones: el ataque viene de afuera');
      if (sab) return gameUi.toast('Botón bloqueado: hay un ataque en curso. Primero arreglen el sabotaje.', 3500);
      return net.send('callMeeting', { reason: 'button' });
    }

    // Tareas: algunas se hacen en un rack o servidor (t.console), no en una terminal
    const here = state.tasks.filter((t) => (t.console ?? t.id) === consoleId);
    const task = here.find((t) => !t.done) ?? here[0];
    if (!task) {
      if (nearest.info && showInfo(nearest.info)) return;
      return gameUi.toast(nearest.kind === 'server' ? `${nearest.id}: monitoreando…` : 'No tienes tareas aquí');
    }
    if (task.done) return gameUi.toast('Ya hiciste esta tarea');
    controls.clear();
    if (state.role === 'hacker') return taskModal.open(task, { fake: true });
    taskModal.open(task, {
      onAnswer: (answer) => net.send('completeTask', { taskId: task.id, answer }),
    });
  },
  onHijack() {
    if (hijackPicker.isOpen) return hijackPicker.hide();
    openHijackPicker();
  },
  onReport() {
    if (!canAct() || !reportTarget) return;
    net.send('callMeeting', { reason: 'report', targetId: reportTarget.id });
  },
  onToggleView() {
    setView(view === 'iso' ? 'fp' : 'iso');
  },
  onSpectate(direction) {
    if (!state.alive) cycleSpectator(direction);
  },
  onTablet() {
    if (!state.player || taskModal.isOpen || meeting.isOpen || cinematics.active) return;
    areaMap.hide(); // los dos van a la derecha: se ve uno a la vez
    tablet.toggle();
  },
  onMap() {
    if (!state.player || taskModal.isOpen || meeting.isOpen || cinematics.active) return;
    if (state.status !== 'playing' && state.status !== 'visit') return;
    tablet.hide();
    areaMap.toggle();
  },
  onHotkey(n) {
    if (n === 4) tryWipe();
    else if (n === 8) tryFakeTask();
    else trySabotage(SAB_HOTKEYS[n]);
  },
});

const spectatePrev = document.getElementById('spectate-prev');
const spectateNext = document.getElementById('spectate-next');
spectatePrev.addEventListener('click', () => cycleSpectator(-1));
spectateNext.addEventListener('click', () => cycleSpectator(1));
function cycleSpectator(direction) {
  if (state.alive) return;
  const targets = remotes.spectateTargets();
  if (!targets.length) {
    state.spectateId = null;
    gameUi.spectate('');
    return;
  }
  let index = targets.findIndex((p) => p.id === state.spectateId);
  index = (index + direction + targets.length) % targets.length;
  state.spectateId = targets[index].id;
  gameUi.spectate(targets[index].label ?? 'Robot');
}

function setView(next) {
  view = next;
  localStorage.setItem('intruso.view', view);
  const isFp = view === 'fp';
  if (isFp) fp.enable(state.player?.yaw ?? 0);
  else fp.disable();
  ceiling.visible = isFp;
  for (const o of world.fpOnly) o.visible = isFp;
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

// Coartada: una línea falsa de «task … done» en el log (máximo 2 por partida)
function tryFakeTask() {
  if (state.role !== 'hacker' || !canAct()) return;
  if (state.fakeTasksLeft <= 0) return gameUi.toast('Ya usaste tus 2 tareas falsas');
  net.send('fakeTask');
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
    state.player = createRobot(template, { color: me.color, name: `${me.nickname} (tú)` });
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
  state.mode = msg.mode ?? 'intruso';
  state.endsAt = msg.endsAt ?? 0;
  state.wave = msg.wave ?? 0;
  state.players = new Map(msg.players.map((p) => [p.id, p]));
  // Si alguien se desconecta con la votación abierta, su tarjeta desaparece para todos
  meeting.updatePlayers(state.players);
  state.alive = me.alive !== false;
  state.frozenUntil = me.frozenUntil ?? 0;
  state.player.root.visible = state.alive && view !== 'fp';
  if (!state.alive && view === 'fp') setView('iso');
  setMatchBadge(me, msg.status);

  const added = remotes.sync(msg.players, msg.you, serverNow());
  if (state.alive) {
    state.spectateId = null;
    gameUi.spectate('');
  } else if (!remotes.spectateTargets().some((p) => p.id === state.spectateId)) {
    cycleSpectator(1);
  }
  if (added.length) {
    state.forceSend = true;
    applySpriteDepth();
  }

  // Al empezar o volver a la sala, todos aparecen en su lugar de la mesa
  const reseat = (prevStatus === 'lobby' && msg.status === 'playing') || (prevStatus === 'ended' && msg.status === 'lobby');
  if (prevStatus === 'lobby' && msg.status === 'playing') playIntro(msg.players);
  if (reseat) teleportAll(msg.players);

  if (msg.status === 'lobby' && prevStatus && prevStatus !== 'lobby') resetMatchUi();

  hud.sala.classList.remove('hidden');
  hud.salaCode.textContent = msg.code;
  hud.salaCount.textContent = `${msg.players.length}/8 robots · ${MODE_NAMES[state.mode]}`;
  gameUi.lobby({
    status: msg.status,
    isHost: msg.hostId === msg.you,
    count: msg.players.length,
    bots: msg.players.filter((p) => p.isBot).length,
    minPlayers: MIN_PLAYERS,
    fillTo: FILL_TO,
    mode: state.mode,
  });
});

net.on('roleAssigned', (msg) => {
  state.fakeTasksLeft = 2;
  syncClock(msg);
  state.role = msg.role;
  state.tasks = msg.tasks;
  gameUi.tasks(state.role, state.tasks);
  infoCard.hide();
  if (cinematics.active) pendingReveal = true;
  else gameUi.revealRole(state.role, state.mode);
});

// Llegada en camión: los robots esperan en la parada (lobby), suben y bajan en la entrada.
function playIntro(players) {
  tablet.hide(); // empieza la partida: la tablet se guarda (con T se vuelve a sacar)
  const robots = players.map((p, i) => ({
    color: p.color,
    x: 23.3 - 1.8 + (i % 4) * 1.2, // igual que lobbyPosition en server/game/rooms.js
    z: 29.85 + (i < 4 ? -0.35 : 0.35),
  }));
  taskModal.close();
  cinematics.intro(robots).then(() => {
    if (state.player) iso.follow(state.player.root.position, 0, true);
    if (pendingReveal && state.role && state.status !== 'lobby') gameUi.revealRole(state.role, state.mode);
    pendingReveal = false;
  });
}

net.on('taskProgress', (msg) => gameUi.progress(msg.done, msg.total));

net.on('taskResult', (msg) => {
  if (taskModal.taskId !== msg.taskId) return;
  if (msg.taskId.startsWith('S_')) {
    if (msg.ok && msg.review) return taskModal.showReview({ email: msg.review }, { ok: true });
    return taskModal.showResult(false, msg.reason, { hold: msg.hold });
  }
  if (msg.review) taskModal.showReview(msg.review, { ok: msg.ok, reason: msg.reason, next: msg.next });
  else taskModal.showResult(msg.ok, msg.reason);
  if (msg.next) {
    const t = state.tasks.find((x) => x.id === msg.taskId);
    if (t) t.data = msg.next.data; // otros correos para el siguiente intento
  }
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

// Secuestro de sesión: la víctima cae desconectada al piso y pasa a espectador
net.on('playerHijacked', (msg) => {
  syncClock(msg);
  if (msg.id === state.youId) {
    taskModal.close();
    controls.clear();
    gameUi.toast('Te secuestraron la sesión: quedaste desconectado. Ahora eres espectador.', 5000);
  } else {
    remotes.hijacked(msg.id, msg.x, msg.z);
  }
});

net.on('hackerState', (msg) => {
  syncClock(msg);
  state.hijackReadyAt = msg.hijackReadyAt;
  state.sabotageReadyAt = msg.sabotageReadyAt;
  state.wipeReadyAt = msg.wipeReadyAt;
  state.fakeTasksLeft = msg.fakeTasksLeft ?? state.fakeTasksLeft;
  state.compromised = msg.compromised;
});

net.on('fakeTaskDone', (msg) => {
  state.fakeTasksLeft = msg.left;
  const task = state.tasks.find((t) => t.id === msg.taskId);
  if (task) task.done = true;
  gameUi.tasks(state.role, state.tasks);
  gameUi.toast(`📝 Dejaste «task ${msg.taskId} done» en el log como coartada. Te ${msg.left === 1 ? 'queda 1' : `quedan ${msg.left}`}.`, 4000);
});

net.on('botPlan', (msg) => remotes.setPlan(msg.id, msg.points));

const SAB_ICON = { S_WEB_DOWN: '🔥', S_PHISHING: '📧', S_PORT_OPEN: '🔓', S_COOLING: '🌡️', S_ROGUE: '🔌', S_BRUTE: '🔑' };
net.on('sabotageStarted', (msg) => {
  syncClock(msg);
  state.sabotage = msg.sabotage;
  if (msg.wave) state.wave = msg.wave;
  const sab = msg.sabotage;
  placeRogueDevice(sab);
  const from = state.mode === 'defensa' ? '🌐 Ataque externo · ' : '';
  if (sab.type === 'S_ROGUE') {
    gameUi.toast(`${from}🔌 El switch detectó un equipo desconocido en la fila ${sab.data.row} de la sala fría. Revisa rack por rack.`, 6000);
  } else if (sab.type === 'S_PHISHING') {
    const m = sab.data.email;
    gameUi.toast(`📧 Correo nuevo de ${m.from}: «${m.subject}». ¿Phishing? ${sab.hint}.`, 6000);
  } else {
    gameUi.toast(`${from}${SAB_ICON[sab.type]} ${sab.label}: ${sab.hint}`, 4500);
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
  placeRogueDevice(null);
  const who = msg.by ? state.players.get(msg.by) : null;
  if (msg.fixed) gameUi.toast(`✔ ${who?.label ?? 'Alguien'} resolvió ${state.mode === 'defensa' ? 'el ataque' : 'el sabotaje'}`);
  else if (msg.lossText) gameUi.toast(`✖ ${msg.lossText}`, 5000);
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

net.on('chatMessage', (msg) => meeting.chat(msg.id, msg.text, !!msg.ghost));
net.on('voteCast', (msg) => meeting.voteCast(msg.voterId));

let voteRevealTimer = null;
let pendingGameOver = null;
net.on('voteResult', (msg) => {
  syncClock(msg);
  meeting.revealVotes(msg.counts);
  const p = msg.expelledId ? state.players.get(msg.expelledId) : null;
  const text = p
    ? `${p.label} fue despedido. ${msg.wasHacker ? 'Era el hacker.' : 'No era el hacker.'}`
    : msg.tie
      ? '¡Empate! Nadie fue despedido.'
      : 'Nadie fue despedido: ganó «saltar voto».';
  const fired = p && { color: p.color, label: p.label, wasHacker: msg.wasHacker, style: msg.ejectStyle };
  // Se dejan visibles los votos revelados un instante antes de cerrar la reunión.
  clearTimeout(voteRevealTimer);
  voteRevealTimer = setTimeout(() => {
    voteRevealTimer = null;
    meeting.close();
    if (pendingGameOver) {
      const result = pendingGameOver;
      pendingGameOver = null;
      if (p) {
        cinematics.eject(fired).then(() => showFinale(result));
      } else {
        showFinale(result);
      }
      return;
    }
    if (!p) return msg.tie ? null : gameUi.toast(text, 4500);
    // Animación del despido (tornado, caja o papelera); después queda el aviso por si alguien la saltó
    cinematics.eject(fired).then(() => gameUi.toast(text, 3500));
  }, msg.tie ? 3800 : 2200);
  // Empate: la balanza aparece sobre la votación (todos la ven a la vez; el servidor pausa la partida)
  if (msg.tie) setTimeout(() => meeting.showTie(msg.counts), 900);
});

net.on('gameOver', (msg) => {
  if (voteRevealTimer) {
    pendingGameOver = msg;
    return;
  }
  showFinale(msg);
});

function showFinale(msg) {
  syncClock(msg);
  state.status = 'ended';
  meeting.close();
  taskModal.close();
  placeRogueDevice(null);
  // Escena del final (robots festejando o el hacker riéndose) y luego la pantalla de pistas
  const all = [...state.players.values()];
  const defense = state.mode === 'defensa';
  const hackerWon = msg.winner === 'hacker';
  const hacker = all.find((p) => p.id === msg.hackerId);
  cinematics
    .finale({
      winner: msg.winner,
      mode: state.mode,
      admins: all.filter((p) => p.id !== msg.hackerId).slice(0, 7),
      hacker,
      titleText: defense
        ? hackerWon ? 'Los atacantes tiraron los servidores' : '¡El centro de datos resistió!'
        : hackerWon ? 'El hacker se salió con la suya' : '¡Los admins atraparon al hacker!',
      subText: msg.reason,
    })
    .then(() => {
      if (state.status === 'ended') gameUi.gameOver(msg, state.hostId === state.youId, state.youId, state.mode);
    });
}

net.on('playerMoved', (msg) => remotes.moved(msg));

net.on('disconnected', () => {
  if (!state.player) return;
  backToMenu();
  lobby.showError('Se perdió la conexión con el servidor');
});

// Salir de la sala: en plena partida se pide confirmación (tu robot se desconecta).
function leaveRoom() {
  if (!state.code) return;
  const inMatch = state.status === 'playing' || state.status === 'meeting';
  if (inMatch && !window.confirm('¿Salir de la partida? Tu robot se desconecta y los demás siguen jugando.')) return;
  fp.unlock();
  net.send('leaveRoom');
}
net.on('leftRoom', (msg) => backToMenu(`Saliste de la sala ${msg.code}. Puedes crear otra o unirte con un código.`));

// Regreso al menú principal: limpia la escena y la interfaz de la partida.
function backToMenu(message) {
  if (state.player) scene.remove(state.player.root);
  state.player = null;
  state.status = null;
  state.code = null;
  state.hostId = null;
  state.mode = 'intruso';
  remotes.clear();
  meeting.close();
  taskModal.close();
  infoCard.hide();
  cinematics.stop();
  pendingReveal = false;
  resetMatchUi();
  gameUi.lobby({ status: null });
  hud.sala.classList.add('hidden');
  history.replaceState(null, '', location.pathname);
  iso.follow(new THREE.Vector3(SPAWN.x, 0, SPAWN.z), 0, true);
  lobby.show(message);
}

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
  placeRogueDevice(null);
  gameUi.defense(null);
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
  // t: mi hora al mandarla; los demás la usan para dibujarme a velocidad pareja
  net.send('move', { ...msg, t: Math.round(performance.now()) });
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
      state.alive && !player.frozen && !cinematics.active && !taskModal.isOpen && !meeting.isOpen && !visitorBadge?.isOpen &&
      // En la sala de espera (lobby) nadie camina hasta que el anfitrión inicia la partida
      (state.status === 'playing' || state.status === 'visit');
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
    if (!cinematics.inWorld) {
      const watched = !state.alive && remotes.spectateTargets().find((p) => p.id === state.spectateId);
      iso.follow(watched?.position ?? player.root.position, dt);
    }
    if (isFp) fp.follow(player.root.position);
    if (canMove && state.status !== 'visit') sendMoveIfNeeded(now);
    // Con una ventana abierta se suelta el ratón
    const modalOpen = taskModal.isOpen || meeting.isOpen || !!visitorBadge?.isOpen || cinematics.active;
    if (isFp && modalOpen) fp.unlock();
    lookHint.classList.toggle('hidden', !isFp || fp.locked || modalOpen);
  }
  remotes.update(dt, sNow);
  meeting.tick(sNow);
  keepHolding(sNow);
  const inMenu = !player && !cinematics.active;
  if (inMenu) updateMenuCam(now / 1000);
  sky.update(dt, inMenu ? menuCam : fp.camera, inMenu || view === 'fp');
  mountains.update(sky.state.night);
  updateAlarm(sNow);

  const robotPositions = [...remotes.positions()];
  if (player && state.alive) robotPositions.push(player.root.position);
  updateDoors(world.doors, robotPositions, dt);
  updateSoc(world.socFx, dt, state.status === 'playing' && !!state.sabotage);
  updateTurnstile(world.turnstile, robotPositions, dt);
  // Mapa de áreas: botón visible con robot en pantalla; se cierra si empieza una reunión o animación
  // En la sala de espera no hay mapa (nadie camina) y el botón tapaba los de agregar bots
  const mapUsable = state.status === 'playing' || state.status === 'visit';
  mapButton.classList.toggle('hidden', !player || !mapUsable || cinematics.active || meeting.isOpen);
  if (!mapUsable && areaMap.isOpen) areaMap.hide();
  if (areaMap.isOpen) {
    if (!player || meeting.isOpen || cinematics.active) areaMap.hide();
    else areaMap.update(player.root.position, player.root.rotation.y, roomAt(player.root.position.x, player.root.position.z)?.id ?? null);
  }

  if (tour?.active && player) {
    tour.update(dt, now / 1000, player.root.position);
    robotPositions.push(guide.root.position);
  }
  lights.follow(inMenu ? MENU_LOOK : player && !cinematics.inWorld ? player.root.position : iso.target);
  updateRogueDevice(sNow);
  drawNoc(sNow);
  updateWallFade(dt);
  updateRoomFog(dt);
  tablet.setEnabled(!!player);
  music.duck(state.status === 'meeting');
  layoutNameTags(dt);
  if (state.status === 'visit') {
    speech.update(view === 'fp' ? fp.camera : iso.camera, { firstPerson: view === 'fp', width: canvas.clientWidth, height: canvas.clientHeight });
  }
  updateHud(sNow);
  updateLabels(now);

  // Animación: escena aparte (tornado, final) o el mapa visto desde la cámara isométrica (camión)
  const cine = cinematics.update(dt);
  if (cine) renderer.render(cine.scene, cine.camera);
  else if (cinematics.inWorld) {
    const isFp = view === 'fp';
    ceiling.visible = false;
    for (const o of world.fpOnly) o.visible = false;
    renderer.render(scene, iso.camera);
    ceiling.visible = isFp;
    for (const o of world.fpOnly) o.visible = isFp;
  } else if (inMenu) {
    // Desde afuera se ven los techos
    ceiling.visible = true;
    for (const o of world.fpOnly) o.visible = true;
    renderer.render(scene, menuCam);
    ceiling.visible = view === 'fp';
    for (const o of world.fpOnly) o.visible = view === 'fp';
  } else renderer.render(scene, view === 'fp' ? fp.camera : iso.camera);
  requestAnimationFrame(tick);
}

// Carteles de nombre que se enciman en la vista isométrica (dos robots juntos): el de más
// abajo en pantalla (el más cercano a la cámara) se queda y los demás suben lo justo.
const TAG_GAP = 3; // px entre carteles
const ISO_UP = Math.cos(Math.atan2(16, Math.hypot(12, 12))); // cuánto se ve en pantalla 1 m de altura
const tagPos = new THREE.Vector3();
const tagItems = [];
function layoutNameTags(dt) {
  const k = Math.min(1, dt * 12);
  const cam = iso.camera;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ppu = h / (cam.top - cam.bottom); // píxeles por metro (cámara ortográfica)
  tagItems.length = 0;
  for (const tag of nameTags) {
    const root = tag.parent;
    if (!root?.parent || !root.visible) continue;
    if (view !== 'iso') {
      tag.position.y = NAME_TAG_Y;
      continue;
    }
    tagPos.set(root.position.x, NAME_TAG_Y, root.position.z).project(cam);
    tagItems.push({ tag, x: (tagPos.x + 1) * 0.5 * w, y: (1 - tagPos.y) * 0.5 * h, w: tag.scale.x * ppu, h: tag.scale.y * ppu });
  }
  tagItems.sort((a, b) => b.y - a.y);
  for (let i = 0; i < tagItems.length; i++) {
    const it = tagItems[i];
    let y = it.y;
    for (let pass = 0; pass < 8; pass++) {
      let moved = false;
      for (let j = 0; j < i; j++) {
        const p = tagItems[j];
        const minDy = (p.h + it.h) / 2 + TAG_GAP;
        if (Math.abs(p.x - it.x) < (p.w + it.w) / 2 + TAG_GAP && Math.abs(p.placed - y) < minDy) {
          y = p.placed - minDy;
          moved = true;
        }
      }
      if (!moved) break;
    }
    it.placed = y;
    const target = NAME_TAG_Y + (it.y - y) / (ppu * ISO_UP);
    it.tag.position.y += (target - it.tag.position.y) * k;
  }
}

// Si alguna pared tapa al robot (rayos hacia la cámara a varias alturas), se abre en las
// paredes un hueco suave a su alrededor (ver wallFade en world.js).
const FADE_RAYS = [0.25, 0.6, 1.0]; // alturas desde las que se busca una pared que lo tape
const FADE_RADIUS = new THREE.Vector2(1.2, 1.45); // radios del hueco en metros
const FADE_FRONT = 0.25; // solo se desvanece lo que está al menos así de cerca de la cámara
const fadePoint = new THREE.Vector3();
const toCamera = new THREE.Vector3();
const bufferSize = new THREE.Vector2();

// Techos grises: en la vista de arriba, durante la partida, solo se ve tu cuarto. Los demás
// quedan bajo un techo gris semitransparente (se ven los muebles, no quién está). Los
// despedidos ven todo. En primera persona no cambia nada.
const FOG_OPACITY = 0.62;
function updateRoomFog(dt) {
  const player = state.player;
  // En Defensa todos son del mismo equipo: no se tapan las otras salas (como en la visita)
  const active = !!player && view === 'iso' && state.status === 'playing' && state.mode !== 'defensa' && state.alive && !cinematics.inWorld;
  const mine = active ? roomAt(player.root.position.x, player.root.position.z)?.id ?? null : null;
  const k = Math.min(1, dt * 6);
  for (const c of world.roomCovers) {
    const target = active && c.id !== mine ? FOG_OPACITY : 0;
    c.opacity += (target - c.opacity) * k;
    if (Math.abs(target - c.opacity) < 0.01) c.opacity = target;
    c.mesh.material.opacity = c.opacity;
    c.mesh.visible = c.opacity > 0;
  }
  for (const r of remotes.robots()) {
    const room = active ? roomAt(r.root.position.x, r.root.position.z)?.id ?? null : null;
    r.root.visible = r.alive && (!active || room === mine);
  }
}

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
const alarmColor = new THREE.Color('#ff9a9a');
const statusLights = world.interactables
  .filter((it) => it.object.userData.statusMaterial)
  .map((it) => {
    const mat = it.object.userData.statusMaterial;
    return { id: it.id, mat, color: mat.color.clone(), emissive: mat.emissive?.clone() };
  });
const CORAL = new THREE.Color('#f36b6b');
const AMBER = new THREE.Color('#ffb84d');
// Botón de emergencia: con un ataque en curso se apaga (gris) porque no sirve.
const emergencyButton = world.interactables.find((it) => it.kind === 'emergency')?.object.userData.button;
const buttonMats = [];
emergencyButton?.traverse((o) => {
  if (!o.isMesh) return;
  o.material = o.material.clone();
  buttonMats.push({ mat: o.material, color: o.material.color.clone(), emissive: o.material.emissive?.clone() });
});
const BUTTON_OFF = new THREE.Color('#8b949c');
let buttonOff = false;
function updateEmergencyButton() {
  const off = state.status === 'playing' && state.mode !== 'defensa' && !!state.sabotage;
  if (off === buttonOff) return;
  buttonOff = off;
  for (const b of buttonMats) {
    b.mat.color.copy(off ? BUTTON_OFF : b.color);
    if (b.emissive) b.mat.emissive.copy(off ? new THREE.Color(0) : b.emissive);
  }
}
let alarmOn = false;
function updateAlarm(sNow) {
  updateEmergencyButton();
  const sab = state.status === 'playing' ? state.sabotage : null;
  const blink = (Math.sin(sNow / 180) + 1) / 2;
  if (!sab && !alarmOn) return;
  alarmOn = !!sab;
  // sky.update ya dejó el color de la hora en este cuadro: la alarma lo tiñe encima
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

// Panel «Hora del cielo» de la caseta: la lucecita del botón de la hora actual se prende
const skyButtons = world.interactables.filter((it) => it.kind === 'sky');
const LED_OFF = new THREE.Color('#3a4656');
function drawSkyPanel() {
  const now = sky.period;
  for (const b of skyButtons) {
    const on = b.phase === now;
    b.led.color.set(on ? b.ledColor : LED_OFF);
    b.led.emissiveIntensity = on ? 1.6 : 0;
  }
}
// Qué tan lejos (en radianes) está un punto de donde apunta la cámara de primera persona
function aimOff(p, target) {
  const a = Math.atan2(target.x - p.x, target.z - p.z);
  return Math.abs(Math.atan2(Math.sin(a - fp.yaw), Math.cos(a - fp.yaw)));
}

// Nombres y brillos: qué hay que hacer (tareas pendientes o el ataque en curso) y qué es cada cosa
const worldLabels = createWorldLabels();
const taskMarkers = createTaskMarkers(scene);
const byId = new Map(world.interactables.map((it) => [it.id, it]));
byId.get('BOTON').labelY = 0.75; // pegado a la mesa, para no tapar al robot
// Los servidores ya traen su letrero; lo demás dice su nombre al acercarte (solo lo de tu cuarto)
const roomOf = (p) => roomAt(p.x, p.z)?.id ?? null;
const nameable = world.interactables
  .filter((it) => it.kind !== 'sky' && it.kind !== 'server')
  .map((it) => ({ it, room: roomOf(it.object.position) }));
function todoTargets() {
  if (state.status !== 'playing' || !state.alive) return [];
  const todo = [];
  const sab = state.sabotage;
  if (sab) {
    // El dispositivo intruso está en un rack, no se sabe cuál: se marcan todos, sin letrero
    const text = sab.consoles.length <= 2 ? `⚠ ${sab.label}` : '';
    for (const id of sab.consoles) if (byId.has(id)) todo.push({ it: byId.get(id), kind: 'alert', text });
  }
  for (const t of state.tasks) {
    const it = byId.get(t.console ?? t.id);
    if (t.done || !it || todo.some((x) => x.it === it)) continue;
    todo.push({ it, kind: 'task', text: `✦ ${t.label}` });
  }
  return todo;
}
function updateLabels(now) {
  const iso3d = view === 'iso';
  const todo = cinematics.active ? [] : todoTargets();
  taskMarkers.update(todo, now / 1000, iso3d);
  const show =
    state.player && (state.status === 'playing' || state.status === 'visit') && (state.alive || state.status === 'visit') &&
    !cinematics.active && !meeting.isOpen && !taskModal.isOpen && !visitorBadge?.isOpen;
  if (!show) return worldLabels.hide();
  const here = todo.find((x) => x.it === nearest);
  worldLabels.update({
    items: iso3d ? todo : todo.filter((x) => x.it.object.position.distanceTo(state.player.root.position) < 8),
    nearest: nearest?.kind === 'sky' ? null : nearest,
    nearestText: here?.text || nearest?.label,
    others: iso3d ? nameable.filter((x) => x.room === roomOf(state.player.root.position)).map((x) => x.it) : [],
    player: state.player.root.position,
    camera: iso3d ? iso.camera : fp.camera,
    iso: iso3d,
    width: canvas.clientWidth,
    height: canvas.clientHeight,
  });
}

let lastRoomId;
function updateHud(sNow) {
  drawSkyPanel();
  if (!state.player) {
    nearest = null;
    hud.interactKey.classList.remove('ready');
    gameUi.action(null);
    return;
  }
  const p = state.player.root.position;
  const room = roomAt(p.x, p.z);
  const outside = Math.abs(p.x) > 15 || Math.abs(p.z) > 10;
  const roomName = room ? room.name : !outside ? 'Pasillo' : p.z > 20 ? 'Afuera · calle' : 'Patio del site';
  if (roomName !== lastRoomId) {
    lastRoomId = roomName;
    hud.room.textContent = roomName;
  }

  // Consola o botón más cercano
  nearest = null;
  if (state.alive) {
    let best = INTERACT_RANGE;
    for (const it of world.interactables) {
      if (view === 'fp' && !fp.inFront(p, it.object.position.x, it.object.position.z)) continue;
      let d = Math.hypot(it.object.position.x - p.x, it.object.position.z - p.z) - it.reach;
      // Los botones del panel del cielo están muy juntos: en primera persona gana al que apuntas
      if (it.kind === 'sky' && view === 'fp') d += 2 * aimOff(p, it.object.position);
      if (d < best) {
        best = d;
        nearest = it;
      }
    }
  }
  const canInteract =
    !!nearest && !meeting.isOpen && !taskModal.isOpen && !cinematics.active && !visitorBadge?.isOpen &&
    (state.status === 'visit' || canAct());
  hud.interactKey.classList.toggle('ready', canInteract);

  // Robots desconectados (secuestrados) en el piso cerca: se pueden reportar
  reportTarget = null;
  let bestReport = REPORT_RANGE;
  if (state.status === 'playing' && state.alive) {
    for (const r of remotes.entries(sNow)) {
      if (!r.down) continue;
      if (view === 'fp' && !fp.inFront(p, r.position.x, r.position.z)) continue;
      const d = Math.hypot(r.position.x - p.x, r.position.z - p.z);
      if (d < bestReport) {
        bestReport = d;
        reportTarget = r;
      }
    }
  }
  const label = (id) => state.players.get(id)?.label ?? 'robot';
  const cooldown = state.hijackReadyAt - sNow;
  const buttonBlocked = nearest?.kind === 'emergency' && state.status === 'playing' && state.mode !== 'defensa' && !!state.sabotage;
  if (meeting.isOpen || isFrozen()) gameUi.action(null);
  else if (buttonBlocked) gameUi.action('E', 'Botón bloqueado: hay un ataque en curso', true);
  else if (reportTarget) gameUi.action('R', `Reportar a ${label(reportTarget.id)} (desconectado)`);
  else if (state.role === 'hacker' && state.status === 'playing' && state.alive)
    gameUi.action('Q', cooldown > 0 ? `Secuestrar sesión (${Math.ceil(cooldown / 1000)} s)` : 'Secuestrar sesión: elige a un robot', cooldown > 0);
  else if (nearest?.kind === 'sky' && (canInteract || (state.status === 'lobby' && !cinematics.active)))
    gameUi.action('E', `${nearest.label} (solo en tu pantalla)`);
  else gameUi.action(null);

  if (state.role === 'hacker') {
    gameUi.hacker({
      compromised: state.compromised,
      cooldownLeft: cooldown,
      sabotageLeft: state.sabotageReadyAt - sNow,
      wipeLeft: state.wipeReadyAt - sNow,
      fakeTasksLeft: state.fakeTasksLeft,
      sabotageActive: !!state.sabotage,
    });
  }

  // Avisos
  if (state.status === 'playing' || state.status === 'meeting') {
    const sab = state.status === 'playing' ? state.sabotage : null;
    if (isFrozen() && state.alive) gameUi.banner(`Sesión secuestrada: congelado ${Math.ceil((state.frozenUntil - sNow) / 1000)} s`);
    else if (sab) {
      const left = Math.max(0, Math.ceil((sab.deadline - sNow) / 1000));
      const temp = sab.type === 'S_COOLING' ? ` · ${roomTemp(sNow).toFixed(1)} °C` : '';
      gameUi.banner(`${SAB_ICON[sab.type]} ${sab.label}${temp} · ${left} s · ${sab.hint}`, sab.critical ? 'crit' : 'warn');
    } else if (!state.alive) {
      const hijacked = !!state.players.get(state.youId)?.hijacked;
      gameUi.banner(hijacked ? 'Te secuestraron la sesión: ahora eres espectador' : 'Te despidieron: ahora solo observas', 'info');
    }
    else gameUi.banner(null);
  } else {
    gameUi.banner(null);
  }

  if (state.mode === 'defensa' && (state.status === 'playing' || state.status === 'meeting')) {
    const left = Math.max(0, state.endsAt - sNow);
    const mm = Math.floor(left / 60000);
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    gameUi.defense(`🛡️ Resistan ${mm}:${ss} · ataques: ${state.wave} · servidores comprometidos: ${state.compromised}/3`, state.compromised >= 2);
  } else {
    gameUi.defense(null);
  }
}

// ---------- Centro de datos vivo: temperatura, pantalla del NOC, dispositivo intruso ----------
// Temperatura de la sala fría: estable en ~22 °C; si falla el aire sube hasta 35 °C.
function roomTemp(sNow) {
  const sab = state.status === 'playing' ? state.sabotage : null;
  if (sab?.type === 'S_COOLING') {
    const k = Math.min(1, Math.max(0, 1 - (sab.deadline - sNow) / COOLING_MS));
    return 22 + 13 * k;
  }
  return 22 + Math.sin(sNow / 9000) * 0.3;
}

let nocDrawnAt = 0;
function drawNoc(sNow) {
  if (sNow - nocDrawnAt < 500) return;
  nocDrawnAt = sNow;
  const { ctx, canvas: c, texture } = world.noc;
  const sab = state.status === 'playing' ? state.sabotage : null;
  const temp = roomTemp(sNow);
  ctx.fillStyle = '#0f1923';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#39d6c3';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('NOC · CENTRO DE DATOS', 22, 40);
  ctx.fillStyle = '#7d8fa3';
  ctx.font = '20px ui-monospace, monospace';
  ctx.fillText(new Date(sNow).toLocaleTimeString('es-MX', { hour12: false }), c.width - 120, 40);
  const tile = (x, y, label, value, color) => {
    ctx.fillStyle = '#17242f';
    ctx.fillRect(x, y, 190, 100);
    ctx.fillStyle = '#7d8fa3';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText(label, x + 12, y + 28);
    ctx.fillStyle = color;
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(value, x + 12, y + 72);
  };
  const hot = temp > 27;
  tile(22, 62, 'Sala fría', `${temp.toFixed(1)} °C`, hot ? (Math.floor(sNow / 400) % 2 ? '#f36b6b' : '#ffb84d') : '#39d6c3');
  tile(225, 62, 'Energía · UPS', 'Red ✔ 100%', '#39d6c3');
  const comp = state.compromised ?? 0;
  tile(428, 62, 'Comprometidos', `${comp} / 3`, comp ? '#f36b6b' : '#39d6c3');
  ctx.fillStyle = sab ? (sab.critical ? '#5a1f24' : '#4d3a12') : '#132a26';
  ctx.fillRect(22, 180, c.width - 44, 116);
  ctx.fillStyle = sab ? '#ffffff' : '#39d6c3';
  ctx.font = 'bold 24px system-ui, sans-serif';
  if (sab) {
    const left = Math.max(0, Math.ceil((sab.deadline - sNow) / 1000));
    ctx.fillText(`${SAB_ICON[sab.type]} ALERTA: ${sab.label}`, 40, 222);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`${sab.hint} · ${left} s`, 40, 262);
  } else {
    ctx.fillText('✔ Sin alertas activas', 40, 230);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#7d8fa3';
    ctx.fillText(state.mode === 'defensa' && state.status === 'playing' ? `Ataques recibidos: ${state.wave}` : 'Todos los servicios en línea', 40, 266);
  }
  texture.needsUpdate = true;
}

// S_ROGUE: un dispositivo pegado al frente de un rack; solo se distingue de cerca.
const rogue = { mesh: world.makeDevice(), led: null, rack: null };
const rackTop = new THREE.Box3().setFromObject(assets.rack).max.y;
rogue.mesh.scale.setScalar(2.4);
rogue.mesh.visible = false;
rogue.mesh.traverse((o) => {
  if (o.material?.name === 'StatusLight') rogue.led = o.material;
});
function placeRogueDevice(sab) {
  rogue.rack = null;
  rogue.mesh.removeFromParent();
  rogue.mesh.visible = false;
  if (sab?.type !== 'S_ROGUE') return;
  const rack = world.racks.get(sab.data.spot);
  if (!rack) return;
  rogue.rack = rack;
  // Escondido arriba del rack, en la orilla del frente (rack.glb mira a +Z): se ve desde
  // la vista isométrica y, mirando hacia arriba, en primera persona.
  rogue.mesh.position.set(0.12, rackTop, 0.36);
  rack.add(rogue.mesh);
}
function updateRogueDevice(sNow) {
  if (!rogue.rack || !state.player) return;
  const p = state.player.root.position;
  rogue.mesh.visible = Math.hypot(rogue.rack.position.x - p.x, rogue.rack.position.z - p.z) < 3.2;
  if (rogue.led?.emissive) rogue.led.emissive.setRGB(Math.floor(sNow / 300) % 2 ? 1 : 0.15, 0.1, 0.1);
}

// ---------- Modo Visita guiada (sin servidor) ----------
// Llegas por la calle: en la caseta entregas tu identificación y te dan un gafete
// (con tu nombre, la foto de tu robot y el motivo); en recepción lo revisan y sigue el recorrido.
let tour = null;
let guide = null;
const speech = createSpeech(); // globos de diálogo del guía, el guardia y la recepcionista
let visitorBadge = null;
let matchBadgePhoto = null;
const VISITOR_COLOR = '#3b82f6';
function setMatchBadge(me, status) {
  const badge = document.getElementById('badge');
  if (!matchBadgePhoto) matchBadgePhoto = robotPhoto(template, me.color);
  document.getElementById('badge-photo').src = matchBadgePhoto;
  document.getElementById('badge-name').textContent = me.nickname;
  document.getElementById('badge-reason').textContent = 'Personal del centro de datos';
  badge.classList.toggle('hidden', !['playing', 'meeting'].includes(status));
}
function startVisit(nickname) {
  state.status = 'visit';
  state.mode = 'visita';
  state.alive = true;
  state.player = createRobot(template, { color: VISITOR_COLOR, name: `${nickname} · visitante` });
  state.player.root.position.set(VISIT_SPAWN.x, 0, VISIT_SPAWN.z);
  state.player.setYaw(Math.PI);
  fp.setYaw(Math.PI);
  scene.add(state.player.root);
  guide = createRobot(template, { color: '#22c55e', name: 'Guía' });
  const guard = createRobot(template, { color: '#475569', name: 'Guardia' });
  guard.root.position.set(BOOTH_GUARD.x, 0, BOOTH_GUARD.z);
  guard.setYaw(BOOTH_GUARD.rot);
  const receptionist = createRobot(template, { color: '#8b5cf6', name: 'Recepción' });
  receptionist.root.position.set(GUARD_SPOT.x, 0, GUARD_SPOT.z);
  receptionist.setYaw(GUARD_SPOT.rot);
  scene.add(guide.root, guard.root, receptionist.root);
  // Cada quien habla desde su globo, sobre su cabeza
  const bubble = (who) => document.querySelector(`.speech[data-speaker="${who}"]`);
  speech.clear();
  speech.attach(bubble('guide'), guide.root);
  speech.attach(bubble('guard'), guard.root, { dock: false }); // el guardia solo habla en la caseta
  speech.attach(bubble('reception'), receptionist.root);
  visitorBadge = createVisitorBadge({ template, color: VISITOR_COLOR });
  visitorBadge.setNickname(nickname);
  tour = createTour({
    scene, world, guide,
    staff: [guard, receptionist],
    badge: visitorBadge,
    toast: (text) => gameUi.toast(text),
    onPlay: (mode) => (location.href = `${location.pathname}?modo=${mode}`),
    onExit: () => (location.href = `${location.pathname}?salida=visita`),
    // Lo que dice el guía sale en su globo; la parada cuenta como «¿Sabías que?» descubierto
    onStep(i, step) {
      if (step.info) infoCard.learn(step.info);
    },
  });
  tour.start(state.player.root.position);
  applySpriteDepth();
  iso.follow(state.player.root.position, 0, true);
  if (view === 'fp') setView('fp');
  lobby.hide();
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  iso.resize();
  fp.resize();
  menuCam.aspect = window.innerWidth / window.innerHeight;
  menuCam.updateProjectionMatrix();
  cinematics.resize();
});

if (import.meta.env.DEV) window.__game = { music, taskModal, tablet, state, remotes, world, renderer, net, fp, iso, sky, setView: (v) => setView(v), placeRogueDevice: (sab) => placeRogueDevice(sab), cinematics, meeting, areaMap };

hud.room.textContent = 'Oficina';
if (localStorage.getItem('intruso.view') === 'fp') setView('fp');
requestAnimationFrame(tick);
