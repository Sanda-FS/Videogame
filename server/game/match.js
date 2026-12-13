// Reglas de la partida (puras, sin red ni DB). PROYECTO.md 2.2 y 7.
import { TASKS, IMPLEMENTED_TASKS, TASKS_PER_ADMIN, shuffle } from './tasks.js';
import { ROOMS } from './logs.js';

const envSeconds = (name, fallback) => {
  const v = Number(globalThis.process?.env?.[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

const envNumber = (name, fallback) => {
  const raw = globalThis.process?.env?.[name];
  const v = Number(raw);
  return raw !== undefined && Number.isFinite(v) && v >= 0 ? v : fallback;
};

export const RULES = {
  minPlayers: envSeconds('MIN_PLAYERS', 1), // humanos mínimos; el resto se completa con bots
  fillTo: envNumber('FILL_BOTS', 4), // al empezar, la sala se completa con bots hasta este número
  hijackCooldownMs: 30_000,
  sabotageCooldownMs: 40_000,
  wipeCooldownMs: 60_000,
  wipeCount: 3,
  firstHijackMs: 15_000,
  freezeMs: 20_000,
  serversToWin: 3,
  discussionMs: envSeconds('DISCUSSION_S', 60) * 1000,
  votingMs: envSeconds('VOTING_S', 30) * 1000,
  buttonCooldownMs: 15_000,
  chatMax: 120,
  // Modo Defensa (cooperativo contra ataques externos)
  defenseMs: envSeconds('DEFENSE_S', 300) * 1000, // hay que resistir este tiempo
  firstAttackMs: envSeconds('FIRST_ATTACK_S', 15) * 1000,
  attackGapMs: [18_000, 30_000], // pausa entre ataques (se acorta con cada oleada)
  // Animaciones que ven todos: la partida se pausa mientras duran (el cliente las puede saltar)
  introMs: envNumber('INTRO_S', 6) * 1000, // el camión llega al centro de datos
  ejectMs: envNumber('EJECT_S', 4.5) * 1000, // el tornado se lleva al expulsado
};

export const MODES = ['intruso', 'defensa'];
export const normalizeMode = (m) => (MODES.includes(m) ? m : 'intruso');

// mode 'defensa': no hay hacker, todos son admins.
export function assignRoles(players, rand = Math.random, mode = 'intruso') {
  const hacker = mode === 'defensa' ? null : players[Math.floor(rand() * players.length)];
  const count = Math.min(TASKS_PER_ADMIN, IMPLEMENTED_TASKS.length);
  return players.map((p) => {
    const ids = shuffle(IMPLEMENTED_TASKS, rand).slice(0, count);
    if (p.id === hacker?.id) {
      // Tareas falsas: solo para disimular, nunca cuentan.
      return { id: p.id, role: 'hacker', tasks: ids.map((id) => ({ id, fake: true, done: false })) };
    }
    return {
      id: p.id,
      role: 'admin',
      tasks: ids.map((id) => {
        const { data, answer, accept, review, why } = TASKS[id].make(rand);
        return { id, data, answer, ...(accept ? { accept } : {}), ...(review ? { review } : {}), ...(why ? { why } : {}), done: false };
      }),
    };
  });
}

// Las tareas de un admin expulsado que no terminó dejan de contar.
export function taskProgress(players) {
  let done = 0;
  let total = 0;
  for (const p of players) {
    if (p.role !== 'admin') continue;
    const finished = p.tasks.filter((t) => t.done).length;
    done += finished;
    total += p.alive ? p.tasks.length : finished;
  }
  return { done, total };
}

export function checkWin(meta, players, now = Date.now()) {
  if (meta.mode === 'defensa') return checkWinDefense(meta, players, now);
  const hacker = players.find((p) => p.id === meta.hackerId);
  if (!hacker) return { winner: 'admins', reason: 'El hacker se desconectó.' };
  if (!hacker.alive) return { winner: 'admins', reason: 'Expulsaron al hacker.' };
  if ((meta.compromised ?? []).length >= RULES.serversToWin) {
    return { winner: 'hacker', reason: `El hacker comprometió ${RULES.serversToWin} servidores.` };
  }
  const sab = meta.sabotage;
  if (sab?.critical && now >= sab.deadline) {
    return { winner: 'hacker', reason: 'Nadie arregló el sabotaje crítico a tiempo.' };
  }
  const { done, total } = taskProgress(players);
  if (total > 0 && done >= total) return { winner: 'admins', reason: 'Los admins terminaron todas las tareas.' };

  const aliveAdmins = players.filter((p) => p.role === 'admin' && p.alive).length;
  const limit = Math.min(2, (meta.initialAdmins ?? 3) - 1);
  if (aliveAdmins <= limit) return { winner: 'hacker', reason: 'Quedan muy pocos admins activos.' };
  return null;
}

// Defensa: ganan los admins si resisten el tiempo o terminan las tareas; pierden si comprometen
// 3 servidores o vence un ataque crítico. winner 'hacker' = ganaron los atacantes externos.
function checkWinDefense(meta, players, now) {
  if ((meta.compromised ?? []).length >= RULES.serversToWin) {
    return { winner: 'hacker', reason: `Los atacantes comprometieron ${RULES.serversToWin} servidores.` };
  }
  const sab = meta.sabotage;
  if (sab?.critical && now >= sab.deadline) return { winner: 'hacker', reason: 'Nadie contuvo el ataque crítico a tiempo.' };
  const { done, total } = taskProgress(players);
  if (total > 0 && done >= total) return { winner: 'admins', reason: 'Terminaron de asegurar el site: todas las tareas listas.' };
  if (meta.endsAt && now >= meta.endsAt) return { winner: 'admins', reason: 'Resistieron todos los ataques hasta el final del turno.' };
  return null;
}

// votes: [{ voterId, targetId }] (targetId = 'skip' para saltar)
export function tallyVotes(votes, players) {
  const alive = new Set(players.filter((p) => p.alive).map((p) => p.id));
  const counts = {};
  for (const v of votes) {
    if (!alive.has(v.voterId)) continue;
    if (v.targetId !== 'skip' && !alive.has(v.targetId)) continue;
    counts[v.targetId] = (counts[v.targetId] ?? 0) + 1;
  }
  let best = null;
  let bestCount = 0;
  let tie = false;
  for (const [id, n] of Object.entries(counts)) {
    if (n > bestCount) {
      best = id;
      bestCount = n;
      tie = false;
    } else if (n === bestCount) {
      tie = true;
    }
  }
  const expelledId = !best || tie || best === 'skip' ? null : best;
  return { counts, expelledId };
}

// Pistas para la pantalla final: qué líneas del log delataban al hacker.
export function buildClues(logs, hacker) {
  if (!hacker) return [];
  const clues = [];
  const sorted = [...logs].sort((a, b) => a.t - b.t);
  for (const line of sorted) {
    if (line.kind !== 'hijack') continue;
    const room = ROOMS[line.room];
    const what = room?.server ? `El secuestro de ${line.target}` : `El secuestro en ${room?.name ?? line.room}`;
    clues.push(`${what} salió de la IP ${line.ip}, la misma que usa ${hacker.label} en sus otras líneas.`);
    const entered = sorted
      .filter((l) => l.kind === 'enter' && l.t <= line.t && l.actor === hacker.label && l.room === line.room)
      .pop();
    if (entered) clues.push(`${hacker.label} entró a ${room?.name ?? line.room} justo antes del secuestro.`);
  }
  for (const line of sorted) {
    if (line.kind === 'sabotage' && line.ip === hacker.ip) {
      clues.push(`El sabotaje en ${line.target} («${line.action}») salió de la IP ${line.ip}, la de ${hacker.label}.`);
    }
  }
  const purges = sorted.filter((l) => l.kind === 'purge').length;
  if (purges) {
    clues.push(`Hubo ${purges === 1 ? 'un borrado' : `${purges} borrados`} de log ([LOG PURGED]): solo el hacker puede borrar logs, y el hueco en la línea de tiempo coincide con lo que quiso ocultar.`);
  }
  const doneTasks = sorted.filter((l) => l.kind === 'task' && l.actor === hacker.label).length;
  if (doneTasks === 0) clues.push(`${hacker.label} no tiene ninguna tarea registrada en el log: solo fingía.`);
  return [...new Set(clues)];
}
