// Sabotajes del hacker (PROYECTO.md 2.5). Todo es simulado.
import { shuffle, PHISH_POOL } from './tasks.js';

// consoles = ids de las consolas donde se arregla (los mismos ids que usa el cliente).
export const SABOTAGES = {
  S_WEB_DOWN: {
    label: 'Servidor web caído',
    hint: 'Dos robots deben mantener a la vez las consolas de la sala de servidores',
    critical: true,
    durationMs: 45_000,
    room: 'servidores',
    server: 'SRV-WEB',
    consoles: ['SRV-WEB', 'T_RESTART'],
    action: 'sudo systemctl stop nginx',
    make: () => ({ data: {}, answer: null }),
  },
  S_PHISHING: {
    label: 'Correo de phishing',
    hint: 'Repórtalo en la terminal de la oficina',
    critical: false,
    durationMs: 60_000,
    room: 'oficina',
    server: 'SRV-MAIL',
    consoles: ['T_PHISH_CHECK', 'SRV-MAIL'],
    action: 'envío masivo de correo',
    make(rand) {
      // En AWS saldrá del pool que pre-genera Bedrock (PROYECTO.md 2.7).
      const pool = PHISH_POOL.filter((m) => m.phish);
      const { phish: _p, ...email } = pool[Math.floor(rand() * pool.length)];
      return { data: { email }, answer: 'phish' };
    },
  },
  S_PORT_OPEN: {
    label: 'Puerto 23 abierto',
    hint: 'Cierra la regla de telnet en el firewall del SOC',
    critical: true,
    durationMs: 50_000,
    room: 'soc',
    server: 'FW-01',
    consoles: ['T_FIREWALL', 'FW-01'],
    action: 'firewall allow 23/tcp',
    make(rand) {
      const rules = shuffle(
        [
          { port: 22, service: 'SSH', from: '10.0.0.0/8 (red interna)' },
          { port: 443, service: 'HTTPS', from: '0.0.0.0/0 (internet)' },
          { port: 80, service: 'HTTP', from: '0.0.0.0/0 (internet)' },
          { port: 23, service: 'Telnet', from: '0.0.0.0/0 (internet)', bad: true },
        ],
        rand,
      ).map((r, i) => ({ id: `r${i + 1}`, ...r }));
      return {
        data: { rules: rules.map(({ bad: _b, ...r }) => ({ ...r, action: 'ALLOW' })) },
        answer: rules.find((r) => r.bad).id,
      };
    },
  },
};

// Dos robots distintos en consolas distintas, con menos de esta separación, arreglan S_WEB_DOWN.
export const HOLD_WINDOW_MS = 2500;

export function startSabotage(type, now, rand = Math.random) {
  const def = SABOTAGES[type];
  const { data, answer } = def.make(rand);
  return { type, critical: def.critical, startedAt: now, deadline: now + def.durationMs, data, answer, holds: {} };
}

// Lo que ven los clientes (sin la respuesta).
export function publicSabotage(sab) {
  if (!sab) return null;
  const def = SABOTAGES[sab.type];
  return {
    type: sab.type,
    label: def.label,
    hint: def.hint,
    critical: def.critical,
    room: def.room,
    consoles: def.consoles,
    deadline: sab.deadline,
    data: sab.data,
  };
}

// holds: { consoleId: { id, at } }. ¿Ya hay dos robots distintos sosteniendo?
export function holdsComplete(holds, now) {
  const fresh = Object.values(holds).filter((h) => now - h.at <= HOLD_WINDOW_MS);
  return new Set(fresh.map((h) => h.id)).size >= 2 && fresh.length >= 2;
}
