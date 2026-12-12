// Modo Defensa, sabotajes del site (dispositivo intruso, refrigeración) y tareas de terminal Linux.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, wait } from './helpers.js';

process.env.FILL_BOTS = '0';
process.env.MIN_PLAYERS = '2';
process.env.FIRST_ATTACK_S = '1';
process.env.DEFENSE_S = '3';
const { startDevServer } = await import('../local/devServer.js');
const { TASKS } = await import('../game/tasks.js');
const PORT = 18084;

async function room(mode) {
  const host = await client(PORT);
  host.send('createRoom', { nickname: 'Ana', mode });
  const created = await host.next('roomState');
  const guest = await client(PORT);
  guest.send('joinRoom', { roomCode: created.code, nickname: 'Beto' });
  await host.next('roomState', (m) => m.players.length === 2);
  host.send('startGame');
  const state = await host.next('roomState', (m) => m.status === 'playing');
  const roles = [await host.next('roleAssigned'), await guest.next('roleAssigned')];
  return { host, guest, code: created.code, hostId: created.you, guestId: state.players.find((p) => p.id !== created.you).id, state, roles };
}

test('modo Defensa: sin hacker, ataques externos y victoria al resistir', async () => {
  const server = startDevServer(PORT);
  const { db } = server.ctx;
  try {
    const { host, guest, code, state, roles } = await room('defensa');
    assert.equal(state.mode, 'defensa');
    assert.ok(state.endsAt > Date.now(), 'el turno tiene fin');
    assert.deepEqual(roles.map((r) => r.role), ['admin', 'admin'], 'todos son admins');

    // No hay reuniones
    host.send('callMeeting', { reason: 'button' });
    assert.match((await host.next('error')).message, /Defensa/);

    // El director lanza un ataque externo con el tick del host
    await wait(1100);
    host.send('tick');
    const attack = await guest.next('sabotageStarted');
    assert.equal(attack.wave, 1);
    const logs = await db.listLogs(code);
    assert.ok(logs.some((l) => l.actor === 'INTERNET' && l.kind === 'sabotage'), 'el log muestra al atacante externo');

    // Al cumplirse el turno ganan los admins
    await db.updateRoom(code, { sabotage: null });
    await wait(2100);
    host.send('tick');
    const over = await host.next('gameOver');
    assert.equal(over.winner, 'admins');
    assert.match(over.reason, /Resistieron/);
    host.close();
    guest.close();
  } finally {
    server.close();
  }
});

test('dispositivo intruso: se busca rack por rack; tarea de terminal acepta el comando correcto', async () => {
  const server = startDevServer(PORT + 1);
  const { db } = server.ctx;
  try {
    const host = await client(PORT + 1);
    host.send('createRoom', { nickname: 'Ana' });
    const created = await host.next('roomState');
    const guest = await client(PORT + 1);
    guest.send('joinRoom', { roomCode: created.code, nickname: 'Beto' });
    await host.next('roomState', (m) => m.players.length === 2);
    host.send('startGame');
    const roles = { [created.you]: await host.next('roleAssigned') };
    const code = created.code;
    const players = await db.listPlayers(code);
    const hackerId = players.find((p) => p.role === 'hacker').id;
    const admin = hackerId === created.you ? guest : host;
    const hacker = hackerId === created.you ? host : guest;
    const adminId = players.find((p) => p.id !== hackerId).id;

    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });
    hacker.send('sabotage', { type: 'S_ROGUE' });
    const started = await admin.next('sabotageStarted');
    const { spot } = started.sabotage.data;
    const wrong = started.sabotage.consoles.find((c) => c !== spot);
    admin.send('move', { x: 0, z: -5, rot: 0, room: 'servidores' });
    await wait(50);
    admin.send('fixSabotage', { type: 'S_ROGUE', consoleId: wrong, answer: wrong });
    assert.match((await admin.next('taskResult')).reason, /Nada raro/);
    admin.send('fixSabotage', { type: 'S_ROGUE', consoleId: spot, answer: spot });
    const ended = await admin.next('sabotageEnded');
    assert.equal(ended.fixed, true, 'encontrar el dispositivo resuelve el sabotaje');

    // Tarea de terminal: el comando se valida en el servidor (PID sacado de la salida de top)
    const made = TASKS.T_MINER.make(Math.random);
    const pid = made.data.commands.top[1].trim().split(/\s+/)[0];
    const t = { id: 'T_MINER', data: made.data, answer: null, accept: made.accept, done: false };
    const me = (await db.listPlayers(code)).find((p) => p.id === adminId);
    await db.updatePlayer(code, adminId, { tasks: [...me.tasks.filter((x) => x.id !== 'T_MINER'), t] });
    admin.send('completeTask', { taskId: 'T_MINER', answer: 'sudo rm -rf /' });
    assert.match((await admin.next('taskResult')).reason, /comando/);
    admin.send('completeTask', { taskId: 'T_MINER', answer: `sudo  kill -9 ${pid}` });
    const res = await admin.next('taskResult', (m) => m.taskId === 'T_MINER');
    assert.equal(res.ok, true, `kill del minero: ${res.reason}`);
    void roles;
    host.close();
    guest.close();
  } finally {
    server.close();
  }
});

test('sala de espera: el anfitrión cambia el modo y salir libera la conexión', async () => {
  const server = startDevServer(PORT + 2);
  try {
    const host = await client(PORT + 2);
    host.send('createRoom', { nickname: 'Ana', mode: 'intruso' });
    const created = await host.next('roomState');
    const guest = await client(PORT + 2);
    guest.send('joinRoom', { roomCode: created.code, nickname: 'Beto' });
    await host.next('roomState', (m) => m.players.length === 2);

    guest.send('setMode', { mode: 'defensa' });
    assert.match((await guest.next('error')).message, /anfitrión/);
    host.send('setMode', { mode: 'defensa' });
    assert.equal((await guest.next('roomState', (m) => m.mode === 'defensa')).mode, 'defensa');

    // El anfitrión sale: Beto queda de anfitrión; Ana puede crear otra sala con la misma conexión
    host.send('leaveRoom');
    assert.equal((await host.next('leftRoom')).code, created.code);
    const after = await guest.next('roomState', (m) => m.players.length === 1);
    assert.equal(after.hostId, after.you);
    host.send('createRoom', { nickname: 'Ana', mode: 'visita' });
    const again = await host.next('roomState', (m) => m.code !== created.code);
    assert.equal(again.mode, 'intruso', 'visita no es un modo en línea');
    host.close();
    guest.close();
  } finally {
    server.close();
  }
});
