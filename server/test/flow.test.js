// Prueba de una partida completa contra el servidor local (sin AWS).
// Ejecutar: npm test   (desde server/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

process.env.DISCUSSION_S = '0.5';
process.env.VOTING_S = '1';
process.env.FILL_BOTS = '0'; // estas pruebas son solo con humanos
process.env.MIN_PLAYERS = '2';
process.env.INTRO_S = '0'; // sin las pausas de las animaciones
process.env.EJECT_S = '0';
const { startDevServer } = await import('../local/devServer.js');

const PORT = 18080;

function client() {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${PORT}`);
    const inbox = [];
    const waiters = [];
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      const i = waiters.findIndex((w) => w.type === msg.type && w.filter(msg));
      if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
      else inbox.push(msg);
    });
    const c = {
      send: (action, data = {}) => ws.send(JSON.stringify({ action, ...data })),
      next(type, filter = () => true, ms = 3000) {
        const i = inbox.findIndex((m) => m.type === type && filter(m));
        if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
        return new Promise((res, rej) => {
          const w = { type, filter, resolve: res };
          waiters.push(w);
          setTimeout(() => rej(new Error(`timeout esperando ${type}`)), ms);
        });
      },
      drain: () => inbox.splice(0),
      close: () => ws.close(),
    };
    ws.on('open', () => resolve(c));
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('partida completa: tareas, secuestro, reporte, chat, voto y victoria', async () => {
  const server = startDevServer(PORT);
  const { db } = server.ctx;
  try {
    const a = await client();
    a.send('createRoom', { nickname: 'Ana' });
    const created = await a.next('roomState');
    const code = created.code;

    const b = await client();
    b.send('joinRoom', { roomCode: code, nickname: 'Beto' });
    const c = await client();
    c.send('joinRoom', { roomCode: code, nickname: 'Caro' });
    await a.next('roomState', (m) => m.players.length === 3);

    // Solo el anfitrión puede empezar
    b.send('startGame');
    a.send('startGame');
    const clients = { [created.you]: a };
    const roles = {};
    for (const cl of [a, b, c]) {
      const st = await cl.next('roomState', (m) => m.status === 'playing');
      clients[st.you] = cl;
      roles[st.you] = await cl.next('roleAssigned');
    }
    const ids = Object.keys(roles);
    const hackerId = ids.find((id) => roles[id].role === 'hacker');
    const [admin1, admin2] = ids.filter((id) => id !== hackerId);
    assert.ok(hackerId && admin1 && admin2, 'un hacker y dos admins');
    assert.equal(roles[hackerId].tasks.every((t) => t.data === null), true, 'el hacker no recibe datos de tareas');
    assert.ok(roles[admin1].tasks.length >= 1);
    assert.equal(JSON.stringify(roles[admin1]).includes('answer'), false, 'la respuesta no viaja al cliente');

    // Tarea: en el cuarto equivocado falla, en el correcto con respuesta mala falla, con la buena pasa
    // Todos empiezan en la oficina; las tareas de terminal se validan por comando (sin respuesta fija)
    let task = roles[admin1].tasks.find((t) => t.room !== 'oficina' && t.data.kind !== 'terminal');
    if (!task) {
      // Si le tocaron solo tareas de oficina o de terminal, le damos una de respuesta fija.
      const { TASKS } = await import('../game/tasks.js');
      const me = (await db.listPlayers(code)).find((p) => p.id === admin1);
      await db.updatePlayer(code, admin1, { tasks: [...me.tasks, { id: 'T_FIREWALL', ...TASKS.T_FIREWALL.make(Math.random), done: false }] });
      task = { id: 'T_FIREWALL', room: 'soc' };
    }
    const stored = (await db.listPlayers(code)).find((p) => p.id === admin1).tasks.find((t) => t.id === task.id);
    clients[admin1].send('completeTask', { taskId: task.id, answer: stored.answer });
    assert.equal((await clients[admin1].next('taskResult')).ok, false, 'cuarto equivocado');
    clients[admin1].send('move', { x: 0, z: 0, rot: 0, room: task.room });
    clients[admin1].send('completeTask', { taskId: task.id, answer: 'zzz' });
    assert.equal((await clients[admin1].next('taskResult')).ok, false, 'respuesta mala');
    clients[admin1].send('completeTask', { taskId: task.id, answer: stored.answer });
    assert.equal((await clients[admin1].next('taskResult')).ok, true, 'respuesta buena');
    const progress = await clients[admin2].next('taskProgress', (m) => m.done === 1);
    assert.equal(progress.done, 1);

    // Secuestro: aún en enfriamiento inicial no pasa nada; luego sí
    clients[hackerId].send('move', { x: 9, z: -5, rot: 0, room: 'red' });
    clients[admin2].send('move', { x: 9.5, z: -5, rot: 0, room: 'red' });
    await wait(100);
    clients[hackerId].send('hijack', { targetId: admin2 });
    await wait(100);
    assert.equal((await db.listPlayers(code)).find((p) => p.id === admin2).frozenUntil ?? 0, 0, 'enfriamiento inicial');
    await db.updatePlayer(code, hackerId, { hijackReadyAt: 0 }); // saltar la espera en la prueba
    clients[hackerId].send('hijack', { targetId: admin2 });
    const frozen = await clients[admin1].next('playerFrozen');
    assert.equal(frozen.id, admin2);
    const hr = await clients[hackerId].next('hackerState', (m) => m.compromised === 1);
    assert.equal(hr.compromised, 1);

    // El congelado no puede moverse; otro admin en el cuarto lo reporta
    clients[admin1].send('move', { x: 9, z: -6, rot: 0, room: 'red' });
    await wait(100);
    clients[admin1].send('callMeeting', { reason: 'report', targetId: admin2 });
    const meeting = await clients[admin2].next('meetingStarted');
    assert.equal(meeting.reason, 'report');
    const hijackLine = meeting.logs.find((l) => l.action === 'session hijack');
    assert.ok(hijackLine, 'el log de la reunión trae el secuestro');
    assert.equal(hijackLine.actor, 'BOT-???');
    const hackerIp = (await db.listPlayers(code)).find((p) => p.id === hackerId).ip;
    assert.equal(hijackLine.ip, hackerIp, 'muestra la IP real del hacker');
    assert.ok(meeting.logs.some((l) => l.action === 'enter' && l.target === 'MDF'), 'logs de movimiento');

    // Chat y votos (antes de terminar la discusión no se aceptan)
    clients[admin1].send('chat', { text: 'La IP del hijack es la de alguien...' });
    const chat = await clients[hackerId].next('chatMessage');
    assert.equal(chat.id, admin1);
    clients[admin1].send('vote', { targetId: hackerId });
    await wait(100);
    assert.equal((await db.listVotes(code, meeting.round)).length, 0, 'voto antes de tiempo ignorado');
    await wait(600);
    // admin2 seguía congelado al empezar la reunión: no puede votar (ver rules.test.js).
    assert.deepEqual(meeting.mutedIds, [admin2]);
    clients[admin2].send('vote', { targetId: hackerId });
    assert.match((await clients[admin2].next('error')).message, /secuestrada/);
    // Para seguir probando el despido del hacker, se le devuelve el voto en la prueba.
    const live = await db.getRoom(code);
    await db.updateRoom(code, { meeting: { ...live.meeting, mutedIds: [] } });
    for (const id of [admin1, admin2]) clients[id].send('vote', { targetId: hackerId });
    clients[hackerId].send('vote', { targetId: 'skip' });

    const result = await clients[admin1].next('voteResult');
    assert.equal(result.expelledId, hackerId);
    assert.equal(result.wasHacker, true);
    const over = await clients[admin2].next('gameOver');
    assert.equal(over.winner, 'admins');
    assert.ok(over.clues.length > 0, 'pistas para la pantalla final');

    // Volver a la sala
    a.drain(); // descarta estados viejos que quedaron en la bandeja
    clients[created.you].send('returnToLobby');
    const lobby = await a.next('roomState', (m) => m.status === 'lobby');
    assert.equal(lobby.players.length, 3);

    for (const cl of [a, b, c]) cl.close();
  } finally {
    await server.close();
  }
});

test('la reunión se cierra por tiempo aunque no voten todos', async () => {
  const server = startDevServer(PORT);
  try {
    const a = await client();
    a.send('createRoom', { nickname: 'Ana' });
    const { code } = await a.next('roomState');
    const b = await client();
    b.send('joinRoom', { roomCode: code, nickname: 'Beto' });
    const c = await client();
    c.send('joinRoom', { roomCode: code, nickname: 'Caro' });
    await a.next('roomState', (m) => m.players.length === 3);
    a.send('startGame');
    await a.next('roleAssigned');
    await server.ctx.db.updateRoom(code, { buttonReadyAt: 0 });
    a.send('callMeeting', { reason: 'button' });
    const m = await a.next('meetingStarted');
    a.send('meetingTimeout'); // demasiado pronto: se ignora
    await wait(Math.max(0, m.votingEndsAt - m.now) + 100);
    a.send('meetingTimeout');
    const result = await a.next('voteResult');
    assert.equal(result.expelledId, null, 'sin votos nadie sale');
    for (const cl of [a, b, c]) cl.close();
  } finally {
    await server.close();
  }
});
