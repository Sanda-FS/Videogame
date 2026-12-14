// Modo oscuro para toda la interfaz (menú, HUD, tablet, globos, tareas, reunión...).
// En vez de escribir a mano otra versión de cada regla, al arrancar se leen las reglas de
// style.css y se genera una copia «oscura» de sus colores: los fondos claros pasan a oscuros,
// el texto oscuro pasa a claro y los colores de acento (verde, rojo, ámbar) se quedan igual.
// Así cualquier pantalla nueva que se agregue a style.css también sale en oscuro sin tocar nada.
// La elección se guarda en el navegador; la primera vez se sigue al sistema operativo.

const KEY = 'tema';
const ROOT = ':root[data-theme="dark"]';

// Lo que no se puede deducir solo: las variables de la paleta
const VARS = `${ROOT} {
  color-scheme: dark;
  --ink: #e4ebf2;
  --panel: rgba(22, 30, 41, 0.94);
  --ok-deep: #5fe0cf;
}`;

// Iconos de línea, como los de los modos de juego
const SVG = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const MOON = SVG('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>');
const SUN = SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>');

const TEXT_PROPS = /^(color|caret-color|text-decoration-color|-webkit-text-fill-color|fill|stroke)$/;
const BG_PROPS = /^background/;
const BORDER_PROPS = /^(border|outline)/;
const COLOR_RE = /rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}\b|\bwhite\b|\bblack\b/g;

function parse(c) {
  if (c === 'white') return [255, 255, 255, 1];
  if (c === 'black') return [0, 0, 0, 1];
  if (c[0] === '#') {
    let h = c.slice(1);
    if (h.length <= 4) h = [...h].map((x) => x + x).join('');
    const n = (i) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const p = c.match(/[\d.]+%?/g).map(Number.parseFloat);
  return [p[0], p[1], p[2], p[3] ?? 1];
}

function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

const fmt = (h, s, l, a) => (a < 1 ? `hsla(${h.toFixed(0)}, ${(s * 100).toFixed(0)}%, ${(l * 100).toFixed(0)}%, ${a})` : `hsl(${h.toFixed(0)}, ${(s * 100).toFixed(0)}%, ${(l * 100).toFixed(0)}%)`);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Fondo claro -> superficie oscura con el mismo tono
function darkBg(c) {
  const rgba = parse(c);
  const [h, s, l] = toHsl(rgba);
  if (l < 0.75) return c; // acentos y fondos que ya son oscuros se quedan
  return fmt(h, s * 0.5, 0.12 + (1 - l) * 0.55, rgba[3]);
}
// Texto oscuro -> claro con el mismo tono (los grises tenues quedan legibles)
function lightText(c) {
  const rgba = parse(c);
  const [h, s, l] = toHsl(rgba);
  if (l >= 0.5) return c;
  return fmt(h, Math.min(s, 0.75), clamp(1.08 - l, 0.7, 0.93), rgba[3]);
}
// Línea clara -> línea apenas visible sobre lo oscuro
function darkBorder(c) {
  const rgba = parse(c);
  const [h, s, l] = toHsl(rgba);
  if (l < 0.6) return c;
  return fmt(h, s * 0.5, 0.22 + (1 - l) * 0.45, rgba[3]);
}

const isAccentBg = (v) =>
  /var\(--(ok|warn|crit|robot-color)\)/.test(v) ||
  (v.match(COLOR_RE) ?? []).some((c) => {
    const rgba = parse(c);
    const l = toHsl(rgba)[2];
    return rgba[3] > 0.5 && l >= 0.3 && l < 0.75;
  });

// Separa por comas o punto y coma que no estén dentro de paréntesis o comillas
function splitTop(text, sep) {
  const out = [];
  let depth = 0, quote = '', cur = '';
  for (const ch of text) {
    if (quote) { if (ch === quote) quote = ''; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === sep && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function darkSelector(sel) {
  return splitTop(sel, ',')
    .map((s) => s.trim())
    .map((s) => (/^(html|:root)\b/.test(s) ? s.replace(/^(html|:root)/, ROOT) : `${ROOT} ${s}`))
    .join(', ');
}

function darkRule(rule) {
  const decls = splitTop(rule.style.cssText, ';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => {
      const i = d.indexOf(':');
      return [d.slice(0, i).trim(), d.slice(i + 1).trim()];
    })
    .filter(([p]) => !p.startsWith('--'));
  const bg = decls.find(([p]) => BG_PROPS.test(p));
  const keepText = bg && isAccentBg(bg[1]); // texto oscuro sobre un botón de color: se queda
  const out = [];
  for (const [p, v] of decls) {
    let map = null;
    if (TEXT_PROPS.test(p)) map = keepText ? (c) => c : lightText;
    else if (BG_PROPS.test(p)) map = darkBg;
    else if (BORDER_PROPS.test(p)) map = v.includes('transparent') ? darkBg : darkBorder; // los picos de los globos son bordes
    if (!map) continue;
    // Se reescriben todas (aunque no cambien) para que el orden entre reglas siga igual
    out.push(`${p}: ${v.replace(COLOR_RE, map)}`);
  }
  return out.length ? `${darkSelector(rule.selectorText)} { ${out.join('; ')} }` : '';
}

function walk(rules) {
  let css = '';
  for (const r of rules) {
    if (r.selectorText !== undefined && r.style) css += darkRule(r) + '\n';
    else if (r.cssRules && r.conditionText !== undefined) {
      const inner = walk(r.cssRules);
      if (inner.trim()) css += `@${r.constructor.name === 'CSSSupportsRule' ? 'supports' : 'media'} ${r.conditionText} {\n${inner}}\n`;
    }
  }
  return css;
}

function build() {
  let css = VARS + '\n';
  for (const sheet of document.styleSheets) {
    if (sheet.ownerNode?.id === 'dark-theme') continue;
    try {
      css += walk(sheet.cssRules);
    } catch {
      // hojas de otro dominio (fuentes de Google): no se pueden leer y no hacen falta
    }
  }
  let el = document.getElementById('dark-theme');
  if (!el) {
    el = document.createElement('style');
    el.id = 'dark-theme';
    document.head.appendChild(el);
  }
  el.textContent = css;
}

export function createTheme() {
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {}
  let dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  build();
  // Si la hoja de estilos todavía no terminaba de cargar, se vuelve a armar al final
  if (document.readyState !== 'complete') window.addEventListener('load', build, { once: true });

  const buttons = [...document.querySelectorAll('.theme-toggle')];
  const apply = () => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    for (const b of buttons) {
      b.innerHTML = dark ? SUN : MOON;
      b.title = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
      b.setAttribute('aria-pressed', String(dark));
    }
  };
  for (const b of buttons) {
    b.addEventListener('click', (e) => {
      e.preventDefault();
      dark = !dark;
      try {
        localStorage.setItem(KEY, dark ? 'dark' : 'light');
      } catch {}
      apply();
    });
  }
  apply();
  return {
    get dark() {
      return dark;
    },
    rebuild: build,
  };
}
