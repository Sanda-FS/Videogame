// Base de datos en memoria para desarrollo local.
// Misma interfaz que tendrá db/dynamo.js (tabla única IntrusoGame).

export function createMemoryDb() {
  const rooms = new Map(); // code -> meta
  const players = new Map(); // code -> Map(id -> player)
  const conns = new Map(); // connectionId -> { roomCode, playerId }
  const logs = new Map(); // code -> [entry]
  const votes = new Map(); // `${code}#${round}` -> Map(voterId -> targetId)

  const clone = (o) => (o ? structuredClone(o) : null);

  return {
    async getRoom(code) {
      return clone(rooms.get(code));
    },
    async putRoom(meta) {
      rooms.set(meta.code, clone(meta));
    },
    async updateRoom(code, patch) {
      const meta = rooms.get(code);
      if (meta) Object.assign(meta, patch);
    },
    async deleteRoom(code) {
      rooms.delete(code);
      players.delete(code);
      logs.delete(code);
      for (const key of votes.keys()) if (key.startsWith(`${code}#`)) votes.delete(key);
    },

    async putLog(code, entry) {
      if (!logs.has(code)) logs.set(code, []);
      logs.get(code).push(clone(entry));
    },
    // Ordenados por hora (los bots registran líneas con la hora real del evento).
    async listLogs(code, limit = 500) {
      return [...(logs.get(code) ?? [])].sort((a, b) => a.t - b.t).slice(-limit).map(clone);
    },
    async deleteLogs(code, ids) {
      const drop = new Set(ids);
      logs.set(code, (logs.get(code) ?? []).filter((l) => !drop.has(l.id)));
    },
    async clearLogs(code) {
      logs.delete(code);
    },

    // Devuelve false si ese jugador ya votó en esta ronda (como una escritura condicional).
    async putVote(code, round, voterId, targetId) {
      const key = `${code}#${round}`;
      if (!votes.has(key)) votes.set(key, new Map());
      const map = votes.get(key);
      if (map.has(voterId)) return false;
      map.set(voterId, targetId);
      return true;
    },
    async listVotes(code, round) {
      return [...(votes.get(`${code}#${round}`)?.entries() ?? [])].map(([voterId, targetId]) => ({ voterId, targetId }));
    },

    async listPlayers(code) {
      return [...(players.get(code)?.values() ?? [])].map(clone);
    },
    async putPlayer(code, player) {
      if (!players.has(code)) players.set(code, new Map());
      players.get(code).set(player.id, clone(player));
    },
    async updatePlayer(code, id, patch) {
      const p = players.get(code)?.get(id);
      if (p) Object.assign(p, patch);
    },
    async deletePlayer(code, id) {
      players.get(code)?.delete(id);
    },

    async getConn(connectionId) {
      return clone(conns.get(connectionId));
    },
    async putConn(connectionId, data) {
      conns.set(connectionId, clone(data));
    },
    async deleteConn(connectionId) {
      conns.delete(connectionId);
    },
  };
}
