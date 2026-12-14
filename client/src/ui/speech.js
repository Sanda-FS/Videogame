// Globos de diálogo de los NPC de la visita (guía, guardia y recepcionista).
// Cada globo es HTML normal (texto y botones) que cada cuadro se coloca encima de la cabeza
// de su robot, en la vista de arriba y en primera persona. Si el robot queda fuera de la
// pantalla, detrás de la cámara o muy lejos, el globo baja como subtítulo al centro de abajo
// para que nunca se pierda lo que dice.
import * as THREE from 'three';

const HEAD_Y = 1.75; // altura del pico del globo, arriba del cartel con el nombre
const HEAD_Y_FP = 1.45; // en primera persona el ojo va a 1 m: más bajo para que quepa de cerca
const MARGIN = 12; // px libres en los bordes de la pantalla
const TOP_SAFE = 64; // no tapar el chip del cuarto ni la credencial de arriba
const FAR_FP = 14; // en primera persona, más lejos que esto el globo baja como subtítulo

const point = new THREE.Vector3();
const toNpc = new THREE.Vector3();
const camDir = new THREE.Vector3();

export function createSpeech() {
  const items = []; // { el, root }

  return {
    // Ata un globo (el contenedor .speech) a un robot
    // dock: false = si su robot no se ve, el globo se oculta en vez de bajar como subtítulo
    attach(el, root, { dock = true } = {}) {
      items.push({ el, root, dock });
    },
    clear() {
      items.length = 0;
    },
    update(camera, { firstPerson, width, height }) {
      const docked = [];
      const placed = []; // globos ya puestos este cuadro, para no encimarlos
      for (const it of items) {
        const card = it.el.firstElementChild;
        const visible = !!card && !card.classList.contains('hidden') && it.root.parent;
        it.el.classList.toggle('off', !visible);
        if (!visible) continue;
        point.set(it.root.position.x, firstPerson ? HEAD_Y_FP : HEAD_Y, it.root.position.z);
        let onScreen = true;
        if (firstPerson) {
          camera.getWorldDirection(camDir);
          toNpc.copy(point).sub(camera.position);
          if (toNpc.dot(camDir) <= 0.2 || toNpc.length() > FAR_FP) onScreen = false;
        }
        point.project(camera);
        const x = (point.x + 1) * 0.5 * width;
        const y = (1 - point.y) * 0.5 * height;
        if (x < MARGIN || x > width - MARGIN || y < 0 || y > height - MARGIN) onScreen = false;
        if (!onScreen) {
          if (it.dock) docked.push(it.el);
          else it.el.classList.add('off');
          continue;
        }
        it.el.classList.remove('docked');
        const w = it.el.offsetWidth;
        const h = it.el.offsetHeight;
        // El pico apunta a la cabeza; el globo se recorre para no salirse de la pantalla
        const left = Math.min(Math.max(x - w / 2, MARGIN), width - MARGIN - w);
        let top = Math.max(y - h, TOP_SAFE);
        // Si choca con otro globo, se sube arriba de él (o se baja si arriba no cabe)
        for (let pass = 0; pass < 4; pass++) {
          const hit = placed.find((r) => left < r.left + r.w && r.left < left + w && top < r.top + r.h && r.top < top + h);
          if (!hit) break;
          top = hit.top - h - 6 >= TOP_SAFE ? hit.top - h - 6 : hit.top + hit.h + 6;
        }
        placed.push({ left, top, w, h });
        it.el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
        it.el.style.setProperty('--tail-x', `${Math.round(Math.min(Math.max(x - left, 22), w - 22))}px`);
        it.el.classList.toggle('below', Math.abs(top - (y - h)) > 1); // se movió: sin pico
      }
      // Los que no se ven: subtítulos abajo al centro, uno arriba del otro
      let bottom = 96;
      for (const el of docked) {
        el.classList.add('docked');
        el.classList.remove('below');
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        el.style.transform = `translate(${Math.round((width - w) / 2)}px, ${Math.round(height - bottom - h)}px)`;
        bottom += h + 8;
      }
    },
  };
}
