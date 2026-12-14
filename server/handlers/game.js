// Acciones de la partida. El servidor es autoritativo: valida rol, cuarto,
// enfriamientos y fase antes de aceptar cualquier cosa (PROYECTO.md 4.1).
// Las funciones do* tienen la lógica y las usan tanto los humanos como los bots.
import { RULES, assignRoles, taskProgress, checkWin, tallyVotes, buildClues } from '../game/match.js';
import { taskSolved, TASKS, publicTask } from '../game/tasks.js';
import { ROOMS, isRoom, botLabel, assignIps, maskIp, publicLog, logEntry, purgeEntry } from '../game/logs.js';
import { SABOTAGES, startSabotage, publicSabotage, holdsComplete, HOLD_WINDOW_MS } from '../game/sabotage.js';
import { seatPosition, lobbyPosition } from '../game/rooms.js';
import { sampleAt, navRoomAt } from '../game/botNav.js';
import { heuristicMeetingLine } from '../ai/heuristic.js';
import { sendToRoom, broadcastRoomState } from './broadcast.js';
import { fillWithBots } from './bots.js';

// Carga lo que casi todas las acciones necesitan.
export async function load(ctx, connectionId) {
  const conn = await ctx.db.getConn(connectionId);
  if (!conn) return null;
  const s = await loadRoom(ctx, conn.roomCode);
  if (!s) return null;
  s.me = s.players.find((p) => p.id === conn.playerId);
  return s.me ? s : null;
}

export async function loadRoom(ctx, code) {
  const [meta, players] = await Promise.all([ctx.db.getRoom(code), ctx.db.listPlayers(code)]);
  if (!meta) return null;
  return { code, meta, players, now: Date.now() };
}

export const isFrozen = (p, now) => (p.frozenUntil ?? 0) > now;
// pausedUntil: mientras corre una animación para todos (llegada en camión, despido) nadie actúa.
const canAct = (s, p) => s.meta.status === 'playing' && p.alive && !isFrozen(p, s.now) && s.now >= (s.meta.pausedUntil ?? 0);

export async function addLog(ctx, code, entry) {
  await ctx.db.putLog(code, entry);
}

// Enfriamientos del hacker (solo le llegan a él).
export async function sendHackerState(ctx, hacker, meta, now = Date.now()) {
  if (!hacker?.connectionId) return;
  await ctx.send(hacker.connectionId, {
    type: 'hackerState',
    hijackReadyAt: hacker.hijackReadyAt ?? 0,
    sabotageReadyAt: hacker.sabotageReadyAt ?? 0,
    wipeReadyAt: hacker.wipeReadyAt ?? 0,
    fakeTasksLeft: Math.max(0, RULES.fakeTaskMax - (hacker.fakeTaskLogs?.length ?? 0)),
    compromised: (meta.compromised ?? []).length,
    now,
  });
}

// Corta la ruta de un bot donde va (al congelarlo o al empezar una reunión).
function stopBot(bot, at, until, pos = sampleAt(bot.brain?.plan, at) ?? { x: bot.x, z: bot.z }) {
  bot.x = pos.x;
  bot.z = pos.z;
  bot.room = navRoomAt(pos.x, pos.z) ?? bot.room;
  bot.brain = { mode: 'idle', until, plan: [{ x: pos.x, z: pos.z, t: at }], enters: [] };
}

// ---------- Lógica compartida ----------

export async function doCompleteTask(ctx, s, me, task, at = s.now) {
  const def = TASKS[task.id];
  task.done = true;
  await ctx.db.updatePlayer(s.code, me.id, { tasks: me.tasks });
  await addLog(ctx, s.code, logEntry({ actor: me.label, ip: me.ip, target: def.target, action: `task ${task.id} done`, room: def.room, kind: 'task' }, at));
  await sendToRoom(ctx, s.players, { type: 'taskProgress', ...taskProgress(s.players) });
  return finishIfWon(ctx, s.code);
}

// Secuestro de sesión (remoto): la víctima queda desconectada en el piso de su cuarto (los
// demás la pueden reportar) y pasa a espectador. Compromete el servidor de ese cuarto.
export async function doHijack(ctx, s, me, target) {
  const { code, meta, now } = s;
  const pos = target.isBot ? (sampleAt(target.brain?.plan, now) ?? target) : target;
  const room = (target.isBot ? navRoomAt(pos.x, pos.z) : target.room) ?? target.room;
  // La recepción y energía no tienen servidor: ahí solo desconecta a la víctima.
  const server = ROOMS[room]?.server ?? null;
  me.hijackReadyAt = now + RULES.hijackCooldownMs;
  const patch = { alive: false, down: true, hijackedAt: now, x: pos.x, z: pos.z, room, frozenUntil: 0 };
  if (target.isBot) {
    stopBot(target, now, now + 24 * 3600_000, pos); // ya no se mueve (sin Infinity: DynamoDB no lo acepta)
    patch.brain = target.brain;
  }
  Object.assign(target, patch);
  await ctx.db.updatePlayer(code, target.id, patch);
  await ctx.db.updatePlayer(code, me.id, { hijackReadyAt: me.hijackReadyAt, hijacksSinceWipe: (me.hijacksSinceWipe ?? 0) + 1 });
  if (server && !meta.compromised.includes(server)) {
    meta.compromised = [...meta.compromised, server];
    await ctx.db.updateRoom(code, { compromised: meta.compromised });
  }
  // La línea del secuestro no muestra al autor y de su IP solo deja ver la decena (10.0.1.4*).
  const logTarget = server ?? ROOMS[room]?.tag ?? room;
  await addLog(ctx, code, logEntry({ actor: 'BOT-???', ip: maskIp(me.ip), owner: me.id, target: logTarget, action: 'session hijack', room, kind: 'hijack' }, now));

  await sendToRoom(ctx, s.players, { type: 'playerHijacked', id: target.id, x: pos.x, z: pos.z, now });
  await sendHackerState(ctx, me, meta, now);
  if (await finishIfWon(ctx, code)) return true;
  await broadcastRoomState(ctx, code);
  return false;
}

export async function doCallMeeting(ctx, s, me, reason, reportedId = null) {
  const { code, meta, players, now } = s;
  const round = (meta.round ?? 0) + 1;
  const meeting = {
    round,
    reason,
    calledBy: me.id,
    reportedId,
    discussionEndsAt: now + RULES.discussionMs,
    votingEndsAt: now + RULES.discussionMs + RULES.votingMs,
    // A quien le secuestraron la sesión y sigue congelado no vota ni escribe en esta reunión.
    mutedIds: players.filter((p) => p.alive && isFrozen(p, now)).map((p) => p.id),
  };
  // Los robots desconectados que había en el piso se retiran (como en cualquier reporte)
  for (const p of players.filter((x) => x.down)) {
    p.down = false;
    await ctx.db.updatePlayer(code, p.id, { down: false });
  }

  // Todos vuelven a la mesa y se descongelan; un sabotaje activo se cancela.
  const positions = [];
  for (const p of players) {
    const seat = seatPosition(p.seat);
    positions.push({ id: p.id, x: seat.x, z: seat.z, rot: seat.rot });
    const patch = { frozenUntil: 0, room: 'oficina', x: seat.x, z: seat.z, rot: seat.rot };
    if (p.isBot) {
      stopBot(p, now, meeting.votingEndsAt + 1500, seat);
      patch.brain = p.brain;
    }
    Object.assign(p, patch);
    await ctx.db.updatePlayer(code, p.id, patch);
  }
  const logs = await ctx.db.listLogs(code, 40);
  meeting.botQueue = scheduleBots(players, logs, meeting, now);
  await ctx.db.updateRoom(code, { status: 'meeting', round, meeting, sabotage: null });
  await addLog(ctx, code, logEntry({ actor: me.label, ip: me.ip, target: 'ALL', action: reason === 'report' ? 'reporte de robot desconectado' : 'reunión de emergencia', room: 'oficina', kind: 'meeting' }, now));

  const { botQueue: _q, ...publicMeeting } = meeting;
  await sendToRoom(ctx, players, {
    type: 'meetingStarted',
    ...publicMeeting,
    logs: logs.map(publicLog),
    compromised: (meta.compromised ?? []).length,
    positions,
    now,
  });
}

// Qué dirá y votará cada bot, y cuándo (se ejecuta en el tick).
function scheduleBots(players, logs, meeting, now) {
  const queue = [];
  const muted = new Set(meeting.mutedIds ?? []);
  const bots = players.filter((p) => p.isBot && p.alive && !muted.has(p.id));
  const discussion = meeting.discussionEndsAt - now;
  const voting = meeting.votingEndsAt - meeting.discussionEndsAt;
  bots.forEach((bot, i) => {
    // Lo que dice y lo que vota salen de la misma decisión: el chat no puede contradecir el voto.
    const line = heuristicMeetingLine({ bot, players, logs });
    const chatAt = now + Math.min(discussion * 0.8, 2500 + i * 3000 + Math.random() * 2000);
    const voteAt = meeting.discussionEndsAt + Math.min(voting * 0.6, 1000 + Math.random() * 4000);
    queue.push({ t: Math.round(chatAt), botId: bot.id, kind: 'chat', text: line.message });
    queue.push({ t: Math.round(voteAt), botId: bot.id, kind: 'vote', targetId: line.vote });
  });
  return queue.sort((a, b) => a.t - b.t);
}

// Quiénes votan en esta reunión: los activos menos los que tenían la sesión secuestrada.
export function votingIds(players, meeting) {
  const muted = new Set(meeting?.mutedIds ?? []);
  return new Set(players.filter((p) => p.alive && !muted.has(p.id)).map((p) => p.id));
}
export const isMuted = (meeting, id) => (meeting?.mutedIds ?? []).includes(id);

export async function castVote(ctx, s, voter, targetId) {
  const m = s.meta.meeting;
  const accepted = await ctx.db.putVote(s.code, m.round, voter.id, targetId);
  if (!accepted) return;
  await sendToRoom(ctx, s.players, { type: 'voteCast', voterId: voter.id });
  const votes = await ctx.db.listVotes(s.code, m.round);
  const voters = votingIds(s.players, m);
  if (votes.filter((v) => voters.has(v.voterId)).length >= voters.size) await resolveMeeting(ctx, s.code, m.round);
}

// `me` es el hacker, o en Defensa un atacante externo { external: true, ip }.
export async function doSabotage(ctx, s, me, type) {
  const { code, meta, now } = s;
  const def = SABOTAGES[type];
  const sabotage = startSabotage(type, now);
  meta.sabotage = sabotage;
  const patch = { sabotage };
  if (me.external) {
    sabotage.attackerIp = me.ip;
    meta.wave = patch.wave = (meta.wave ?? 0) + 1;
  }
  // Los correos de phishing de la partida se repasan en la pantalla final
  if (type === 'S_PHISHING' && sabotage.review) {
    const { email } = sabotage.data;
    patch.phishLessons = meta.phishLessons = [...(meta.phishLessons ?? []), { from: email.from, subject: email.subject, clues: sabotage.review.clues }];
  }
  await ctx.db.updateRoom(code, patch);
  const actor = me.external ? 'INTERNET' : 'BOT-???';
  // Del hacker solo se ve la decena de la IP; de internet, la IP completa.
  const ip = me.external ? me.ip : maskIp(me.ip);
  await addLog(ctx, code, logEntry({ actor, ip, owner: me.external ? undefined : me.id, target: def.server, action: def.action, room: def.room, kind: 'sabotage' }, now));
  await sendToRoom(ctx, s.players, { type: 'sabotageStarted', sabotage: publicSabotage(sabotage), wave: meta.wave ?? 0, now });
  if (me.external) return broadcastRoomState(ctx, code);
  me.sabotageReadyAt = sabotage.deadline + RULES.sabotageCooldownMs; // se ajusta cuando termine
  await ctx.db.updatePlayer(code, me.id, { sabotageReadyAt: me.sabotageReadyAt });
  await sendHackerState(ctx, me, meta, now);
}

// Termina el sabotaje activo: arreglado (by = quien lo arregló) o vencido.
export async function endSabotage(ctx, s, { fixed, by = null }) {
  const { code, meta, players, now } = s;
  const sab = meta.sabotage;
  if (!sab) return;
  const def = SABOTAGES[sab.type];
  meta.sabotage = null;
  const patch = { sabotage: null };
  if (fixed) {
    await addLog(ctx, code, logEntry({ actor: by.label, ip: by.ip, target: def.server, action: 'sabotaje resuelto', room: def.room, kind: 'fix' }, now));
  } else if (!sab.critical) {
    // Un sabotaje no crítico que nadie resolvió compromete su servidor.
    const hacker = players.find((p) => p.id === meta.hackerId);
    if (!meta.compromised.includes(def.server)) patch.compromised = meta.compromised = [...meta.compromised, def.server];
    const actor = sab.attackerIp ? 'INTERNET' : 'BOT-???';
    const ip = sab.attackerIp ?? maskIp(hacker?.ip ?? '');
    await addLog(ctx, code, logEntry({ actor, ip, owner: sab.attackerIp ? undefined : hacker?.id, target: def.server, action: def.lossAction, room: def.room, kind: 'hijack' }, now));
  }
  if (meta.mode === 'defensa') {
    // Siguiente ataque: cada oleada llega un poco antes.
    const [lo, hi] = RULES.attackGapMs;
    const gap = Math.max(10_000, lo + Math.random() * (hi - lo) - (meta.wave ?? 0) * 1500);
    patch.nextAttackAt = meta.nextAttackAt = now + gap;
  }
  await ctx.db.updateRoom(code, patch);
  const hacker = players.find((p) => p.id === meta.hackerId);
  if (hacker) {
    hacker.sabotageReadyAt = now + RULES.sabotageCooldownMs;
    await ctx.db.updatePlayer(code, hacker.id, { sabotageReadyAt: hacker.sabotageReadyAt });
    await sendHackerState(ctx, hacker, meta, now);
  }
  await sendToRoom(ctx, players, {
    type: 'sabotageEnded',
    sabotageType: sab.type,
    fixed,
    by: by?.id ?? null,
    compromised: (meta.compromised ?? []).length,
    lossText: !fixed && !sab.critical ? def.lossText : null,
    now,
  });
  await finishIfWon(ctx, code);
}

// S_WEB_DOWN: un robot sostiene una consola. Devuelve 'fixed', 'held' o 'taken' (ya la sostiene otro).
export async function holdConsole(ctx, s, me, consoleId) {
  const sab = s.meta.sabotage;
  const current = sab.holds[consoleId];
  if (current && current.id !== me.id && s.now - current.at <= HOLD_WINDOW_MS) return 'taken';
  // Un robot solo sostiene una consola a la vez.
  for (const [id, h] of Object.entries(sab.holds)) if (h.id === me.id) delete sab.holds[id];
  sab.holds[consoleId] = { id: me.id, at: s.now };
  if (holdsComplete(sab.holds, s.now)) {
    await endSabotage(ctx, s, { fixed: true, by: me });
    return 'fixed';
  }
  await ctx.db.updateRoom(s.code, { sabotage: sab });
  return 'held';
}

export async function doWipeLogs(ctx, s, me) {
  const { code, meta, now } = s;
  const logs = await ctx.db.listLogs(code);
  const mine = logs.filter((l) => (l.ip === me.ip || l.owner === me.id) && l.kind !== 'purge').slice(-RULES.wipeCount);
  if (!mine.length) return false;
  await ctx.db.deleteLogs(code, mine.map((l) => l.id));
  await addLog(ctx, code, purgeEntry(now));
  me.wipeReadyAt = now + RULES.wipeCooldownMs;
  await ctx.db.updatePlayer(code, me.id, { wipeReadyAt: me.wipeReadyAt, hijacksSinceWipe: 0 });
  await sendHackerState(ctx, me, meta, now);
  return true;
}

// Coartada del hacker: deja en el log una línea «task … done» a su nombre, igual a la de una
// tarea real, pero no cuenta para la barra de progreso (el hacker no tiene tareas reales).
// Máximo RULES.fakeTaskMax por partida. Prefiere la tarea del cuarto donde está.
export async function doFakeTask(ctx, s, me, taskId = null) {
  const used = me.fakeTaskLogs ?? [];
  if (used.length >= RULES.fakeTaskMax) return { error: `Ya usaste tus ${RULES.fakeTaskMax} tareas falsas` };
  const pending = (me.tasks ?? []).filter((t) => !t.done && TASKS[t.id]);
  const task = pending.find((t) => t.id === taskId) ?? pending.find((t) => TASKS[t.id].room === me.room) ?? pending[0];
  if (!task) return { error: 'Ya no te quedan tareas que fingir' };
  const def = TASKS[task.id];
  task.done = true;
  me.fakeTaskLogs = [...used, task.id];
  await ctx.db.updatePlayer(s.code, me.id, { tasks: me.tasks, fakeTaskLogs: me.fakeTaskLogs });
  await addLog(ctx, s.code, logEntry({ actor: me.label, ip: me.ip, target: def.target, action: `task ${task.id} done`, room: def.room, kind: 'task' }, s.now));
  await sendHackerState(ctx, me, s.meta, s.now);
  return { task };
}

// ---------- Acciones de los clientes ----------

export const GAME_ACTIONS = {
  async startGame(_msg, connectionId, ctx) {
    let s = await load(ctx, connectionId);
    if (!s) return;
    if (s.meta.hostId !== s.me.id || s.meta.status !== 'lobby') return;
    const humans = s.players.filter((p) => !p.isBot).length;
    if (humans < RULES.minPlayers) {
      return ctx.send(connectionId, { type: 'error', message: `Se necesitan al menos ${RULES.minPlayers} robots` });
    }
    if (s.players.length < RULES.fillTo) {
      await fillWithBots(ctx, s.code, RULES.fillTo);
      s = await load(ctx, connectionId);
    }
    if (s.players.length < 2) {
      return ctx.send(connectionId, { type: 'error', message: 'Se necesitan al menos 2 robots (agrega un bot)' });
    }
    const { code, meta, players, now } = s;

    const defense = meta.mode === 'defensa';
    const roles = new Map(assignRoles(players, Math.random, meta.mode).map((r) => [r.id, r]));
    await ctx.db.clearLogs(code);
    const ips = assignIps(players.map((p) => p.id));
    for (const p of players) {
      const r = roles.get(p.id);
      Object.assign(p, {
        role: r.role,
        tasks: r.tasks,
        alive: true,
        frozenUntil: 0,
        hijackReadyAt: now + RULES.introMs + RULES.firstHijackMs,
        sabotageReadyAt: now + RULES.introMs + RULES.firstHijackMs,
        wipeReadyAt: now + RULES.introMs + RULES.firstHijackMs,
        hijacksSinceWipe: 0,
        fakeTaskLogs: [],
        label: botLabel(p.color),
        ip: ips.get(p.id),
        down: false,
        hijackedAt: 0,
        room: 'oficina',
        ...seatPosition(p.seat),
      });
      if (p.isBot) p.brain = { mode: 'idle', until: now + RULES.introMs + 2000 + Math.random() * 3000, plan: [{ x: p.x, z: p.z, t: now }], enters: [] };
      await ctx.db.putPlayer(code, p);
    }
    const hacker = players.find((p) => p.role === 'hacker') ?? null;
    Object.assign(meta, {
      status: 'playing',
      hackerId: hacker?.id ?? null,
      wave: 0,
      endsAt: defense ? now + RULES.introMs + RULES.defenseMs : null,
      nextAttackAt: defense ? now + RULES.introMs + RULES.firstAttackMs : null,
      compromised: [],
      phishLessons: [],
      pausedUntil: now + RULES.introMs, // llegada en camión (animación del cliente)
      // Las rondas no se reinician entre partidas: los votos se guardan por ronda y, si se
      // repitiera el número, la reunión 1 de la siguiente partida leería los votos viejos.
      round: meta.round ?? 0,
      meeting: null,
      sabotage: null,
      buttonReadyAt: now + RULES.introMs + RULES.buttonCooldownMs,
      initialAdmins: defense ? players.length : players.length - 1,
      startedAt: now,
    });
    await ctx.db.putRoom(meta);
    await addLog(ctx, code, logEntry({ actor: 'SYSTEM', ip: '10.0.0.1', target: 'ALL', action: 'monitoreo iniciado', kind: 'system' }, now));

    await broadcastRoomState(ctx, code);
    for (const p of players) {
      if (!p.connectionId) continue;
      await ctx.send(p.connectionId, {
        type: 'roleAssigned',
        role: p.role,
        tasks: p.tasks.map(publicTask),
        now,
      });
    }
    if (hacker) await sendHackerState(ctx, hacker, meta, now);
    await sendToRoom(ctx, players, { type: 'taskProgress', ...taskProgress(players) });
  },

  async completeTask(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { meta, me, now } = s;
    const task = me.tasks?.find((t) => t.id === msg.taskId);
    const def = TASKS[msg.taskId];
    const fail = (reason) => ctx.send(connectionId, { type: 'taskResult', taskId: msg.taskId, ok: false, reason });

    if (meta.status !== 'playing' || me.role !== 'admin' || !me.alive) return fail('No puedes hacer tareas ahora');
    if (!task || task.fake || task.done || !def) return fail('Esa tarea no es tuya');
    if (isFrozen(me, now)) return fail('Tu sesión está congelada');
    if (me.room !== def.room) return fail('Tienes que estar en el cuarto de la tarea');
    if (!taskSolved(task, msg.answer)) {
      if (def.reroll && task.review) {
        // Phishing: te enseña en qué fallaste (con las pistas) y te da otros correos
        const review = task.review;
        const next = def.make(Math.random);
        Object.assign(task, { data: next.data, answer: next.answer, review: next.review });
        await ctx.db.updatePlayer(s.code, me.id, { tasks: me.tasks });
        return ctx.send(connectionId, {
          type: 'taskResult', taskId: task.id, ok: false, reason: 'Fallaste en al menos un correo: revisa las pistas', review, next: publicTask(task),
        });
      }
      if (def.explain) return fail(def.explain(task, msg.answer)); // p. ej. la bóveda: qué se hubiera roto
      return fail(task.accept ? 'Ese comando no resolvió el problema' : 'Respuesta incorrecta, inténtalo otra vez');
    }

    await ctx.send(connectionId, { type: 'taskResult', taskId: task.id, ok: true, ...(task.review ? { review: task.review } : {}) });
    await doCompleteTask(ctx, s, me, task);
  },

  async hijack(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { players, me, now } = s;
    if (!canAct(s, me) || me.role !== 'hacker') return;
    if (now < (me.hijackReadyAt ?? 0)) return;
    const target = players.find((p) => p.id === msg.targetId);
    // Remoto: el hacker elige a cualquier robot activo, esté donde esté.
    if (!target || target.id === me.id || !target.alive) return;
    await doHijack(ctx, s, me, target);
  },

  async callMeeting(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { meta, players, me, now } = s;
    if (!canAct(s, me)) return;
    if (meta.mode === 'defensa') return ctx.send(connectionId, { type: 'error', message: 'En modo Defensa no hay reuniones: ¡a contener ataques!' });

    let reportedId = null;
    if (msg.reason === 'report') {
      const target = players.find((p) => p.id === msg.targetId);
      // Se reporta a un robot desconectado que sigue en el piso del mismo cuarto
      if (!target || !target.down || target.room !== me.room) return;
      reportedId = target.id;
    } else {
      if (me.room !== 'oficina') return;
      // Con un ataque en curso el botón no sirve: primero hay que arreglar el sabotaje.
      if (meta.sabotage) {
        return ctx.send(connectionId, { type: 'error', message: 'Hay un ataque en curso: primero arreglen el sabotaje' });
      }
      if (now < (meta.buttonReadyAt ?? 0)) {
        return ctx.send(connectionId, { type: 'error', message: 'El botón todavía se está recargando' });
      }
    }
    await doCallMeeting(ctx, s, me, msg.reason === 'report' ? 'report' : 'button', reportedId);
  },

  async chat(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { code, meta, players, me, now } = s;
    if (meta.status !== 'meeting') return;
    if (!me.alive) {
      // Eliminados: canal aparte que solo leen otros eliminados
      if (now - (me.lastChatAt ?? 0) < 700) return;
      const text = String(msg.text ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, RULES.chatMax);
      if (!text) return;
      await ctx.db.updatePlayer(code, me.id, { lastChatAt: now });
      return sendToRoom(ctx, players.filter((p) => !p.alive), { type: 'chatMessage', id: me.id, text, ghost: true, now });
    }
    if (isMuted(meta.meeting, me.id)) return ctx.send(connectionId, { type: 'error', message: 'Tu sesión fue secuestrada: no puedes escribir en esta reunión' });
    if (now - (me.lastChatAt ?? 0) < 700) return;
    const text = String(msg.text ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, RULES.chatMax);
    if (!text) return;
    await ctx.db.updatePlayer(code, me.id, { lastChatAt: now });
    await sendToRoom(ctx, players, { type: 'chatMessage', id: me.id, text, now });
  },

  async vote(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { meta, players, me, now } = s;
    const m = meta.meeting;
    if (meta.status !== 'meeting' || !m || !me.alive) return;
    if (isMuted(m, me.id)) return ctx.send(connectionId, { type: 'error', message: 'Tu sesión fue secuestrada: no puedes votar en esta reunión' });
    if (now < m.discussionEndsAt) return;
    const targetId = msg.targetId === 'skip' ? 'skip' : String(msg.targetId ?? '');
    // Nadie vota por sí mismo (saltar sí se puede)
    if (targetId === me.id) return ctx.send(connectionId, { type: 'error', message: 'No puedes votar por ti mismo' });
    // Solo robots activos y conectados (al desconectarse, el jugador sale de la sala)
    if (targetId !== 'skip' && !players.some((p) => p.id === targetId && p.alive)) {
      return ctx.send(connectionId, { type: 'error', message: 'Ese robot ya no está en la partida' });
    }
    await castVote(ctx, s, me, targetId);
  },

  // Lambda no tiene temporizadores: cuando a un cliente se le acaba el tiempo
  // de la votación, avisa, y el servidor cierra la reunión si de verdad terminó.
  async meetingTimeout(_msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { code, meta, now } = s;
    if (meta.status !== 'meeting' || !meta.meeting) return;
    if (now < meta.meeting.votingEndsAt - 500) return;
    await resolveMeeting(ctx, code, meta.meeting.round);
  },

  async sabotage(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { meta, me, now } = s;
    if (!canAct(s, me) || me.role !== 'hacker') return;
    if (!Object.hasOwn(SABOTAGES, msg.type)) return;
    if (meta.sabotage) return ctx.send(connectionId, { type: 'error', message: 'Ya hay un sabotaje en curso' });
    if (now < (me.sabotageReadyAt ?? 0)) return ctx.send(connectionId, { type: 'error', message: 'El sabotaje se está recargando' });
    await doSabotage(ctx, s, me, msg.type);
  },

  async fixSabotage(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { meta, me } = s;
    const sab = meta.sabotage;
    const reply = (ok, reason, extra = {}) => ctx.send(connectionId, { type: 'taskResult', taskId: msg.type, ok, reason, ...extra });
    if (!sab || sab.type !== msg.type) return reply(false, 'Ese sabotaje ya no está activo');
    const def = SABOTAGES[sab.type];
    if (!canAct(s, me)) return reply(false, 'No puedes arreglarlo ahora');
    if (!def.consoles.includes(msg.consoleId) || me.room !== def.room) return reply(false, 'Esta consola no sirve para eso');

    if (sab.type === 'S_WEB_DOWN') {
      const result = await holdConsole(ctx, s, me, msg.consoleId);
      if (result === 'fixed') return;
      if (result === 'taken') {
        const other = s.players.find((p) => p.id === sab.holds[msg.consoleId].id);
        return reply(false, `${other?.label ?? 'Otro robot'} ya sostiene esta consola: ve a la otra de la sala`, { hold: true });
      }
      return reply(false, 'Mantén la consola: falta otro robot en la otra consola…', { hold: true });
    }
    if (sab.type === 'S_ROGUE' && String(msg.answer) !== sab.answer) {
      return reply(false, `Nada raro en ${msg.consoleId}: revisa otro rack`);
    }
    if (String(msg.answer) !== sab.answer) return reply(false, 'Respuesta incorrecta, inténtalo otra vez');
    // Phishing: quien lo reporta ve las pistas de por qué era falso
    if (sab.review) await reply(true, null, { review: sab.review });
    await endSabotage(ctx, s, { fixed: true, by: me });
  },

  async wipeLogs(_msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { me, now } = s;
    if (!canAct(s, me) || me.role !== 'hacker') return;
    if (now < (me.wipeReadyAt ?? 0)) return ctx.send(connectionId, { type: 'error', message: 'Borrar logs se está recargando' });
    if (!(await doWipeLogs(ctx, s, me))) {
      return ctx.send(connectionId, { type: 'error', message: 'No hay entradas tuyas en el log' });
    }
    await ctx.send(connectionId, { type: 'notice', message: 'Borraste tus últimas entradas del log: quedó un [LOG PURGED]' });
  },

  async fakeTask(msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { me } = s;
    if (!canAct(s, me) || me.role !== 'hacker') return;
    const result = await doFakeTask(ctx, s, me, typeof msg.taskId === 'string' ? msg.taskId : null);
    if (result.error) return ctx.send(connectionId, { type: 'error', message: result.error });
    const left = RULES.fakeTaskMax - me.fakeTaskLogs.length;
    await ctx.send(connectionId, { type: 'fakeTaskDone', taskId: result.task.id, left });
  },

  async returnToLobby(_msg, connectionId, ctx) {
    const s = await load(ctx, connectionId);
    if (!s) return;
    const { code, meta, players, me } = s;
    if (meta.hostId !== me.id || meta.status !== 'ended') return;
    for (const p of players) {
      const seat = lobbyPosition(p.seat);
      await ctx.db.updatePlayer(code, p.id, {
        role: null, tasks: [], fakeTaskLogs: [], alive: true, frozenUntil: 0, room: 'oficina', brain: null, x: seat.x, z: seat.z, rot: seat.rot,
      });
    }
    await ctx.db.updateRoom(code, { status: 'lobby', meeting: null, sabotage: null, compromised: [], hackerId: null, wave: 0, endsAt: null, nextAttackAt: null, phishLessons: [] });
    await ctx.db.clearLogs(code);
    await broadcastRoomState(ctx, code);
  },
};

const xz = (p) => [p.x, p.z];

// Cambio de cuarto (desde la acción move o la ruta de un bot): deja la línea "enter" en el log.
export async function logRoomChange(ctx, code, meta, me, room, at = Date.now()) {
  if (meta.status !== 'playing' || !isRoom(room) || !me.label) return;
  await addLog(ctx, code, logEntry({ actor: me.label, ip: me.ip, target: ROOMS[room].tag, action: 'enter', room, kind: 'enter' }, at));
}

export async function resolveMeeting(ctx, code, round) {
  const { db } = ctx;
  const meta = await db.getRoom(code);
  // Idempotente: si ya se resolvió (otro mensaje llegó primero), no hace nada.
  if (!meta || meta.status !== 'meeting' || meta.meeting?.round !== round) return;
  await db.updateRoom(code, { status: 'playing', meeting: null });

  const players = await db.listPlayers(code);
  const votes = await db.listVotes(code, round);
  const { counts, expelledId, tie } = tallyVotes(votes, players, meta.meeting.mutedIds);
  const now = Date.now();
  const expelled = players.find((p) => p.id === expelledId);
  if (expelled) {
    expelled.alive = false;
    await db.updatePlayer(code, expelled.id, { alive: false });
    await addLog(ctx, code, logEntry({ actor: 'SYSTEM', ip: '10.0.0.1', target: expelled.label, action: 'sesión revocada (despedido)', kind: 'system' }, now));
  }
  // Si despiden a alguien, todos ven la misma animación (tornado, caja o papelera); si hay
  // empate, la del empate. Mientras tanto la partida se pausa.
  const pause = expelled ? RULES.ejectMs : tie ? RULES.tieMs : 0;
  if (pause) await db.updateRoom(code, { pausedUntil: now + pause });
  const hacker = players.find((p) => p.role === 'hacker');
  if (hacker) {
    hacker.hijackReadyAt = now + pause + RULES.firstHijackMs;
    hacker.sabotageReadyAt = Math.max(hacker.sabotageReadyAt ?? 0, now + pause + RULES.firstHijackMs);
    await db.updatePlayer(code, hacker.id, { hijackReadyAt: hacker.hijackReadyAt, sabotageReadyAt: hacker.sabotageReadyAt });
  }
  // Los bots vuelven a moverse en 1–3 s
  for (const p of players) {
    if (p.isBot && p.brain) await db.updatePlayer(code, p.id, { brain: { ...p.brain, until: now + pause + 1000 + Math.random() * 2000 } });
  }
  await db.updateRoom(code, { buttonReadyAt: now + pause + RULES.buttonCooldownMs });

  await sendToRoom(ctx, players, {
    type: 'voteResult',
    expelledId: expelled?.id ?? null,
    wasHacker: expelled ? expelled.role === 'hacker' : false,
    ejectStyle: expelled ? Math.floor(Math.random() * 3) : null,
    tie: !!tie,
    counts,
    now,
  });
  await sendHackerState(ctx, hacker, meta, now);
  await sendToRoom(ctx, players, { type: 'taskProgress', ...taskProgress(players) });
  if (!(await finishIfWon(ctx, code))) await broadcastRoomState(ctx, code);
}

export async function finishIfWon(ctx, code) {
  const { db } = ctx;
  const meta = await db.getRoom(code);
  if (!meta || (meta.status !== 'playing' && meta.status !== 'meeting')) return false;
  const players = await db.listPlayers(code);
  const result = checkWin(meta, players);
  if (!result) return false;

  await db.updateRoom(code, { status: 'ended', meeting: null, sabotage: null, winner: result.winner });
  const hacker = players.find((p) => p.id === meta.hackerId);
  const logs = await db.listLogs(code);
  await sendToRoom(ctx, players, {
    type: 'gameOver',
    winner: result.winner,
    reason: result.reason,
    hackerId: meta.hackerId,
    hackerLabel: hacker?.label ?? null,
    hackerNickname: hacker?.nickname ?? null,
    clues: buildClues(logs, hacker, players),
    phishLessons: meta.phishLessons ?? [],
    progress: taskProgress(players),
    compromised: (meta.compromised ?? []).length,
    now: Date.now(),
  });
  await broadcastRoomState(ctx, code);
  return true;
}
