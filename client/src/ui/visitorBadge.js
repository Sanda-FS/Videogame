// Visita guiada: registro en recepción y credencial de visitante.
// La credencial solo lleva el nombre y la foto de tu robot (un render chico con tu color)
// y se queda en pantalla toda la visita; brilla cuando abre una puerta.
import * as THREE from 'three';
import { createRobot } from '../player/robot.js';

const $ = (id) => document.getElementById(id);

export function createVisitorBadge({ template, color }) {
  const modal = $('register');
  const form = modal.querySelector('form');
  const nameInput = $('register-name');
  const rules = $('register-rules');
  const photoImg = $('register-photo');
  const timeText = $('register-time');
  const badge = $('badge');
  const status = $('badge-status');
  let photo = null;
  let has = false;
  let open = false;
  let flashTimer = 0;
  let nickname = '';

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
    // Abre el formulario; se resuelve al registrarse (no se puede cerrar sin registrarse).
    register() {
      photo ??= robotPhoto(template, color);
      photoImg.src = photo;
      nameInput.value = nickname;
      rules.checked = false;
      const now = new Date();
      timeText.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      modal.classList.remove('hidden');
      open = true;
      setTimeout(() => nameInput.focus(), 50);
      return new Promise((resolve) => {
        form.onsubmit = (e) => {
          e.preventDefault();
          const name = nameInput.value.trim();
          if (!name) return nameInput.focus();
          form.onsubmit = null;
          modal.classList.add('hidden');
          open = false;
          document.activeElement?.blur?.();
          $('badge-photo').src = photo;
          $('badge-name').textContent = name;
          badge.classList.remove('hidden');
          badge.classList.add('new');
          setTimeout(() => badge.classList.remove('new'), 1200);
          has = true;
          resolve(name);
        };
      });
    },
    // La credencial abrió algo: brillo verde y aviso junto a la tarjeta.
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
      open = false;
    },
  };
}

// Foto tipo credencial: el robot del jugador de frente, con fondo liso. Se dibuja una sola
// vez en un renderer chico aparte y se guarda como imagen.
function robotPhoto(template, color, w = 240, h = 300) {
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
