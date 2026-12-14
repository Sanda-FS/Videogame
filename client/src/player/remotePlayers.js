import * as THREE from 'three';
import { createRobot } from './robot.js';

// Robots de los demás jugadores: reciben posiciones cada ~100 ms y se dibujan un poco en el
// pasado (RENDER_DELAY_MS), deslizándose entre las dos posiciones que rodean ese momento. Así
// siempre hay un «siguiente punto» y no caminan a tirones aunque los mensajes lleguen irregulares.
// Cada posición trae la hora del que la mandó (t); con la llegada más rápida vista se calcula la
// diferencia de relojes, así la irregularidad de la red no cambia la velocidad del robot.
// Los bots no mandan posiciones: el servidor manda su ruta (puntos con hora) y aquí se recorre.
const RENDER_DELAY_MS = 140; // margen sobre la llegada más rápida (absorbe la variación de la red)
const MAX_EXTRAPOLATE_MS = 120; // si se atrasa un mensaje, sigue la dirección un poco y luego espera
const MAX_SNAPS = 30;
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
      snaps: [], // [{ t (hora del que la mandó), x, z, rot }]
      offset: null, // llegada local − hora del que la mandó (la más rápida vista)
    });
  }

  // Posición a dibujar: entre las dos posiciones que rodean (ahora − retraso), en la hora del otro
  function sampleSnaps(entry, nowLocal) {
    const snaps = entry.snaps;
    const t = nowLocal - entry.offset - RENDER_DELAY_MS;
    if (t <= snaps[0].t) return { x: snaps[0].x, z: snaps[0].z, rot: snaps[0].rot, moving: false };
    for (let i = 1; i < snaps.length; i++) {
      const a = snaps[i - 1];
      const b = snaps[i];
      if (t <= b.t) {
        const k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
        const moving = Math.hypot(b.x - a.x, b.z - a.z) > 0.01;
        return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, rot: b.rot, moving };
      }
    }
    // Ya pasamos la última: seguir la misma dirección un momento (mensaje atrasado) y esperar
    const last = snaps[snaps.length - 1];
    const prev = snaps[snaps.length - 2];
    if (prev && last.t > prev.t) {
      const ahead = Math.min(t - last.t, MAX_EXTRAPOLATE_MS);
      const span = last.t - prev.t;
      // Solo si venía caminando seguido (no si la última llegó tras una pausa: ya se detuvo)
      if (span < 400 && ahead > 0) {
        const k = ahead / span;
        const moving = Math.hypot(last.x - prev.x, last.z - prev.z) > 0.01;
        if (moving && t - last.t < MAX_EXTRAPOLATE_MS) {
          return { x: last.x + (last.x - prev.x) * k, z: last.z + (last.z - prev.z) * k, rot: last.rot, moving: true };
        }
      }
    }
    return { x: last.x, z: last.z, rot: last.rot, moving: false };
  }

  // Robot desconectado en el piso: acostado y apagado (congelado), sin moverse
  function setDown(entry, down, at) {
    if (entry.down === down) return;
    entry.down = down;
    const { root } = entry.robot;
    if (down) {
      entry.plan = null;
      entry.snaps = [];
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
    moved({ id, x, z, rot, t }) {
      const entry = players.get(id);
      if (!entry) return;
      entry.plan = null;
      entry.target.set(x, 0, z);
      entry.targetYaw = rot;
      const arrived = performance.now();
      // Sin hora del que lo mandó (cliente viejo): se usa la hora de llegada
      const sentAt = Number.isFinite(t) ? t : arrived;
      const off = arrived - sentAt;
      // La llegada más rápida marca la diferencia de relojes; sube despacio por si el reloj se corre
      if (entry.offset === null || off < entry.offset) entry.offset = off;
      else entry.offset += (off - entry.offset) * 0.002;
      const snaps = entry.snaps;
      const last = snaps[snaps.length - 1];
      if (last && sentAt <= last.t) return; // repetida o fuera de orden
      // Tras una pausa larga, empezar de nuevo desde donde se quedó (sin cruzar la pausa)
      if (last && sentAt - last.t > 1000) snaps.length = 0;
      snaps.push({ t: sentAt, x, z, rot });
      if (snaps.length > MAX_SNAPS) snaps.shift();
    },
    teleport(id, x, z, rot) {
      const entry = players.get(id);
      if (!entry) return;
      entry.plan = null;
      entry.snaps = [];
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
      const nowLocal = performance.now();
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
        const pos = robot.root.position;
        if (!entry.plan && entry.snaps.length) {
          // Jugador real: se dibuja un poco en el pasado, entre dos posiciones recibidas
          const s = sampleSnaps(entry, nowLocal);
          target.set(s.x, 0, s.z);
          entry.targetYaw = s.rot;
          if (pos.distanceTo(target) > 4) pos.copy(target);
          else pos.lerp(target, 1 - Math.exp(-dt * 30)); // casi directo: solo suaviza correcciones
          robot.turnTo(entry.targetYaw, dt);
          robot.animate(dt, s.moving || pos.distanceTo(target) > 0.05 ? 1 : 0);
          continue;
        }
        const targetYaw = entry.targetYaw;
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
