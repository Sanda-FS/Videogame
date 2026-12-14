// Paneles del HUD de la partida: rol, tareas, progreso, avisos y pantalla final.
import { el } from './taskModal.js';

const $ = (id) => document.getElementById(id);

const ROOM_NAMES = {
  recepcion: 'Recepción',
  oficina: 'Oficina',
  servidores: 'Sala fría',
  red: 'MDF / Red',
  soc: 'NOC / SOC',
  respaldos: 'Respaldos',
  energia: 'Energía',
  boveda: 'Bóveda de credenciales',
};

const secs = (ms) => (ms > 0 ? `${Math.ceil(ms / 1000)} s` : 'lista');

export function createGameUi({ onStart, onReturnToLobby, onAddBot, onRemoveBot, onSabotage, onWipe, onHijack, onFakeTask, onSetMode, onLeave }) {
  const ui = {
    progress: $('progress'),
    progressFill: $('progress-fill'),
    progressText: $('progress-text'),
    rolePanel: $('role-panel'),
    roleTitle: $('role-title'),
    taskList: $('task-list'),
    hackerInfo: $('hacker-info'),
    hackerCompromised: $('hacker-compromised'),
    hackerCooldown: $('hacker-cooldown'),
    sabCooldown: $('sab-cooldown'),
    sabButtons: [...document.querySelectorAll('#hacker-info [data-sab]')],
    wipeButton: $('wipe-button'),
    hijackButton: $('hijack-button'),
    wipeCooldown: $('wipe-cooldown'),
    fakeButton: $('fake-task-button'),
    fakeLeft: $('fake-task-left'),
    botAdd: $('bot-add'),
    botRemove: $('bot-remove'),
    botControls: $('bot-controls'),
    banner: $('banner'),
    startBar: $('start-bar'),
    startButton: $('start-button'),
    startWait: $('start-wait'),
    toast: $('toast'),
    reveal: $('role-reveal'),
    revealRole: $('reveal-role'),
    revealText: $('reveal-text'),
    gameover: $('gameover'),
    goTitle: $('go-title'),
    goReason: $('go-reason'),
    goHacker: $('go-hacker'),
    goClues: $('go-clues'),
    goLobby: $('go-lobby'),
    goWait: $('go-wait'),
    action: $('hud-action'),
    actionKey: $('hud-action-key'),
    actionText: $('hud-action-text'),
    spectateBar: $('spectate-bar'),
    spectateName: $('spectate-name'),
  };

  ui.startButton.addEventListener('click', onStart);
  const modeButtons = [...document.querySelectorAll('[data-room-mode]')];
  for (const b of modeButtons) b.addEventListener('click', () => onSetMode(b.dataset.roomMode));
  $('leave-button').addEventListener('click', onLeave);
  $('go-leave').addEventListener('click', onLeave);
  ui.goLobby.addEventListener('click', onReturnToLobby);
  ui.botAdd.addEventListener('click', onAddBot);
  ui.botRemove.addEventListener('click', onRemoveBot);
  for (const b of ui.sabButtons) b.addEventListener('click', () => onSabotage(b.dataset.sab));
  ui.wipeButton.addEventListener('click', onWipe);
  ui.hijackButton.addEventListener('click', () => onHijack?.());
  ui.fakeButton.addEventListener('click', onFakeTask);

  let toastTimer = 0;

  return {
    lobby({ status, isHost, count = 0, bots = 0, minPlayers = 1, fillTo = 4, mode = 'intruso' }) {
      const show = status === 'lobby';
      ui.startBar.classList.toggle('hidden', !show);
      // Solo el anfitrión cambia el modo; los demás ven cuál está elegido
      for (const b of modeButtons) {
        const on = b.dataset.roomMode === mode;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-checked', on);
        b.disabled = !isHost;
        b.title = isHost ? '' : 'Solo el anfitrión cambia el modo';
      }
      ui.startButton.classList.toggle('hidden', !isHost);
      ui.botAdd.classList.toggle('hidden', !isHost);
      ui.botRemove.classList.toggle('hidden', !isHost);
      ui.botControls.classList.toggle('hidden', !show || !isHost);
      ui.startWait.classList.toggle('hidden', isHost);
      ui.botAdd.disabled = count >= 8;
      ui.botRemove.disabled = bots === 0;
      const humans = count - bots;
      ui.startButton.disabled = humans < minPlayers;
      const filled = Math.max(count, fillTo);
      ui.startButton.textContent =
        humans < minPlayers
          ? `Faltan robots (${humans}/${minPlayers})`
          : count < fillTo
            ? `Iniciar partida (${count} + ${filled - count} bots)`
            : `Iniciar partida (${count} robots)`;
    },

    revealRole(role, mode = 'intruso') {
      ui.revealRole.textContent = mode === 'defensa' ? 'DEFENSA' : role === 'hacker' ? 'HACKER' : 'ADMIN';
      ui.revealRole.className = role;
      ui.revealText.textContent =
        mode === 'defensa'
          ? 'Todos son admins. Desde internet atacarán el centro de datos en oleadas cada vez más seguidas: arreglen cada ataque antes de que venza y resistan hasta que termine el turno. Si comprometen 3 servidores, pierden.'
          : role === 'hacker'
            ? 'Secuestra sesiones a distancia (Q): desconectas a un robot y comprometes el servidor de su cuarto. Compromete 3, sabotea (1–3, 5–7) y borra tus huellas (4) sin que te descubran. Tus tareas son falsas: con 8 dejas hasta 2 en el log como coartada.'
            : 'Haz tus tareas, arregla los sabotajes y lee los logs en las reuniones para descubrir al hacker. Si encuentras un robot desconectado en el piso, repórtalo (R).';
      ui.reveal.classList.remove('hidden');
      setTimeout(() => ui.reveal.classList.add('hidden'), 3500);
    },

    tasks(role, tasks) {
      ui.rolePanel.classList.toggle('hidden', !role);
      if (!role) return;
      ui.roleTitle.textContent = role === 'hacker' ? 'Eres el HACKER · tareas falsas' : 'Eres ADMIN · tus tareas';
      ui.roleTitle.className = role;
      ui.taskList.replaceChildren(
        ...tasks.map((t) =>
          el('li', { className: t.done ? 'done' : '' },
            document.createTextNode(`${t.label} `),
            el('span', { className: 'where', textContent: `· ${ROOM_NAMES[t.room] ?? ''}` }),
          ),
        ),
      );
      ui.hackerInfo.classList.toggle('hidden', role !== 'hacker');
    },

    hacker({ compromised, cooldownLeft, sabotageLeft, wipeLeft, fakeTasksLeft = 0, sabotageActive }) {
      ui.hackerCompromised.textContent = `${compromised}/3`;
      ui.hackerCooldown.textContent = secs(cooldownLeft);
      ui.hijackButton.disabled = cooldownLeft > 0;
      ui.sabCooldown.textContent = sabotageActive ? 'en curso' : secs(sabotageLeft);
      for (const b of ui.sabButtons) b.disabled = sabotageActive || sabotageLeft > 0;
      ui.wipeCooldown.textContent = secs(wipeLeft);
      ui.wipeButton.disabled = wipeLeft > 0;
      ui.fakeLeft.textContent = `${fakeTasksLeft}/2`;
      ui.fakeButton.disabled = fakeTasksLeft <= 0;
    },

    progress(done, total) {
      ui.progress.classList.toggle('hidden', total === 0);
      ui.progressFill.style.width = `${total ? (done / total) * 100 : 0}%`;
      ui.progressText.textContent = `${done}/${total}`;
    },

    hideProgress() {
      ui.progress.classList.add('hidden');
    },

    banner(text, kind = 'crit') {
      ui.banner.classList.toggle('hidden', !text);
      ui.banner.classList.toggle('info', kind === 'info');
      ui.banner.classList.toggle('warn', kind === 'warn');
      if (text) ui.banner.textContent = text;
    },

    // blocked: la acción existe pero ahora no sirve (se ve apagada)
    action(key, text, blocked = false) {
      ui.action.classList.toggle('hidden', !text);
      ui.action.classList.toggle('blocked', !!text && blocked);
      if (text) {
        ui.actionKey.textContent = key;
        ui.actionText.textContent = text;
      }
    },

    spectate(name = '') {
      ui.spectateBar.classList.toggle('hidden', !name);
      ui.spectateName.textContent = name || '—';
    },

    toast(text, ms = 2600) {
      ui.toast.textContent = text;
      ui.toast.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => ui.toast.classList.add('hidden'), ms);
    },

    gameOver(msg, isHost, youId, mode = 'intruso') {
      const defense = mode === 'defensa';
      const wasHacker = !defense && msg.hackerId === youId;
      const youWon = defense ? msg.winner !== 'hacker' : (msg.winner === 'hacker') === wasHacker;
      ui.goTitle.textContent = defense
        ? msg.winner === 'hacker' ? 'Los atacantes ganaron' : '¡El centro de datos resistió!'
        : msg.winner === 'hacker' ? 'Gana el hacker' : 'Ganan los admins';
      ui.goTitle.className = msg.winner;
      // El motivo es igual para todos; abajo, qué significa para ti según tu rol.
      const verdict = defense
        ? youWon ? '¡Ganaron todos los admins!' : 'Perdieron: el centro de datos cayó.'
        : wasHacker
          ? youWon ? 'Eras el hacker: ¡ganaste!' : 'Eras el hacker: te descubrieron y perdiste.'
          : youWon ? 'Eras admin: ¡ganaste con tu equipo!' : 'Eras admin: perdiste, el hacker se salió con la suya.';
      ui.goReason.replaceChildren(
        el('span', { className: 'go-why', textContent: msg.reason }),
        el('strong', { className: `go-verdict ${youWon ? 'won' : 'lost'}`, textContent: verdict }),
      );
      ui.goHacker.textContent = defense
        ? 'Los ataques venían de internet: en los logs aparecen como actor INTERNET con su IP de origen.'
        : `El hacker era ${msg.hackerLabel ?? '???'} (${msg.hackerNickname ?? '???'}).`;
      $('go-clues-title').textContent = defense ? '¿Qué pasó en el turno?' : '¿Qué delataba al hacker en los logs?';
      const clues = msg.clues?.length ? msg.clues : [defense ? 'Revisa qué ataques vencieron y qué servidor comprometieron.' : 'El hacker no dejó rastros en esta partida.'];
      ui.goClues.replaceChildren(...clues.map((c) => el('li', { textContent: c })));
      // Repaso de los correos de phishing que mandó el hacker (o internet) en la partida
      const lessons = msg.phishLessons ?? [];
      $('go-phish-title').classList.toggle('hidden', !lessons.length);
      $('go-phish').replaceChildren(
        ...lessons.map((l) =>
          el('div', { className: 'go-phish-mail' },
            el('div', { className: 'mail-from', textContent: `De: ${l.from}` }),
            el('div', { className: 'mail-subject', textContent: l.subject }),
            el('ul', {}, ...l.clues.map((c) => el('li', {}, el('mark', { textContent: c.text }), ` ${c.why}`))),
          ),
        ),
      );
      ui.goLobby.classList.toggle('hidden', !isHost);
      ui.goWait.classList.toggle('hidden', isHost);
      ui.gameover.classList.remove('hidden');
    },

    // Modo Defensa: oleada y tiempo que falta para terminar el turno
    defense(text, warn = false) {
      const chip = $('defense-hud');
      chip.classList.toggle('hidden', !text);
      chip.classList.toggle('warn', warn);
      if (text) chip.textContent = text;
    },

    hideGameOver() {
      ui.gameover.classList.add('hidden');
    },
  };
}
