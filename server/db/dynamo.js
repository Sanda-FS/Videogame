// Base de datos en DynamoDB para AWS: misma interfaz que db/memory.js.
// Tabla única (por defecto IntrusoGame) con llave PK + SK:
//   ROOM#<code> / META              datos de la sala
//   ROOM#<code> / PLAYER#<id>       cada jugador (humano o bot)
//   ROOM#<code> / LOG#<t>#<id>      líneas del log de red (ordenadas por hora)
//   ROOM#<code> / VOTE#<round>#<id> un voto por jugador y ronda (escritura condicional)
//   ROOM#<code> / LOCK              candado para atender un mensaje a la vez por sala
//   CONN#<connectionId> / META      a qué sala y jugador pertenece una conexión
// Los objetos del juego se guardan completos en el atributo `data`; `ttl` (arriba) hace que
// DynamoDB borre solo las salas viejas.
import { BatchWriteCommand, DeleteCommand, GetCommand, PutCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const ROOM_TTL_S = 3 * 60 * 60; // 3 h: de sobra para una partida
const roomKey = (code) => `ROOM#${code}`;
const pad = (t) => String(Math.max(0, Math.floor(t))).padStart(15, '0');
const ttl = () => Math.floor(Date.now() / 1000) + ROOM_TTL_S;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createDynamoDb({ client, table = process.env.TABLE_NAME || 'IntrusoGame' }) {
  const get = async (PK, SK) => (await client.send(new GetCommand({ TableName: table, Key: { PK, SK } }))).Item ?? null;
  const put = (PK, SK, data) => client.send(new PutCommand({ TableName: table, Item: { PK, SK, data, ttl: ttl() } }));
  const del = (PK, SK) => client.send(new DeleteCommand({ TableName: table, Key: { PK, SK } }));

  // Todas las filas de una sala que empiezan con `prefix` (con paginación)
  async function query(code, prefix, { newestFirst = false, limit } = {}) {
    const items = [];
    let ExclusiveStartKey;
    do {
      const res = await client.send(
        new QueryCommand({
          TableName: table,
          // Sin prefijo = todas las filas de la sala (begins_with no acepta texto vacío)
          KeyConditionExpression: prefix ? 'PK = :pk AND begins_with(SK, :sk)' : 'PK = :pk',
          ExpressionAttributeValues: prefix ? { ':pk': roomKey(code), ':sk': prefix } : { ':pk': roomKey(code) },
          ScanIndexForward: !newestFirst,
          ExclusiveStartKey,
          ...(limit ? { Limit: limit - items.length } : {}),
        }),
      );
      items.push(...(res.Items ?? []));
      ExclusiveStartKey = res.LastEvaluatedKey;
    } while (ExclusiveStartKey && (!limit || items.length < limit));
    return items;
  }

  // Borra muchas filas de 25 en 25 (lo máximo de BatchWrite), reintentando las que AWS regrese
  async function deleteMany(keys) {
    for (let i = 0; i < keys.length; i += 25) {
      let pending = keys.slice(i, i + 25).map(({ PK, SK }) => ({ DeleteRequest: { Key: { PK, SK } } }));
      for (let tries = 0; pending.length && tries < 5; tries++) {
        const res = await client.send(new BatchWriteCommand({ RequestItems: { [table]: pending } }));
        pending = res.UnprocessedItems?.[table] ?? [];
        if (pending.length) await sleep(50 * (tries + 1));
      }
    }
  }

  // SET data.k = v para cada campo del parche; los `undefined` se quitan (REMOVE)
  function patchUpdate(PK, SK, patch) {
    const names = { '#d': 'data' };
    const values = {};
    const sets = [];
    const removes = [];
    Object.entries(patch).forEach(([k, v], i) => {
      names[`#k${i}`] = k;
      if (v === undefined) removes.push(`#d.#k${i}`);
      else {
        values[`:v${i}`] = v;
        sets.push(`#d.#k${i} = :v${i}`);
      }
    });
    if (!sets.length && !removes.length) return null;
    const expr = [sets.length ? `SET ${sets.join(', ')}` : '', removes.length ? `REMOVE ${removes.join(', ')}` : ''].filter(Boolean).join(' ');
    return client
      .send(
        new UpdateCommand({
          TableName: table,
          Key: { PK, SK },
          UpdateExpression: expr,
          ConditionExpression: 'attribute_exists(PK)', // como memory.js: si no existe, no hace nada
          ExpressionAttributeNames: names,
          ...(sets.length ? { ExpressionAttributeValues: values } : {}),
        }),
      )
      .catch((err) => {
        if (err.name !== 'ConditionalCheckFailedException') throw err;
      });
  }

  const isConditionFail = (err) => err?.name === 'ConditionalCheckFailedException';

  return {
    async getRoom(code) {
      return (await get(roomKey(code), 'META'))?.data ?? null;
    },
    async putRoom(meta) {
      await put(roomKey(meta.code), 'META', meta);
    },
    async updateRoom(code, patch) {
      await patchUpdate(roomKey(code), 'META', patch);
    },
    async deleteRoom(code) {
      const items = await query(code, '');
      await deleteMany(items);
    },

    async putLog(code, entry) {
      await put(roomKey(code), `LOG#${pad(entry.t)}#${entry.id}`, entry);
    },
    // Las `limit` más recientes, de la más vieja a la más nueva (como memory.js)
    async listLogs(code, limit = 500) {
      const items = await query(code, 'LOG#', { newestFirst: true, limit });
      return items.map((i) => i.data).reverse();
    },
    async deleteLogs(code, ids) {
      if (!ids?.length) return;
      const drop = new Set(ids);
      const items = await query(code, 'LOG#');
      await deleteMany(items.filter((i) => drop.has(i.data?.id)));
    },
    async clearLogs(code) {
      await deleteMany(await query(code, 'LOG#'));
    },

    // Devuelve false si ese jugador ya votó en esta ronda (escritura condicional)
    async putVote(code, round, voterId, targetId) {
      try {
        await client.send(
          new PutCommand({
            TableName: table,
            Item: { PK: roomKey(code), SK: `VOTE#${round}#${voterId}`, data: { voterId, targetId }, ttl: ttl() },
            ConditionExpression: 'attribute_not_exists(PK)',
          }),
        );
        return true;
      } catch (err) {
        if (isConditionFail(err)) return false;
        throw err;
      }
    },
    async listVotes(code, round) {
      return (await query(code, `VOTE#${round}#`)).map((i) => i.data);
    },

    // En el orden en que entraron (como memory.js): el asiento se asigna al llegar
    async listPlayers(code) {
      const list = (await query(code, 'PLAYER#')).map((i) => i.data);
      return list.sort((a, b) => (a.seat ?? 99) - (b.seat ?? 99) || (a.id < b.id ? -1 : 1));
    },
    async putPlayer(code, player) {
      await put(roomKey(code), `PLAYER#${player.id}`, player);
    },
    async updatePlayer(code, id, patch) {
      await patchUpdate(roomKey(code), `PLAYER#${id}`, patch);
    },
    async deletePlayer(code, id) {
      await del(roomKey(code), `PLAYER#${id}`);
    },

    async getConn(connectionId) {
      return (await get(`CONN#${connectionId}`, 'META'))?.data ?? null;
    },
    async putConn(connectionId, data) {
      await put(`CONN#${connectionId}`, 'META', data);
    },
    async deleteConn(connectionId) {
      await del(`CONN#${connectionId}`, 'META');
    },

    // ---- Candado por sala (solo lo usa lambda.js) ----
    // En local devServer.js atiende los mensajes de uno en uno; en Lambda pueden llegar varios
    // a la vez, así que cada mensaje toma el candado de su sala antes de leer y escribir.
    // Si una Lambda se cae con el candado puesto, se vence solo a los `leaseMs`.
    async lockRoom(code, owner, { leaseMs = 3000, waitMs = 4000 } = {}) {
      const start = Date.now();
      for (let delay = 8; ; delay = Math.min(delay * 1.6, 120)) {
        const now = Date.now();
        try {
          await client.send(
            new PutCommand({
              TableName: table,
              Item: { PK: roomKey(code), SK: 'LOCK', owner, exp: now + leaseMs, ttl: ttl() },
              ConditionExpression: 'attribute_not_exists(PK) OR #exp < :now',
              ExpressionAttributeNames: { '#exp': 'exp' },
              ExpressionAttributeValues: { ':now': now },
            }),
          );
          return true;
        } catch (err) {
          if (!isConditionFail(err)) throw err;
        }
        if (Date.now() - start > waitMs) return false;
        await sleep(delay + Math.random() * delay);
      }
    },
    async unlockRoom(code, owner) {
      try {
        await client.send(
          new DeleteCommand({
            TableName: table,
            Key: { PK: roomKey(code), SK: 'LOCK' },
            ConditionExpression: '#o = :o',
            ExpressionAttributeNames: { '#o': 'owner' },
            ExpressionAttributeValues: { ':o': owner },
          }),
        );
      } catch (err) {
        if (!isConditionFail(err)) throw err; // ya se había vencido y otro lo tomó
      }
    },
  };
}
