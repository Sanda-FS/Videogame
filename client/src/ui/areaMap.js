// Mapa de áreas: plano del centro de datos con los nombres de cada cuarto, sus puertas
// (conexiones) y un marcador con tu posición. Se abre y cierra con M o con el botón del HUD.
// No es modal: no pausa nada ni bloquea mensajes del servidor (reuniones, secuestros…), y se
// cierra solo cuando empieza una reunión o una animación.
import { ROOMS, WALLS, BOUNDS, MEETING_TABLE } from '../scene/mapData.js';

const NS = 'http://www.w3.org/2000/svg';
const PAD = 1.2;
const svgEl = (tag, attrs = {}) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

// Conexiones entre cuartos según los huecos de las paredes (para la lista de texto)
function doorLinks() {
  const roomAt = (x, z) => ROOMS.find((r) => x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2);
  const links = [];
  for (const w of WALLS) {
    for (const [a, b] of w.doors ?? []) {
      const mid = (a + b) / 2;
      const [p, q] = w.axis === 'x' ? [[mid, w.at - 0.5], [mid, w.at + 0.5]] : [[w.at - 0.5, mid], [w.at + 0.5, mid]];
      const r1 = roomAt(...p);
      const r2 = roomAt(...q);
      links.push({ w, a, b, from: r1?.name ?? 'Calle', to: r2?.name ?? 'Calle' });
    }
  }
  return links;
}

export function createAreaMap({ button }) {
  const root = document.createElement('div');
  root.id = 'area-map';
  root.className = 'area-map hidden';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Mapa de áreas');

  const head = document.createElement('div');
  head.className = 'area-map-head';
  head.innerHTML = '<strong>Mapa del centro de datos</strong>';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'area-map-close';
  close.innerHTML = 'Cerrar <kbd>M</kbd>';
  head.append(close);

  const w = BOUNDS.maxX - BOUNDS.minX + PAD * 2;
  const h = BOUNDS.maxZ - BOUNDS.minZ + PAD * 2;
  const svg = svgEl('svg', { viewBox: `${BOUNDS.minX - PAD} ${BOUNDS.minZ - PAD} ${w} ${h}`, class: 'area-map-svg' });

  // Cuartos
  for (const r of ROOMS) {
    svg.append(svgEl('rect', { x: r.x1, y: r.z1, width: r.x2 - r.x1, height: r.z2 - r.z1, fill: r.floor, class: 'am-room', 'data-room': r.id }));
    // (el cuarto donde estás se pinta con la clase .here)
  }
  // Paredes con sus puertas (los huecos son las conexiones)
  for (const wall of WALLS) {
    const cuts = [...(wall.doors ?? [])].sort((a, b) => a[0] - b[0]);
    let from = wall.from;
    const segs = [];
    for (const [a, b] of cuts) {
      segs.push([from, a]);
      from = b;
    }
    segs.push([from, wall.to]);
    for (const [a, b] of segs) {
      if (b - a < 0.01) continue;
      const line = wall.axis === 'x' ? { x1: a, y1: wall.at, x2: b, y2: wall.at } : { x1: wall.at, y1: a, x2: wall.at, y2: b };
      svg.append(svgEl('line', { ...line, class: wall.glass ? 'am-wall glass' : 'am-wall' }));
    }
    for (const [a, b] of cuts) {
      const m = (a + b) / 2;
      const [cx, cy] = wall.axis === 'x' ? [m, wall.at] : [wall.at, m];
      svg.append(svgEl('circle', { cx, cy, r: 0.45, class: 'am-door' }));
    }
  }
  // Mesa de juntas (botón de emergencia) y servidores
  svg.append(svgEl('ellipse', { cx: MEETING_TABLE.x, cy: MEETING_TABLE.z, rx: MEETING_TABLE.w / 2, ry: MEETING_TABLE.d / 2, class: 'am-table' }));
  for (const r of ROOMS) {
    if (!r.server) continue;
    svg.append(svgEl('rect', { x: r.server.x - 0.45, y: r.server.z - 0.45, width: 0.9, height: 0.9, rx: 0.15, class: 'am-server' }));
  }
  // Nombres
  for (const r of ROOMS) {
    // Nombre arriba del cuarto (al centro de la oficina está la mesa). Colores como atributos:
    // el plano siempre es claro, también en modo oscuro.
    const cx = (r.x1 + r.x2) / 2;
    const cy = r.z1 + 1.5;
    const t = svgEl('text', { x: cx, y: cy, class: 'am-label', fill: '#1a2433' });
    t.textContent = r.name;
    svg.append(t);
    if (r.server) {
      const s = svgEl('text', { x: cx, y: cy + 1.25, class: 'am-tag', fill: '#4a5866' });
      s.textContent = r.server.id;
      svg.append(s);
    }
  }
  const tableLabel = svgEl('text', { x: MEETING_TABLE.x, y: MEETING_TABLE.z + 1.35, class: 'am-tag', fill: '#4a5866' });
  tableLabel.textContent = 'Botón';
  svg.append(tableLabel);

  // Marcador: tú (punto + flecha de hacia dónde miras)
  const me = svgEl('g', { class: 'am-me' });
  me.append(svgEl('circle', { r: 1.1, class: 'am-me-halo' }), svgEl('circle', { r: 0.55, class: 'am-me-dot' }), svgEl('path', { d: 'M0 -1.25 L0.5 -0.45 L-0.5 -0.45 Z', class: 'am-me-arrow' }));
  svg.append(me);

  const legend = document.createElement('div');
  legend.className = 'area-map-legend';
  legend.innerHTML =
    '<span><i class="lg-me"></i>Tú</span><span><i class="lg-door"></i>Puerta</span><span><i class="lg-server"></i>Servidor</span>';
  const links = document.createElement('details');
  links.className = 'area-map-links';
  links.innerHTML = `<summary>Conexiones</summary><ul>${doorLinks()
    .map((l) => `<li>${l.from} ↔ ${l.to}</li>`)
    .join('')}</ul>`;

  root.append(head, svg, legend, links);
  document.body.append(root);

  let open = false;
  const set = (on) => {
    open = on;
    root.classList.toggle('hidden', !on);
    button?.setAttribute('aria-pressed', String(on));
  };
  close.addEventListener('click', () => set(false));
  button?.addEventListener('click', () => set(!open));

  return {
    get isOpen() {
      return open;
    },
    toggle() {
      set(!open);
    },
    hide() {
      if (open) set(false);
    },
    // Cada cuadro mientras está abierto: posición, rumbo y cuarto actual
    update(pos, yaw, roomId) {
      if (!open || !pos) return;
      me.setAttribute('transform', `translate(${pos.x.toFixed(2)} ${pos.z.toFixed(2)}) rotate(${((-yaw * 180) / Math.PI + 180).toFixed(1)})`);
      for (const r of svg.querySelectorAll('.am-room')) r.classList.toggle('here', r.dataset.room === roomId);
    },
  };
}
