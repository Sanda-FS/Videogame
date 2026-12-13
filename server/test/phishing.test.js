// Phishing con variantes: plantillas con pistas, revisión al responder y otros correos al fallar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, wait } from './helpers.js';

process.env.FILL_BOTS = '0';
process.env.MIN_PLAYERS = '2';
const { startDevServer } = await import('../local/devServer.js');
const { TASKS } = await import('../game/tasks.js');
const { makePhishEmail, makeLegitEmail, makeInbox } = await import('../game/phishing.js');
const PORT = 18090;

test('plantillas: cada correo trae pistas que aparecen tal cual en el texto', () => {
  const kinds = new Set();
  for (let i = 0; i < 400; i++) {
    const m = makePhishEmail();
    kinds.add(m.kind);
    const all = `${m.from}\n${m.subject}\n${m.body}`;
    assert.ok(m.clues.length >= 3, `${m.kind}: al menos 3 pistas`);
    for (const c of m.clues) assert.ok(all.includes(c.text) && c.why, `${m.kind}: pista «${c.text}»`);
    assert.ok(!m.from.endsWith('@intruso.local>'), 'el phishing no viene del dominio real');
  }
  assert.ok(kinds.size >= 6, 'salen todos los tipos de engaño');
  for (let i = 0; i < 100; i++) {
    const m = makeLegitEmail();
    assert.match(m.from, /@intruso\.local>$/);
    assert.ok(m.clues.length >= 2);
  }
  const inbox = makeInbox(Math.random, 3, 2);
  assert.equal(inbox.length, 3);
  assert.equal(inbox.filter((m) => m.phish).length, 2);
  assert.equal(new Set(inbox.map((m) => m.subject)).size, 3, 'sin asuntos repetidos');
});

test('revisar correo: al fallar llegan las pistas y otros correos; al acertar, la revisión', async () => {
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
    const hacker = hackerId === created.you ? host : guest;
    const adminId = players.find((p) => p.id !== hackerId).id;

    const made = TASKS.T_PHISH_CHECK.make(Math.random);
    assert.ok(made.data.emails.every((m) => !('phish' in m) && !('clues' in m)), 'al cliente no le llegan respuesta ni pistas');
    const t = { id: 'T_PHISH_CHECK', data: made.data, answer: made.answer, review: made.review, done: false };
    const me = (await db.listPlayers(code)).find((p) => p.id === adminId);
    await db.updatePlayer(code, adminId, { tasks: [...me.tasks.filter((x) => x.id !== 'T_PHISH_CHECK'), t] });
    admin.send('move', { x: -6, z: 1.5, rot: 0, room: 'oficina' });
    await wait(50);

    // Todo al revés: falla, llegan las pistas de esos correos y otros nuevos
    const wrong = made.answer.replace(/:p/g, ':x').replace(/:l/g, ':p').replace(/:x/g, ':l');
    admin.send('completeTask', { taskId: 'T_PHISH_CHECK', answer: wrong });
    const fail = await admin.next('taskResult', (m) => m.taskId === 'T_PHISH_CHECK');
    assert.equal(fail.ok, false);
    assert.deepEqual(Object.keys(fail.review).sort(), ['e1', 'e2', 'e3']);
    assert.ok(fail.next?.data?.emails?.length === 3, 'otros correos para volver a intentar');

    // Con la respuesta de los correos nuevos se completa y también llega la revisión
    const saved = (await db.listPlayers(code)).find((p) => p.id === adminId).tasks.find((x) => x.id === 'T_PHISH_CHECK');
    assert.notEqual(saved.answer, undefined);
    admin.send('completeTask', { taskId: 'T_PHISH_CHECK', answer: saved.answer });
    const ok = await admin.next('taskResult', (m) => m.taskId === 'T_PHISH_CHECK');
    assert.equal(ok.ok, true, ok.reason);
    assert.ok(ok.review, 'la revisión llega al acertar');

    // Sabotaje de phishing: quien lo reporta ve las pistas, y queda para la pantalla final
    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });
    hacker.send('sabotage', { type: 'S_PHISHING' });
    const started = await admin.next('sabotageStarted');
    assert.ok(!('clues' in started.sabotage.data.email), 'el sabotaje no manda las pistas antes de tiempo');
    admin.send('fixSabotage', { type: 'S_PHISHING', consoleId: 'T_PHISH_CHECK', answer: 'phish' });
    const fixed = await admin.next('taskResult', (m) => m.taskId === 'S_PHISHING');
    assert.equal(fixed.ok, true);
    assert.ok(fixed.review.clues.length >= 3);
    const room = await db.getRoom(code);
    assert.equal(room.phishLessons.length, 1, 'el correo queda para el repaso final');
    host.close();
    guest.close();
  } finally {
    server.close();
  }
});
