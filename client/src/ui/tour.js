// Modo Visita guiada: recorre el centro de datos parada por parada. Funciona sin servidor.
// Cada parada se muestra al llegar a su marcador; el guía camina detrás de ti.
// Llegas por la calle: en la caseta entregas tu identificación y te dan el gafete
// (visitorBadge.js); en recepción lo revisan junto con el motivo y desde ahí el gafete abre
// las puertas interiores.
import * as THREE from 'three';
import { INFO, TOUR } from '../data/site.js';
import { moveWithCollisions } from '../player/robot.js';
import { createRouteGuide } from '../scene/routeGuide.js';

const $ = (id) => document.getElementById(id);
const REACH = 1.1; // qué tan cerca del marcador hay que llegar
const GUIDE_GAP = 1.6; // distancia a la que te sigue el guía

export function createTour({ scene, world, guide, staff, badge, toast, onPlay, onExit, onStep }) {
  const dock = $('tour-dock');
  const controls = $('tour-controls');
  const panel = $('tour-panel');
  const stepText = $('tour-step');
  const title = $('tour-title');
  const short = $('tour-short');
  const detail = $('tour-detail');
  const more = $('tour-more');
  const end = $('tour-end');
  const closeBtn = $('tour-close');
  const showBtn = $('tour-show');
  let closed = false; // el jugador ocultó al guía con la X
  let index = -1;
  let stuck = 0;
  let waiting = false; // la parada espera algo (el registro, la revisión) antes de mostrar la meta
  let checkedIn = false;
  let vaultShown = false;
  let currentGuide = { title: '', text: '' };
  let lockedHintAt = -10;
  const doorNear = new Map();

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
  // Línea azul con flechas desde ti hasta el marcador (rodea paredes y pasa por puertas abiertas)
  const routeLine = createRouteGuide({ scene, colliders: world.colliders });
  const showMarker = (on) => {
    marker.visible = on;
    routeLine.setGoal(on ? TOUR[index].goal : null);
  };

  // X: oculta el globo; «Ver al guía» lo regresa (y cualquier instrucción nueva también)
  const setClosed = (on) => {
    closed = on;
    panel.classList.toggle('hidden', on);
    showBtn.classList.toggle('hidden', !on);
    more.classList.toggle('hidden', on || !detail.textContent);
  };
  closeBtn.addEventListener('click', () => setClosed(true));
  showBtn.addEventListener('click', () => {
    setClosed(false);
    pulse(panel);
  });

  more.addEventListener('click', () => {
    const open = detail.classList.toggle('hidden') === false;
    more.textContent = open ? 'Ver menos' : 'Ver más';
  });
  $('tour-exit').addEventListener('click', onExit);
  end.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', () => onPlay(b.dataset.play)));

  function pulse(el) {
    el.classList.remove('dialogue-pop');
    void el.offsetWidth;
    el.classList.add('dialogue-pop');
  }

  function setGuideSpeech(heading, text) {
    currentGuide = { title: heading, text };
    vaultShown = false;
    title.textContent = heading;
    short.textContent = text;
  }

  function show(i) {
    index = i;
    const step = TOUR[i];
    const info = step.info ? INFO[step.info] : null;
    stepText.textContent = `${i + 1} / ${TOUR.length}`;
    setGuideSpeech(step.title, step.say ?? (info ? `${info.short} ${step.short}` : step.short));
    detail.textContent = step.detail ?? info?.detail ?? '';
    detail.classList.add('hidden');
    more.textContent = 'Ver más';
    more.classList.toggle('hidden', !detail.textContent);
    end.classList.toggle('hidden', !!step.goal);
    setClosed(false);
    pulse(panel);
    if (step.unlock) {
      world.unlockDoorAt(step.unlock.x, step.unlock.z);
      badge.flash('Acceso liberado');
    }
    if (step.unlockAll) {
      world.unlockBadgeDoors();
      badge.flash('Recorrido completo');
    }
    onStep?.(i, step); // la tablet avisa de la parada nueva
    if (step.goal) marker.position.set(step.goal.x, 0.03, step.goal.z);
    waiting = false;
    // Pasos que esperan al jugador: en caseta/recepción cede el cuadro del guía
    const wait = (promise, then) => {
      waiting = true;
      panel.classList.add('hidden');
      more.classList.add('hidden');
      promise.then(() => {
        if (index !== i) return;
        waiting = false;
        then();
        setGuideSpeech(step.title, step.done);
        setClosed(false);
        pulse(panel);
        showMarker(!!step.goal);
        onStep?.(i, step, true); // nueva instrucción en la misma parada
      });
    };
    if (step.action === 'register') {
      wait(badge.register(), () => {
        world.openTurnstile();
        world.openEntrance();
      });
    }
    if (step.action === 'checkin') {
      wait(badge.checkIn(), () => {
        checkedIn = true;
        world.unlockDoorAt(-10, 10); // recepción → oficina
      });
    }
    showMarker(!!step.goal && !waiting);
  }

  // Puertas con lector: se desbloquean por sala; la bóveda siempre está restringida en la visita.
  function badgeDoors(pos, t) {
    let nearVault = false;
    for (const d of world.doors) {
      if (!d.badge) continue;
      const dist = Math.hypot(pos.x - d.x, pos.z - d.z);
      if (d.vault && dist < 2.2) nearVault = true;
      const close = dist < 1.35;
      if (d.locked) {
        if (d.vault && close) {
          if (!vaultShown && !waiting) {
            vaultShown = true;
            title.textContent = 'Acceso restringido · Bóveda';
            short.textContent =
              '¡Alto ahí! A la Bóveda de credenciales solo entra personal autorizado con gafete especial y PIN. Ni a mí me pasan la clave… y eso que doy los tours.';
            setClosed(false); // aviso importante: el globo vuelve aunque lo hayas ocultado
            pulse(panel);
            onStep?.(index, TOUR[index], true);
          }
          continue;
        }
        if (close && t - lockedHintAt > 3) {
          lockedHintAt = t;
          toast(
            !badge.has
              ? 'Puerta con lector: necesitas un gafete. Pídelo en la caseta de vigilancia.'
              : !checkedIn
                ? 'Puerta con lector: primero pasa a recepción a que revisen tu gafete.'
                : 'Aún no toca esa área: termina la parada actual para que tu gafete abra esta puerta.',
          );
        }
        continue;
      }
      if (d.near && !doorNear.get(d)) badge.flash();
      doorNear.set(d, d.near);
    }
    if (vaultShown && !nearVault && !waiting) {
      vaultShown = false;
      title.textContent = currentGuide.title;
      short.textContent = currentGuide.text;
    }
  }

  return {
    start(pos) {
      document.body.classList.add('tour-on');
      dock.classList.remove('hidden');
      controls.classList.remove('hidden');
      world.lockInteriorDoors();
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
      if (step.goal && !waiting && Math.hypot(player.position.x - step.goal.x, player.position.z - step.goal.z) < REACH) show(index + 1);
      badgeDoors(player.position, t);
      routeLine.update(dt, player.position, REACH);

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
      for (const s of staff) s.animate(dt, 0);
    },
  };
}
