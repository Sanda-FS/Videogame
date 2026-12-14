// La entrada de Lambda (lambda.js) con db/dynamo.js sobre el DynamoDB falso.
// Aquí los mensajes SÍ llegan al mismo tiempo (como en AWS): el candado por sala debe evitar
// que dos jugadores que entran a la vez queden con el mismo color o asiento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLambdaHandler } from '../lambda.js';
import { createDynamoDb } from '../db/dynamo.js';
import { createFakeDynamo } from '../local/fakeDynamo.js';

function setup() {
  const fake = createFakeDynamo({ pageSize: 3 }); // páginas chicas: también prueba la paginación
  const db = createDynamoDb({ client: fake, table: 'IntrusoGame' });
  const inbox = new Map(); // connectionId -> mensajes recibidos
  const send = async (id, payload) => {
    if (!inbox.has(id)) inbox.set(id, []);
    inbox.get(id).push(payload);
  };
  const handler = createLambdaHandler({ db, send });
  const ev = (connectionId, routeKey, body) => ({
    requestContext: { connectionId, routeKey, domainName: 'x.execute-api.local', stage: 'prod' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const last = (id, type) => (inbox.get(id) ?? []).filter((m) => m.type === type).at(-1);
  return { fake, db, handler, ev, last };
}

test('lambda: entrar varios a la vez no repite colores y el candado se libera', async () => {
  const { fake, db, handler, ev, last } = setup();
  for (const id of ['h', 'a', 'b', 'c', 'd']) assert.equal((await handler(ev(id, '$connect'))).statusCode, 200);

  await handler(ev('h', '$default', { action: 'createRoom', nickname: 'Host', mode: 'intruso' }));
  const code = last('h', 'roomState').code;
  assert.match(code, /^[A-Z]{4}$/);

  // Cuatro jugadores entran exactamente al mismo tiempo
  await Promise.all(['a', 'b', 'c', 'd'].map((id) => handler(ev(id, '$default', { action: 'joinRoom', roomCode: code, nickname: id }))));
  const players = await db.listPlayers(code);
  assert.equal(players.length, 5);
  assert.equal(new Set(players.map((p) => p.color)).size, 5, 'cada quien su color');
  assert.equal(last('h', 'roomState').players.length, 5, 'el anfitrión ve a todos');

  // El movimiento no toma candado; en la sala de espera nadie se mueve (no se reenvía)
  await handler(ev('a', '$default', { action: 'move', x: 1, z: 2, rot: 0, room: 'oficina' }));
  assert.equal(last('h', 'playerMoved'), undefined, 'en el lobby no se camina');

  assert.ok(![...fake.items.keys()].some((k) => k.endsWith('\u0000LOCK')), 'no queda ningún candado puesto');

  // Mensajes inválidos o enormes no rompen nada
  assert.equal((await handler({ ...ev('a', '$default'), body: 'x'.repeat(5000) })).statusCode, 413);
  assert.equal((await handler({ ...ev('a', '$default'), body: '{no es json' })).statusCode, 200);
  assert.match(last('a', 'error').message, /JSON/);

  // Todos se van (también al mismo tiempo): la sala y sus filas desaparecen
  await Promise.all(['h', 'a', 'b', 'c', 'd'].map((id) => handler(ev(id, '$disconnect'))));
  assert.equal(await db.getRoom(code), null);
  assert.equal(fake.items.size, 0, 'no queda basura en la tabla');
});

test('dynamo: votos únicos, logs en orden y parches que quitan campos', async () => {
  const { db } = setup();
  await db.putRoom({ code: 'ABCD', status: 'lobby', meeting: { round: 1 }, sabotage: null });
  await db.updateRoom('ABCD', { status: 'meeting', sabotage: undefined, compromised: [] });
  assert.deepEqual(await db.getRoom('ABCD'), { code: 'ABCD', status: 'meeting', meeting: { round: 1 }, compromised: [] });
  await db.updateRoom('ZZZZ', { status: 'x' }); // no existe: no hace nada (como memory.js)
  assert.equal(await db.getRoom('ZZZZ'), null);

  assert.equal(await db.putVote('ABCD', 1, 'p1', 'p2'), true);
  assert.equal(await db.putVote('ABCD', 1, 'p1', 'p3'), false, 'un voto por ronda');
  assert.equal(await db.putVote('ABCD', 2, 'p1', 'p3'), true);
  assert.deepEqual(await db.listVotes('ABCD', 1), [{ voterId: 'p1', targetId: 'p2' }]);

  for (const t of [50, 10, 30, 20, 40, 60, 70]) await db.putLog('ABCD', { id: `id${t}`, t, actor: 'x' });
  assert.deepEqual((await db.listLogs('ABCD')).map((l) => l.t), [10, 20, 30, 40, 50, 60, 70]);
  assert.deepEqual((await db.listLogs('ABCD', 3)).map((l) => l.t), [50, 60, 70], 'las más recientes');
  await db.deleteLogs('ABCD', ['id20', 'id60']);
  assert.deepEqual((await db.listLogs('ABCD')).map((l) => l.t), [10, 30, 40, 50, 70]);
  await db.clearLogs('ABCD');
  assert.deepEqual(await db.listLogs('ABCD'), []);
});
