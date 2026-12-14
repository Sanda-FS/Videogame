// Bots: completan la sala, se mueven con rutas y hablan y votan en la reunión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { client, wait } from './helpers.js';

process.env.FILL_BOTS = '4';
process.env.MIN_PLAYERS = '1';
process.env.DISCUSSION_S = '3';
process.env.VOTING_S = '5';
const { startDevServer } = await import('../local/devServer.js');
const PORT = 18083;

test('una persona + 3 bots: rutas, logs de movimiento, chat y votos de los bots', async () => {
  const server = startDevServer(PORT);
  const { db } = server.ctx;
  const ticker = { on: true };
  try {
    const a = await client(PORT);
    a.send('createRoom', { nickname: 'Ana' });
    const { code, you } = await a.next('roomState');

    // El host puede agregar y quitar bots en el lobby
    a.send('addBot');
    assert.equal((await a.next('roomState', (m) => m.players.length === 2)).players[1].isBot, true);
    a.send('removeBot');
    await a.next('roomState', (m) => m.players.length === 1);

    a.send('startGame');
    const st = await a.next('roomState', (m) => m.status === 'playing');
    assert.equal(st.players.length, 4, 'se completa con bots hasta 4');
    assert.equal(st.players.filter((p) => p.isBot).length, 3);
    const role = await a.next('roleAssigned');

    // El host manda tick cada 250 ms (en el juego es cada segundo)
    (async () => {
      while (ticker.on) {
        a.send('tick');
        await wait(250);
      }
    })();

    const plan = await a.next('botPlan', () => true, 8000);
    assert.ok(plan.points.length >= 2, 'ruta con puntos');
    assert.ok(plan.points.every((p, i) => i === 0 || p.t >= plan.points[i - 1].t), 'horas crecientes');

    // Esperar a que algún bot entre a otro cuarto (log "enter")
    let enters = [];
    for (let i = 0; i < 40 && !enters.length; i++) {
      await wait(250);
      enters = (await db.listLogs(code)).filter((l) => l.kind === 'enter');
    }
    assert.ok(enters.length > 0, 'los bots dejan logs de movimiento');

    // Si la partida sigue, convocar una reunión con el botón
    const meta = await db.getRoom(code);
    if (meta.status === 'playing') {
      await db.updateRoom(code, { buttonReadyAt: 0, sabotage: null });
      await db.updatePlayer(code, you, { room: 'oficina', frozenUntil: 0 });
      a.send('callMeeting', { reason: 'button' });
    }
    const m = await a.next('meetingStarted', () => true, 3000).catch(() => null);
    console.log('[bots.test] reunión:', m ? 'sí' : 'no (la partida ya había terminado)');
    if (m) {
      const chat = await a.next('chatMessage', (c) => c.id.startsWith('bot-'), 6000);
      assert.ok(chat.text.length > 3, 'un bot opina en el chat');
      await wait(3100 - (Date.now() - m.now));
      a.send('vote', { targetId: 'skip' });
      void role;
      const vr = await a.next('voteResult', () => true, 8000);
      assert.ok('expelledId' in vr, 'la reunión se resuelve con los votos de los bots');
      console.log('[bots.test] chat:', chat.text, '· votos:', JSON.stringify(vr.counts));
    }
  } finally {
    ticker.on = false;
    await server.close();
  }
});

test('un bot con la sesión secuestrada no opina ni vota; los demás votan lo que dijeron', async () => {
  const server = startDevServer(PORT + 10);
  const { db } = server.ctx;
  const ticker = { on: true };
  try {
    const a = await client(PORT + 10);
    a.send('createRoom', { nickname: 'Ana' });
    const { code, you } = await a.next('roomState');
    a.send('startGame');
    await a.next('roomState', (m) => m.status === 'playing');
    const bots = (await db.listPlayers(code)).filter((p) => p.isBot);
    const frozen = bots.find((b) => b.role !== 'hacker');
    await db.updatePlayer(code, frozen.id, { frozenUntil: Date.now() + 60_000 });
    await db.updateRoom(code, { buttonReadyAt: 0, sabotage: null });
    await db.updatePlayer(code, you, { room: 'oficina', frozenUntil: 0 });
    a.send('callMeeting', { reason: 'button' });
    const m = await a.next('meetingStarted');
    assert.deepEqual(m.mutedIds, [frozen.id]);
    (async () => {
      while (ticker.on) {
        a.send('tick');
        await wait(250);
      }
    })();
    await wait(3100 - (Date.now() - m.now));
    a.send('vote', { targetId: 'skip' });
    const vr = await a.next('voteResult', () => true, 8000);
    const chats = a.all('chatMessage');
    const casts = a.all('voteCast').map((v) => v.voterId);
    assert.equal(chats.some((c) => c.id === frozen.id), false, 'el congelado no escribe');
    assert.equal(casts.includes(frozen.id), false, 'el congelado no vota');
    const others = bots.filter((b) => b.id !== frozen.id).map((b) => b.id);
    for (const id of others) assert.ok(casts.includes(id), `el bot ${id} votó y quedó marcado`);
    const total = Object.values(vr.counts).reduce((n, k) => n + k, 0);
    assert.equal(total, 3, 'votan el humano y los 2 bots que no estaban congelados');
    // Lo que dice cada bot coincide con su voto: si dice que salta, su voto es «saltar»
    const votes = await db.listVotes(code, m.round);
    for (const c of chats) {
      const v = votes.find((x) => x.voterId === c.id);
      if (/salt|no voto a nadie|nada raro|mis tareas|nada que decir/i.test(c.text)) assert.equal(v.targetId, 'skip', c.text);
      else assert.notEqual(v.targetId, 'skip', c.text);
    }
  } finally {
    ticker.on = false;
    await server.close();
  }
});
