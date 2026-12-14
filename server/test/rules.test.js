// Reglas que pidió el equipo después de jugar: botón bloqueado con un ataque en curso,
// el robot con la sesión secuestrada no vota, tareas falsas del hacker (máximo 2) y
// votos que no se mezclan entre una partida y la siguiente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wait, startMatch } from './helpers.js';

process.env.FILL_BOTS = '0';
process.env.MIN_PLAYERS = '2';
process.env.DISCUSSION_S = '0.4';
process.env.VOTING_S = '2';
const { startDevServer } = await import('../local/devServer.js');
const PORT = 18095;

async function setup(port, names = ['Ana', 'Beto', 'Caro', 'Dani']) {
  const server = startDevServer(port);
  const match = await startMatch(port, names);
  const ids = Object.keys(match.roles);
  const hackerId = ids.find((id) => match.roles[id].role === 'hacker');
  const admins = ids.filter((id) => id !== hackerId);
  return { server, db: server.ctx.db, ...match, ids, hackerId, admins };
}

test('con cualquier ataque en curso el botón de emergencia no sirve (reportar sí)', async () => {
  const { server, db, code, clients, hackerId, admins } = await setup(PORT);
  try {
    const [a1, a2] = admins;
    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });
    await db.updateRoom(code, { buttonReadyAt: 0 });
    clients[hackerId].send('sabotage', { type: 'S_PHISHING' }); // no crítico
    const st = await clients[a1].next('sabotageStarted');
    assert.equal(st.sabotage.critical, false);

    clients[a1].send('callMeeting', { reason: 'button' });
    assert.match((await clients[a1].next('error')).message, /ataque en curso/);
    assert.equal((await db.getRoom(code)).status, 'playing');

    // Reportar a un robot desconectado en el piso sigue funcionando aunque haya ataque
    const me = (await db.listPlayers(code)).find((p) => p.id === a1);
    await db.updatePlayer(code, a2, { alive: false, down: true, room: me.room });
    clients[a1].send('callMeeting', { reason: 'report', targetId: a2 });
    const m = await clients[a1].next('meetingStarted');
    assert.equal(m.reason, 'report');
    for (const c of Object.values(clients)) c.close();
  } finally {
    await server.close();
  }
});

test('secuestro remoto: la víctima queda en el piso, pasa a espectador y su chat solo lo leen eliminados', async () => {
  const { server, db, code, clients, hackerId, admins } = await setup(PORT + 1);
  try {
    const [a1, a2, a3] = admins;
    // El hacker está en la oficina y la víctima en el cuarto de red: no hace falta estar cerca
    clients[hackerId].send('move', { x: -4, z: 3, rot: 0, room: 'oficina' });
    clients[a1].send('move', { x: 9, z: -5, rot: 0, room: 'red' });
    await wait(80);
    await db.updatePlayer(code, hackerId, { hijackReadyAt: 0 });
    clients[hackerId].send('hijack', { targetId: a1 });
    const down = await clients[a2].next('playerHijacked');
    assert.equal(down.id, a1);
    const victim = (await db.listPlayers(code)).find((p) => p.id === a1);
    assert.equal(victim.alive, false, 'queda eliminado');
    assert.equal(victim.down, true, 'en el piso, para que lo reporten');
    assert.ok((await db.getRoom(code)).compromised.includes('SW-CORE'), 'compromete el servidor del cuarto de la víctima');
    // El eliminado ya no se mueve ni hace tareas
    clients[a1].send('move', { x: 0, z: 0, rot: 0, room: 'soc' });
    await wait(80);
    assert.equal((await db.listPlayers(code)).find((p) => p.id === a1).room, 'red');

    // Un admin entra al cuarto, lo encuentra y lo reporta
    clients[a2].send('move', { x: 9.4, z: -5.4, rot: 0, room: 'red' });
    await wait(80);
    clients[a2].send('callMeeting', { reason: 'report', targetId: a1 });
    const m = await clients[a1].next('meetingStarted');
    assert.equal(m.reportedId, a1);
    const line = m.logs.find((l) => l.action === 'session hijack');
    const hackerIp = (await db.listPlayers(code)).find((p) => p.id === hackerId).ip;
    assert.equal(line.ip, hackerIp.slice(0, -1) + '*', 'del hacker solo se ve la decena de la IP');
    assert.equal('owner' in line, false, 'el dueño de la línea nunca sale del servidor');
    assert.equal((await db.listPlayers(code)).find((p) => p.id === a1).down, false, 'el cuerpo se retira al reportar');

    // Chat de eliminados: a1 escribe y solo lo ve otro eliminado (él mismo), no los activos
    clients[a1].send('chat', { text: '¡Me secuestraron!' });
    const ghost = await clients[a1].next('chatMessage');
    assert.equal(ghost.ghost, true);
    await wait(150);
    assert.equal(clients[a2].drain().some((x) => x.type === 'chatMessage'), false, 'los activos no leen a los eliminados');

    await wait(500);
    clients[a1].send('vote', { targetId: hackerId });
    clients[a2].send('vote', { targetId: a2 });
    assert.match((await clients[a2].next('error')).message, /ti mismo/);
    // Votan los activos (3): con eso basta para cerrar la reunión
    clients[a2].send('vote', { targetId: hackerId });
    clients[a3].send('vote', { targetId: hackerId });
    clients[hackerId].send('vote', { targetId: 'skip' });
    const vr = await clients[a2].next('voteResult', () => true, 1500);
    assert.equal(vr.expelledId, hackerId);
    assert.equal(vr.counts[hackerId], 2);
    assert.equal(vr.tie, false);
    assert.ok([0, 1, 2].includes(vr.ejectStyle), 'animación de despido elegida por el servidor');
    assert.equal((await db.listVotes(code, m.round)).some((v) => v.voterId === a1), false);
    for (const c of Object.values(clients)) c.close();
  } finally {
    await server.close();
  }
});

test('tareas falsas del hacker: máximo 2, en el log como tarea pero sin progreso; la pista final las delata', async () => {
  const { server, db, code, clients, hackerId, admins } = await setup(PORT + 2, ['Ana', 'Beto', 'Caro']);
  try {
    const hacker = clients[hackerId];
    const before = await db.listPlayers(code);
    const label = before.find((p) => p.id === hackerId).label;

    // Un admin no puede
    clients[admins[0]].send('fakeTask');
    hacker.send('fakeTask');
    const first = await hacker.next('fakeTaskDone');
    assert.equal(first.left, 1);
    hacker.send('fakeTask');
    assert.equal((await hacker.next('fakeTaskDone')).left, 0);
    hacker.send('fakeTask');
    assert.match((await hacker.next('error')).message, /2 tareas falsas/);
    assert.equal((await hacker.next('hackerState', (m) => m.fakeTasksLeft === 0)).fakeTasksLeft, 0);

    const logs = await db.listLogs(code);
    const fake = logs.filter((l) => l.kind === 'task' && l.actor === label);
    assert.equal(fake.length, 2, 'dos líneas «task … done» a nombre del hacker');
    assert.ok(fake.every((l) => /^task T_\w+ done$/.test(l.action)), 'iguales a una tarea real');
    assert.equal(logs.filter((l) => l.kind === 'task').length, 2, 'el admin no pudo dejar una línea falsa');
    const players = await db.listPlayers(code);
    const { taskProgress } = await import('../game/match.js');
    assert.equal(taskProgress(players).done, 0, 'no cuentan para la barra de progreso');

    // Se despide al hacker y la pantalla final explica que eran falsas
    await db.updateRoom(code, { buttonReadyAt: 0 });
    for (const id of Object.keys(clients)) clients[id].send('move', { x: -4, z: 3, rot: 0, room: 'oficina' });
    await wait(80);
    clients[admins[0]].send('callMeeting', { reason: 'button' });
    await hacker.next('meetingStarted');
    await wait(500);
    for (const id of admins) clients[id].send('vote', { targetId: hackerId });
    hacker.send('vote', { targetId: 'skip' });
    const over = await clients[admins[0]].next('gameOver');
    assert.equal(over.winner, 'admins');
    assert.ok(over.clues.some((c) => /eran falsas/.test(c) && c.includes(label)), over.clues.join(' | '));
    assert.equal(over.clues.some((c) => /ninguna tarea registrada/.test(c)), false);
    for (const c of Object.values(clients)) c.close();
  } finally {
    await server.close();
  }
});

test('la segunda partida en la misma sala no reutiliza los votos de la primera', async () => {
  const { server, db, code, host, hostId, clients, hackerId, admins } = await setup(PORT + 3, ['Ana', 'Beto', 'Caro']);
  try {
    const meetingAndVote = async (vote) => {
      await db.updateRoom(code, { buttonReadyAt: 0 });
      for (const id of Object.keys(clients)) clients[id].send('move', { x: -4, z: 3, rot: 0, room: 'oficina' });
      await wait(80);
      host.send('callMeeting', { reason: 'button' });
      const m = await host.next('meetingStarted');
      await wait(500);
      for (const [id, target] of Object.entries(vote)) clients[id].send('vote', { targetId: target });
      return m;
    };
    // Partida 1: todos votan por el hacker
    // (el hacker no puede votar por sí mismo: salta)
    const m1 = await meetingAndVote(Object.fromEntries(Object.keys(clients).map((id) => [id, id === hackerId ? 'skip' : hackerId])));
    await host.next('gameOver');
    host.drain();
    host.send('returnToLobby');
    await host.next('roomState', (m) => m.status === 'lobby');
    host.send('startGame');
    await host.next('roomState', (m) => m.status === 'playing');

    // Partida 2: nadie vota todavía → no hay votos guardados para la nueva ronda
    const m2 = await meetingAndVote({});
    assert.ok(m2.round > m1.round, 'la ronda sigue contando');
    assert.equal((await db.listVotes(code, m2.round)).length, 0);
    host.send('vote', { targetId: 'skip' });
    const cast = await host.next('voteCast', (v) => v.voterId === hostId);
    assert.equal(cast.voterId, hostId, 'el voto se registra y se marca');
    void admins;
    for (const c of Object.values(clients)) c.close();
  } finally {
    await server.close();
  }
});

test('conteo de votos: empate entre robots o contra «saltar» no despide a nadie', async () => {
  const { tallyVotes } = await import('../game/match.js');
  const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, alive: true }));
  const v = (pairs) => pairs.map(([voterId, targetId]) => ({ voterId, targetId }));
  let r = tallyVotes(v([['a', 'b'], ['b', 'a'], ['c', 'skip']]), players);
  assert.equal(r.tie, true);
  assert.equal(r.expelledId, null);
  r = tallyVotes(v([['a', 'b'], ['c', 'skip']]), players);
  assert.equal(r.tie, true, 'empate contra saltar');
  r = tallyVotes(v([['a', 'b'], ['c', 'b'], ['d', 'skip']]), players);
  assert.equal(r.tie, false);
  assert.equal(r.expelledId, 'b');
  r = tallyVotes([], players);
  assert.equal(r.tie, false, 'sin votos no es empate');
});
