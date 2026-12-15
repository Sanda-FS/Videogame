// Música de fondo: un loop muy bajito que no estorba.
// - Empieza con el primer clic o tecla (los navegadores bloquean el audio antes de eso).
// - Entra y sale con un fundido, baja en las reuniones y se calla si cambias de pestaña.
// - Se apaga con el botón de la nota (menú y tablet) o con N, y recuerda la elección.
// Web Audio en vez de <audio loop>: así el loop no deja un hueco al repetirse.
const KEY = 'musica';
const VOLUME = 0.14;
const VOLUME_MEETING = 0.05;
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

  // Se llama desde un clic o una tecla; la canción solo se descarga si la música está encendida
  async function start() {
    if (!on) return;
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
      gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    }
    if (!document.hidden) ctx.resume().catch(() => {});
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
    fade(4);
  }

  const buttons = [...document.querySelectorAll('.music-toggle')];
  function paint() {
    for (const b of buttons) {
      b.innerHTML = on ? ON : OFF;
      b.title = on ? 'Silenciar la música (N)' : 'Poner la música (N)';
      b.setAttribute('aria-label', b.title);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  function toggle() {
    on = !on;
    try {
      localStorage.setItem(KEY, on ? 'si' : 'no');
    } catch {}
    paint();
    fade(0.6);
    start();
  }

  for (const b of buttons) {
    b.addEventListener('click', (e) => {
      e.preventDefault();
      b.blur(); // que la barra espaciadora o Enter no lo vuelvan a presionar al jugar
      toggle();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyN' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    toggle();
  });

  // Primer gesto: en algunos navegadores el primero no basta, por eso se quitan hasta que suena
  const gestures = ['pointerup', 'keydown'];
  const onGesture = () => {
    start();
    if (ctx?.state === 'running' && playing) for (const g of gestures) window.removeEventListener(g, onGesture);
  };
  for (const g of gestures) window.addEventListener(g, onGesture);

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (on) ctx.resume().catch(() => {});
  });

  paint();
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
