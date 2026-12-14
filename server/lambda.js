// Entrada de AWS Lambda para API Gateway WebSocket ($connect, $disconnect y $default).
// Llama a los mismos handlers que local/devServer.js; lo único distinto es:
//  - la base: DynamoDB (db/dynamo.js) en vez de memoria;
//  - send(): ApiGatewayManagementApi.postToConnection en vez del socket local;
//  - el orden: en local hay una sola cola; aquí cada mensaje toma el candado de su sala
//    (dos mensajes de la misma sala nunca se procesan al mismo tiempo).
import { randomUUID } from 'node:crypto';
import { handleConnect } from './handlers/connect.js';
import { handleDisconnect } from './handlers/disconnect.js';
import { handleMessage } from './handlers/router.js';
import { normalizeRoomCode } from './game/rooms.js';

const MAX_BODY = 4096; // igual que el servidor local

// Arma el handler con sus dependencias (en pruebas se le pasan una base y un send falsos)
export function createLambdaHandler({ db, send }) {
  const ctx = { db, send };

  // ¿De qué sala es este mensaje? (la conexión ya pertenece a una, o viene a unirse a una)
  async function roomOf(connectionId, body) {
    const conn = await db.getConn(connectionId);
    if (conn) return conn.roomCode;
    if (body) {
      try {
        const msg = JSON.parse(body);
        if (msg?.action === 'joinRoom') return normalizeRoomCode(msg.roomCode) || null;
      } catch {
        // JSON inválido: el router contesta el error
      }
    }
    return null; // createRoom: la sala todavía no existe
  }

  async function withRoomLock(code, fn) {
    if (!code || !db.lockRoom) return fn();
    const owner = randomUUID();
    const got = await db.lockRoom(code, owner);
    if (!got) console.warn(`[lock] la sala ${code} siguió ocupada; se atiende de todos modos`);
    try {
      return await fn();
    } finally {
      if (got) await db.unlockRoom(code, owner);
    }
  }

  return async function handler(event) {
    const { routeKey, connectionId } = event.requestContext;
    try {
      if (routeKey === '$connect') return await handleConnect(event, ctx);
      if (routeKey === '$disconnect') {
        const code = await roomOf(connectionId);
        return await withRoomLock(code, () => handleDisconnect(event, ctx));
      }
      if ((event.body?.length ?? 0) > MAX_BODY) return { statusCode: 413 };
      // El movimiento (el mensaje más frecuente) no toma candado: solo reenvía la posición y
      // escribe campos propios del jugador. Así no hacen fila ni gastan concurrencia de Lambda.
      if (/"action"\s*:\s*"move"/.test(event.body ?? '')) {
        await handleMessage(event, ctx);
        return { statusCode: 200 };
      }
      const code = await roomOf(connectionId, event.body);
      await withRoomLock(code, () => handleMessage(event, ctx));
      return { statusCode: 200 };
    } catch (err) {
      console.error(`[${routeKey}]`, err);
      return { statusCode: 500 };
    }
  };
}

// ---------- En AWS: clientes reales, creados una vez por contenedor ----------
let real = null;
async function realHandler(event) {
  if (real) return real;
  // El SDK v3 ya viene incluido en el runtime nodejs22.x de Lambda
  const { DynamoDBClient } = await import('@aws-sdk/client-dynamodb');
  const { DynamoDBDocumentClient } = await import('@aws-sdk/lib-dynamodb');
  const { ApiGatewayManagementApiClient, PostToConnectionCommand } = await import('@aws-sdk/client-apigatewaymanagementapi');
  const { createDynamoDb } = await import('./db/dynamo.js');

  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true, convertClassInstanceToMap: true },
  });
  const db = createDynamoDb({ client: doc });
  // URL para contestarle a los navegadores: la del mismo API que llamó (https://<id>.execute-api…/<etapa>)
  const { domainName, stage } = event.requestContext;
  const api = new ApiGatewayManagementApiClient({ endpoint: process.env.WS_ENDPOINT || `https://${domainName}/${stage}` });

  async function send(connectionId, payload) {
    try {
      await api.send(new PostToConnectionCommand({ ConnectionId: connectionId, Data: Buffer.from(JSON.stringify(payload)) }));
    } catch (err) {
      // 410: el navegador ya se fue (su $disconnect limpia la sala); lo demás se registra
      if (err?.$metadata?.httpStatusCode !== 410 && err?.name !== 'GoneException') console.warn('[send]', connectionId, err?.name ?? err);
    }
  }

  real = createLambdaHandler({ db, send });
  return real;
}

export async function handler(event) {
  return (await realHandler(event))(event);
}
