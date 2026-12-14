// Ficha «¿Sabías que?»: qué es cada equipo del centro de datos (corto y, si quieres, detallado).
// Vive en la app «¿Sabías que?» de la tablet, junto con la lista de lo que ya descubriste
// (se guarda en el navegador, así que se va llenando partida tras partida).
import { INFO } from '../data/site.js';

const $ = (id) => document.getElementById(id);
const SEEN_KEY = 'intruso.descubiertos';

export function createInfoCard() {
  const empty = $('info-empty');
  const bodyEl = $('info-body');
  const title = $('info-title');
  const short = $('info-short');
  const detail = $('info-detail');
  const more = $('info-more');
  const count = $('info-count');
  const list = $('info-list');
  let current = null;
  const seen = new Set(readSeen());

  more.addEventListener('click', () => {
    const open = detail.classList.toggle('hidden') === false;
    more.textContent = open ? 'Ver menos' : 'Ver más';
  });

  function render(key) {
    const info = INFO[key];
    current = key;
    title.textContent = info.title;
    short.textContent = info.short;
    detail.textContent = info.detail;
    detail.classList.add('hidden');
    more.textContent = 'Ver más';
    empty.classList.add('hidden');
    bodyEl.classList.remove('hidden');
    drawList();
  }

  // Lista de lo descubierto: un botón por ficha (las que faltan salen como «???»)
  function drawList() {
    const keys = Object.keys(INFO);
    count.textContent = `${keys.filter((k) => seen.has(k)).length}/${keys.length}`;
    list.replaceChildren(
      ...keys.map((k) => {
        const b = document.createElement('button');
        b.type = 'button';
        const known = seen.has(k);
        b.textContent = known ? INFO[k].title : '???';
        b.disabled = !known;
        b.classList.toggle('active', k === current);
        if (known) b.addEventListener('click', () => render(k));
        return b;
      }),
    );
  }

  function show(key) {
    if (!INFO[key]) return false;
    if (!seen.has(key)) {
      seen.add(key);
      localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
    }
    render(key);
    return true;
  }

  drawList();
  return {
    show,
    // Lo explicó la guía de la visita: cuenta como descubierto sin cambiar la ficha abierta
    learn(key) {
      if (!INFO[key] || seen.has(key)) return;
      seen.add(key);
      localStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
      drawList();
    },
    hide() {}, // la ficha se queda en la tablet; la tablet se guarda con T
    has: (key) => !!INFO[key],
    get current() {
      return current;
    },
  };
}

function readSeen() {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
