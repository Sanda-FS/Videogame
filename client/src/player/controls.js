// Teclado: WASD / flechas moverse, E interactuar, Q secuestrar, R reportar, 1–7 sabotajes y borrar logs, V cambia la vista, T saca o guarda la tablet.
const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createControls({ onInteract, onHijack, onReport, onHotkey, onToggleView, onSpectate, onTablet, onMap } = {}) {
  const held = new Set();
  const typing = (e) =>
    e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;

  window.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const dir = MOVE_KEYS[e.code];
    if (dir) {
      held.add(dir);
      e.preventDefault();
    }
    if (e.repeat) return;
    if (dir === 'left' || dir === 'right') onSpectate?.(dir === 'left' ? -1 : 1);
    if (e.code === 'KeyE') onInteract?.();
    if (e.code === 'KeyQ') onHijack?.();
    if (e.code === 'KeyR') onReport?.();
    if (e.code === 'KeyV') onToggleView?.();
    if (e.code === 'KeyT') onTablet?.();
    if (e.code === 'KeyM') onMap?.();
    if (/^Digit[1-8]$/.test(e.code)) onHotkey?.(Number(e.code.slice(5)));
  });
  window.addEventListener('keyup', (e) => {
    const dir = MOVE_KEYS[e.code];
    if (dir) held.delete(dir);
  });
  window.addEventListener('blur', () => held.clear());

  return {
    // Devuelve {x, y} en ejes de pantalla: x = derecha, y = arriba
    axis() {
      const x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0);
      const y = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
      const len = Math.hypot(x, y) || 1;
      return { x: x / len, y: y / len };
    },
    clear() {
      held.clear();
    },
  };
}
