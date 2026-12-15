import { normalizeMode } from '../game/match.js';
import { randomUUID } from 'node:crypto';
import {
  MAX_PLAYERS,
  randomRoomCode,
  normalizeRoomCode,
  uniqueNickname,
  pickColor,
  spawnPoint,
} from '../game/rooms.js';
import { botIp } from '../game/logs.js';
import { broadcastRoomState } from './broadcast.js';
import { GAME_ACTIONS, logRoomChange } from './game.js';
import { BOT_ACTIONS } from './bots.js';
import { removePlayer } from './disconnect.js';

// Ruta $default de API Gateway WebSocket.
// event: { requestContext: { connectionId }, body }
// ctx:   { db, send(connectionId, payload) }  — lo arma devServer.js en local o lambda.js en AWS.
export async function handleMessage(event, ctx) {
  const connectionId = event.requestContext.connectionId;
  let msg;
  try {
    msg = JSON.parse(event.body ?? '{}');
  } catch {
    return reply(ctx, connectionId, { type: 'error', message: 'JSON inválido' });
  }

  const action = Object.hasOwn(ACTIONS, msg.action) ? ACTIONS[msg.action] : null;
  if (!action) return reply(ctx, connectionId, { type: 'error', message: `Acción desconocida: ${msg.action}` });
  await action(msg, connectionId, ctx);
  return { statusCode: 200 };
}

const ACTIONS = {
  async createRoom(msg, connectionId, ctx) {
    const { db } = ctx;
    if (await db.getConn(connectionId)) return;

    let code;
    do code = randomRoomCode();
    while (await db.getRoom(code));

    const playerId = randomUUID().slice(0, 8);
    await db.putRoom({
      code,
      status: 'lobby',
      mode: normalizeMode(msg.mode),
      hostId: playerId,
      createdAt: Date.now(),
      ttl: Math.floor(Date.now() / 1000) + 2 * 60 * 60,
    });
    await addPlayer(ctx, code, playerId, msg.nickname, connectionId);
  },

  async joinRoom(msg, connectionId, ctx) {
    const { db } = ctx;
    if (await db.getConn(connectionId)) return;

    const code = normalizeRoomCode(msg.roomCode);
    const meta = await db.getRoom(code);
    if (!meta) return reply(ctx, connectionId, { type: 'error', message: `No existe la sala ${code || '(vacía)'}` });
    if (meta.status !== 'lobby') return reply(ctx, connectionId, { type: 'error', message: 'La partida ya empezó' });
    const players = await db.listPlayers(code);
    if (players.length >= MAX_PLAYERS) return reply(ctx, connectionId, { type: 'error', message: 'La sala está llena' });

    await addPlayer(ctx, code, randomUUID().slice(0, 8), msg.nickname, connectionId);
  },

  // Lambda no guarda posiciones: solo las reenvía. Solo escribe cuando cambia de cuarto.
  async move(msg, connectionId, ctx) {
    const { db } = ctx;
    const conn = await db.getConn(connectionId);
    if (!conn) return;
    const x = Number(msg.x);
    const z = Number(msg.z);
    const rot = Number(msg.rot);
    if (![x, z, rot].every(Number.isFinite)) return;

    const [meta, players] = await Promise.all([db.getRoom(conn.roomCode), db.listPlayers(conn.roomCode)]);
    const me = players.find((p) => p.id === conn.playerId);
    if (!me || !meta) return;
    // En la sala de espera nadie se mueve hasta que el anfitrión inicia; tampoco en la reunión,
    // congelado o eliminado
    if (meta.status !== 'playing') return;
    if (me.alive === false || (me.frozenUntil ?? 0) > Date.now()) return;

    const room = typeof msg.room === 'string' ? msg.room.slice(0, 20) : null;
    const now = Date.now();
    if (room !== me.room) {
      await db.updatePlayer(conn.roomCode, me.id, { room, x, z, rot, posAt: now });
      await logRoomChange(ctx, conn.roomCode, meta, me, room);
    } else if (now - (me.posAt ?? 0) > 1000) {
      // Posición aproximada (1 vez por segundo) para que los bots sepan dónde está.
      await db.updatePlayer(conn.roomCode, me.id, { x, z, rot, posAt: now });
    }

    const payload = { type: 'playerMoved', id: me.id, x, z, rot };
    // Hora del que lo mandó (su reloj): el otro lado la usa para interpolar sin tirones
    if (Number.isFinite(msg.t) && msg.t >= 0 && msg.t < 1e13) payload.t = Math.round(msg.t);
    await Promise.all(
      players
        .filter((p) => p.id !== me.id && p.connectionId)
        .map((p) => ctx.send(p.connectionId, payload)),
    );
  },

  // Salir de la sala sin cerrar la conexión (vuelve al menú).
  async leaveRoom(_msg, connectionId, ctx) {
    const conn = await ctx.db.getConn(connectionId);
    if (!conn) return;
    await removePlayer(ctx, connectionId);
    await reply(ctx, connectionId, { type: 'leftRoom', code: conn.roomCode });
  },

  // El anfitrión cambia el modo mientras esperan en la sala.
  async setMode(msg, connectionId, ctx) {
    const { db } = ctx;
    const conn = await db.getConn(connectionId);
    if (!conn) return;
    const meta = await db.getRoom(conn.roomCode);
    if (!meta || meta.hostId !== conn.playerId) return reply(ctx, connectionId, { type: 'error', message: 'Solo el anfitrión cambia el modo' });
    if (meta.status !== 'lobby') return reply(ctx, connectionId, { type: 'error', message: 'El modo se cambia antes de iniciar' });
    await db.updateRoom(conn.roomCode, { mode: normalizeMode(msg.mode) });
    await broadcastRoomState(ctx, conn.roomCode);
  },

  ...GAME_ACTIONS,
  ...BOT_ACTIONS,
};

async function addPlayer(ctx, code, playerId, nickname, connectionId) {
  const { db } = ctx;
  const players = await db.listPlayers(code);
  const spawn = spawnPoint(players);
  const color = pickColor(players);
  const name = uniqueNickname(nickname, players);
  const player = {
    id: playerId,
    nickname: name,
    color,
    label: name,
    ip: botIp(spawn.seat),
    isBot: false,
    alive: true,
    connectionId,
    room: 'oficina',
    ...spawn,
  };
  await db.putPlayer(code, player);
  await db.putConn(connectionId, { roomCode: code, playerId });
  await broadcastRoomState(ctx, code);
}

function reply(ctx, connectionId, payload) {
  return ctx.send(connectionId, payload);
}
