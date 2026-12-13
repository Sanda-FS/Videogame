// Cliente WebSocket de prueba: guarda los mensajes y deja esperar uno por tipo.
import WebSocket from 'ws';

// Sin las pausas de las animaciones (camión y tornado): los tests actúan de inmediato
process.env.INTRO_S ??= '0';
process.env.EJECT_S ??= '0';

export function client(port) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${port}`);
    const inbox = [];
    const waiters = [];
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      const i = waiters.findIndex((w) => w.type === msg.type && w.filter(msg));
      if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
      else inbox.push(msg);
    });
    const c = {
      send: (action, data = {}) => ws.send(JSON.stringify({ action, ...data })),
      next(type, filter = () => true, ms = 3000) {
        const i = inbox.findIndex((m) => m.type === type && filter(m));
        if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
        return new Promise((res, rej) => {
          const w = { type, filter, resolve: res };
          waiters.push(w);
          setTimeout(() => rej(new Error(`timeout esperando ${type}`)), ms);
        });
      },
      all: (type) => inbox.filter((m) => m.type === type),
      drain: () => inbox.splice(0),
      close: () => ws.close(),
    };
    ws.on('open', () => resolve(c));
  });
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Crea una sala con `names.length` humanos, empieza la partida y devuelve quién es quién.
export async function startMatch(port, names) {
  const host = await client(port);
  host.send('createRoom', { nickname: names[0] });
  const created = await host.next('roomState');
  const code = created.code;
  const others = [];
  for (const n of names.slice(1)) {
    const c = await client(port);
    c.send('joinRoom', { roomCode: code, nickname: n });
    others.push(c);
  }
  await host.next('roomState', (m) => m.players.length >= names.length);
  host.send('startGame');
  const clients = {};
  const roles = {};
  let state;
  for (const cl of [host, ...others]) {
    state = await cl.next('roomState', (m) => m.status === 'playing');
    clients[state.you] = cl;
    roles[state.you] = await cl.next('roleAssigned');
  }
  return { host, hostId: created.you, code, clients, roles, players: state.players };
}
