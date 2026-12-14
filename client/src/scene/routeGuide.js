// Línea azul en el piso que te lleva a la siguiente parada de la visita, tipo GPS.
// La ruta se busca en una cuadrícula del site (A*) esquivando las mismas cajas con las que
// chocan los robots: rodea paredes y muebles y solo cruza puertas que ya están abiertas.
// Se recalcula mientras caminas y unas flechas avanzan sobre ella hacia el destino.
import * as THREE from 'three';
import { SITE } from './mapData.js';

const CELL = 0.2; // m por casilla (fina: hay puertas de solo 0.8 m)
const CLEAR = 0.2; // holgura contra paredes (la línea mide 0.3 de ancho)
const MIN_X = SITE.minX - 1;
const MIN_Z = SITE.minZ - 1;
const COLS = Math.ceil((SITE.maxX + 1 - MIN_X) / CELL);
const ROWS = Math.ceil((SITE.streetZ2 + 1 - MIN_Z) / CELL);
const WIDTH = 0.3; // ancho de la línea
const ARROW_EVERY = 0.7; // m entre flechas
const Y = 0.06;

const col = (x) => Math.floor((x - MIN_X) / CELL);
const row = (z) => Math.floor((z - MIN_Z) / CELL);
const cx = (c) => MIN_X + (c + 0.5) * CELL;
const cz = (r) => MIN_Z + (r + 0.5) * CELL;

// Textura de flechas «›» blancas sobre azul; se repite a lo largo de la línea
function arrowTexture() {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const g = cv.getContext('2d');
  g.fillStyle = '#2f80ed';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(22, 14);
  g.lineTo(42, 32);
  g.lineTo(22, 50);
  g.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createRouteGuide({ scene, colliders }) {
  const blocked = new Uint8Array(COLS * ROWS);
  let gridFor = -1; // cuántas cajas había al armar la cuadrícula (las puertas quitan cajas)

  function buildGrid() {
    blocked.fill(0);
    for (const c of colliders) {
      const c0 = Math.max(0, col(c.x - c.w / 2 - CLEAR));
      const c1 = Math.min(COLS - 1, col(c.x + c.w / 2 + CLEAR));
      const r0 = Math.max(0, row(c.z - c.d / 2 - CLEAR));
      const r1 = Math.min(ROWS - 1, row(c.z + c.d / 2 + CLEAR));
      for (let r = r0; r <= r1; r++) {
        for (let k = c0; k <= c1; k++) {
          // La casilla cuenta como bloqueada si su centro queda dentro de la caja engordada
          const x = cx(k), z = cz(r);
          if (Math.abs(x - c.x) <= c.w / 2 + CLEAR && Math.abs(z - c.z) <= c.d / 2 + CLEAR) blocked[r * COLS + k] = 1;
        }
      }
    }
    gridFor = colliders.length;
  }

  const free = (k, r) => k >= 0 && r >= 0 && k < COLS && r < ROWS && !blocked[r * COLS + k];

  // Casilla libre más cercana (el destino puede quedar pegado a un mostrador)
  function nearestFree(k, r) {
    if (free(k, r)) return [k, r];
    for (let rad = 1; rad < 6; rad++) {
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dk = -rad; dk <= rad; dk++) {
          if (Math.max(Math.abs(dr), Math.abs(dk)) === rad && free(k + dk, r + dr)) return [k + dk, r + dr];
        }
      }
    }
    return null;
  }

  // A* en 8 direcciones sin cortar esquinas
  const gScore = new Float32Array(COLS * ROWS);
  const came = new Int32Array(COLS * ROWS);
  const closed = new Uint8Array(COLS * ROWS);
  function findPath(sk, sr, gk, gr) {
    gScore.fill(Infinity);
    closed.fill(0);
    const goal = gr * COLS + gk;
    const start = sr * COLS + sk;
    const h = (i) => {
      const dx = Math.abs((i % COLS) - gk), dz = Math.abs(Math.floor(i / COLS) - gr);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    // Montículo binario simple
    const heap = [];
    const push = (i, f) => {
      heap.push([f, i]);
      let n = heap.length - 1;
      while (n > 0) {
        const p = (n - 1) >> 1;
        if (heap[p][0] <= heap[n][0]) break;
        [heap[p], heap[n]] = [heap[n], heap[p]];
        n = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let n = 0;
        for (;;) {
          const l = 2 * n + 1, r = l + 1;
          let m = n;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === n) break;
          [heap[m], heap[n]] = [heap[n], heap[m]];
          n = m;
        }
      }
      return top[1];
    };
    gScore[start] = 0;
    came[start] = -1;
    push(start, h(start));
    let guard = 0;
    while (heap.length && guard++ < 250000) {
      const cur = pop();
      if (cur === goal) {
        const out = [];
        for (let i = cur; i !== -1; i = came[i]) out.push(i);
        return out.reverse();
      }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const k = cur % COLS, r = Math.floor(cur / COLS);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dk = -1; dk <= 1; dk++) {
          if (!dr && !dk) continue;
          const nk = k + dk, nr = r + dr;
          if (!free(nk, nr)) continue;
          if (dk && dr && (!free(k + dk, r) || !free(k, r + dr))) continue;
          const ni = nr * COLS + nk;
          if (closed[ni]) continue;
          const g = gScore[cur] + (dk && dr ? 1.414 : 1);
          if (g < gScore[ni]) {
            gScore[ni] = g;
            came[ni] = cur;
            push(ni, g + h(ni));
          }
        }
      }
    }
    return null;
  }

  // ¿Se puede ir en línea recta de a a b sin pisar casillas bloqueadas?
  function clearLine(ax, az, bx, bz) {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(len / (CELL * 0.5));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (!free(col(ax + (bx - ax) * t), row(az + (bz - az) * t))) return false;
    }
    return true;
  }

  // Quita las escaleritas de la cuadrícula: une puntos que se ven entre sí
  function smooth(points) {
    const out = [points[0]];
    let i = 0;
    while (i < points.length - 1) {
      let j = points.length - 1;
      while (j > i + 1 && !clearLine(points[i].x, points[i].z, points[j].x, points[j].z)) j--;
      out.push(points[j]);
      i = j;
    }
    return out;
  }

  // ---------- La línea ----------
  const tex = arrowTexture();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.renderOrder = 2;
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Cinta plana a lo largo de los puntos. La u se mide desde el destino (en metros), así las
  // flechas no brincan cuando el inicio de la línea se recorta al caminar.
  function setRibbon(pts) {
    const pos = [];
    const uv = [];
    const idx = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b.x - a.x, dz = b.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      if (i > 0) along += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      const nx = -dz * (WIDTH / 2), nz = dx * (WIDTH / 2);
      pos.push(p.x + nx, Y, p.z + nz, p.x - nx, Y, p.z - nz);
      const u = (along - total) / ARROW_EVERY;
      uv.push(u, 1, u, 0);
      if (i > 0) {
        const o = (i - 1) * 2;
        idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    mesh.geometry.dispose();
    mesh.geometry = geo;
  }

  // En las vueltas largas se agregan puntos para que la cinta doble suave
  function densify(pts) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5));
      for (let s = 0; s < n; s++) out.push({ x: a.x + ((b.x - a.x) * s) / n, z: a.z + ((b.z - a.z) * s) / n });
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  let goal = null;
  let path = null; // ruta completa (suavizada) desde donde se calculó hasta el aro
  let lastDrawn = null;
  let retry = 0; // si no hay camino, se reintenta cada medio segundo (no en cada cuadro)

  // Busca la ruta con A*; solo se llama al cambiar de parada, al abrirse una puerta o si te sales
  function route(from) {
    if (gridFor !== colliders.length) buildGrid();
    const s = nearestFree(col(from.x), row(from.z));
    const g = nearestFree(col(goal.x), row(goal.z));
    const cells = s && g ? findPath(s[0], s[1], g[0], g[1]) : null;
    if (!cells || cells.length < 2) return null;
    let pts = cells.map((i) => ({ x: cx(i % COLS), z: cz(Math.floor(i / COLS)) }));
    pts[0] = { x: from.x, z: from.z };
    pts[pts.length - 1] = { x: goal.x, z: goal.z };
    pts = smooth(pts);
    // Termina en el borde del aro del destino
    const a = pts[pts.length - 1], b = pts[pts.length - 2];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l > 0.65) pts[pts.length - 1] = { x: a.x + ((b.x - a.x) * 0.6) / l, z: a.z + ((b.z - a.z) * 0.6) / l };
    return pts;
  }

  // Punto de la ruta más cercano a ti: { i (tramo), q (punto), d (distancia) }
  function closest(pos) {
    let best = { i: 0, q: path[0], d: Infinity };
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const vx = b.x - a.x, vz = b.z - a.z;
      const len2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((pos.x - a.x) * vx + (pos.z - a.z) * vz) / len2));
      const q = { x: a.x + vx * t, z: a.z + vz * t };
      const d = Math.hypot(pos.x - q.x, pos.z - q.z);
      if (d < best.d) best = { i, q, d };
    }
    return best;
  }

  // Dibuja lo que falta de la ruta: desde tu altura (un poco adelante) hasta el aro
  function draw(pos) {
    const c = closest(pos);
    const rest = [c.q, ...path.slice(c.i + 1)];
    // Avanza 0.35 m para no pintar debajo del robot
    let skip = 0.35;
    while (rest.length > 1) {
      const a = rest[0], b = rest[1];
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l > skip) {
        rest[0] = { x: a.x + ((b.x - a.x) * skip) / l, z: a.z + ((b.z - a.z) * skip) / l };
        break;
      }
      skip -= l;
      rest.shift();
    }
    if (rest.length < 2) {
      mesh.visible = false;
      return;
    }
    setRibbon(densify(rest));
    mesh.visible = true;
  }

  return {
    // null = sin destino (la línea se quita)
    setGoal(g) {
      goal = g ? { x: g.x, z: g.z } : null;
      path = null;
      lastDrawn = null;
      retry = 0;
      if (!goal) mesh.visible = false;
    },
    update(dt, pos, reach = 1.1) {
      if (!goal) return;
      tex.offset.x -= dt * 1.4; // las flechas caminan hacia el destino
      if (Math.hypot(pos.x - goal.x, pos.z - goal.z) < reach) {
        mesh.visible = false;
        return;
      }
      // Se vuelve a buscar solo si se abrió/cerró algo o te saliste de la ruta
      const offRoute = path && closest(pos).d > 1.2;
      retry -= dt;
      if ((!path && retry <= 0) || offRoute || gridFor !== colliders.length) {
        path = route(pos);
        retry = 0.5;
        lastDrawn = null;
      }
      if (!path) {
        mesh.visible = false;
        return;
      }
      // Recortar el inicio cada vez que te mueves un poco: la línea se va «comiendo» sola
      if (!lastDrawn || Math.hypot(pos.x - lastDrawn.x, pos.z - lastDrawn.z) > 0.03) {
        lastDrawn = { x: pos.x, z: pos.z };
        draw(pos);
      }
    },
  };
}
