// Ficha «¿Sabías que?»: qué es cada equipo del centro de datos (corto y, si quieres, detallado).
import { INFO } from '../data/site.js';

const $ = (id) => document.getElementById(id);

export function createInfoCard() {
  const root = $('info-card');
  const title = $('info-title');
  const short = $('info-short');
  const detail = $('info-detail');
  const more = $('info-more');
  let current = null;

  more.addEventListener('click', () => {
    const open = detail.classList.toggle('hidden') === false;
    more.textContent = open ? 'Ver menos' : 'Ver más';
  });
  $('info-close').addEventListener('click', hide);

  function show(key) {
    const info = INFO[key];
    if (!info) return false;
    if (current === key && !root.classList.contains('hidden')) {
      hide();
      return true;
    }
    current = key;
    title.textContent = info.title;
    short.textContent = info.short;
    detail.textContent = info.detail;
    detail.classList.add('hidden');
    more.textContent = 'Ver más';
    root.classList.remove('hidden');
    return true;
  }

  function hide() {
    current = null;
    root.classList.add('hidden');
  }

  return {
    show,
    hide,
    has: (key) => !!INFO[key],
    get isOpen() {
      return !root.classList.contains('hidden');
    },
  };
}
