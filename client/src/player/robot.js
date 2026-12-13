import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { textSprite } from '../scene/world.js';

// robot.glb: raíz con origen en los pies, mira a +Z.
// Piezas: Body > Head > Screen, Body > Arm_L/Arm_R, Leg_L/Leg_R.
// Materiales: Body, Dark, TeamColor, Screen.

export async function loadRobotTemplate(url = '/models/robot.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return gltf.scene;
}

// Carteles de nombre de todos los robots: main.js los separa en pantalla si se enciman.
export const nameTags = new Set();
export const NAME_TAG_Y = 1.4;

// robot.glb: el bisel inclinado de la pantalla (material Dark, dentro de Head) cae justo en el
// mismo plano que el chaflán de la frente (y + z = 0.545) y parpadeaba. Se le da prioridad de
// profundidad al bisel: se ve como una orilla oscura fija. La pantalla (los ojos) está solo
// 1.5 mm delante del marco, así que lleva una prioridad todavía mayor: si no, el marco la tapa
// y la cara se ve negra. Llamar una vez sobre la plantilla.
export function fixRobotTemplate(template) {
  const priority = (o, factor, units) => {
    if (!o.isMesh || o.material.polygonOffset) return;
    o.material = o.material.clone();
    o.material.polygonOffset = true;
    o.material.polygonOffsetFactor = factor;
    o.material.polygonOffsetUnits = units;
  };
  template.getObjectByName('Head')?.traverse((o) => {
    if (o.material?.name === 'Dark') priority(o, -1, -2);
    if (o.material?.name === 'Screen') priority(o, -2, -8);
  });
  return template;
}

export function createRobot(template, { color, name }) {
  const root = template.clone(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = o.material.clone(); // un material por robot
    if (o.material.name === 'TeamColor') o.material.color.set(color);
  });

  const part = (n) => root.getObjectByName(n);
  const parts = {
    body: part('Body'),
    head: part('Head'),
    armL: part('Arm_L'),
    armR: part('Arm_R'),
    legL: part('Leg_L'),
    legR: part('Leg_R'),
  };
  const base = {
    bodyY: parts.body?.position.y ?? 0,
    armL: parts.armL?.rotation.x ?? 0,
    armR: parts.armR?.rotation.x ?? 0,
    legL: parts.legL?.rotation.x ?? 0,
    legR: parts.legR?.rotation.x ?? 0,
  };

  if (name) {
    const tag = textSprite(name, { bg: 'rgba(255,255,255,0.92)', fg: color, size: 34 });
    tag.position.y = NAME_TAG_Y;
    root.add(tag);
    nameTags.add(tag);
  }

  let phase = Math.random() * Math.PI * 2;
  let walkBlend = 0;
  let yaw = 0;

  // Cartel "SIN CONEXIÓN" cuando el hacker le secuestra la sesión
  const frozenTag = textSprite('⏸ SIN CONEXIÓN', { bg: 'rgba(243,107,107,0.95)', fg: '#ffffff', size: 30 });
  frozenTag.position.y = 1.75;
  frozenTag.visible = false;
  root.add(frozenTag);
  const screen = root.getObjectByName('Screen');
  const screenColor = screen?.material.emissive?.clone();
  let frozen = false;

  return {
    root,
    get frozen() {
      return frozen;
    },
    setFrozen(on) {
      if (on === frozen) return;
      frozen = on;
      frozenTag.visible = on;
      if (screen?.material.emissive) {
        if (on) screen.material.emissive.set('#f36b6b');
        else screen.material.emissive.copy(screenColor);
      }
    },
    // speed01: 0 = quieto, 1 = caminando a velocidad completa
    animate(dt, speed01) {
      if (frozen) speed01 = 0;
      walkBlend += (speed01 - walkBlend) * Math.min(1, dt * 10);
      phase += dt * (walkBlend > 0.05 ? 11 : 2.2);
      const swing = Math.sin(phase) * 0.6 * walkBlend;
      if (parts.legL) parts.legL.rotation.x = base.legL + swing;
      if (parts.legR) parts.legR.rotation.x = base.legR - swing;
      if (parts.armL) parts.armL.rotation.x = base.armL - swing * 0.8;
      if (parts.armR) parts.armR.rotation.x = base.armR + swing * 0.8;
      if (parts.body) {
        const walkBob = Math.abs(Math.sin(phase)) * 0.035 * walkBlend;
        const idleBob = Math.sin(phase) * 0.008 * (1 - walkBlend);
        parts.body.position.y = base.bodyY + walkBob + idleBob;
      }
    },
    get yaw() {
      return yaw;
    },
    setYaw(value) {
      yaw = value;
      root.rotation.y = yaw;
    },
    // Gira suavemente hacia la dirección de movimiento
    face(dir, dt) {
      this.turnTo(Math.atan2(dir.x, dir.z), dt);
    },
    turnTo(targetYaw, dt) {
      let delta = targetYaw - yaw;
      delta = Math.atan2(Math.sin(delta), Math.cos(delta));
      yaw += delta * Math.min(1, dt * 14);
      root.rotation.y = yaw;
    },
  };
}

// Movimiento con colisión círculo-caja, eje por eje (permite deslizar en paredes).
// Si un eje choca contra la ESQUINA de una caja (p. ej. el pilar de una puerta),
// el robot resbala de lado para rodearla: así entra al hueco aunque llegue chueco.
export function moveWithCollisions(pos, delta, colliders, radius = 0.35) {
  const hit = (x, z) => {
    for (const c of colliders) {
      const cx = Math.max(c.x - c.w / 2, Math.min(x, c.x + c.w / 2));
      const cz = Math.max(c.z - c.d / 2, Math.min(z, c.z + c.d / 2));
      const dx = x - cx;
      const dz = z - cz;
      if (dx * dx + dz * dz < radius * radius) return { dx, dz };
    }
    return null;
  };
  const tryAxis = (axis) => {
    const d = delta[axis];
    if (!d) return;
    const nx = axis === 'x' ? pos.x + d : pos.x;
    const nz = axis === 'z' ? pos.z + d : pos.z;
    const h = hit(nx, nz);
    if (!h) {
      pos.x = nx;
      pos.z = nz;
      return;
    }
    // Esquina: el punto de contacto está de lado respecto al avance
    const side = axis === 'x' ? h.dz : h.dx;
    const other = axis === 'x' ? 'z' : 'x';
    if (Math.abs(side) < 0.02 || Math.abs(delta[other]) > Math.abs(d) * 0.5) return;
    const step = Math.sign(side) * Math.abs(d) * 0.8;
    const sx = other === 'x' ? pos.x + step : pos.x;
    const sz = other === 'z' ? pos.z + step : pos.z;
    if (!hit(sx, sz)) {
      pos.x = sx;
      pos.z = sz;
    }
  };
  tryAxis('x');
  tryAxis('z');
}

export const _v = new THREE.Vector3();
