// Líneas del log de red (PROYECTO.md 2.6).

export const COLOR_NAMES = {
  '#3b82f6': 'AZUL',
  '#ef4444': 'ROJO',
  '#22c55e': 'VERDE',
  '#facc15': 'AMARILLO',
  '#a855f7': 'MORADO',
  '#f97316': 'NARANJA',
  '#ec4899': 'ROSA',
  '#06b6d4': 'CIAN',
};

export const ROOMS = {
  recepcion: { tag: 'RECEPCION', server: null, name: 'Recepción' }, // sin servidor
  oficina: { tag: 'OFICINA', server: 'SRV-MAIL', name: 'Oficina' },
  servidores: { tag: 'SALA-FRIA', server: 'SRV-WEB', name: 'Sala fría' },
  red: { tag: 'MDF', server: 'SW-CORE', name: 'MDF / Red' },
  soc: { tag: 'NOC', server: 'FW-01', name: 'NOC / SOC' },
  respaldos: { tag: 'RESPALDOS', server: 'SRV-BACKUP', name: 'Respaldos' },
  energia: { tag: 'ENERGIA', server: null, name: 'Energía' }, // sin servidor
  boveda: { tag: 'BOVEDA', server: 'VAULT-HSM', name: 'Bóveda de credenciales' }, // HSM con las llaves maestras
};

export const isRoom = (id) => Object.hasOwn(ROOMS, id);

export const botLabel = (color) => `BOT-${COLOR_NAMES[color] ?? 'GRIS'}`;
export const botIp = (seat) => `10.0.1.${12 + seat * 3}`; // provisional en la sala de espera

// Al empezar la partida cada robot recibe una IP 10.0.1.XY. Se reparten en grupos de 2 (o 3)
// que comparten la decena: en los incidentes el log solo muestra la decena (10.0.1.4*), así la
// IP del hacker apunta a 2–3 sospechosos y hay que cruzarla con otras pistas (tareas, cuartos).
export function assignIps(ids, rand = Math.random) {
  const order = shuffleList(ids, rand);
  const groups = [];
  for (let i = 0; i < order.length; i += 2) groups.push(order.slice(i, i + 2));
  if (groups.length > 1 && groups.at(-1).length === 1) groups.at(-2).push(groups.pop()[0]);
  const tens = shuffleList([1, 2, 3, 4, 5, 6, 7, 8, 9], rand);
  const ips = new Map();
  groups.forEach((g, k) => {
    const units = shuffleList([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rand);
    g.forEach((id, j) => ips.set(id, `10.0.1.${tens[k]}${units[j]}`));
  });
  return ips;
}

// 10.0.1.47 → 10.0.1.4* (lo que deja ver el log de un incidente del hacker)
export const maskIp = (ip) => (/^10\.0\.1\.\d\d$/.test(ip ?? '') ? ip.slice(0, -1) + '*' : ip);

function shuffleList(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// actor = etiqueta visible (BOT-ROJO o BOT-???); ip siempre es la real.
// id único (en DynamoDB será parte de la SK: LOG#<t>#<rand>) para poder borrar líneas sueltas.
// owner (opcional): id de quien la generó; solo lo usa el servidor (borrar logs) y nunca se envía.
export function logEntry({ actor, ip, target, action, room = null, kind, owner }, now = Date.now()) {
  return { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, t: now, actor, ip, target, action, room, kind, ...(owner ? { owner } : {}) };
}

// Lo que ven los jugadores de una línea del log (sin el dueño oculto)
export const publicLog = ({ owner: _o, ...line }) => line;

export const purgeEntry = (now = Date.now()) =>
  logEntry({ actor: '[LOG PURGED]', ip: '', target: '', action: '', kind: 'purge' }, now);
