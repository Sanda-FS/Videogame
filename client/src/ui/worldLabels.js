// Nombres flotantes de lo que se puede usar: lo que toca hacer (siempre visible), lo que
// tienes enfrente (con la tecla E) y lo que hay cerca, en pequeño. Son HTML encima del canvas,
// así el texto se lee nítido a cualquier zoom.
import * as THREE from 'three';

const NEAR_RANGE = 3.2; // metros: a esta distancia se ven los nombres de alrededor
const MAX_NEAR = 4;
const GAP = 4; // px entre etiquetas

export function createWorldLabels() {
  const root = document.getElementById('world-labels');
  const pool = [];
  const v = new THREE.Vector3();

  function slot(i) {
    if (!pool[i]) {
      const node = document.createElement('div');
      const key = document.createElement('kbd');
      const text = document.createElement('span');
      key.textContent = 'E';
      node.append(key, text);
      root.append(node);
      pool[i] = { node, text, label: null, cls: null, w: 0, h: 0 };
    }
    return pool[i];
  }

  function hideFrom(i) {
    for (; i < pool.length; i++) if (pool[i].cls !== 'hidden') pool[i].node.className = pool[i].cls = 'hidden';
  }

  return {
    hide: () => hideFrom(0),
    /**
     * items: [{ it, text, kind }] de lo que toca hacer; nearest: lo que abre E ahora;
     * others: todo lo demás que se puede ver con E. player: posición del robot.
     */
    update({ items, nearest, nearestText, others, player, camera, iso, width, height }) {
      const list = [];
      const add = (it, text, cls) => list.push({ it, text, cls });
      if (nearest) add(nearest, nearestText, `near ${items.find((x) => x.it === nearest)?.kind ?? ''}`.trim());
      for (const x of items) if (x.it !== nearest && x.text) add(x.it, x.text, x.kind);
      const names = new Set(list.map((x) => x.text));
      const around = [];
      for (const it of others) {
        if (it === nearest || items.some((x) => x.it === it)) continue;
        const d = Math.hypot(it.object.position.x - player.x, it.object.position.z - player.z) - it.reach;
        if (d < NEAR_RANGE) around.push({ it, d });
      }
      around.sort((a, b) => a.d - b.d);
      let left = MAX_NEAR;
      for (const { it } of around) {
        if (!left) break;
        const name = it.label.replace(/^Revisar r/, 'R'); // «Revisar rack R-A3» → «Rack R-A3»
        if (names.has(name)) continue; // dos aires iguales: basta con un nombre
        names.add(name);
        add(it, name, 'around');
        left--;
      }

      const placed = [];
      let n = 0;
      for (const x of list) {
        v.copy(x.it.object.position).setY(x.it.labelY ?? (iso ? 1.5 : 1.15)).project(camera);
        const first = x.it === nearest;
        const visible = v.z > -1 && v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.94;
        if (!visible && !first) continue;
        const s = slot(n);
        if (s.label !== x.text) s.text.textContent = s.label = x.text;
        if (s.cls !== x.cls) s.node.className = s.cls = x.cls;
        s.w = s.node.offsetWidth;
        s.h = s.node.offsetHeight;
        const half = s.w / 2 + 8;
        const px = Math.min(width - half, Math.max(half, (visible ? v.x + 1 : 1) * 0.5 * width));
        let py = visible ? (1 - v.y) * 0.5 * height : height * 0.7;
        const hits = (y) => placed.find((p) => Math.abs(p.x - px) < (p.w + s.w) / 2 + GAP && Math.abs(p.y - y) < (p.h + s.h) / 2 + GAP);
        // Si se encima con otra, sube; las de alrededor mejor no se muestran
        let hit = hits(py);
        if (hit && x.cls === 'around') {
          s.node.className = s.cls = 'hidden';
          continue;
        }
        for (let k = 0; hit && k < 5; k++) {
          py = hit.y - (hit.h + s.h) / 2 - GAP - 1;
          hit = hits(py);
        }
        s.node.style.transform = `translate(${Math.round(px - s.w / 2)}px, ${Math.round(py - s.h / 2)}px)`;
        placed.push({ x: px, y: py, w: s.w, h: s.h });
        n++;
      }
      hideFrom(n);
    },
  };
}
