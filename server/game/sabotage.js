// Sabotajes del hacker (PROYECTO.md 2.5). Todo es simulado.
import { shuffle } from './tasks.js';
import { makePhishEmail, publicEmail, emailReview } from './phishing.js';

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
    lossAction: 'credenciales robadas (phishing)',
    lossText: 'Nadie reportó el phishing: robaron credenciales de SRV-MAIL',
    make(rand) {
      // Un correo de phishing con variantes (phishing.js); las pistas se ven al reportarlo.
      const email = makePhishEmail(rand);
      return { data: { email: publicEmail(email) }, answer: 'phish', review: emailReview(email) };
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
// Racks de la sala fría donde se puede esconder un dispositivo intruso (filas A y B).
export const ROGUE_SPOTS = ['A', 'B'].flatMap((row) => [1, 2, 3, 4, 5].map((n) => `R-${row}${n}`));

const hex = (rand) => Math.floor(rand() * 256).toString(16).padStart(2, '0');
const EXTERNAL_IPS = ['185.220.101.7', '45.155.205.33', '193.32.162.41', '91.240.118.9', '103.75.190.12'];

Object.assign(SABOTAGES, {
  S_COOLING: {
    label: 'Falla de refrigeración',
    hint: 'La sala fría se calienta: reinicia un aire de precisión (CRAC) antes de 35 °C',
    critical: true,
    durationMs: 60_000,
    room: 'servidores',
    server: 'SRV-WEB',
    consoles: ['CRAC-1', 'CRAC-2'],
    action: 'crac --stop compressor',
    make(rand) {
      const options = shuffle(
        [
          { id: 'restart', text: 'Reiniciar el compresor y fijar la consigna en 22 °C', good: true },
          { id: 'open', text: 'Abrir las puertas de la sala para que entre aire' },
          { id: 'off', text: 'Apagar todos los servidores de inmediato' },
          { id: 'hot', text: 'Subir la consigna a 30 °C para que el equipo descanse' },
        ],
        rand,
      );
      return {
        data: { unit: rand() < 0.5 ? 'CRAC-1' : 'CRAC-2', alarm: 'Compresor detenido por alta presión', options: options.map(({ good: _g, ...o }) => o) },
        answer: options.find((o) => o.good).id,
      };
    },
  },
  S_ROGUE: {
    label: 'Dispositivo intruso',
    hint: 'Alguien conectó un aparato en un rack de la sala fría: revisa los racks hasta encontrarlo',
    critical: false,
    durationMs: 70_000,
    room: 'servidores',
    server: 'SW-CORE',
    consoles: ROGUE_SPOTS,
    action: 'MAC desconocida en un puerto de la sala fría',
    lossAction: 'datos copiados por un dispositivo intruso',
    lossText: 'Nadie encontró el dispositivo intruso: copió datos de la red (SW-CORE)',
    make(rand) {
      const spot = ROGUE_SPOTS[Math.floor(rand() * ROGUE_SPOTS.length)];
      const mac = `b8:27:eb:${hex(rand)}:${hex(rand)}:${hex(rand)}`;
      return { data: { spot, mac, row: spot[2], port: `Gi0/${10 + Math.floor(rand() * 30)}` }, answer: spot };
    },
  },
  S_BRUTE: {
    label: 'Fuerza bruta contra SSH',
    hint: 'Revisa auth.log en el NOC y bloquea la IP que está probando contraseñas',
    critical: false,
    durationMs: 55_000,
    room: 'soc',
    server: 'SRV-WEB',
    consoles: ['T_FIREWALL', 'FW-01'],
    action: 'intentos de acceso SSH masivos',
    lossAction: 'acceso SSH obtenido por fuerza bruta',
    lossText: 'Nadie bloqueó la fuerza bruta: entraron por SSH a SRV-WEB',
    make(rand) {
      const [attacker, ...others] = shuffle(EXTERNAL_IPS, rand);
      const users = ['root', 'admin', 'ubuntu', 'test', 'oracle', 'root', 'admin'];
      const lines = [];
      for (let i = 0; i < 7; i++) {
        lines.push(`sshd: Failed password for ${users[i]} from ${attacker} port ${40000 + Math.floor(rand() * 9999)}`);
        if (i === 2) lines.push('sshd: Accepted publickey for ana from 10.0.0.23 port 51522');
        if (i === 4) lines.push(`sshd: Failed password for ana from ${others[0]} port 52011`);
      }
      const options = shuffle([attacker, others[0], '10.0.0.23', others[1]], rand);
      return { data: { lines, options }, answer: attacker };
    },
  },
});

/** IP externa al azar para los ataques del modo Defensa. */
export const randomExternalIp = (rand = Math.random) => EXTERNAL_IPS[Math.floor(rand() * EXTERNAL_IPS.length)];

export const HOLD_WINDOW_MS = 2500;

export function startSabotage(type, now, rand = Math.random) {
  const def = SABOTAGES[type];
  const { data, answer, review } = def.make(rand);
  return { type, critical: def.critical, startedAt: now, deadline: now + def.durationMs, data, answer, ...(review ? { review } : {}), holds: {} };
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
