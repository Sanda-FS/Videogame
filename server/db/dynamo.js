/**
 * Implementación DynamoDB de la interfaz de base de datos del juego.
 * Tabla única IntrusoGame con diseño PK/SK (PROYECTO.md 4.2).
 *
 * Misma interfaz que memory.js: todos los métodos son async y devuelven
 * objetos planos — los handlers no saben si están en local o en AWS.
 *
 * PK / SK:
 *   ROOM#<code>  META                 → sala
 *   ROOM#<code>  PLAYER#<id>          → jugador
 *   ROOM#<code>  LOG#<t>#<id>         → entrada de log
 *   ROOM#<code>  VOTE#<round>#<voter> → voto
 *   CONN#<connId> META                → conexión
 */
import {
  DynamoDBClient,
  GetItemCommand,
  PutItemCommand,
  UpdateItemCommand,
  DeleteItemCommand,
  QueryCommand,
  BatchWriteItemCommand,
  TransactWriteItemsCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';

const TABLE = process.env.TABLE_NAME ?? 'IntrusoGame';
const client = new DynamoDBClient({});

// ── Helpers ─────────────────────────────────────────────────────────────────

function key(pk, sk) {
  return marshall({ PK: pk, SK: sk });
}

async function getItem(pk, sk) {
  const { Item } = await client.send(new GetItemCommand({
    TableName: TABLE,
    Key: key(pk, sk),
  }));
  return Item ? unmarshall(Item) : null;
}

async function putItem(pk, sk, item) {
  await client.send(new PutItemCommand({
    TableName: TABLE,
    Item: marshall({ PK: pk, SK: sk, ...item }, { removeUndefinedValues: true }),
  }));
}

async function deleteItem(pk, sk) {
  await client.send(new DeleteItemCommand({
    TableName: TABLE,
    Key: key(pk, sk),
  }));
}

async function queryItems(pk, skPrefix) {
  const params = {
    TableName: TABLE,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
    ExpressionAttributeValues: marshall({ ':pk': pk, ':sk': skPrefix }),
  };
  const items = [];
  let lastKey;
  do {
    if (lastKey) params.ExclusiveStartKey = lastKey;
    const { Items, LastEvaluatedKey } = await client.send(new QueryCommand(params));
    items.push(...(Items ?? []).map(unmarshall));
    lastKey = LastEvaluatedKey;
  } while (lastKey);
  return items;
}

// Convierte un objeto plano en un UpdateExpression de DynamoDB.
function buildUpdate(patch) {
  const names = {};
  const values = {};
  const parts = [];
  for (const [k, v] of Object.entries(patch)) {
    const n = `#${k}`;
    const vn = `:${k}`;
    names[n] = k;
    values[vn] = v;
    parts.push(`${n} = ${vn}`);
  }
  return {
    UpdateExpression: `SET ${parts.join(', ')}`,
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: marshall(values, { removeUndefinedValues: true }),
  };
}

// ── Interfaz pública ─────────────────────────────────────────────────────────

export function createDynamoDb() {
  return {

    // ── Sala ──────────────────────────────────────────────────────────────

    async getRoom(code) {
      if (!code) return null;
      const item = await getItem(`ROOM#${code}`, 'META');
      return item ? strip(item) : null;
    },

    async putRoom(meta) {
      await putItem(`ROOM#${meta.code}`, 'META', meta);
    },

    async updateRoom(code, patch) {
      const { UpdateExpression, ExpressionAttributeNames, ExpressionAttributeValues } = buildUpdate(patch);
      await client.send(new UpdateItemCommand({
        TableName: TABLE,
        Key: key(`ROOM#${code}`, 'META'),
        UpdateExpression,
        ExpressionAttributeNames,
        ExpressionAttributeValues,
      }));
    },

    async deleteRoom(code) {
      // Borra META + todos los players, logs y votos de la sala.
      const prefix = `ROOM#${code}`;
      const items = await queryItems(prefix, '');
      if (!items.length) return;
      // BatchWrite acepta máximo 25 por llamada.
      for (let i = 0; i < items.length; i += 25) {
        await client.send(new BatchWriteItemCommand({
          RequestItems: {
            [TABLE]: items.slice(i, i + 25).map((item) => ({
              DeleteRequest: { Key: marshall({ PK: item.PK, SK: item.SK }) },
            })),
          },
        }));
      }
    },

    // ── Logs ──────────────────────────────────────────────────────────────

    async putLog(code, entry) {
      const sk = `LOG#${String(entry.t).padStart(15, '0')}#${entry.id}`;
      await putItem(`ROOM#${code}`, sk, entry);
    },

    async listLogs(code, limit = 500) {
      const items = await queryItems(`ROOM#${code}`, 'LOG#');
      return items
        .sort((a, b) => a.t - b.t)
        .slice(-limit)
        .map(strip);
    },

    async deleteLogs(code, ids) {
      if (!ids.length) return;
      const all = await queryItems(`ROOM#${code}`, 'LOG#');
      const toDelete = all.filter((i) => ids.includes(i.id));
      for (let i = 0; i < toDelete.length; i += 25) {
        await client.send(new BatchWriteItemCommand({
          RequestItems: {
            [TABLE]: toDelete.slice(i, i + 25).map((item) => ({
              DeleteRequest: { Key: marshall({ PK: item.PK, SK: item.SK }) },
            })),
          },
        }));
      }
    },

    async clearLogs(code) {
      const items = await queryItems(`ROOM#${code}`, 'LOG#');
      for (let i = 0; i < items.length; i += 25) {
        await client.send(new BatchWriteItemCommand({
          RequestItems: {
            [TABLE]: items.slice(i, i + 25).map((item) => ({
              DeleteRequest: { Key: marshall({ PK: item.PK, SK: item.SK }) },
            })),
          },
        }));
      }
    },

    // ── Votos ─────────────────────────────────────────────────────────────

    // Escritura condicional: devuelve false si ya votó (como en memory.js).
    async putVote(code, round, voterId, targetId) {
      const sk = `VOTE#${round}#${voterId}`;
      try {
        await client.send(new PutItemCommand({
          TableName: TABLE,
          Item: marshall({ PK: `ROOM#${code}`, SK: sk, voterId, targetId }),
          ConditionExpression: 'attribute_not_exists(SK)',
        }));
        return true;
      } catch (err) {
        if (err.name === 'ConditionalCheckFailedException') return false;
        throw err;
      }
    },

    async listVotes(code, round) {
      const items = await queryItems(`ROOM#${code}`, `VOTE#${round}#`);
      return items.map(strip).map(({ voterId, targetId }) => ({ voterId, targetId }));
    },

    // ── Jugadores ─────────────────────────────────────────────────────────

    async listPlayers(code) {
      const items = await queryItems(`ROOM#${code}`, 'PLAYER#');
      return items.map(strip);
    },

    async putPlayer(code, player) {
      await putItem(`ROOM#${code}`, `PLAYER#${player.id}`, player);
    },

    async updatePlayer(code, id, patch) {
      const { UpdateExpression, ExpressionAttributeNames, ExpressionAttributeValues } = buildUpdate(patch);
      await client.send(new UpdateItemCommand({
        TableName: TABLE,
        Key: key(`ROOM#${code}`, `PLAYER#${id}`),
        UpdateExpression,
        ExpressionAttributeNames,
        ExpressionAttributeValues,
      }));
    },

    async deletePlayer(code, id) {
      await deleteItem(`ROOM#${code}`, `PLAYER#${id}`);
    },

    // ── Conexiones ────────────────────────────────────────────────────────

    async getConn(connectionId) {
      const item = await getItem(`CONN#${connectionId}`, 'META');
      return item ? strip(item) : null;
    },

    async putConn(connectionId, data) {
      // TTL de 2 h: conexiones huérfanas se limpian solas.
      await putItem(`CONN#${connectionId}`, 'META', {
        ...data,
        ttl: Math.floor(Date.now() / 1000) + 2 * 60 * 60,
      });
    },

    async deleteConn(connectionId) {
      await deleteItem(`CONN#${connectionId}`, 'META');
    },
  };
}

// Elimina las claves internas de DynamoDB del objeto devuelto.
function strip({ PK: _pk, SK: _sk, ...rest }) {
  return rest;
}
