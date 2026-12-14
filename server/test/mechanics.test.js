// Sabotajes y borrar logs (sin bots).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, wait, startMatch } from './helpers.js';

process.env.FILL_BOTS = '0';
process.env.MIN_PLAYERS = '2';
const { startDevServer } = await import('../local/devServer.js');
const PORT = 18081;

test('sabotajes: puerto 23, servidor web caído y sabotaje crítico vencido', async () => {
  const server = startDevServer(PORT);
  const { db } = server.ctx;
  try {
    const { host, code, clients, roles } = await startMatch(PORT, ['Ana', 'Beto', 'Caro']);
    const ids = Object.keys(roles);
    const hackerId = ids.find((id) => roles[id].role === 'hacker');
    const [a1, a2] = ids.filter((id) => id !== hackerId);
    const hacker = clients[hackerId];

    // En enfriamiento inicial no deja sabotear
    hacker.send('sabotage', { type: 'S_PORT_OPEN' });
    assert.match((await hacker.next('error')).message, /recargando/);
    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });

    // Puerto 23: se arregla en el SOC bloqueando la regla correcta
    hacker.send('sabotage', { type: 'S_PORT_OPEN' });
    const started = await clients[a1].next('sabotageStarted');
    assert.equal(started.sabotage.type, 'S_PORT_OPEN');
    assert.equal(JSON.stringify(started).includes('answer'), false, 'la respuesta no viaja');
    assert.ok(started.sabotage.data.rules.some((r) => r.port === 23));
    hacker.send('sabotage', { type: 'S_WEB_DOWN' });
    assert.match((await hacker.next('error')).message, /en curso/);

    clients[a1].send('fixSabotage', { type: 'S_PORT_OPEN', consoleId: 'T_FIREWALL', answer: 'r1' });
    assert.equal((await clients[a1].next('taskResult')).ok, false, 'fuera del SOC no se puede');
    clients[a1].send('move', { x: 5.5, z: 1.5, rot: 0, room: 'soc' });
    await wait(50);
    const telnet = started.sabotage.data.rules.find((r) => r.port === 23);
    const wrong = started.sabotage.data.rules.find((r) => r.port !== 23);
    clients[a1].send('fixSabotage', { type: 'S_PORT_OPEN', consoleId: 'T_FIREWALL', answer: wrong.id });
    assert.equal((await clients[a1].next('taskResult')).ok, false, 'regla equivocada');
    clients[a1].send('fixSabotage', { type: 'S_PORT_OPEN', consoleId: 'T_FIREWALL', answer: telnet.id });
    const ended = await clients[a2].next('sabotageEnded');
    assert.equal(ended.fixed, true);
    assert.equal(ended.by, a1);
    const hs = await hacker.next('hackerState', (m) => m.sabotageReadyAt > Date.now() + 30_000);
    assert.ok(hs, 'el enfriamiento del sabotaje empieza al terminar');

    // Servidor web caído: hacen falta dos robots en consolas distintas
    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });
    hacker.send('sabotage', { type: 'S_WEB_DOWN' });
    await clients[a1].next('sabotageStarted', (m) => m.sabotage.type === 'S_WEB_DOWN');
    for (const id of [a1, a2]) clients[id].send('move', { x: 0, z: -6, rot: 0, room: 'servidores' });
    await wait(50);
    clients[a1].send('fixSabotage', { type: 'S_WEB_DOWN', consoleId: 'SRV-WEB' });
    assert.equal((await clients[a1].next('taskResult', (m) => m.taskId === 'S_WEB_DOWN')).hold, true, 'solo uno no alcanza');
    clients[a2].send('fixSabotage', { type: 'S_WEB_DOWN', consoleId: 'SRV-WEB' });
    assert.match((await clients[a2].next('taskResult', (m) => m.taskId === 'S_WEB_DOWN')).reason, /ya sostiene/, 'la misma consola no cuenta dos veces');
    clients[a2].send('fixSabotage', { type: 'S_WEB_DOWN', consoleId: 'T_RESTART' });
    assert.equal((await host.next('sabotageEnded', (m) => m.sabotageType === 'S_WEB_DOWN')).fixed, true);

    // El botón de emergencia no funciona durante un sabotaje crítico
    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });
    hacker.send('sabotage', { type: 'S_WEB_DOWN' });
    await clients[a1].next('sabotageStarted', (m) => m.sabotage.type === 'S_WEB_DOWN');
    for (const id of [a1, a2]) clients[id].send('move', { x: -4, z: 3, rot: 0, room: 'oficina' });
    await db.updateRoom(code, { buttonReadyAt: 0 });
    await wait(50);
    clients[a1].send('callMeeting', { reason: 'button' });
    assert.match((await clients[a1].next('error')).message, /sabotaje/);

    // Si se vence, gana el hacker (lo detecta el tick del host)
    const meta = await db.getRoom(code);
    await db.updateRoom(code, { sabotage: { ...meta.sabotage, deadline: Date.now() - 1 } });
    host.send('tick');
    const over = await clients[a2].next('gameOver');
    assert.equal(over.winner, 'hacker');
    assert.match(over.reason, /sabotaje/);
    assert.ok(over.clues.some((c) => c.includes('sabotaje')), 'la pista final menciona el sabotaje');
    for (const c of Object.values(clients)) c.close();
  } finally {
    await server.close();
  }
});

test('borrar logs deja un [LOG PURGED] y el phishing vencido compromete SRV-MAIL', async () => {
  const server = startDevServer(PORT + 1);
  const { db } = server.ctx;
  try {
    const { host, code, clients, roles } = await startMatch(PORT + 1, ['Ana', 'Beto', 'Caro']);
    const ids = Object.keys(roles);
    const hackerId = ids.find((id) => roles[id].role === 'hacker');
    const hacker = clients[hackerId];
    const me = (await db.listPlayers(code)).find((p) => p.id === hackerId);

    for (const [x, room] of [[0, 'servidores'], [10, 'red'], [-10, 'respaldos'], [0, 'servidores']]) {
      hacker.send('move', { x, z: -5, rot: 0, room });
      await wait(30);
    }
    // Espera a que se procesen los 4 movimientos (con DynamoDB tarda un poco más que en memoria)
    let before = 0;
    for (let t = 0; t < 40 && before < 4; t++) {
      before = (await db.listLogs(code)).filter((l) => l.ip === me.ip).length;
      if (before < 4) await wait(50);
    }
    assert.equal(before, 4);

    hacker.send('wipeLogs');
    assert.match((await hacker.next('error')).message, /recargando/);
    await db.updatePlayer(code, hackerId, { wipeReadyAt: 0 });
    hacker.send('wipeLogs');
    await hacker.next('notice');
    const logs = await db.listLogs(code);
    assert.equal(logs.filter((l) => l.ip === me.ip).length, 1, 'borra sus últimas 3');
    assert.equal(logs.filter((l) => l.kind === 'purge').length, 1, 'queda la alerta [LOG PURGED]');
    assert.ok((await hacker.next('hackerState', (m) => m.wipeReadyAt > Date.now())).wipeReadyAt);

    // Phishing: si nadie lo reporta, el hacker roba credenciales de SRV-MAIL
    await db.updatePlayer(code, hackerId, { sabotageReadyAt: 0 });
    hacker.send('sabotage', { type: 'S_PHISHING' });
    const st = await host.next('sabotageStarted');
    assert.ok(st.sabotage.data.email.subject, 'llega el correo falso');
    assert.equal(st.sabotage.critical, false);
    const meta = await db.getRoom(code);
    await db.updateRoom(code, { sabotage: { ...meta.sabotage, deadline: Date.now() - 1 } });
    host.send('tick');
    const ended = await host.next('sabotageEnded');
    assert.equal(ended.fixed, false);
    assert.equal(ended.compromised, 1);
    assert.deepEqual((await db.getRoom(code)).compromised, ['SRV-MAIL']);
    for (const c of Object.values(clients)) c.close();
  } finally {
    await server.close();
  }
});
