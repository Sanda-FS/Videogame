// Servidor local que imita a API Gateway WebSocket + Lambda.
// Llama a los mismos handlers que se desplegarán en AWS, con una DB en memoria.
// (sam local no soporta WebSocket, por eso existe este archivo).
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createMemoryDb } from '../db/memory.js';
import { createDynamoDb } from '../db/dynamo.js';
import { createFakeDynamo } from './fakeDynamo.js';
import { handleConnect } from '../handlers/connect.js';
import { handleDisconnect } from '../handlers/disconnect.js';
import { handleMessage } from '../handlers/router.js';

import { pathToFileURL } from 'node:url';

const event = (connectionId, routeKey, body) => ({
  requestContext: { connectionId, routeKey },
  body,
});

// Ejecuta los mensajes de cada conexión en orden, como haría una cola por conexión.
function serial() {
  let chain = Promise.resolve();
  return (fn) => {
    chain = chain.then(fn).catch((err) => console.error('[handler]', err));
    return chain;
  };
}

export function startDevServer(port = 8080) {
  const sockets = new Map(); // connectionId -> ws
  const ctx = {
    // DEV_DB=fake-dynamo: el mismo juego pero guardando con db/dynamo.js sobre un DynamoDB falso
    // (así las pruebas revisan también el código que irá a AWS)
    db: process.env.DEV_DB === 'fake-dynamo' ? createDynamoDb({ client: createFakeDynamo(), table: 'IntrusoGame' }) : createMemoryDb(),
    // Equivalente local de ApiGatewayManagementApi.postToConnection
    async send(connectionId, payload) {
      const ws = sockets.get(connectionId);
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
    },
  };

  // Una sola cola para todo el servidor: evita carreras entre jugadores de la misma sala
  // (en AWS esto se resolverá con escrituras condicionales en DynamoDB).
  const run = serial();
  const wss = new WebSocketServer({ port, host: '0.0.0.0' });

  wss.on('connection', (ws) => {
    const connectionId = randomUUID();
    sockets.set(connectionId, ws);
    run(() => handleConnect(event(connectionId, '$connect'), ctx));

    ws.on('message', (data) => {
      const body = data.toString();
      if (body.length > 4096) return;
      run(() => handleMessage(event(connectionId, '$default', body), ctx));
    });

    ws.on('close', () => {
      run(async () => {
        await handleDisconnect(event(connectionId, '$disconnect'), ctx);
        sockets.delete(connectionId);
      });
    });
  });

  return {
    wss,
    ctx,
    close: () =>
      new Promise((r) => {
        for (const ws of wss.clients) ws.terminate();
        wss.close(r);
      }),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 8080);
  startDevServer(port);
  console.log(`[intruso] servidor local escuchando en ws://localhost:${port}`);
}
