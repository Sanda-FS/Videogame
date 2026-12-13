// Cliente WebSocket. En local va a /ws del mismo servidor de Vite, que lo reenvía
// al devServer (puerto 8080): así la demo funciona con un solo enlace, también por un
// túnel (https → wss). En AWS se define VITE_WS_URL con la URL wss:// de API Gateway.
const DEFAULT_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

export function createNet(url = import.meta.env.VITE_WS_URL || DEFAULT_URL) {
  const handlers = new Map();
  let ws = null;
  let openPromise = null;

  const emit = (type, data) => handlers.get(type)?.forEach((fn) => fn(data));

  function connect() {
    if (openPromise) return openPromise;
    openPromise = new Promise((resolve, reject) => {
      ws = new WebSocket(url);
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', () => reject(new Error(`No se pudo conectar a ${url}`)));
      ws.addEventListener('message', (e) => {
        let msg;
        try {
          msg = JSON.parse(e.data);
        } catch {
          return;
        }
        emit(msg.type, msg);
      });
      ws.addEventListener('close', () => {
        openPromise = null;
        emit('disconnected', {});
      });
    });
    return openPromise;
  }

  return {
    connect,
    emit, // simula un mensaje del servidor (pruebas con window.__game en desarrollo)
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
    },
    send(action, data = {}) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action, ...data }));
    },
  };
}
