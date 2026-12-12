import { publicRoomState } from '../game/rooms.js';

export async function sendToRoom(ctx, players, payload) {
  await Promise.all(players.filter((p) => p.connectionId).map((p) => ctx.send(p.connectionId, payload)));
}

export async function broadcastRoomState(ctx, code) {
  const { db } = ctx;
  const meta = await db.getRoom(code);
  if (!meta) return;
  const players = await db.listPlayers(code);
  await Promise.all(
    players.filter((p) => p.connectionId).map((p) => ctx.send(p.connectionId, publicRoomState(meta, players, p.id))),
  );
}
