// Visita guiada: en la caseta entregas tu identificación y el guardia te da un gafete de
// visitante; en recepción te piden el gafete y el motivo de la visita antes de dejarte pasar.
// El gafete lleva tu nombre, la foto de tu robot (un render chico con tu color) y el motivo;
// se queda en pantalla toda la visita y brilla cuando abre una puerta.
import * as THREE from 'three';
import { createRobot } from '../player/robot.js';
import { playSound } from './sounds.js';

const $ = (id) => document.getElementById(id);

export function createVisitorBadge({ template, color }) {
  const modal = $('register');
  const form = modal.querySelector('form');
  const nameInput = $('register-name');
  const reasonSelect = $('register-reason');
  const checkin = $('checkin');
  const checkinCard = checkin.querySelector('.checkin-card');
  const line = $('checkin-line');
  const actions = $('checkin-actions');
  const rules = $('register-rules');
  const photoImg = $('register-photo');
  const timeText = $('register-time');
  const badge = $('badge');
  const status = $('badge-status');
  const guardSay = $('guard-say');
  const guardLine = $('guard-line');
  let guardTimer = 0;
  // El guardia habla desde su globo, arriba de la caseta
  const guard = (text, ms = 0) => {
    clearTimeout(guardTimer);
    guardLine.textContent = text;
    guardSay.classList.remove('hidden');
    if (ms) guardTimer = setTimeout(() => guardSay.classList.add('hidden'), ms);
  };
  let photo = null;
  let has = false;
  let open = false;
  let flashTimer = 0;
  let nickname = '';
  let name = '';
  let reason = '';

  const releaseCursor = () => {
    if (document.pointerLockElement) document.exitPointerLock?.();
  };

  return {
    get isOpen() {
      return open;
    },
    get has() {
      return has;
    },
    setNickname(n) {
      nickname = n;
    },
    // Caseta: abre el formulario modal y pausa al jugador hasta registrarse.
    register() {
      playSound('cameraShutter');
      photo ??= robotPhoto(template, color);
      photoImg.src = photo;
      nameInput.value = nickname;
      rules.checked = false;
      const now = new Date();
      timeText.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      modal.classList.remove('hidden');
      guard('Buenas. Para pasar necesito una identificación: te anoto en la bitácora y te doy tu gafete.');
      open = true;
      setTimeout(() => nameInput.focus(), 50);
      return new Promise((resolve) => {
        form.onsubmit = (e) => {
          e.preventDefault();
          name = nameInput.value.trim();
          if (!name) return nameInput.focus();
          reason = reasonSelect.value;
          form.onsubmit = null;
          modal.classList.add('hidden');
          open = false;
          document.activeElement?.blur?.();
          $('badge-photo').src = photo;
          $('badge-name').textContent = name;
          $('badge-reason').textContent = `Visitante · ${reason}`;
          badge.classList.remove('hidden');
          badge.classList.add('new');
          setTimeout(() => badge.classList.remove('new'), 1200);
          has = true;
          guard(`Listo, ${name}. Aquí está tu gafete; pasa por el torniquete y sigue a tu guía.`, 7000);
          resolve(name);
        };
      });
    },
    // Recepción: diálogo en la barra inferior sin bloquear la pantalla ni el movimiento.
    checkIn() {
      checkin.classList.remove('hidden');
      releaseCursor();
      const say = (html, buttons) => {
        line.innerHTML = html;
        actions.replaceChildren(
          ...buttons.map(([text, onClick, primary]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = text;
            if (primary) b.className = 'primary';
            b.addEventListener('click', onClick);
            return b;
          }),
        );
      };
      const reasons = [...reasonSelect.options].map((o) => o.value);
      return new Promise((resolve) => {
        const askReason = (wrong) => {
          checkinCard.classList.toggle('wrong', wrong);
          say(
            wrong
              ? 'Mmm, eso no coincide con lo que registraste en la caseta. Revisa tu gafete: <strong>¿cuál es el motivo de tu visita?</strong>'
              : `Gracias, ${escapeHtml(name)}. Tu gafete está vigente. <strong>¿Cuál es el motivo de tu visita?</strong>`,
            reasons.map((r) => [r, () => (r === reason ? accepted() : askReason(true))]),
          );
        };
        const accepted = () => {
          checkinCard.classList.remove('wrong');
          this.flash('Aceptado');
          say('<strong>Aceptado, adelante.</strong> Tu gafete ya abre las puertas del recorrido. Tu guía te acompaña.', [
            ['Gracias', () => {
              checkin.classList.add('hidden');
              document.activeElement?.blur?.();
              resolve();
            }, true],
          ]);
        };
        say('Hola, bienvenido. <strong>¿Me muestras tu gafete de visitante?</strong>', [
          ['Mostrar mi gafete', () => {
            this.flash('Gafete revisado');
            askReason(false);
          }, true],
        ]);
      });
    },
    // El gafete abrió algo: brillo verde y aviso junto a la tarjeta.
    flash(text = 'Acceso concedido') {
      if (!has) return;
      status.textContent = `✓ ${text}`;
      badge.classList.add('ok');
      clearTimeout(flashTimer);
      flashTimer = setTimeout(() => badge.classList.remove('ok'), 1100);
    },
    hide() {
      badge.classList.add('hidden');
      modal.classList.add('hidden');
      checkin.classList.add('hidden');
      guardSay.classList.add('hidden');
      open = false;
    },
  };
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Foto tipo credencial: el robot del jugador de frente, con fondo liso. Se dibuja una sola
// vez en un renderer chico aparte y se guarda como imagen.
export function robotPhoto(template, color, w = 240, h = 300) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dce8f3');
  scene.add(new THREE.HemisphereLight('#ffffff', '#b8c6d4', 2.0));
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(1.2, 2, 2.5);
  scene.add(key);
  const robot = createRobot(template, { color });
  robot.root.rotation.y = -0.25; // un poco de tres cuartos
  scene.add(robot.root);
  const camera = new THREE.PerspectiveCamera(26, w / h, 0.05, 20);
  camera.position.set(0.1, 0.74, 1.75);
  camera.lookAt(0, 0.64, 0);
  renderer.render(scene, camera);
  const url = canvas.toDataURL('image/png');
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}
