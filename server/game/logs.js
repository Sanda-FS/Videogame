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
export const botIp = (seat) => `10.0.1.${12 + seat * 3}`;

// actor = etiqueta visible (BOT-ROJO o BOT-???); ip siempre es la real.
// id único (en DynamoDB será parte de la SK: LOG#<t>#<rand>) para poder borrar líneas sueltas.
export function logEntry({ actor, ip, target, action, room = null, kind }, now = Date.now()) {
  return { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, t: now, actor, ip, target, action, room, kind };
}

export const purgeEntry = (now = Date.now()) =>
  logEntry({ actor: '[LOG PURGED]', ip: '', target: '', action: '', kind: 'purge' }, now);
