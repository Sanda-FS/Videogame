// Prueba rápida contra el WebSocket ya desplegado en AWS (o el local):
//   node server/local/smoke.js wss://<id>.execute-api.us-east-1.amazonaws.com/prod
// Crea una sala, entra un segundo jugador, se mueve y sale. No deja nada guardado.
import WebSocket from 'ws';

const url = process.argv[2] || 'ws://localhost:8080';

function open() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const inbox = [];
    const waiters = [];
    ws.on('message', (data) => {
      const msg = JSON.parse(data);
      const i = waiters.findIndex((w) => w.type === msg.type);
      if (i >= 0) waiters.splice(i, 1)[0].resolve(msg);
      else inbox.push(msg);
    });
    ws.on('error', reject);
    ws.on('open', () =>
      resolve({
        send: (action, data = {}) => ws.send(JSON.stringify({ action, ...data })),
        next: (type, ms = 8000) => {
          const i = inbox.findIndex((m) => m.type === type);
          if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
          return new Promise((res, rej) => {
            waiters.push({ type, resolve: res });
            setTimeout(() => rej(new Error(`sin respuesta «${type}» en ${ms / 1000} s`)), ms);
          });
        },
        close: () => ws.close(),
      }),
    );
  });
}

const t0 = Date.now();
const ms = () => `${Date.now() - t0} ms`;
try {
  const a = await open();
  console.log(`✔ conectado a ${url} (${ms()})`);
  a.send('createRoom', { nickname: 'Prueba', mode: 'intruso' });
  const { code } = await a.next('roomState');
  console.log(`✔ sala creada: ${code} (${ms()})`);
  const b = await open();
  b.send('joinRoom', { roomCode: code, nickname: 'Prueba2' });
  await b.next('roomState');
  console.log(`✔ segundo jugador adentro (${ms()})`);
  b.send('move', { x: 1, z: 2, rot: 0, room: 'oficina' });
  await a.next('playerMoved');
  console.log(`✔ el movimiento llega al otro jugador (${ms()})`);
  a.close();
  b.close();
  console.log('Todo bien: el backend responde.');
  setTimeout(() => process.exit(0), 300);
} catch (err) {
  console.error('✖', err.message);
  process.exit(1);
}
