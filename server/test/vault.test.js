// Bóveda de credenciales: rotar una llave sin tirar el servicio y encontrar el permiso que sobra.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, wait } from './helpers.js';

process.env.FILL_BOTS = '0';
process.env.MIN_PLAYERS = '2';
const { startDevServer } = await import('../local/devServer.js');
const { TASKS, IMPLEMENTED_TASKS } = await import('../game/tasks.js');
const { ROTATE_ORDER } = await import('../game/vault.js');
const { ROOMS } = await import('../game/logs.js');
const PORT = 18091;
const T = TASKS.T_VAULT;

const makeMode = (mode) => {
  for (;;) {
    const made = T.make(Math.random);
    if (made.data.mode === mode) return { ...made, data: made.data };
  }
};

test('la tarea y el cuarto existen (con su servidor VAULT-HSM)', () => {
  assert.ok(IMPLEMENTED_TASKS.includes('T_VAULT'));
  assert.equal(T.room, 'boveda');
  assert.equal(ROOMS.boveda.server, 'VAULT-HSM');
});

test('rotar: una credencial con alerta y el orden genera → actualiza → prueba → revoca', () => {
  for (let i = 0; i < 50; i++) {
    const m = makeMode('rotate');
    const alerts = m.data.secrets.filter((s) => s.status.startsWith('⚠'));
    assert.equal(alerts.length, 1, 'solo una credencial tiene alerta');
    assert.equal(m.answer, `${alerts[0].id}|${ROTATE_ORDER}`);
    assert.equal(m.data.steps.length, 4);
    assert.ok(!JSON.stringify(m.data).includes(ROTATE_ORDER), 'al cliente no le llega el orden');
    const task = { data: m.data, answer: m.answer, why: m.why };
    const healthy = m.data.secrets.find((s) => s.id !== alerts[0].id).id;
    assert.match(T.explain(task, `${healthy}|${ROTATE_ORDER}`), /no tiene alertas/);
    assert.match(T.explain(task, `${alerts[0].id}|g>r>u>v`), /se cayó/);
    assert.match(T.explain(task, `${alerts[0].id}|u>g>v>r`), /todavía no existe/);
    assert.match(T.explain(task, `${alerts[0].id}|g>u>r>v`), /sin probar/);
  }
});

test('permisos: uno sobra; quitar uno necesario explica qué se rompió', () => {
  for (let i = 0; i < 50; i++) {
    const m = makeMode('perms');
    assert.equal(m.data.grants.length, 5);
    assert.ok(m.data.grants.every((g) => !('broke' in g) && !('extra' in g)), 'al cliente no le llega la respuesta');
    const task = { data: m.data, answer: m.answer, why: m.why };
    const needed = m.data.grants.filter((g) => g.id !== m.answer);
    assert.equal(needed.length, 4);
    for (const g of needed) assert.match(T.explain(task, g.id), /Rompiste algo/);
    const keys = m.data.grants.map((g) => `${g.who}|${g.resource}`);
    assert.equal(new Set(keys).size, 5, 'sin filas repetidas');
  }
});

test('en partida: la explicación llega al fallar y se completa con la respuesta correcta', async () => {
  const server = startDevServer(PORT);
  const { db } = server.ctx;
  try {
    const host = await client(PORT);
    host.send('createRoom', { nickname: 'Ana' });
    const created = await host.next('roomState');
    const guest = await client(PORT);
    guest.send('joinRoom', { roomCode: created.code, nickname: 'Beto' });
    await host.next('roomState', (m) => m.players.length === 2);
    host.send('startGame');
    await host.next('roleAssigned');
    const code = created.code;
    const players = await db.listPlayers(code);
    const hackerId = players.find((p) => p.role === 'hacker').id;
    const admin = hackerId === created.you ? guest : host;
    const adminId = players.find((p) => p.id !== hackerId).id;

    const made = makeMode('rotate');
    const t = { id: 'T_VAULT', data: made.data, answer: made.answer, why: made.why, done: false };
    const me = (await db.listPlayers(code)).find((p) => p.id === adminId);
    await db.updatePlayer(code, adminId, { tasks: [...me.tasks.filter((x) => x.id !== 'T_VAULT'), t] });
    admin.send('move', { x: 8.4, z: -14.5, rot: 0, room: 'boveda' });
    await wait(50);

    const secret = made.answer.split('|')[0];
    admin.send('completeTask', { taskId: 'T_VAULT', answer: `${secret}|g>r>u>v` });
    const fail = await admin.next('taskResult', (m) => m.taskId === 'T_VAULT');
    assert.equal(fail.ok, false);
    assert.match(fail.reason, /se cayó/);

    admin.send('completeTask', { taskId: 'T_VAULT', answer: made.answer });
    const ok = await admin.next('taskResult', (m) => m.taskId === 'T_VAULT');
    assert.equal(ok.ok, true, ok.reason);
    host.close();
    guest.close();
  } finally {
    server.close();
  }
});
