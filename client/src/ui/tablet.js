// Tablet del jugador (como el celular de GTA): junta la guía de la visita, las fichas
// «¿Sabías que?» y los controles en un solo lugar que se saca y se guarda (T o su botón),
// para que nada se quede tapando la vista. Si llega algo nuevo con la tablet guardada,
// aparece un aviso corto junto al botón en lugar de abrirse sola.
const $ = (id) => document.getElementById(id);
const PEEK_MS = 4500;
const SEEN_KEY = 'intruso.tabletSeen'; // la primera vez se abre sola en Controles

export function createTablet({ sky } = {}) {
  const root = $('tablet');
  const toggleBtn = $('tablet-toggle');
  const dot = $('tablet-dot');
  const peek = $('tablet-peek');
  const clock = $('tablet-clock');
  const tabs = [...root.querySelectorAll('[data-app]')];
  const pages = [...root.querySelectorAll('[data-page]')];
  const skyBtns = [...root.querySelectorAll('[data-sky]')];
  let open = false;
  let enabled = false; // sin robot (menú principal) no hay tablet
  let app = 'info';
  let peekTimer = 0;
  const unread = new Set();

  function setApp(next) {
    app = next;
    for (const t of tabs) {
      const on = t.dataset.app === next;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on);
    }
    for (const p of pages) p.classList.toggle('active', p.dataset.page === next);
    unread.delete(next);
    drawBadges();
  }

  function setOpen(on) {
    open = on && enabled;
    root.classList.toggle('closed', !open);
    document.body.classList.toggle('tablet-open', open); // la barra de inicio se hace a un lado
    toggleBtn.classList.toggle('hidden', open || !enabled);
    if (!enabled) hidePeek();
    if (open) {
      hidePeek();
      unread.delete(app);
      drawBadges();
      tick();
      drawSky();
    }
  }

  function drawBadges() {
    dot.classList.toggle('hidden', unread.size === 0);
    for (const t of tabs) t.classList.toggle('unread', unread.has(t.dataset.app));
  }

  function hidePeek() {
    clearTimeout(peekTimer);
    peek.classList.add('hidden');
  }

  const tick = () => {
    const d = new Date();
    clock.textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  tick();
  setInterval(tick, 20000);

  // Día, tarde o noche: salta el cielo a esa hora (solo en esta pantalla; el cielo no se
  // sincroniza entre jugadores) y el ciclo sigue normal desde ahí. Se marca la hora actual.
  const drawSky = () => {
    const now = sky?.period;
    for (const b of skyBtns) {
      const on = b.dataset.sky === now;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on);
    }
  };
  skyBtns.forEach((b) =>
    b.addEventListener('click', () => {
      sky?.phase(b.dataset.sky);
      drawSky();
      b.blur(); // que la barra espaciadora o las teclas del juego no lo vuelvan a apretar
    }),
  );
  drawSky();
  setInterval(() => open && drawSky(), 2000);

  tabs.forEach((t) => t.addEventListener('click', () => setApp(t.dataset.app)));
  $('tablet-hide').addEventListener('click', () => setOpen(false));
  toggleBtn.addEventListener('click', () => setOpen(true));
  peek.addEventListener('click', () => {
    setApp(peek.dataset.app || app);
    setOpen(true);
  });
  setApp(app);

  return {
    get isOpen() {
      return open;
    },
    toggle() {
      setOpen(!open);
    },
    // Abre la tablet en una app (lo pidió el jugador, p. ej. con E sobre un equipo)
    show(next) {
      enabled = true;
      if (next) setApp(next);
      setOpen(true);
    },
    hide() {
      setOpen(false);
    },
    // Algo nuevo en una app. Si la tablet está abierta en esa app no hace nada; si no,
    // marca la app y, con la tablet guardada, muestra un aviso corto.
    notify(target, text) {
      if (open && app === target) return;
      if (open) {
        unread.add(target);
        drawBadges();
        return;
      }
      unread.add(target);
      drawBadges();
      if (!text) return;
      peek.innerHTML = '';
      peek.append('📱 ', text, ' · ');
      const k = document.createElement('kbd');
      k.textContent = 'T';
      peek.append(k);
      peek.dataset.app = target;
      peek.classList.remove('hidden');
      clearTimeout(peekTimer);
      peekTimer = setTimeout(hidePeek, PEEK_MS);
    },
    // Muestra u oculta la pestaña de una app (la guía solo existe en la visita)
    setAvailable(target, on) {
      const t = tabs.find((x) => x.dataset.app === target);
      t?.classList.toggle('hidden', !on);
      if (!on && app === target) setApp('info');
    },
    // Hay robot en pantalla: aparece el botón. La primera vez que juegas, además, se abre
    // sola en Controles (si no la abrió ya otra cosa, como la guía de la visita).
    setEnabled(on) {
      if (on === enabled) return;
      enabled = on;
      setOpen(open);
      if (!on || localStorage.getItem(SEEN_KEY)) return;
      localStorage.setItem(SEEN_KEY, '1');
      if (open) return;
      setApp('ayuda');
      setOpen(true);
    },
  };
}
