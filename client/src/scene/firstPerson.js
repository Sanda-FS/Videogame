import * as THREE from 'three';
import { BOUNDS, WALL_H } from './mapData.js';

// Vista en primera persona: cámara a la altura de la pantalla del robot y mirar con el ratón.
// Convención del juego: el robot mira a +Z cuando yaw = 0 (rot = atan2(dx, dz)).
const SENSITIVITY = 0.0024;
const MAX_PITCH = 1.1;

export function createFirstPerson({ canvas, eyeHeight }) {
  const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.05, 320); // lejos: se ven el cielo y las nubes
  camera.rotation.order = 'YXZ';
  let yaw = 0;
  let pitch = 0;
  let active = false;

  const locked = () => document.pointerLockElement === canvas;

  document.addEventListener('mousemove', (e) => {
    if (!active || !locked()) return;
    yaw -= e.movementX * SENSITIVITY;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * SENSITIVITY, -MAX_PITCH, MAX_PITCH);
  });

  return {
    camera,
    get active() {
      return active;
    },
    get locked() {
      return locked();
    },
    get yaw() {
      return yaw;
    },
    setYaw(v) {
      yaw = v;
    },
    setPitch(v) {
      pitch = THREE.MathUtils.clamp(v, -MAX_PITCH, MAX_PITCH);
    },
    enable(startYaw) {
      active = true;
      yaw = startYaw;
      pitch = 0;
    },
    disable() {
      active = false;
      if (locked()) document.exitPointerLock();
    },
    lock() {
      if (active && !locked()) canvas.requestPointerLock?.()?.catch?.(() => {});
    },
    unlock() {
      if (locked()) document.exitPointerLock();
    },
    // Adelante y derecha en el suelo (para WASD)
    forward: () => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
    right: () => new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw)),
    follow(pos) {
      // Un poco adelante del centro del robot, a la altura de su pantalla
      camera.position.set(pos.x + Math.sin(yaw) * 0.12, eyeHeight, pos.z + Math.cos(yaw) * 0.12);
      camera.rotation.set(pitch, yaw + Math.PI, 0);
    },
    // ¿El punto está más o menos delante? (para elegir con qué interactuar)
    inFront(pos, x, z, maxAngle = 0.95) {
      const dx = x - pos.x;
      const dz = z - pos.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.7) return true;
      const dot = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / len;
      return dot > Math.cos(maxAngle);
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    },
  };
}

// Techo con paneles de luz: solo se ve en primera persona (desde arriba taparía todo).
export function buildCeiling(scene) {
  const group = new THREE.Group();
  const w = BOUNDS.maxX - BOUNDS.minX;
  const d = BOUNDS.maxZ - BOUNDS.minZ;
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    // Casi sin sombra: desde abajo solo le llega la luz de relleno y se veía gris
    new THREE.MeshStandardMaterial({ color: '#f3f6f9', roughness: 0.95, emissive: '#dfe6ee', emissiveIntensity: 0.55 }),
  );
  ceiling.rotation.x = Math.PI / 2; // la cara mira hacia abajo
  ceiling.position.set((BOUNDS.minX + BOUNDS.maxX) / 2, WALL_H, (BOUNDS.minZ + BOUNDS.maxZ) / 2);
  group.add(ceiling);

  const panelGeo = new THREE.PlaneGeometry(1.2, 0.5);
  const panelMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const panels = new THREE.InstancedMesh(panelGeo, panelMat, 64);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  let n = 0;
  for (let x = BOUNDS.minX + 2.5; x < BOUNDS.maxX; x += 5) {
    for (let z = BOUNDS.minZ + 2.5; z < BOUNDS.maxZ && n < 64; z += 5) {
      m.compose(new THREE.Vector3(x, WALL_H - 0.01, z), q, new THREE.Vector3(1, 1, 1));
      panels.setMatrixAt(n++, m);
    }
  }
  panels.count = n;
  group.add(panels);
  group.visible = false;
  scene.add(group);
  return group;
}
