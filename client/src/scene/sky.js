import * as THREE from 'three';
import { WALL_H } from './mapData.js';

// Cielo con ciclo de día y noche: sol, luna, estrellas y nubes low-poly, más la luz de la
// escena (hemisférica + direccional de buildLights), la niebla de lejos y lo que se prende
// de noche (postes, faros, caseta y las luces del edificio).
//
// La vista isométrica mira hacia abajo y casi no ve el cielo: ahí el ciclo se nota por la luz
// (cálida al amanecer y al atardecer, azulada de noche) y por las sombras de las nubes, que
// pasan a ~30 m de altura (más arriba de lo que alcanza la cámara iso, así que no la tapan).
// En primera persona se ve todo: domo, sol, luna, estrellas y nubes.

// Duración de un día completo, en segundos. Cámbiala para un ciclo más largo o más corto.
export const DAY_LENGTH = 1500; // 25 min
const DAY_FRACTION = 0.72; // parte del ciclo con el sol arriba: ~18 min de día y ~7 de noche
const START_TIME = 0.03; // la partida empieza al amanecer

const SKY_R = 280; // radio del domo (la cámara de primera persona ve hasta 320 m)
const CLOUD_FIELD = 140; // las nubes cubren de -140 a 140 m y dan la vuelta
const CLOUD_COUNT = 70;
const WIND = new THREE.Vector3(0.22, 0, 0.06); // m/s: las nubes casi no se mueven

// Trayectoria: sale por el este-sureste, a mediodía está al suroeste a ~57° (como el sol fijo
// de antes: así las sombras caen hacia el noreste y se ven desde la cámara iso, que mira desde
// el sureste) y se mete por el oeste-noroeste. La luna hace un arco parecido, un poco más bajo.
const EAST = new THREE.Vector3(0.8, 0, 0.6);
const SUN_NOON = arcTop(new THREE.Vector3(-0.344, 0.819, 0.459));
const MOON_NOON = arcTop(new THREE.Vector3(-0.3, 0.72, 0.62));

// Colores según la altura del sol (y de su dirección: -1 abajo, 1 arriba). El atardecer y el
// amanecer comparten paleta. El último renglón es el día de siempre (igual que antes del ciclo).
const PALETTE = [
  { e: -0.35, top: '#070d24', horizon: '#17223f', glow: '#1a2550', sky: '#7f95cf', ground: '#2c3552', hemi: 0.85, sun: '#ffffff', cloud: '#56627f' },
  { e: -0.12, top: '#152150', horizon: '#3f4a7c', glow: '#7a5a8a', sky: '#8e97c8', ground: '#3b3c58', hemi: 0.9, sun: '#ff7a3a', cloud: '#7a7ca4' },
  { e: -0.02, top: '#2b3e78', horizon: '#d9826a', glow: '#ff7a4a', sky: '#cfaab4', ground: '#6e6472', hemi: 1.05, sun: '#ff8a48', cloud: '#e69a8c' },
  { e: 0.08, top: '#4a78c4', horizon: '#ffb98a', glow: '#ffa060', sky: '#f6e4d8', ground: '#b4abaa', hemi: 1.45, sun: '#ffaa62', cloud: '#ffd9bf' },
  { e: 0.3, top: '#3d8ce6', horizon: '#c4e3f8', glow: '#fff2d6', sky: '#ffffff', ground: '#c9d3dd', hemi: 1.6, sun: '#fff6ea', cloud: '#ffffff' },
].map((k) => {
  const out = { e: k.e, hemi: k.hemi };
  for (const key of ['top', 'horizon', 'glow', 'sky', 'ground', 'sun', 'cloud']) out[key] = new THREE.Color(k[key]);
  return out;
});
const COLOR_KEYS = ['top', 'horizon', 'glow', 'sky', 'ground', 'sun', 'cloud'];
const MOON_COLOR = new THREE.Color('#a9bbff');
const OVERCAST_GREY = new THREE.Color('#9aa6b2');

// La luz direccional (sombras) no sigue al disco del sol tal cual: se queda entre el sureste y
// el noroeste del mediodía (±SHADOW_SWING) y nunca baja de SHADOW_MIN_EL. Así las sombras son
// cortas, caen siempre hacia el lado que ve la cámara iso y cambian muy despacio.
const SHADOW_NOON = new THREE.Vector3(-0.6, 0, 0.8); // de dónde viene la luz a mediodía (horizontal)
const SHADOW_SWING = THREE.MathUtils.degToRad(35);
const SHADOW_MIN_EL = THREE.MathUtils.degToRad(40);
const SHADOW_NOON_EL = THREE.MathUtils.degToRad(57);
const SUN_INTENSITY = 2.2;
const MOON_INTENSITY = 0.6;
// Lámparas del edificio (candelas): siempre prendidas; adentro no entra el sol (hay techo)
const INTERIOR_DAY = 11;
const INTERIOR_NIGHT = 13;

export function createSky(scene, { lights, night, pixelRatio = 1 }) {
  let time = START_TIME;
  let speed = 1;
  let elapsed = 0;
  // Cada partida trae su propio clima: unas veces casi despejado, otras muy nublado, y cambia
  // poco a poco durante el día.
  const seed = Math.random() * 1000;
  const baseCover = 0.15 + Math.random() * 0.55;
  let forcedCover = null;

  scene.fog = new THREE.Fog('#c4e3f8', 55, 240);

  // ---------- Domo: degradado del horizonte al cenit, con resplandor alrededor del sol ----------
  const domeMat = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uGlow: { value: new THREE.Color() },
      uGlowStrength: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
      uMoonGlow: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      uniform float uGlowStrength;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uMoonGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(uHorizon, uTop, smoothstep(-0.02, 0.6, d.y));
        float s = max(dot(d, uSunDir), 0.0);
        float band = 1.0 - smoothstep(0.0, 0.45, abs(d.y));
        col += uGlow * uGlowStrength * (pow(s, 5.0) * 0.6 * (0.35 + 0.65 * band) + pow(s, 40.0) * 0.5);
        col += vec3(0.12, 0.15, 0.24) * uMoonGlow * pow(max(dot(d, uMoonDir), 0.0), 24.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 24, 12), domeMat);
  dome.renderOrder = -1000;
  dome.frustumCulled = false;

  // ---------- Sol y luna: icosaedros con caras de tonos distintos (low-poly) ----------
  const sun = new THREE.Mesh(faceted(new THREE.IcosahedronGeometry(14, 0), 0.88, 1, 0, 1), skyBodyMat('#fff1c4'));
  const moon = new THREE.Mesh(faceted(new THREE.IcosahedronGeometry(10, 1), 0.72, 1, 0.18, 2), skyBodyMat('#e9eefc'));
  for (const b of [sun, moon]) {
    b.renderOrder = -999;
    b.frustumCulled = false;
  }

  // ---------- Estrellas: una sola nube de puntos en la mitad de arriba ----------
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const rand = rng(1234);
  for (let i = 0; i < starCount; i++) {
    const y = 0.04 + rand() * 0.96;
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    starPos.set([Math.cos(a) * r * SKY_R * 0.92, y * SKY_R * 0.92, Math.sin(a) * r * SKY_R * 0.92], i * 3);
    const b = 0.45 + rand() * 0.55;
    const tint = rand();
    starCol.set([b * (tint > 0.85 ? 1 : 0.9), b * 0.95, b * (tint < 0.2 ? 0.8 : 1)], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.4 * pixelRatio, sizeAttenuation: false, vertexColors: true,
    transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.renderOrder = -998;
  stars.frustumCulled = false;

  const skyGroup = new THREE.Group();
  skyGroup.add(dome, stars, sun, moon);
  skyGroup.visible = false;
  scene.add(skyGroup);

  // ---------- Nubes: borregos de 3 a 5 bolas, todas en un InstancedMesh ----------
  const clouds = [];
  const crand = rng(Math.floor(seed));
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const size = 3 + crand() * 4;
    const n = 3 + Math.floor(crand() * 3);
    const puffs = [];
    for (let j = 0; j < n; j++) {
      const t = n === 1 ? 0 : j / (n - 1) - 0.5;
      puffs.push({
        x: t * size * 1.9 + (crand() - 0.5) * size * 0.4,
        y: (crand() - 0.3) * size * 0.25,
        z: (crand() - 0.5) * size * 0.9,
        s: size * (0.7 + crand() * 0.45) * (1 - Math.abs(t) * 0.6),
      });
    }
    clouds.push({
      x: (crand() * 2 - 1) * CLOUD_FIELD,
      z: (crand() * 2 - 1) * CLOUD_FIELD,
      y: 26 + crand() * 9,
      rot: crand() * Math.PI,
      threshold: crand(), // sale cuando la nubosidad pasa de este valor
      grow: 0,
      puffs,
    });
  }
  const puffTotal = clouds.reduce((a, c) => a + c.puffs.length, 0);
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true, emissive: '#ffffff', emissiveIntensity: 0.25 });
  const cloudMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0).scale(1, 0.62, 0.85), cloudMat, puffTotal);
  cloudMesh.castShadow = true;
  cloudMesh.receiveShadow = false;
  // Sombra de nube a medias: en el mapa de sombras la nube solo escribe la mitad de los píxeles
  // (un tablero de ajedrez) y el filtrado PCF lo promedia en una sombra tenue y de borde suave.
  cloudMesh.customDepthMaterial = new THREE.MeshDepthMaterial();
  cloudMesh.customDepthMaterial.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      'void main() {',
      'void main() {\n  if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;',
    );
  };
  cloudMesh.frustumCulled = false;
  cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(cloudMesh);

  // ---------- Luces del edificio: se prenden al anochecer ----------
  const interior = [];
  const spots = [];
  for (const x of [-10, 0, 10]) for (const z of [-5, 5]) spots.push([x, z]);
  spots.push([-7.5, 13], [0, -13], [10, -13]); // recepción, energía y bóveda
  for (const [x, z] of spots) {
    const l = new THREE.PointLight('#fff4e6', INTERIOR_DAY, 15, 1.2);
    l.position.set(x, WALL_H + 0.1, z);
    interior.push(l);
    scene.add(l);
  }

  for (const c of clouds) c.grow = THREE.MathUtils.smoothstep(baseCover - c.threshold, 0, 0.12);

  // ---------- Cálculo por cuadro ----------
  const sunDir = new THREE.Vector3();
  const moonDir = new THREE.Vector3();
  const pal = {};
  for (const key of COLOR_KEYS) pal[key] = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const qCloud = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const state = { elevation: 1, night: 0, cover: baseCover };

  function cover() {
    if (forcedCover !== null) return forcedCover;
    // Nubosidad que cambia despacio (no se repite igual de un día a otro)
    const t = elapsed / DAY_LENGTH;
    const c = baseCover + 0.28 * Math.sin(t * 2 * Math.PI * 1.3 + seed) + 0.14 * Math.sin(t * 2 * Math.PI * 3.1 + seed * 1.7);
    return THREE.MathUtils.clamp(c, 0.04, 0.95);
  }

  function samplePalette(e) {
    let i = 0;
    while (i < PALETTE.length - 2 && e > PALETTE[i + 1].e) i++;
    const a = PALETTE[i];
    const b = PALETTE[i + 1];
    const k = THREE.MathUtils.smoothstep(e, a.e, b.e);
    for (const key of COLOR_KEYS) pal[key].copy(a[key]).lerp(b[key], k);
    pal.hemi = THREE.MathUtils.lerp(a.hemi, b.hemi, k);
  }

  function update(dt, camera, isFp) {
    time = (time + (dt * speed) / DAY_LENGTH) % 1;
    elapsed += dt * speed;

    // Ángulo del sol: 0 al salir, π al meterse; la noche ocupa la otra mitad del círculo.
    const theta = time < DAY_FRACTION ? (time / DAY_FRACTION) * Math.PI : Math.PI + ((time - DAY_FRACTION) / (1 - DAY_FRACTION)) * Math.PI;
    sunDir.copy(EAST).multiplyScalar(Math.cos(theta)).addScaledVector(SUN_NOON, Math.sin(theta)).normalize();
    const mt = theta - Math.PI; // la luna sale cuando se mete el sol
    moonDir.copy(EAST).multiplyScalar(Math.cos(mt)).addScaledVector(MOON_NOON, Math.sin(mt)).normalize();
    const e = sunDir.y;
    const n = 1 - THREE.MathUtils.smoothstep(e, -0.1, 0.06); // 0 de día, 1 de noche
    const cv = cover();
    const overcast = THREE.MathUtils.smoothstep(cv, 0.45, 0.95);
    state.elevation = e;
    state.night = n;
    state.cover = cv;

    samplePalette(e);
    if (overcast > 0) {
      const g = overcast * 0.35 * (1 - n);
      pal.top.lerp(OVERCAST_GREY, g);
      pal.horizon.lerp(OVERCAST_GREY, g * 0.6);
    }

    // Luz: el sol mientras está arriba; de noche, la luna (el cambio pasa con intensidad ~0)
    const { sun: dirLight, hemi, dir } = lights;
    if (e > 0) {
      shadowDir(dir, theta / Math.PI);
      dirLight.color.copy(pal.sun);
      dirLight.intensity = SUN_INTENSITY * Math.pow(THREE.MathUtils.smoothstep(e, -0.01, 0.14), 0.6) * (1 - overcast * 0.35);
    } else {
      shadowDir(dir, mt / Math.PI);
      dirLight.color.copy(MOON_COLOR);
      dirLight.intensity = MOON_INTENSITY * THREE.MathUtils.smoothstep(moonDir.y, 0, 0.2) * (1 - overcast * 0.5);
    }
    hemi.color.copy(pal.sky);
    hemi.groundColor.copy(pal.ground);
    hemi.intensity = pal.hemi;
    scene.fog.color.copy(pal.horizon);
    if (scene.background?.isColor) scene.background.copy(pal.horizon);
    else scene.background = pal.horizon.clone();

    // Lo que se prende de noche
    for (const l of interior) l.intensity = THREE.MathUtils.lerp(INTERIOR_DAY, INTERIOR_NIGHT, n);
    if (night) {
      for (const g of night.emissive) g.material.emissiveIntensity = THREE.MathUtils.lerp(g.day, g.night, n);
      if (night.pools) {
        night.pools.visible = n > 0.01;
        night.pools.material.opacity = 0.45 * n;
      }
    }

    // Nubes: se mueven con el viento y crecen o se encogen según la nubosidad
    cloudMat.color.copy(pal.cloud);
    cloudMat.emissive.copy(pal.cloud);
    let idx = 0;
    const span = CLOUD_FIELD * 2;
    for (const c of clouds) {
      const target = THREE.MathUtils.smoothstep(cv - c.threshold, 0, 0.12);
      c.grow += (target - c.grow) * Math.min(1, dt * speed * 0.25);
      c.x += WIND.x * dt * speed;
      c.z += WIND.z * dt * speed;
      if (c.x > CLOUD_FIELD) c.x -= span;
      if (c.z > CLOUD_FIELD) c.z -= span;
      qCloud.setFromAxisAngle(UP, c.rot);
      for (const p of c.puffs) {
        const s = p.s * c.grow;
        v.set(p.x, p.y, p.z).applyQuaternion(qCloud).add(sc.set(c.x, c.y, c.z));
        m4.compose(v, qCloud, sc.set(s, s, s).max(TINY));
        cloudMesh.setMatrixAt(idx++, m4);
      }
    }
    cloudMesh.instanceMatrix.needsUpdate = true;

    // Domo, sol, luna y estrellas: solo en primera persona, centrados en la cámara
    skyGroup.visible = isFp;
    if (isFp) {
      skyGroup.position.copy(camera.position);
      domeMat.uniforms.uTop.value.copy(pal.top);
      domeMat.uniforms.uHorizon.value.copy(pal.horizon);
      domeMat.uniforms.uGlow.value.copy(pal.glow);
      domeMat.uniforms.uSunDir.value.copy(sunDir);
      domeMat.uniforms.uMoonDir.value.copy(moonDir);
      domeMat.uniforms.uMoonGlow.value = n * (1 - overcast * 0.6);
      domeMat.uniforms.uGlowStrength.value =
        THREE.MathUtils.smoothstep(e, -0.25, -0.02) * (1 - THREE.MathUtils.smoothstep(e, 0.05, 0.45)) * 0.9 +
        0.3 * THREE.MathUtils.smoothstep(e, 0, 0.3);
      sun.position.copy(sunDir).multiplyScalar(SKY_R * 0.86);
      sun.visible = e > -0.08;
      sun.material.color.copy(SUN_LOW).lerp(SUN_HIGH, THREE.MathUtils.smoothstep(e, -0.02, 0.3));
      sun.rotation.set(elapsed * 0.05, elapsed * 0.08, 0);
      moon.position.copy(moonDir).multiplyScalar(SKY_R * 0.84);
      moon.visible = moonDir.y > -0.08;
      moon.lookAt(camera.position);
      starMat.opacity = Math.pow(n, 2) * (1 - overcast * 0.7);
      stars.visible = starMat.opacity > 0.01;
      stars.rotation.y = theta * 0.15;
    }
  }

  // Fases para probar: 0 amanecer, ~0.31 mediodía, 0.62 atardecer, ~0.81 medianoche
  // `afternoon` es la tarde con luz dorada, un rato antes de que se meta el sol.
  const PHASES = { dawn: 0.005, day: DAY_FRACTION / 2, afternoon: DAY_FRACTION * 0.93, dusk: DAY_FRACTION - 0.005, night: (1 + DAY_FRACTION) / 2 };
  return {
    update,
    state,
    get time() {
      return time;
    },
    set time(v) {
      time = ((v % 1) + 1) % 1;
    },
    get speed() {
      return speed;
    },
    set speed(v) {
      speed = v;
    },
    // Nubosidad 0..1 fija para probar (null = la del clima)
    setCover(v) {
      forcedCover = v;
      for (const c of clouds) c.grow = v === null ? c.grow : THREE.MathUtils.smoothstep(v - c.threshold, 0, 0.12);
    },
    phase(name) {
      time = PHASES[name] ?? time;
    },
    // Hora gruesa para la tablet: 'day' (amanecer a media tarde), 'afternoon' o 'night'
    get period() {
      if (time >= DAY_FRACTION) return 'night';
      return time >= DAY_FRACTION * 0.82 ? 'afternoon' : 'day';
    },
  };
}

// Dirección de la luz direccional según el avance del día (u: 0 al salir, 1 al meterse)
const UP_AXIS = new THREE.Vector3(0, 1, 0);
function shadowDir(out, u) {
  const k = THREE.MathUtils.clamp(u, 0, 1);
  const el = SHADOW_MIN_EL + (SHADOW_NOON_EL - SHADOW_MIN_EL) * Math.sin(k * Math.PI);
  out.copy(SHADOW_NOON).applyAxisAngle(UP_AXIS, (0.5 - k) * 2 * SHADOW_SWING); // de mañana, hacia el este
  return out.multiplyScalar(Math.cos(el)).setY(Math.sin(el)).normalize();
}

// Punta del arco, perpendicular a EAST (así el arco es un círculo y el mediodía cae a la mitad)
function arcTop(v) {
  return v.addScaledVector(EAST, -v.dot(EAST)).normalize();
}

const SUN_LOW = new THREE.Color('#ff6a1f'); // disco del sol junto al horizonte
const SUN_HIGH = new THREE.Color('#fff7d6');
const TINY = new THREE.Vector3(1e-4, 1e-4, 1e-4);

function skyBodyMat(color) {
  return new THREE.MeshBasicMaterial({ color, vertexColors: true, depthWrite: false, fog: false, toneMapped: false });
}

// Pinta cada triángulo con un tono entre lo y hi; `dark` de ellos más oscuros (cráteres).
function faceted(geo, lo, hi, dark, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const rand = rng(seed);
  for (let i = 0; i < count; i += 3) {
    let c = lo + rand() * (hi - lo);
    if (rand() < dark) c *= 0.78;
    for (let k = 0; k < 3; k++) colors.set([c, c, c], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// Generador pseudoaleatorio con semilla
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
