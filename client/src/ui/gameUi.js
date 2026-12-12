// Paneles del HUD de la partida: rol, tareas, progreso, avisos y pantalla final.
import { el } from './taskModal.js';

const $ = (id) => document.getElementById(id);

const ROOM_NAMES = {
  oficina: 'Oficina',
  servidores: 'Sala de servidores',
  red: 'Cuarto de red',
  soc: 'SOC',
  respaldos: 'Respaldos',
};

const secs = (ms) => (ms > 0 ? `${Math.ceil(ms / 1000)} s` : 'lista');

export function createGameUi({ onStart, onReturnToLobby, onAddBot, onRemoveBot, onSabotage, onWipe }) {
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
    wipeCooldown: $('wipe-cooldown'),
    botAdd: $('bot-add'),
    botRemove: $('bot-remove'),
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
  };

  ui.startButton.addEventListener('click', onStart);
  ui.goLobby.addEventListener('click', onReturnToLobby);
  ui.botAdd.addEventListener('click', onAddBot);
  ui.botRemove.addEventListener('click', onRemoveBot);
  for (const b of ui.sabButtons) b.addEventListener('click', () => onSabotage(b.dataset.sab));
  ui.wipeButton.addEventListener('click', onWipe);

  let toastTimer = 0;

  return {
    lobby({ status, isHost, count = 0, bots = 0, minPlayers = 1, fillTo = 4 }) {
      const show = status === 'lobby';
      ui.startBar.classList.toggle('hidden', !show);
      ui.startButton.classList.toggle('hidden', !isHost);
      ui.botAdd.classList.toggle('hidden', !isHost);
      ui.botRemove.classList.toggle('hidden', !isHost);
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

    revealRole(role) {
      ui.revealRole.textContent = role === 'hacker' ? 'HACKER' : 'ADMIN';
      ui.revealRole.className = role;
      ui.revealText.textContent =
        role === 'hacker'
          ? 'Secuestra sesiones (Q) para comprometer 3 servidores, sabotea (1–3) y borra tus huellas (4) sin que te descubran. Tus tareas son falsas: solo sirven para disimular.'
          : 'Haz tus tareas, arregla los sabotajes y lee los logs en las reuniones para descubrir al hacker. Reporta (R) a los robots congelados.';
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

    hacker({ compromised, cooldownLeft, sabotageLeft, wipeLeft, sabotageActive }) {
      ui.hackerCompromised.textContent = `${compromised}/3`;
      ui.hackerCooldown.textContent = secs(cooldownLeft);
      ui.sabCooldown.textContent = sabotageActive ? 'en curso' : secs(sabotageLeft);
      for (const b of ui.sabButtons) b.disabled = sabotageActive || sabotageLeft > 0;
      ui.wipeCooldown.textContent = secs(wipeLeft);
      ui.wipeButton.disabled = wipeLeft > 0;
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

    action(key, text) {
      ui.action.classList.toggle('hidden', !text);
      if (text) {
        ui.actionKey.textContent = key;
        ui.actionText.textContent = text;
      }
    },

    toast(text, ms = 2600) {
      ui.toast.textContent = text;
      ui.toast.classList.remove('hidden');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => ui.toast.classList.add('hidden'), ms);
    },

    gameOver(msg, isHost, youId) {
      const youWon = (msg.winner === 'hacker') === (msg.hackerId === youId);
      ui.goTitle.textContent = msg.winner === 'hacker' ? 'Gana el hacker' : 'Ganan los admins';
      ui.goTitle.className = msg.winner;
      ui.goReason.textContent = `${msg.reason} ${youWon ? '¡Ganaste!' : 'Perdiste.'}`;
      ui.goHacker.textContent = `El hacker era ${msg.hackerLabel ?? '???'} (${msg.hackerNickname ?? '???'}).`;
      ui.goClues.replaceChildren(
        ...(msg.clues.length ? msg.clues : ['El hacker no dejó rastros en esta partida.']).map((c) =>
          el('li', { textContent: c }),
        ),
      );
      ui.goLobby.classList.toggle('hidden', !isHost);
      ui.goWait.classList.toggle('hidden', isHost);
      ui.gameover.classList.remove('hidden');
    },

    hideGameOver() {
      ui.gameover.classList.add('hidden');
    },
  };
}
