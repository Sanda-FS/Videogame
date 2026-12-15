// Música de fondo: un loop muy bajito que no estorba.
// - Intenta sonar al abrir; si el navegador lo bloquea, empieza con el primer clic o tecla.
// - El botón muestra si de verdad está sonando: si aún no suena, presionarlo la enciende.
// - Entra y sale con un fundido, baja en las reuniones y se calla si cambias de pestaña.
// - Se apaga con el botón de la nota (menú y tablet) o con N, y recuerda la elección.
// Web Audio en vez de <audio loop>: así el loop no deja un hueco al repetirse.
const KEY = 'musica';
const VOLUME = 0.09;
const VOLUME_MEETING = 0.035;
// Safari viejo no abre .ogg: usa la copia en .m4a
const FILES = ['/sounds/musica-fondo.ogg', '/sounds/musica-fondo.m4a'];

const ICON = (extra) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>${extra}</svg>`;
const ON = ICON('');
const OFF = ICON('<path d="M3 3l18 18"/>');

export function createMusic() {
  let on = true;
  try {
    on = localStorage.getItem(KEY) !== 'no';
  } catch {}
  let ctx = null;
  let gain = null;
  let loading = false;
  let playing = false;
  let ducked = false;

  // Fundido hacia el volumen que toca ahora
  function fade(seconds) {
    if (!gain) return;
    const target = !on ? 0 : ducked ? VOLUME_MEETING : VOLUME;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(target, ctx.currentTime, seconds / 3);
  }

  async function load() {
    for (const url of FILES) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        return await ctx.decodeAudioData(await res.arrayBuffer());
      } catch {}
    }
    return null;
  }

  const sounding = () => on && playing && ctx?.state === 'running';

  async function start() {
    if (!on) return;
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
      ctx.addEventListener('statechange', paint);
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    }
    if (document.hidden) ctx.suspend().catch(() => {}); // abierta en otra pestaña: espera a que la vean
    else ctx.resume().catch(() => {});
    if (playing || loading) return;
    loading = true;
    const buffer = await load();
    loading = false;
    if (!buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);
    source.start();
    playing = true;
    fade(2);
    paint();
  }

  const buttons = [...document.querySelectorAll('.music-toggle')];
  function paint() {
    const active = sounding();
    for (const b of buttons) {
      b.innerHTML = active ? ON : OFF;
      b.title = active ? 'Silenciar la música (N)' : 'Poner la música (N)';
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(active));
    }
  }

  // ¿Ya sonaba antes de este clic o tecla? El mismo gesto que la arranca no debe silenciarla.
  let wasSounding = false;

  function toggle() {
    on = !(on && wasSounding);
    try {
      localStorage.setItem(KEY, on ? 'si' : 'no');
    } catch {}
    fade(0.6);
    start();
    paint();
  }

  for (const b of buttons) {
    b.addEventListener('click', (e) => {
      e.preventDefault();
      b.blur(); // que la barra espaciadora o Enter no lo vuelvan a presionar al jugar
      toggle();
    });
  }

  // En captura y antes que nada: anota si ya sonaba y, si no, aprovecha el gesto para arrancar
  const onGesture = (e) => {
    if (e.type === 'pointerdown' || e.type === 'keydown') wasSounding = sounding();
    if (on && !sounding()) start();
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, onGesture, { capture: true });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    toggle();
  });

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (on) ctx.resume().catch(() => {});
  });

  paint();
  // Se descarga desde que abre la página, para que suene en cuanto el navegador lo permita
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  return {
    /** Baja la música mientras hay reunión, para leer y discutir con calma. */
    duck(value) {
      if (value === ducked) return;
      ducked = value;
      fade(1.5);
    },
    get info() {
      return { on, playing, ducked, state: ctx?.state ?? null, volume: gain?.gain.value ?? 0, time: ctx?.currentTime ?? 0 };
    },
  };
}
