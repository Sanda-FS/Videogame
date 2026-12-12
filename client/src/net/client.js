// Cliente WebSocket. En local apunta al devServer (puerto 8080);
// en AWS se define VITE_WS_URL con la URL wss:// de API Gateway.
const DEFAULT_URL = `ws://${location.hostname}:8080`;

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
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
    },
    send(action, data = {}) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action, ...data }));
    },
  };
}
