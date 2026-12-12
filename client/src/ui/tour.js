// Modo Visita guiada: recorre el centro de datos parada por parada. Funciona sin servidor.
// Cada parada se muestra al llegar a su marcador; el guía camina detrás de ti.
import * as THREE from 'three';
import { INFO, TOUR } from '../data/site.js';
import { moveWithCollisions } from '../player/robot.js';

const $ = (id) => document.getElementById(id);
const REACH = 1.1; // qué tan cerca del marcador hay que llegar
const GUIDE_GAP = 1.6; // distancia a la que te sigue el guía

export function createTour({ scene, world, guide, guard, onPlay, onExit }) {
  const panel = $('tour-panel');
  const stepText = $('tour-step');
  const title = $('tour-title');
  const short = $('tour-short');
  const detail = $('tour-detail');
  const more = $('tour-more');
  const end = $('tour-end');
  let index = -1;
  let stuck = 0;

  // Marcador en el piso: anillo que late
  const marker = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.55, 40),
    new THREE.MeshBasicMaterial({ color: '#2f80ed', transparent: true, opacity: 0.85, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  const dot = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 24),
    new THREE.MeshBasicMaterial({ color: '#2f80ed', transparent: true, opacity: 0.6, depthWrite: false }),
  );
  dot.rotation.x = -Math.PI / 2;
  marker.add(ring, dot);
  marker.position.y = 0.03;
  marker.visible = false;
  scene.add(marker);

  more.addEventListener('click', () => {
    const open = detail.classList.toggle('hidden') === false;
    more.textContent = open ? 'Ver menos' : 'Ver más';
  });
  $('tour-exit').addEventListener('click', onExit);
  end.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => onPlay(b.dataset.play)));

  function show(i) {
    index = i;
    const step = TOUR[i];
    const info = step.info ? INFO[step.info] : null;
    stepText.textContent = `Visita guiada · parada ${i + 1} de ${TOUR.length}`;
    title.textContent = step.title;
    short.textContent = info ? `${info.short} ${step.short}` : step.short;
    detail.textContent = step.detail ?? info?.detail ?? '';
    detail.classList.add('hidden');
    more.textContent = 'Ver más';
    more.classList.toggle('hidden', !detail.textContent);
    end.classList.toggle('hidden', !!step.goal);
    panel.classList.remove('hidden');
    marker.visible = !!step.goal;
    if (step.goal) marker.position.set(step.goal.x, 0.03, step.goal.z);
  }

  return {
    start(pos) {
      world.openEntrance();
      guide.root.position.set(pos.x + 1, 0, pos.z + 0.8);
      show(0);
    },
    get active() {
      return index >= 0;
    },
    update(dt, t, pos) {
      if (index < 0) return;
      const player = { position: pos };
      ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
      const step = TOUR[index];
      if (step.goal && Math.hypot(player.position.x - step.goal.x, player.position.z - step.goal.z) < REACH) show(index + 1);

      // El guía te sigue sin atravesar paredes; si se atora, aparece detrás de ti
      const g = guide.root.position;
      const dx = player.position.x - g.x;
      const dz = player.position.z - g.z;
      const dist = Math.hypot(dx, dz);
      const moving = dist > GUIDE_GAP;
      if (moving) {
        const step3 = new THREE.Vector3(dx / dist, 0, dz / dist).multiplyScalar(Math.min(dist - GUIDE_GAP, 3.4 * dt));
        moveWithCollisions(g, step3, world.colliders);
        // Atorado = no se acerca (resbalar a lo largo de una pared no cuenta como avanzar)
        const after = Math.hypot(player.position.x - g.x, player.position.z - g.z);
        stuck = dist - after < step3.length() * 0.3 ? stuck + dt : 0;
        if (stuck > 1.2 && dist > 3) {
          g.set(player.position.x - dx / dist, 0, player.position.z - dz / dist);
          stuck = 0;
        }
      }
      guide.face(new THREE.Vector3(dx, 0, dz), dt);
      guide.animate(dt, moving ? 1 : 0);
      guard.animate(dt, 0);
    },
  };
}
