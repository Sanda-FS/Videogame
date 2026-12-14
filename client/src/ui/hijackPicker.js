// Secuestro remoto (solo el hacker): lista de robots activos para elegir a quién secuestrarle la
// sesión, esté donde esté. Se abre con Q o con el botón del panel del hacker.
const el = (tag, props = {}, ...children) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
};

export function createHijackPicker({ onPick }) {
  const root = el('div', { id: 'hijack-picker', className: 'hijack-picker hidden', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Secuestrar sesión' });
  const list = el('div', { className: 'hijack-list' });
  const close = el('button', { type: 'button', className: 'hijack-close', textContent: 'Cancelar' });
  const card = el(
    'div',
    { className: 'hijack-card' },
    el('h3', { textContent: 'Secuestrar sesión' }),
    el('p', { className: 'hijack-hint', textContent: 'Elige a un robot: lo desconectas desde aquí y el servidor de su cuarto queda comprometido. En el log quedará BOT-??? con parte de tu IP.' }),
    list,
    close,
  );
  root.append(card);
  document.body.append(root);

  let open = false;
  const hide = () => {
    open = false;
    root.classList.add('hidden');
  };
  close.addEventListener('click', hide);
  root.addEventListener('click', (e) => {
    if (e.target === root) hide();
  });
  window.addEventListener('keydown', (e) => {
    if (open && e.code === 'Escape') hide();
  });

  return {
    get isOpen() {
      return open;
    },
    // targets: [{ id, label, nickname, color }]
    show(targets) {
      list.replaceChildren(
        ...targets.map((t) => {
          const b = el(
            'button',
            { type: 'button', className: 'hijack-target', style: `--robot-color:${t.color}` },
            el('span', { className: 'hijack-dot' }),
            el('span', { textContent: `${t.label} · ${t.nickname}` }),
          );
          b.addEventListener('click', () => {
            hide();
            onPick(t.id);
          });
          return b;
        }),
      );
      open = true;
      root.classList.remove('hidden');
      list.querySelector('button')?.focus();
    },
    hide,
  };
}
