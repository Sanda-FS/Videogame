import { broadcastRoomState } from './broadcast.js';
import { finishIfWon, resolveMeeting } from './game.js';

// Ruta $disconnect: saca al jugador de su sala y avisa a los demás.
export async function handleDisconnect(event, ctx) {
  await removePlayer(ctx, event.requestContext.connectionId);
  return { statusCode: 200 };
}

// Saca a un jugador de su sala (al desconectarse o con la acción leaveRoom).
// La conexión queda libre para crear o unirse a otra sala.
export async function removePlayer(ctx, connectionId) {
  const { db } = ctx;
  const conn = await db.getConn(connectionId);
  await db.deleteConn(connectionId);
  if (!conn) return { statusCode: 200 };

  const { roomCode, playerId } = conn;
  await db.deletePlayer(roomCode, playerId);
  const rest = await db.listPlayers(roomCode);

  // Sin humanos la sala se borra (los bots no juegan solos).
  const humans = rest.filter((p) => !p.isBot);
  if (humans.length === 0) {
    await db.deleteRoom(roomCode);
    return { statusCode: 200 };
  }

  const meta = await db.getRoom(roomCode);
  if (meta?.hostId === playerId) {
    await db.updateRoom(roomCode, { hostId: humans[0].id });
  }

  // En plena partida, la salida puede decidir el resultado o completar los votos.
  if (meta && (meta.status === 'playing' || meta.status === 'meeting')) {
    if (await finishIfWon(ctx, roomCode)) return { statusCode: 200 };
    if (meta.status === 'meeting' && meta.meeting) {
      const votes = await db.listVotes(roomCode, meta.meeting.round);
      const alive = rest.filter((p) => p.alive !== false).length;
      if (votes.filter((v) => rest.some((p) => p.id === v.voterId)).length >= alive) {
        await resolveMeeting(ctx, roomCode, meta.meeting.round);
        return { statusCode: 200 };
      }
    }
  }
  await broadcastRoomState(ctx, roomCode);
  return { statusCode: 200 };
}
