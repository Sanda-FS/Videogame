// Bots: completan la sala y juegan solos (PROYECTO.md 2.7).
// Lambda no tiene temporizadores: el host manda `tick` cada segundo y en cada tick el servidor
// avanza a los bots, vence sabotajes y cierra reuniones. Las rutas de los bots van a los
// clientes como `botPlan` (puntos con hora) y cada cliente las anima por su cuenta.
import { randomUUID } from 'node:crypto';
import { MAX_PLAYERS, pickColor, spawnPoint } from '../game/rooms.js';
import { botLabel, botIp } from '../game/logs.js';
import { TASKS } from '../game/tasks.js';
import { RULES } from '../game/match.js';
import { SABOTAGES, randomExternalIp } from '../game/sabotage.js';
import { planPath, sampleAt, randomSpot, navRoomAt, STANDS, NAV_ROOMS } from '../game/botNav.js';
import { sendToRoom, broadcastRoomState } from './broadcast.js';
import {
  load,
  loadRoom,
  isFrozen,
  doCompleteTask,
  doHijack,
  doCallMeeting,
  doSabotage,
  doWipeLogs,
  doFakeTask,
  isMuted,
  endSabotage,
  holdConsole,
  castVote,
  resolveMeeting,
  logRoomChange,
  finishIfWon,
} from './game.js';

const BOT_NAMES = ['Nova', 'Byte', 'Pixel', 'Volt', 'Chip', 'Echo', 'Kilo', 'Luma'];

// Ritmo de los bots admin: una partida con 3 bots dura unos 2–3 minutos si nadie los molesta.
const BOT_TASK_MS = [10_000, 16_000];
const BOT_WANDER_CHANCE = 0.6;

export async function addBot(ctx, code, players) {
  if (players.length >= MAX_PLAYERS) return null;
  const used = new Set(players.map((p) => p.nickname));
  const name = BOT_NAMES.find((n) => !used.has(`Bot ${n}`)) ?? `${players.length}`;
  const spawn = spawnPoint(players);
  const color = pickColor(players);
  const bot = {
    id: `bot-${randomUUID().slice(0, 6)}`,
    nickname: `Bot ${name}`,
    color,
    label: botLabel(color),
    ip: botIp(spawn.seat),
    isBot: true,
    alive: true,
    connectionId: null,
    room: 'oficina',
    ...spawn,
  };
  await ctx.db.putPlayer(code, bot);
  players.push(bot);
  return bot;
}

export async function fillWithBots(ctx, code, target) {
  const players = await ctx.db.listPlayers(code);
  while (players.length < Math.min(target, MAX_PLAYERS)) await addBot(ctx, code, players);
}

export const BOT_ACTIONS = {
  async addBot(_msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s || s.meta.hostId !== s.me.id || s.meta.status !== 'lobby') return;
    if (!(await addBot(ctx, s.code, s.players))) {
      return ctx.send(connectionId, { type: 'error', message: 'La sala está llena' });
    }
    await broadcastRoomState(ctx, s.code);
  },

  async removeBot(_msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s || s.meta.hostId !== s.me.id || s.meta.status !== 'lobby') return;
    const bot = s.players.filter((p) => p.isBot).pop();
    if (!bot) return;
    await ctx.db.deletePlayer(s.code, bot.id);
    await broadcastRoomState(ctx, s.code);
  },

  async tick(_msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s || s.meta.hostId !== s.me.id) return;
    await tickRoom(ctx, s.code);
  },
};

export async function tickRoom(ctx, code) {
  let s = await loadRoom(ctx, code);
  if (!s) return;
  const { meta, now } = s;

  if (meta.status === 'meeting' && meta.meeting) {
    await runMeetingBots(ctx, s);
    s = await loadRoom(ctx, code);
    if (s?.meta.status === 'meeting' && s.now >= s.meta.meeting.votingEndsAt) {
      await resolveMeeting(ctx, code, s.meta.meeting.round);
    }
    return;
  }
  if (meta.status !== 'playing') return;
  if (now < (meta.pausedUntil ?? 0)) return; // animación en curso (camión o tornado)

  if (meta.sabotage && now >= meta.sabotage.deadline) {
    // Crítico vencido: gana el hacker (checkWin lo ve mientras el sabotaje sigue guardado).
    if (meta.sabotage.critical && (await finishIfWon(ctx, code))) return;
    await endSabotage(ctx, s, { fixed: false });
    if (await finishIfWon(ctx, code)) return;
    s = await loadRoom(ctx, code);
  }
  if (s.meta.mode === 'defensa') {
    // Fin del turno: si resistieron, ganan.
    if (await finishIfWon(ctx, code)) return;
    // Director de ataques: un ataque externo a la vez.
    if (!s.meta.sabotage && s.now >= (s.meta.nextAttackAt ?? Infinity)) {
      await doSabotage(ctx, s, { external: true, ip: randomExternalIp() }, pick(Object.keys(SABOTAGES)));
      s = await loadRoom(ctx, code);
    }
  }
  await runBots(ctx, s);
}

// ---------- Reunión ----------

async function runMeetingBots(ctx, s) {
  const m = s.meta.meeting;
  const due = (m.botQueue ?? []).filter((q) => q.t <= s.now);
  if (!due.length) return;
  m.botQueue = m.botQueue.filter((q) => q.t > s.now);
  await ctx.db.updateRoom(s.code, { meeting: m });
  for (const q of due) {
    const bot = s.players.find((p) => p.id === q.botId);
    // Un bot con la sesión secuestrada al empezar la reunión no opina ni vota.
    if (!bot?.alive || isMuted(m, bot.id)) continue;
    if (q.kind === 'chat') {
      await sendToRoom(ctx, s.players, { type: 'chatMessage', id: bot.id, text: q.text, now: s.now });
    } else if (s.now >= m.discussionEndsAt) {
      const valid = q.targetId === 'skip' || s.players.some((p) => p.id === q.targetId && p.alive);
      await castVote(ctx, s, bot, valid ? q.targetId : 'skip');
      const fresh = await ctx.db.getRoom(s.code);
      if (fresh?.status !== 'meeting') return;
    }
  }
}

// ---------- Fase de trabajo ----------

const between = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function botPos(bot, now) {
  return sampleAt(bot.brain?.plan, now) ?? { x: bot.x, z: bot.z };
}
function playerPos(p, now) {
  return p.isBot ? botPos(p, now) : { x: p.x, z: p.z };
}
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) <= r;

async function runBots(ctx, s) {
  for (const bot of s.players.filter((p) => p.isBot && p.alive && p.brain)) {
    const fresh = await ctx.db.getRoom(s.code);
    if (fresh?.status !== 'playing') return; // una acción de otro bot terminó la fase
    if (!bot.alive) continue; // lo secuestraron en esta misma vuelta
    s.meta = fresh;
    await stepBot(ctx, s, bot);
  }
}

async function stepBot(ctx, s, bot) {
  const { now } = s;
  const b = bot.brain;
  if (isFrozen(bot, now)) return;

  // Entradas a cuartos que ya pasaron: van al log con su hora real.
  const done = (b.enters ?? []).filter((e) => e.t <= now);
  if (done.length) {
    b.enters = b.enters.filter((e) => e.t > now);
    for (const e of done) {
      bot.room = e.room;
      await logRoomChange(ctx, s.code, s.meta, bot, e.room, e.t);
    }
  }
  const pos = botPos(bot, now);
  const sab = s.meta.sabotage;

  // Sosteniendo una consola de S_WEB_DOWN: renueva cada tick mientras dure.
  if (b.mode === 'hold') {
    if (sab?.type === 'S_WEB_DOWN') {
      const result = await holdConsole(ctx, s, bot, b.consoleId);
      if (result === 'fixed') {
        b.mode = 'idle';
        b.until = now + 1000;
      } else if (result === 'taken') {
        // Alguien más la tiene: va a la otra consola.
        const other = SABOTAGES.S_WEB_DOWN.consoles.find((c) => c !== b.consoleId);
        return go(ctx, s, bot, pos, STANDS[other], { mode: 'goFix', sabotage: sab.type, consoleId: other });
      }
      return save(ctx, s, bot, pos);
    }
    b.mode = 'idle';
    b.until = 0;
  }

  // Un admin que ve un sabotaje deja lo que hace y va a arreglarlo.
  // En Defensa los bots tardan en reaccionar: los humanos tienen la primera oportunidad
  // y los bots son el respaldo si nadie se mueve.
  if (bot.role === 'admin' && sab && b.mode !== 'goFix' && b.mode !== 'fix' && now >= reactAt(s, bot, sab)) {
    return goFix(ctx, s, bot, pos);
  }
  if (now < (b.until ?? 0)) return save(ctx, s, bot, pos, done.length > 0);

  switch (b.mode) {
    case 'goTask':
      b.mode = 'task';
      b.until = now + between(BOT_TASK_MS[0], BOT_TASK_MS[1]);
      return save(ctx, s, bot, pos);
    case 'task': {
      const task = bot.tasks.find((t) => t.id === b.taskId && !t.done);
      if (bot.role === 'admin' && task && bot.room === TASKS[task.id].room) {
        await save(ctx, s, bot, pos);
        if (await doCompleteTask(ctx, s, bot, task)) return;
      }
      // El hacker a veces deja una tarea falsa en el log como coartada (máximo 2).
      if (bot.role === 'hacker' && task && bot.room === TASKS[task.id].room && (bot.fakeTaskLogs?.length ?? 0) < RULES.fakeTaskMax && Math.random() < 0.5) {
        await save(ctx, s, bot, pos);
        await doFakeTask(ctx, s, bot, task.id);
      }
      break;
    }
    case 'goFix':
      if (sab && sab.type === b.sabotage) {
        if (sab.type === 'S_WEB_DOWN') {
          b.mode = 'hold';
          if ((await holdConsole(ctx, s, bot, b.consoleId)) === 'taken') {
            const other = SABOTAGES.S_WEB_DOWN.consoles.find((c) => c !== b.consoleId);
            return go(ctx, s, bot, pos, STANDS[other], { mode: 'goFix', sabotage: sab.type, consoleId: other });
          }
          return save(ctx, s, bot, pos);
        }
        if (sab.type === 'S_ROGUE' && b.consoleId !== sab.answer) {
          // Aquí no está: revisa otro rack que no haya visto.
          const seen = [...(b.searched ?? []), b.consoleId];
          const left = SABOTAGES.S_ROGUE.consoles.filter((c) => !seen.includes(c));
          const next = pick(left.length ? left : SABOTAGES.S_ROGUE.consoles);
          return go(ctx, s, bot, pos, STANDS[next], { mode: 'goFix', sabotage: sab.type, consoleId: next, searched: seen, wait: between(800, 1600) });
        }
        b.mode = 'fix';
        b.until = now + between(2000, 3500);
        return save(ctx, s, bot, pos);
      }
      break;
    case 'fix':
      if (sab && sab.type === b.sabotage && bot.room === SABOTAGES[sab.type].room) {
        await save(ctx, s, bot, pos);
        await endSabotage(ctx, s, { fixed: true, by: bot });
        return;
      }
      break;
    case 'chase': {
      const target = s.players.find((p) => p.id === b.targetId);
      if (
        target?.alive &&
        !isFrozen(target, now) &&
        now >= (bot.hijackReadyAt ?? 0) &&
        near(pos, playerPos(target, now), 2.5) &&
        navRoomAt(pos.x, pos.z) === (target.isBot ? navRoomAt(...xz(playerPos(target, now))) : target.room)
      ) {
        bot.room = navRoomAt(pos.x, pos.z);
        await save(ctx, s, bot, pos);
        if (await doHijack(ctx, s, bot, target)) return;
      }
      break;
    }
  }
  await decide(ctx, s, bot, pos);
}

const xz = (p) => [p.x, p.z];

async function decide(ctx, s, bot, pos) {
  const { now, players } = s;
  const b = bot.brain;

  if (bot.role === 'admin') {
    // ¿Hay un robot desconectado (secuestrado) en el piso cerca? Lo reporta.
    const down = players.find((p) => p.id !== bot.id && p.down && near(pos, p, 5) && p.room === navRoomAt(pos.x, pos.z));
    if (down) {
      bot.room = navRoomAt(pos.x, pos.z);
      await save(ctx, s, bot, pos);
      return doCallMeeting(ctx, s, bot, 'report', down.id);
    }
    const task = bot.tasks.find((t) => !t.done);
    // Entre tarea y tarea a veces da una vuelta (si no, los bots terminan todo en un minuto).
    if (task && (b.mode !== 'task' || Math.random() > BOT_WANDER_CHANCE)) {
      return go(ctx, s, bot, pos, STANDS[task.id], { mode: 'goTask', taskId: task.id });
    }
    return go(ctx, s, bot, pos, randomSpot(pick(Object.keys(NAV_ROOMS))), { mode: 'wander', wait: between(3000, 7000) });
  }

  // Hacker: sabotea, borra sus huellas, persigue víctimas o finge tareas.
  if (!s.meta.sabotage && now >= (bot.sabotageReadyAt ?? 0) && Math.random() < 0.35) {
    await save(ctx, s, bot, pos);
    await doSabotage(ctx, s, bot, pick(Object.keys(SABOTAGES)));
  }
  if (now >= (bot.wipeReadyAt ?? 0) && (bot.hijacksSinceWipe ?? 0) > 0 && Math.random() < 0.6) {
    await save(ctx, s, bot, pos);
    await doWipeLogs(ctx, s, bot);
  }
  // Secuestro remoto: elige a un admin activo, de preferencia lejos (en otro cuarto) para no quedar cerca
  if (now >= (bot.hijackReadyAt ?? 0) && Math.random() < 0.5) {
    const victims = players.filter((p) => p.id !== bot.id && p.alive);
    const far = victims.filter((p) => navRoomAt(...xz(playerPos(p, now))) !== navRoomAt(pos.x, pos.z));
    const target = pick(far.length ? far : victims);
    if (target) {
      await save(ctx, s, bot, pos);
      if (await doHijack(ctx, s, bot, target)) return; // ganó la partida
      // y sigue fingiendo tareas o caminando (abajo)
    }
  }
  if (Math.random() < 0.5) {
    const task = pick(bot.tasks);
    return go(ctx, s, bot, pos, STANDS[task.id], { mode: 'goTask', taskId: task.id });
  }
  return go(ctx, s, bot, pos, randomSpot(pick(Object.keys(NAV_ROOMS))), { mode: 'wander', wait: between(1000, 3000) });
}

function reactAt(s, bot, sab) {
  if (s.meta.mode !== 'defensa') return 0;
  const bots = s.players.filter((p) => p.isBot);
  const k = bots.length > 1 ? bots.indexOf(bot) / (bots.length - 1) : 0;
  return sab.startedAt + SABOTAGES[sab.type].durationMs * (0.35 + 0.25 * k);
}

async function goFix(ctx, s, bot, pos) {
  const sab = s.meta.sabotage;
  const def = SABOTAGES[sab.type];
  // En S_WEB_DOWN cada bot va a la consola con menos robots asignados.
  const assigned = (id) => s.players.filter((p) => p.isBot && p.brain?.consoleId === id && p.brain?.sabotage === sab.type).length;
  const consoleId = [...def.consoles].sort((a, c) => assigned(a) - assigned(c))[0];
  return go(ctx, s, bot, pos, STANDS[consoleId], { mode: 'goFix', sabotage: sab.type, consoleId });
}

async function go(ctx, s, bot, pos, to, { mode, wait = 0, ...rest }) {
  const path = planPath(pos, to, s.now);
  bot.brain = { mode, until: path.arriveAt + wait, plan: path.points, enters: path.enters, ...rest };
  await save(ctx, s, bot, pos);
  await sendToRoom(ctx, s.players, { type: 'botPlan', id: bot.id, points: path.points });
}

async function save(ctx, s, bot, pos, force = true) {
  if (!force) return;
  bot.x = Math.round(pos.x * 100) / 100;
  bot.z = Math.round(pos.z * 100) / 100;
  await ctx.db.updatePlayer(s.code, bot.id, { brain: bot.brain, room: bot.room, x: bot.x, z: bot.z, tasks: bot.tasks });
}

