/**
 * Punto de entrada Lambda para API Gateway WebSocket.
 * Recibe $connect, $disconnect y todos los mensajes del juego,
 * llama a los mismos handlers que usa devServer.js en local.
 *
 * ctx.send usa ApiGatewayManagementApi para devolver mensajes
 * al cliente: equivalente al ws.send() del servidor local.
 */
import { ApiGatewayManagementApiClient, PostToConnectionCommand, DeleteConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { handleConnect }    from '../handlers/connect.js';
import { handleDisconnect } from '../handlers/disconnect.js';
import { handleMessage }    from '../handlers/router.js';
import { createDynamoDb }   from '../db/dynamo.js';

// La URL del endpoint de gestión cambia por stage; Lambda la recibe en la variable de entorno.
// Formato: https://<apiId>.execute-api.<region>.amazonaws.com/<stage>
function makeCtx(event) {
  const { domainName, stage } = event.requestContext;
  const endpoint = `https://${domainName}/${stage}`;
  const apigw = new ApiGatewayManagementApiClient({ endpoint });

  return {
    db: createDynamoDb(),
    async send(connectionId, payload) {
      try {
        await apigw.send(new PostToConnectionCommand({
          ConnectionId: connectionId,
          Data: Buffer.from(JSON.stringify(payload)),
        }));
      } catch (err) {
        // 410 Gone: la conexión ya se cerró. No es error, simplemente no enviamos.
        if (err.$metadata?.httpStatusCode === 410) {
          await apigw.send(new DeleteConnectionCommand({ ConnectionId: connectionId })).catch(() => {});
        }
      }
    },
  };
}

export async function handler(event) {
  const route = event.requestContext.routeKey;
  const ctx   = makeCtx(event);

  if (route === '$connect')    return handleConnect(event, ctx);
  if (route === '$disconnect') return handleDisconnect(event, ctx);
  return handleMessage(event, ctx);
}
