import * as THREE from 'three';
import { createRobot } from './robot.js';

// Robots de los demás jugadores: reciben posiciones cada ~200 ms y se interpolan.
// Los bots no mandan posiciones: el servidor manda su ruta (puntos con hora) y aquí se recorre.
export function createRemotePlayers(scene, template) {
  const players = new Map(); // id -> { robot, target, targetYaw, alive }

  function add(p) {
    const robot = createRobot(template, { color: p.color, name: p.label ? `${p.nickname} · ${p.label}` : p.nickname });
    robot.root.position.set(p.x, 0, p.z);
    robot.setYaw(p.rot ?? 0);
    scene.add(robot.root);
    players.set(p.id, {
      robot,
      nickname: p.nickname,
      label: p.label,
      target: new THREE.Vector3(p.x, 0, p.z),
      targetYaw: p.rot ?? 0,
      alive: true,
    });
  }

  // Robot desconectado en el piso: acostado y apagado (congelado), sin moverse
  function setDown(entry, down, at) {
    if (entry.down === down) return;
    entry.down = down;
    const { root } = entry.robot;
    if (down) {
      entry.plan = null;
      if (at && Number.isFinite(at.x)) {
        entry.target.set(at.x, 0, at.z);
        root.position.set(at.x, 0, at.z);
      }
    }
    // Acostado boca arriba: desde la cámara de arriba se reconoce como robot caído
    root.rotation.x = down ? -Math.PI / 2 : 0;
    root.position.y = down ? 0.28 : 0;
  }

  function remove(id) {
    const entry = players.get(id);
    if (!entry) return;
    scene.remove(entry.robot.root);
    players.delete(id);
  }

  return {
    // Sincroniza la lista con roomState (sin incluirme a mí). Devuelve los ids nuevos.
    sync(list, youId, serverNow) {
      const added = [];
      const ids = new Set();
      for (const p of list) {
        if (p.id === youId) continue;
        ids.add(p.id);
        if (!players.has(p.id)) {
          add(p);
          added.push(p.id);
        }
        const entry = players.get(p.id);
        entry.alive = p.alive !== false;
        // Secuestrado: queda desconectado en el piso (se ve y se puede reportar) hasta la reunión
        setDown(entry, !entry.alive && !!p.down, p);
        entry.robot.root.visible = entry.alive || entry.down;
        entry.robot.setFrozen((p.frozenUntil ?? 0) > serverNow);
        entry.frozenUntil = p.frozenUntil ?? 0;
      }
      for (const id of [...players.keys()]) if (!ids.has(id)) remove(id);
      return added;
    },
    moved({ id, x, z, rot }) {
      const entry = players.get(id);
      if (!entry) return;
      entry.plan = null;
      entry.target.set(x, 0, z);
      entry.targetYaw = rot;
    },
    teleport(id, x, z, rot) {
      const entry = players.get(id);
      if (!entry) return;
      entry.plan = null;
      entry.target.set(x, 0, z);
      entry.robot.root.position.set(x, 0, z);
      entry.targetYaw = rot;
      entry.robot.setYaw(rot);
    },
    setPlan(id, points) {
      const entry = players.get(id);
      if (entry) entry.plan = points;
    },
    // Llega «playerHijacked»: el robot cae al piso donde estaba
    hijacked(id, x, z) {
      const entry = players.get(id);
      if (!entry) return;
      entry.alive = false;
      setDown(entry, true, { x, z });
      entry.robot.root.visible = true;
    },
    setFrozenUntil(id, until) {
      const entry = players.get(id);
      if (entry) entry.frozenUntil = until;
    },
    update(dt, serverNow) {
      const k = 1 - Math.exp(-dt * 10);
      for (const entry of players.values()) {
        const { robot, target } = entry;
        if (entry.down) {
          robot.setFrozen(true);
          continue;
        }
        robot.setFrozen(entry.frozenUntil > serverNow);
        if (entry.plan) {
          const p = samplePlan(entry.plan, serverNow);
          target.set(p.x, 0, p.z);
          if (p.moving) entry.targetYaw = Math.atan2(p.dx, p.dz);
        }
        const targetYaw = entry.targetYaw;
        const pos = robot.root.position;
        const dist = pos.distanceTo(target);
        if (dist > 4) pos.copy(target); // salto grande: teletransportar
        else pos.lerp(target, k);
        robot.turnTo(targetYaw, dt);
        robot.animate(dt, dist > 0.05 ? 1 : 0);
      }
    },
    // [{ id, position, frozen, alive }]
    *entries(serverNow) {
      for (const [id, e] of players) {
        yield { id, position: e.robot.root.position, frozen: e.frozenUntil > serverNow, alive: e.alive, down: !!e.down };
      }
    },
    // Para ocultar a los robots de otros cuartos (techos grises de la vista de arriba)
    *robots() {
      for (const [id, e] of players) yield { id, root: e.robot.root, alive: e.alive || !!e.down };
    },
    *positions() {
      for (const e of players.values()) if (e.alive) yield e.robot.root.position;
    },
    // Jugadores vivos disponibles para observar al ser expulsado
    spectateTargets() {
      const list = [];
      for (const [id, e] of players) {
        if (!e.alive) continue;
        list.push({
          id,
          nickname: e.nickname,
          label: e.label,
          position: e.robot.root.position,
          yaw: e.robot.root.rotation.y,
        });
      }
      return list;
    },
    clear() {
      for (const id of [...players.keys()]) remove(id);
    },
    get count() {
      return players.size;
    },
  };
}

// Posición en una ruta [{ x, z, t }] a la hora del servidor (igual que sampleAt en server/game/botNav.js).
function samplePlan(points, now) {
  if (now <= points[0].t) return { x: points[0].x, z: points[0].z, moving: false };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (now <= b.t) {
      const k = b.t === a.t ? 1 : (now - a.t) / (b.t - a.t);
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, moving: true, dx: b.x - a.x, dz: b.z - a.z };
    }
  }
  const last = points[points.length - 1];
  return { x: last.x, z: last.z, moving: false };
}
