// Animaciones cortas (se pueden saltar con el botón o Esc):
//  - intro: el camión recoge a los robots en la parada y los deja en el centro de datos
//    (se juega en el mapa, con copias de los robots).
//  - eject: el despido del robot más votado, en una de 3 escenas (tornado, caja de cartón y
//    puerta de salida, o cinta hacia la papelera) y se dice si era el hacker (escena aparte).
//  - finale: cierre según quién ganó, antes de la pantalla de pistas (escena aparte).
// Mientras duran, el servidor pausa la partida (RULES.introMs / ejectMs), así que saltarlas
// no da ventaja. Se encolan: si llegan dos seguidas (tornado y final), se ven en orden.
import * as THREE from 'three';
import { createRobot } from '../player/robot.js';

const $ = (id) => document.getElementById(id);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const easeOut = (t) => 1 - (1 - clamp01(t)) ** 3;
const easeInOut = (t) => {
  const k = clamp01(t);
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
};

// Parada del camión y entrada peatonal (igual que server/game/rooms.js y mapData.js)
const STOP_X = 23.3;
const GATE_X = -10;
const LANE_Z = 32.4; // carril de este lado de la calle (el camión va hacia el oeste, -X)

export function createCinematics({ scene, iso, template, assets, renderer }) {
  const root = $('cine');
  const title = $('cine-title');
  const sub = $('cine-sub');
  const fade = $('cine-fade');
  const skipBtn = $('cine-skip');
  const queue = [];
  let current = null;

  const finish = () => {
    if (!current) return;
    const c = current;
    current = null;
    c.dispose?.();
    root.classList.add('hidden');
    document.body.classList.remove('cine-on');
    fade.style.opacity = 0;
    c.resolve();
    next();
  };
  skipBtn.addEventListener('click', finish);
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && current) {
      e.stopPropagation();
      finish();
    }
  }, true);

  function next() {
    if (current || !queue.length) return;
    current = queue.shift();
    current.t = 0;
    title.textContent = '';
    sub.textContent = '';
    sub.className = '';
    fade.style.opacity = 0;
    root.classList.remove('hidden');
    document.body.classList.add('cine-on');
    current.start?.();
  }

  function enqueue(cine) {
    return new Promise((resolve) => {
      queue.push({ ...cine, resolve });
      next();
    });
  }

  const text = (t, s = '', cls = '') => {
    title.textContent = t;
    sub.textContent = s;
    sub.className = cls;
  };

  return {
    get active() {
      return !!current;
    },
    // ¿La animación usa el mapa y la cámara isométrica? (main.js no mueve la cámara)
    get inWorld() {
      return !!current?.inWorld;
    },
    // Avanza la animación; devuelve { scene, camera } si hay que dibujar una escena aparte.
    update(dt) {
      if (!current) return null;
      current.t += dt;
      const done = current.step(current.t, dt);
      if (done) {
        const out = current.view ?? null;
        finish();
        return out;
      }
      return current.view ?? null;
    },
    // Corta todo (al volver al menú): las promesas pendientes se resuelven
    stop() {
      for (const c of queue.splice(0)) c.resolve();
      finish();
    },
    resize() {
      for (const c of [current, ...queue]) c?.view?.camera.isPerspectiveCamera && setAspect(c.view.camera);
    },

    // ---------- Llegada en camión ----------
    // robots: [{ color, x, z }] posiciones actuales en la parada. onDone: al terminar o saltar.
    intro(robots, { onStart, onEnd } = {}) {
      const bus = buildBus();
      const clones = robots.map((r, i) => {
        const robot = createRobot(template, { color: r.color });
        robot.root.position.set(r.x, 0, r.z);
        robot.setYaw(0);
        return { robot, i, state: 'wait', from: new THREE.Vector3(r.x, 0, r.z) };
      });
      const L = bus.userData.length;
      const doorLocal = -L / 2 + 1.0; // la puerta está cerca del frente (-X)
      const busAtStop = STOP_X - doorLocal;
      const busAtGate = GATE_X - doorLocal;
      const target = new THREE.Vector3(STOP_X, 0, 30);
      const savedZoom = iso.camera.zoom;
      let departAt = null;
      let arriveAt = null;
      let lastOut = null;
      const tmp = new THREE.Vector3();

      const walk = (c, goal, speed, dt) => {
        const pos = c.robot.root.position;
        tmp.copy(goal).sub(pos);
        const d = tmp.length();
        if (d < 0.05) {
          c.robot.animate(dt, 0);
          return true;
        }
        tmp.multiplyScalar(Math.min(1, (speed * dt) / d));
        pos.add(tmp);
        c.robot.face(tmp, dt);
        c.robot.animate(dt, 1);
        return d < 0.25;
      };

      return enqueue({
        inWorld: true,
        start() {
          onStart?.();
          scene.add(bus);
          for (const c of clones) scene.add(c.robot.root);
          bus.position.set(48, 0, LANE_Z);
          iso.camera.zoom = 0.8;
          iso.camera.updateProjectionMatrix();
          iso.follow(target, 0, true);
          text('Llegando al centro de datos…');
        },
        step(t, dt) {
          const door = new THREE.Vector3(bus.position.x + doorLocal, 0, LANE_Z - 1.05);
          if (departAt === null) {
            // 1) El camión llega a la parada
            bus.position.x = 48 + (busAtStop - 48) * easeOut(t / 1.6);
            spinWheels(bus, dt, t < 1.6 ? 8 * (1 - t / 1.6) : 0);
            // 2) Los robots suben (en orden, el más cercano primero)
            for (const c of clones) {
              if (c.state === 'wait' && t > 0.9 + c.i * 0.12) c.state = 'board';
              if (c.state === 'board') {
                if (walk(c, door, 2.8, dt)) {
                  c.state = 'in';
                  c.robot.root.visible = false;
                }
              } else if (c.state === 'wait') c.robot.animate(dt, 0);
            }
            const allIn = clones.every((c) => c.state === 'in');
            if ((allIn && t > 1.8) || t > 3.4) {
              for (const c of clones) {
                c.state = 'in';
                c.robot.root.visible = false;
              }
              departAt = t + 0.2;
            }
          } else if (arriveAt === null) {
            // 3) El camión va hasta la entrada peatonal del site
            const k = (t - departAt) / 1.7;
            bus.position.x = busAtStop + (busAtGate - busAtStop) * easeInOut(k);
            spinWheels(bus, dt, 10 * Math.sin(Math.PI * clamp01(k)));
            if (k >= 1) arriveAt = t;
          } else {
            // 4) Bajan uno por uno y cruzan el torniquete
            const gateIn = new THREE.Vector3(GATE_X, 0, 29.2);
            const inside = new THREE.Vector3(GATE_X, 0, 25.6);
            for (const c of clones) {
              if (c.state === 'in' && t > arriveAt + 0.25 + c.i * 0.22) {
                c.state = 'out';
                c.robot.root.position.copy(door);
                c.robot.root.visible = true;
                text('¡Llegamos! A trabajar…');
              }
              if (c.state === 'out' && walk(c, gateIn, 2.8, dt)) c.state = 'gate';
              if (c.state === 'gate' && walk(c, inside, 2.8, dt)) c.state = 'done';
            }
            if (lastOut === null && clones.every((c) => c.state === 'gate' || c.state === 'done')) lastOut = t;
            const fadeFrom = Math.min(lastOut ?? Infinity, arriveAt + 2.4);
            fade.style.opacity = clamp01((t - fadeFrom) / 0.5);
            if (t > fadeFrom + 0.55) return true;
          }
          target.set(Math.min(STOP_X, Math.max(GATE_X, bus.position.x + doorLocal)), 0, 29.6);
          iso.follow(target, dt);
          return false;
        },
        dispose() {
          scene.remove(bus);
          for (const c of clones) scene.remove(c.robot.root);
          iso.camera.zoom = savedZoom;
          iso.camera.updateProjectionMatrix();
          onEnd?.();
        },
      });
    },

    // ---------- Despido: el servidor elige la escena (style 0, 1 o 2) para que todos vean la misma ----------
    eject({ color, label, nickname, wasHacker, style }) {
      const pickStyle = Number.isInteger(style) ? style : Math.floor(Math.random() * 3);
      const title = `${label} (${nickname}) fue despedido`;
      const reveal = () => text(title, wasHacker ? '🕵️ Era el hacker' : '🛡️ No era el hacker: era admin', wasHacker ? 'bad' : 'ok');
      if (pickStyle === 1) return ejectBox({ color, title, reveal });
      if (pickStyle === 2) return ejectBin({ color, title, reveal });
      return ejectTornado({ color, title, reveal });
    },

    // ---------- Final de la partida ----------
    // winner: 'hacker' | 'admins'. admins/hacker: [{ color }] para poner robots en la escena.
    finale({ winner, mode, admins, hacker, titleText, subText }) {
      const hackerWon = winner === 'hacker';
      const stage = createStage(hackerWon ? '#1d1426' : '#e3f4f0');
      const { scene: s3, camera } = stage;
      if (hackerWon) stage.hemi.intensity = 0.6;
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 14), new THREE.MeshStandardMaterial({ color: hackerWon ? '#3a3346' : '#eef2f5' }));
      floor.rotation.x = -Math.PI / 2;
      s3.add(floor);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 8), new THREE.MeshStandardMaterial({ color: hackerWon ? '#2a2236' : '#dfe8ee' }));
      wall.position.set(0, 4, -3.2);
      s3.add(wall);

      // Fila de racks al fondo: luces verdes o rojas
      const leds = [];
      for (let i = 0; i < 6; i++) {
        const rack = assets.rack.clone(true);
        rack.position.set(-3.1 + i * 1.24, 0, -2.4);
        rack.traverse((o) => {
          if (!o.isMesh) return;
          o.material = o.material.clone();
          if (o.material.name === 'StatusLight') leds.push(o.material);
        });
        s3.add(rack);
      }
      const ledColor = new THREE.Color(hackerWon ? '#f36b6b' : '#39d6c3');
      for (const m of leds) {
        m.color?.copy(ledColor);
        m.emissive?.copy(ledColor);
      }

      const crew = [];
      const boxes = [];
      // Eliminados (despedidos o con la sesión secuestrada): en vez del robot, su caja de
      // cartón con papeles y su nombre de usuario encima.
      const addBox = (p, x, z, scale = 1) => {
        const box = eliminatedBox(p.nickname ?? p.label ?? '');
        box.position.set(x, 0, z);
        box.scale.setScalar(scale);
        s3.add(box);
        boxes.push({ box, x, phase: Math.random() * 6 });
      };
      const place = (list, z, spacing, scale = 1) => {
        list.forEach((p, i) => {
          const x = (i - (list.length - 1) / 2) * spacing;
          if (p.alive === false) return addBox(p, x, z, scale);
          const robot = createRobot(template, { color: p.color });
          robot.root.position.set(x, 0, z);
          robot.root.scale.setScalar(scale);
          s3.add(robot.root);
          crew.push({ robot, i, x, z });
        });
      };
      let boss = null;
      if (hackerWon) {
        place(admins, -0.6, 1.25);
        for (const c of crew) c.robot.root.rotation.x = 0.35; // cabizbajos
        if (hacker?.alive === false) addBox(hacker, 0, 1.3, 1.3);
        else if (hacker) {
          boss = createRobot(template, { color: hacker.color });
          boss.root.position.set(0, 0, 1.3);
          boss.root.scale.setScalar(1.3);
          s3.add(boss.root);
        }
      } else {
        place(admins, 0.6, 1.05);
        if (hacker?.alive === false) addBox(hacker, -(admins.length / 2) * 1.05 - 1.4, -0.4);
        else if (hacker) {
          // El hacker, atrapado y desconectado, a un lado
          boss = createRobot(template, { color: hacker.color });
          boss.root.position.set(-(admins.length / 2) * 1.05 - 1.4, 0, -0.4);
          boss.root.rotation.y = 0.5;
          boss.setFrozen(true);
          s3.add(boss.root);
        }
      }

      // Alarma roja o confeti
      const alarm = new THREE.PointLight('#ff3b3b', 0, 14);
      alarm.position.set(0, 3.5, 1);
      s3.add(alarm);
      const confetti = hackerWon ? null : buildConfetti(s3);
      const laughs = [];
      let nextLaugh = 0.4;

      camera.position.set(0, 2.0, 6.8);
      camera.lookAt(0, 1.1, 0);

      return enqueue({
        view: { scene: s3, camera },
        start() {
          text(titleText, subText, hackerWon ? 'bad' : 'ok');
        },
        step(t, dt) {
          if (hackerWon) {
            alarm.intensity = 18 * (0.5 + 0.5 * Math.sin(t * 9));
            for (const m of leds) m.emissiveIntensity = Math.floor(t * 4) % 2 ? 2.2 : 0.3;
            for (const c of crew) c.robot.animate(dt, 0);
            if (boss) {
              // Se ríe: brinquitos rápidos y se sacude
              boss.root.position.y = Math.abs(Math.sin(t * 13)) * 0.12;
              boss.root.rotation.y = Math.sin(t * 17) * 0.18;
              boss.animate(dt, 0.4);
              if (t > nextLaugh && t < 4) {
                nextLaugh = t + 0.45;
                const s = laughSprite(mode === 'defensa' ? '⚠' : 'JA');
                s.position.set((Math.random() - 0.5) * 1.6, 2.1, 1.3);
                s3.add(s);
                laughs.push({ s, born: t });
              }
            }
            for (const l of laughs) {
              const age = t - l.born;
              l.s.position.y = 2.1 + age * 0.9;
              l.s.material.opacity = clamp01(1 - age / 1.2);
            }
          } else {
            for (const c of crew) {
              // Brincan de gusto, cada uno a su ritmo
              c.robot.root.position.y = Math.abs(Math.sin(t * 6 + c.i * 0.9)) * 0.4;
              c.robot.root.rotation.y = Math.sin(t * 3 + c.i) * 0.4;
              c.robot.animate(dt, 0.7);
            }
            updateConfetti(confetti, dt);
            boss?.animate(dt, 0);
          }
          fade.style.opacity = clamp01((t - 4.4) / 0.4);
          return t > 4.85;
        },
        dispose: stage.dispose,
      });
    },
  };

  function ejectTornado({ color, title, reveal }) {
    const stage = createStage('#93a7bb');
    const { scene: s3, camera } = stage;
    s3.fog = new THREE.Fog('#93a7bb', 12, 30);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 20), new THREE.MeshStandardMaterial({ color: '#9fc27f', flatShading: true }));
    ground.rotation.x = -Math.PI / 2;
    s3.add(ground);
    for (const [x, z, sc] of [[-5, -4, 1.2], [-2.6, -6, 0.9], [3.4, -5, 1.4], [6, -3, 0.8], [-6.5, -1.5, 0.7]]) {
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 * sc, 0), new THREE.MeshStandardMaterial({ color: '#6f9f52', flatShading: true }));
      bush.position.set(x, 0.55 * sc, z);
      s3.add(bush);
    }
    const robot = createRobot(template, { color });
    s3.add(robot.root);
    const tornado = buildTornado();
    s3.add(tornado);
    camera.position.set(0, 2.1, 9);
    camera.lookAt(0, 1.7, 0);
    const base = camera.position.clone();
    let revealed = false;

    return enqueue({
      view: { scene: s3, camera },
      start() {
        tornado.position.set(8, 0, 0);
        text(title);
      },
      step(t, dt) {
        spinTornado(tornado, t, dt);
        if (t < 1.2) {
          tornado.position.x = 8 * (1 - easeOut(t / 1.2));
          robot.animate(dt, 0);
          robot.root.rotation.z = Math.sin(t * 20) * 0.04 * (t / 1.2); // tiembla
        } else if (t < 2.7) {
          // Lo levanta en espiral
          const k = (t - 1.2) / 1.5;
          const r = 0.25 + k * 0.9;
          const a = t * 9;
          robot.root.position.set(Math.cos(a) * r, easeInOut(k) * 7.5, Math.sin(a) * r);
          robot.root.rotation.set(Math.sin(t * 7) * 0.6, a * 1.5, Math.cos(t * 5) * 0.5);
          robot.root.scale.setScalar(1 - k * 0.55);
          robot.animate(dt, 1);
        } else {
          robot.root.visible = false;
          tornado.position.x = -10 * easeInOut((t - 2.7) / 1.3);
          if (!revealed) {
            revealed = true;
            reveal();
          }
        }
        // La cámara tiembla cuando el tornado está cerca
        const near = clamp01(1 - Math.abs(tornado.position.x) / 6);
        camera.position.set(base.x + Math.sin(t * 37) * 0.05 * near, base.y + Math.cos(t * 41) * 0.04 * near, base.z);
        return t > 4.6;
      },
      dispose: stage.dispose,
    });
  }

  // Despido clásico: le cae una caja de cartón con sus cosas y sale por la puerta de SALIDA.
  function ejectBox({ color, title, reveal }) {
    const stage = createStage('#dfe7ee');
    const { scene: s3, camera } = stage;
    const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, ...extra });
    const box = (w, h, d, m, x, y, z, parent = s3) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      parent.add(b);
      return b;
    };
    box(16, 0.1, 10, mat('#a9b7c4'), 0, -0.05, 1); // piso
    // Pared con el hueco de la puerta (x = 3, 1.3 de ancho, 2.5 de alto)
    const wallM = mat('#e4ebf1');
    const DOOR_X = 3;
    const DOOR_W = 1.3;
    const DOOR_H = 2.5;
    const WALL_Z = -2.8;
    box(DOOR_X - DOOR_W / 2 + 8, 4.2, 0.25, wallM, (DOOR_X - DOOR_W / 2 - 8) / 2, 2.1, WALL_Z);
    box(8 - DOOR_X - DOOR_W / 2, 4.2, 0.25, wallM, (8 + DOOR_X + DOOR_W / 2) / 2, 2.1, WALL_Z);
    box(DOOR_W, 4.2 - DOOR_H, 0.25, wallM, DOOR_X, DOOR_H + (4.2 - DOOR_H) / 2, WALL_Z);
    box(DOOR_W + 0.3, 3, 0.1, mat('#1b2430'), DOOR_X, 1.5, WALL_Z - 0.6); // pasillo oscuro detrás
    // Zoclo y un reloj de pared: que la pared se distinga del piso
    box(DOOR_X - DOOR_W / 2 + 8, 0.16, 0.05, mat('#5b6b7b'), (DOOR_X - DOOR_W / 2 - 8) / 2, 0.08, WALL_Z + 0.14);
    box(8 - DOOR_X - DOOR_W / 2, 0.16, 0.05, mat('#5b6b7b'), (8 + DOOR_X + DOOR_W / 2) / 2, 0.08, WALL_Z + 0.14);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 12), mat('#ffffff'));
    clock.rotation.x = Math.PI / 2;
    clock.position.set(-0.8, 2.8, WALL_Z + 0.15);
    s3.add(clock);
    box(0.04, 0.22, 0.02, mat('#1f2a37'), -0.8, 2.88, WALL_Z + 0.19);
    box(0.16, 0.04, 0.02, mat('#1f2a37'), -0.73, 2.8, WALL_Z + 0.19);
    // Letrero verde de SALIDA sobre la puerta
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.36), new THREE.MeshBasicMaterial({ map: labelTexture('SALIDA', '#1f9e57', '#ffffff') }));
    sign.position.set(DOOR_X, DOOR_H + 0.4, WALL_Z + 0.14);
    s3.add(sign);
    // Puerta con bisagra a la izquierda: se abre hacia el pasillo
    const hinge = new THREE.Group();
    hinge.position.set(DOOR_X - DOOR_W / 2, 0, WALL_Z);
    s3.add(hinge);
    box(DOOR_W, DOOR_H, 0.08, mat('#7d8fa3'), DOOR_W / 2, DOOR_H / 2, 0, hinge);
    box(0.08, 0.08, 0.16, mat('#f4c430'), DOOR_W - 0.15, 1.1, 0.06, hinge); // manija
    // Escritorio vacío y una planta (oficina low-poly)
    box(1.8, 0.08, 0.9, mat('#c79a62'), -3.2, 0.78, -1.2);
    for (const [x, z] of [[-3.95, -1.55], [-2.45, -1.55], [-3.95, -0.85], [-2.45, -0.85]]) box(0.07, 0.78, 0.07, mat('#8a6f4e'), x, 0.39, z);
    box(0.45, 0.32, 0.05, mat('#24313f'), -3.2, 1.0, -1.45); // monitor
    box(0.4, 0.4, 0.4, mat('#b5653a'), -5, 0.2, -2.1);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), mat('#6f9f52'));
    leaf.position.set(-5, 0.75, -2.1);
    s3.add(leaf);

    const robot = createRobot(template, { color });
    robot.root.position.set(-0.6, 0, 0.6);
    robot.setYaw(0);
    s3.add(robot.root);
    // Caja de cartón con sus cosas (taza y planta chiquita), cae desde arriba a sus manos
    const carton = new THREE.Group();
    box(0.7, 0.42, 0.5, mat('#b98a55'), 0, 0, 0, carton);
    box(0.72, 0.03, 0.52, mat('#9c7245'), 0, 0.2, 0, carton);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 8), mat('#3b82f6'));
    mug.position.set(-0.18, 0.26, 0);
    carton.add(mug);
    const sprout = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), mat('#22c55e'));
    sprout.position.set(0.15, 0.3, 0.05);
    carton.add(sprout);
    s3.add(carton);
    const hands = new THREE.Vector3(0, 0.5, 0.42); // frente a la panza, en coordenadas del robot

    camera.position.set(0.6, 2.4, 8.2);
    camera.lookAt(0.9, 1.3, 0);
    const from = robot.root.position.clone();
    const atDoor = new THREE.Vector3(DOOR_X, 0, WALL_Z + 0.5);
    const gone = new THREE.Vector3(DOOR_X, 0, WALL_Z - 1.4);
    const local = new THREE.Vector3();
    let revealed = false;

    return enqueue({
      view: { scene: s3, camera },
      start() {
        text(title);
      },
      step(t, dt) {
        let speed = 0;
        if (t < 0.7) {
          // La caja cae y el robot la recibe (se agacha un poco)
          local.copy(hands);
          robot.root.updateMatrixWorld();
          robot.root.localToWorld(local);
          carton.position.set(local.x, local.y + 3.2 * (1 - easeOut(t / 0.7)) ** 2, local.z);
          robot.root.position.y = t > 0.55 ? -0.05 * Math.sin(((t - 0.55) / 0.15) * Math.PI) : 0;
        } else if (t < 2.5) {
          // Camina con la cabeza baja hacia la puerta; la puerta se abre sola
          const k = easeInOut((t - 0.7) / 1.8);
          robot.root.position.lerpVectors(from, atDoor, k);
          robot.turnTo(Math.atan2(atDoor.x - from.x, atDoor.z - from.z), dt);
          speed = 0.55;
          hinge.rotation.y = -1.7 * easeOut((t - 1.4) / 0.8);
        } else if (t < 3.3) {
          // Cruza la puerta hacia el pasillo oscuro
          const k = easeInOut((t - 2.5) / 0.8);
          robot.root.position.lerpVectors(atDoor, gone, k);
          robot.turnTo(Math.PI, dt);
          speed = 0.55;
        } else {
          robot.root.visible = false;
          carton.visible = false;
          hinge.rotation.y = -1.7 * (1 - easeInOut((t - 3.3) / 0.5)); // se cierra la puerta
          if (!revealed) {
            revealed = true;
            reveal();
          }
        }
        robot.animate(dt, speed);
        if (t >= 0.7 && robot.root.visible) {
          local.copy(hands);
          robot.root.updateMatrixWorld();
          robot.root.localToWorld(local);
          carton.position.copy(local);
          carton.rotation.y = robot.root.rotation.y;
        }
        return t > 4.6;
      },
      dispose: stage.dispose,
    });
  }

  // Lo mandan a la papelera de reciclaje: una cinta lo lleva y cae adentro; la tapa se cierra.
  function ejectBin({ color, title, reveal }) {
    const stage = createStage('#cfe3ef');
    const { scene: s3, camera } = stage;
    const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, ...extra });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 18), mat('#b8c6d2'));
    floor.rotation.x = -Math.PI / 2;
    s3.add(floor);
    // Cinta transportadora: base, banda y rodillos que giran
    const BELT_Y = 0.55;
    const belt = new THREE.Group();
    s3.add(belt);
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.4, 1.3), mat('#5b6b7b'));
    base.position.set(-0.9, BELT_Y - 0.3, 0);
    belt.add(base);
    for (const x of [-3.8, 2.0]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, BELT_Y - 0.1, 1.1), mat('#3a4654'));
      leg.position.set(x, (BELT_Y - 0.1) / 2, 0);
      belt.add(leg);
    }
    const stripes = [];
    for (let i = 0; i < 14; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 1.2), mat(i % 2 ? '#2a333d' : '#3a4654'));
      st.position.set(-4.1 + i * 0.46, BELT_Y - 0.08, 0);
      belt.add(st);
      stripes.push(st);
    }
    const rollerGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.32, 8);
    rollerGeo.rotateX(Math.PI / 2);
    const rollers = [];
    for (let i = 0; i < 7; i++) {
      const r = new THREE.Mesh(rollerGeo, mat('#9aa6b2'));
      r.position.set(-3.9 + i * 0.98, BELT_Y - 0.18, 0);
      belt.add(r);
      rollers.push(r);
    }
    // Papelera gigante (como el ícono de la computadora), con el letrero y la tapa abierta
    const BIN_X = 3.25;
    const BIN_H = 1.45;
    const BIN_R = 0.95;
    const bin = new THREE.Group();
    bin.position.set(BIN_X, 0, 0);
    s3.add(bin);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(BIN_R, BIN_R * 0.8, BIN_H, 10, 1, true), mat('#6b8aa6', { side: THREE.DoubleSide }));
    can.position.y = BIN_H / 2;
    bin.add(can);
    const inside = new THREE.Mesh(new THREE.CircleGeometry(BIN_R * 0.8, 10), mat('#1b2430'));
    inside.rotation.x = -Math.PI / 2;
    inside.position.y = 0.05;
    bin.add(inside);
    // Rayas verticales a los lados (el frente queda libre para el letrero)
    for (const a of [-1.1, -0.8, 0.8, 1.1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.07, BIN_H - 0.2, 0.05), mat('#56738e'));
      rib.position.set(Math.sin(a) * BIN_R * 0.92, BIN_H / 2, Math.cos(a) * BIN_R * 0.92);
      rib.rotation.y = a;
      rib.rotation.x = -0.1;
      bin.add(rib);
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.34), new THREE.MeshBasicMaterial({ map: labelTexture('♻ PAPELERA', '#ffffff', '#2b4a66') }));
    label.position.set(0, BIN_H * 0.55, BIN_R * 0.93);
    label.rotation.x = -0.1;
    bin.add(label);
    const lidHinge = new THREE.Group();
    lidHinge.position.set(0, BIN_H, -BIN_R);
    bin.add(lidHinge);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(BIN_R * 1.06, BIN_R * 1.06, 0.12, 10), mat('#56738e'));
    lid.position.set(0, 0.06, BIN_R);
    lidHinge.add(lid);
    const knob = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.16), mat('#3a4654'));
    knob.position.set(0, 0.18, BIN_R);
    lidHinge.add(knob);
    lidHinge.rotation.x = -1.9;

    const robot = createRobot(template, { color });
    robot.root.position.set(-3.6, BELT_Y, 0);
    robot.setYaw(Math.PI / 2);
    s3.add(robot.root);

    camera.position.set(0.5, 2.5, 7.6);
    camera.lookAt(0.7, 0.9, 0);
    const base3 = camera.position.clone();
    const EDGE_X = 2.2;
    let revealed = false;
    let thud = 0;

    return enqueue({
      view: { scene: s3, camera },
      start() {
        text(title);
      },
      step(t, dt) {
        const beltOn = t < 2.5;
        if (beltOn) {
          for (const r of rollers) r.rotation.z -= dt * 9;
          for (const st of stripes) {
            st.position.x += dt * 2.3;
            if (st.position.x > 2.2) st.position.x -= 6.44;
          }
        }
        if (t < 2.5) {
          // La cinta lo lleva hacia la papelera; él voltea a ver para atrás, nervioso
          robot.root.position.x = -3.6 + (EDGE_X + 3.6) * easeInOut(t / 2.5);
          robot.root.rotation.z = Math.sin(t * 18) * 0.03;
          robot.setYaw(Math.PI / 2 + Math.sin(t * 2.4) * 0.5);
          robot.animate(dt, 0);
        } else if (t < 3.25) {
          // Se cae de la cinta: arco hacia adentro de la papelera, dando vueltas
          const k = (t - 2.5) / 0.75;
          robot.root.position.set(EDGE_X + (BIN_X - EDGE_X) * k, BELT_Y + 1.7 * Math.sin(k * Math.PI * 0.62) - 2.6 * k * k, 0);
          robot.root.rotation.z = -k * 2.6;
          robot.root.scale.setScalar(1 - k * 0.25);
          robot.animate(dt, 1);
        } else {
          robot.root.visible = false;
          if (!thud) thud = t;
          if (!revealed) {
            revealed = true;
            reveal();
          }
        }
        // La tapa se cierra de golpe y la papelera se sacude
        if (t > 3.1) lidHinge.rotation.x = -1.9 * (1 - easeOut((t - 3.1) / 0.3));
        const shake = thud ? Math.max(0, 1 - (t - thud) / 0.7) : 0;
        bin.rotation.z = Math.sin(t * 40) * 0.05 * shake;
        bin.scale.set(1 + 0.05 * shake, 1 - 0.06 * shake, 1 + 0.05 * shake);
        camera.position.set(base3.x + Math.sin(t * 43) * 0.05 * shake, base3.y + Math.cos(t * 37) * 0.04 * shake, base3.z);
        return t > 4.6;
      },
      dispose: stage.dispose,
    });
  }

  // Escena aparte con su cámara y luces; dispose libera la geometría.
  function createStage(bg) {
    const s3 = new THREE.Scene();
    s3.background = new THREE.Color(bg);
    const hemi = new THREE.HemisphereLight('#ffffff', '#8091a3', 1.6);
    const sun = new THREE.DirectionalLight('#ffffff', 2.0);
    sun.position.set(4, 8, 6);
    s3.add(hemi, sun);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    setAspect(camera);
    return {
      scene: s3,
      camera,
      hemi,
      dispose() {
        s3.traverse((o) => {
          if (o.isMesh || o.isSprite) {
            if (!o.userData.shared) o.geometry?.dispose?.();
          }
        });
        renderer.renderLists?.dispose?.();
      },
    };
  }
}

function setAspect(camera) {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

// Camión low-poly del centro de datos. Frente hacia -X; puerta del lado -Z (la banqueta).
function buildBus() {
  const L = 5.6;
  const W = 2.0;
  const H = 2.05;
  const g = new THREE.Group();
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, ...extra });
  const box = (w, h, d, m, x, y, z) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    g.add(b);
    return b;
  };
  const white = mat('#f4f6f8');
  const teal = mat('#2bb5a3');
  const glass = mat('#24313f', { roughness: 0.2, metalness: 0.3 });
  box(L, H - 0.35, W, white, 0, 0.35 + (H - 0.35) / 2, 0); // carrocería
  box(L + 0.02, 0.22, W + 0.02, teal, 0, 0.75, 0); // franja
  box(L - 0.9, 0.5, W + 0.03, glass, 0.35, 1.5, 0); // ventanas de los lados
  box(0.05, 0.62, W - 0.3, glass, -L / 2 - 0.005, 1.45, 0); // parabrisas
  box(0.9, 1.35, 0.04, glass, -L / 2 + 1.0, 1.0, -W / 2 - 0.02); // puerta
  box(L - 0.4, 0.08, W - 0.3, mat('#d9dfe5'), 0, H + 0.04, 0); // techo
  for (const z of [-0.65, 0.65]) box(0.06, 0.16, 0.3, mat('#fff3c4', { emissive: '#fff3c4', emissiveIntensity: 0.6 }), -L / 2 - 0.02, 0.6, z); // faros
  // Letrero de los lados
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.32), new THREE.MeshBasicMaterial({ map: signTexture('TRANSPORTE · DATA CENTER'), transparent: true }));
    sign.position.set(0.6, 1.08, side * (W / 2 + 0.02));
    if (side < 0) sign.rotation.y = Math.PI;
    g.add(sign);
  }
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 12);
  wheelGeo.rotateX(Math.PI / 2);
  for (const x of [-L / 2 + 1.1, L / 2 - 1.1]) {
    for (const z of [-W / 2 + 0.1, W / 2 - 0.1]) {
      const w = new THREE.Mesh(wheelGeo, mat('#1f2a37'));
      w.position.set(x, 0.36, z);
      g.add(w);
      wheels.push(w);
    }
  }
  g.userData = { length: L, wheels };
  return g;
}

function spinWheels(bus, dt, speed) {
  for (const w of bus.userData.wheels) w.rotation.z += speed * dt;
}

function signTexture(text) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f2a37';
  ctx.font = '800 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Tornado: anillos abiertos que se ensanchan hacia arriba y giran a distinta velocidad.
function buildTornado() {
  const g = new THREE.Group();
  const rings = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const r0 = 0.22 + k * 1.9;
    const r1 = 0.22 + (k + 1 / n) * 1.9;
    const m = new THREE.MeshStandardMaterial({ color: i % 2 ? '#cfd8e1' : '#b7c3cf', transparent: true, opacity: 0.62, side: THREE.DoubleSide, flatShading: true, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, 0.78, 9, 1, true), m);
    ring.position.y = 0.39 + i * 0.74;
    g.add(ring);
    rings.push(ring);
  }
  // Basura que da vueltas
  const debris = [];
  for (let i = 0; i < 14; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.18), new THREE.MeshStandardMaterial({ color: ['#8a6f4e', '#6f9f52', '#9aa6b2'][i % 3], flatShading: true }));
    d.userData = { a: Math.random() * Math.PI * 2, y: 0.3 + Math.random() * 5.5, r: 0.6 + Math.random() * 1.6, s: 3 + Math.random() * 4 };
    g.add(d);
    debris.push(d);
  }
  g.userData = { rings, debris };
  return g;
}

function spinTornado(tornado, t, dt) {
  tornado.userData.rings.forEach((r, i) => {
    r.rotation.y += dt * (6 + i * 0.8);
    r.position.x = Math.sin(t * 3 + i * 0.6) * 0.08 * i; // se mece
  });
  for (const d of tornado.userData.debris) {
    d.userData.a += dt * d.userData.s;
    d.position.set(Math.cos(d.userData.a) * d.userData.r, d.userData.y + Math.sin(t * 2 + d.userData.a) * 0.2, Math.sin(d.userData.a) * d.userData.r);
    d.rotation.x += dt * 5;
    d.rotation.y += dt * 4;
  }
}

function buildConfetti(scene) {
  const n = 180;
  const geo = new THREE.PlaneGeometry(0.09, 0.14);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const colors = ['#39d6c3', '#ffb84d', '#3b82f6', '#ec4899', '#facc15', '#22c55e'].map((c) => new THREE.Color(c));
  const parts = [];
  for (let i = 0; i < n; i++) {
    parts.push({
      p: new THREE.Vector3((Math.random() - 0.5) * 8, 3 + Math.random() * 4, (Math.random() - 0.5) * 3 + 0.5),
      v: 0.8 + Math.random() * 1.2,
      r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0),
      s: 2 + Math.random() * 6,
    });
    mesh.setColorAt(i, colors[i % colors.length]);
  }
  scene.add(mesh);
  const out = { mesh, parts, dummy: new THREE.Object3D() };
  updateConfetti(out, 0);
  return out;
}

function updateConfetti(c, dt) {
  c.parts.forEach((q, i) => {
    q.p.y -= q.v * dt;
    q.p.x += Math.sin(q.p.y * 2 + i) * dt * 0.4;
    if (q.p.y < 0.02) q.p.y = 0.02;
    q.r.x += q.s * dt;
    q.r.y += q.s * 0.7 * dt;
    c.dummy.position.copy(q.p);
    c.dummy.rotation.copy(q.r);
    c.dummy.updateMatrix();
    c.mesh.setMatrixAt(i, c.dummy.matrix);
  });
  c.mesh.instanceMatrix.needsUpdate = true;
}

function laughSprite(text) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1d1426';
  ctx.strokeText(text, 64, 34);
  ctx.fillStyle = '#ff6b6b';
  ctx.fillText(text, 64, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(0.8, 0.4, 1);
  return s;
}

// Letrero plano (SALIDA, PAPELERA): fondo de color y texto grueso centrado.
function labelTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = fg;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Caja de cartón con papeles (y el nombre del jugador eliminado flotando encima).
function eliminatedBox(name) {
  const g = new THREE.Group();
  g.name = 'eliminated_box_papers';
  const cardboard = new THREE.MeshStandardMaterial({ color: '#c79a62', roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: '#8a6438', roughness: 0.9 });
  const paper = new THREE.MeshStandardMaterial({ color: '#fbfbf7', roughness: 0.7, side: THREE.DoubleSide });
  const W = 0.62;
  const H = 0.42;
  const D = 0.46;
  const T = 0.03;
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(W, T, D), dark, 0, T / 2, 0); // fondo
  add(new THREE.BoxGeometry(W, H, T), cardboard, 0, H / 2, D / 2); // frente
  add(new THREE.BoxGeometry(W, H, T), cardboard, 0, H / 2, -D / 2); // atrás
  add(new THREE.BoxGeometry(T, H, D), cardboard, W / 2, H / 2, 0); // lados
  add(new THREE.BoxGeometry(T, H, D), cardboard, -W / 2, H / 2, 0);
  // Solapas abiertas
  add(new THREE.BoxGeometry(W, T, D * 0.45), cardboard, 0, H + 0.08, D / 2 + 0.09, 0.9, 0, 0);
  add(new THREE.BoxGeometry(W, T, D * 0.45), cardboard, 0, H + 0.08, -D / 2 - 0.09, -0.9, 0, 0);
  // Papeles asomándose
  const sheet = new THREE.PlaneGeometry(0.3, 0.38);
  add(sheet, paper, -0.12, H + 0.06, 0.02, -0.15, 0.2, 0.18);
  add(sheet, paper, 0.08, H + 0.1, -0.05, 0.1, -0.3, -0.12);
  add(sheet, paper, 0.16, H + 0.02, 0.08, -0.3, 0.5, 0.35);
  // Nombre de usuario
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(26, 36, 51, 0.85)';
  ctx.beginPath();
  ctx.roundRect?.(4, 8, 248, 48, 24);
  ctx.fill();
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name.length > 16 ? `${name.slice(0, 15)}…` : name, 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  label.scale.set(1.0, 0.25, 1);
  label.position.set(0, H + 0.55, 0);
  g.add(label);
  return g;
}
