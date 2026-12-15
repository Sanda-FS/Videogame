import { publicSabotage } from './sabotage.js';

// Lógica pura de salas (sin red ni base de datos), fácil de probar.

export const MAX_PLAYERS = 8;

export const TEAM_COLORS = [
  '#3b82f6', '#ef4444', '#22c55e', '#facc15',
  '#a855f7', '#f97316', '#ec4899', '#06b6d4',
];

// Lugares alrededor de la mesa de juntas (Oficina). Mesa en (-7.5, 5).
const TABLE = { x: -7.5, z: 5 };
const SEATS = [
  [-1.2, -1.5], [0, -1.5], [1.2, -1.5],
  [-1.2, 1.5], [0, 1.5], [1.2, 1.5],
  [-2.4, 0], [2.4, 0],
];

// Sin letras que se confunden (I, O)
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function randomRoomCode(rand = Math.random) {
  let code = '';
  for (let i = 0; i < 4; i++) code += CODE_LETTERS[Math.floor(rand() * CODE_LETTERS.length)];
  return code;
}

export function normalizeRoomCode(code) {
  return String(code ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

export function cleanNickname(nickname) {
  const clean = String(nickname ?? '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, 14);
  return clean || 'Robot';
}

// Nombre único en la sala: es lo que sale en el log, los votos y el chat. No se puede repetir
// el de otro ni hacerse pasar por un autor del sistema.
const RESERVED = ['???', 'internet', 'system', '[log purged]', 'all'];
export function uniqueNickname(nickname, players) {
  let base = cleanNickname(nickname);
  if (RESERVED.includes(base.toLowerCase())) base = 'Robot';
  const used = new Set(players.map((p) => p.nickname.toLowerCase()));
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  return name;
}

// Los bots se llaman Bot 1, Bot 2… (el primer número libre)
export function nextBotName(players) {
  const used = new Set(players.map((p) => p.nickname.toLowerCase()));
  let n = 1;
  while (used.has(`bot ${n}`)) n++;
  return `Bot ${n}`;
}

export function pickColor(players) {
  const used = new Set(players.map((p) => p.color));
  return TEAM_COLORS.find((c) => !used.has(c)) ?? TEAM_COLORS[players.length % TEAM_COLORS.length];
}

// En el lobby se espera el camión en la parada, afuera de la barda (banqueta de enfrente del
// site, al este de la entrada de autos). Al empezar, todos van a su lugar de la mesa.
const BUS_STOP = { x: 23.3, z: 29.85 };
export function spawnPoint(players) {
  const taken = new Set(players.map((p) => p.seat));
  const seat = SEATS.findIndex((_, i) => !taken.has(i));
  return lobbyPosition(seat === -1 ? players.length % SEATS.length : seat);
}

export function lobbyPosition(i) {
  const k = i % SEATS.length;
  const x = BUS_STOP.x - 1.8 + (k % 4) * 1.2;
  const z = BUS_STOP.z + (k < 4 ? -0.35 : 0.35);
  return { seat: k, x, z, rot: 0 }; // mirando a la calle
}

export function seatPosition(i) {
  const [dx, dz] = SEATS[i % SEATS.length];
  const x = TABLE.x + dx;
  const z = TABLE.z + dz;
  // Mirando hacia la mesa (el robot mira a +Z cuando rot = 0)
  const rot = Math.atan2(TABLE.x - x, TABLE.z - z);
  return { seat: i, x, z, rot };
}

// Vista pública de la sala que se manda a los clientes.
export function publicRoomState(meta, players, youId) {
  return {
    type: 'roomState',
    code: meta.code,
    status: meta.status,
    hostId: meta.hostId,
    you: youId,
    compromised: (meta.compromised ?? []).length,
    sabotage: publicSabotage(meta.sabotage),
    mode: meta.mode ?? 'intruso',
    endsAt: meta.endsAt ?? null, // Defensa: cuándo termina el turno
    wave: meta.wave ?? 0,
    now: Date.now(),
    players: players.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      label: p.label,
      color: p.color,
      isBot: !!p.isBot,
      x: p.x,
      z: p.z,
      rot: p.rot,
      alive: p.alive !== false,
      down: !!p.down, // desconectado en el piso por un secuestro (se puede reportar)
      hijacked: !!p.hijackedAt, // eliminado por secuestro (no por votación)
      frozenUntil: p.frozenUntil ?? 0,
    })),
  };
}
