// Cerros y cordilleras en el horizonte, low-poly como el resto del mundo.
// Dos anillos alrededor del site: lomas verdes más cerca y una cordillera azulada al fondo.
// Se tiñen con el color del horizonte (la «niebla» de sky.js) en una cantidad fija para que
// se vean lejanos sin desaparecer, y de noche se oscurecen junto con el cielo.
// Solo se ven en primera persona y en el fondo del menú (la vista de arriba no los alcanza).
import * as THREE from 'three';

const CENTER = { x: 1, z: 7 }; // centro aproximado del site

// Número pseudoaleatorio estable (la misma cordillera en cada carga)
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Anillo de picos: triángulos entre la base y una cresta irregular, con caras de tonos distintos
function ridge({ radius, depth, minH, maxH, segments, colors, seed, haze }) {
  const rand = rng(seed);
  const tops = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    // Ondas largas (macizos) + picos sueltos
    const wave = 0.5 + 0.3 * Math.sin(a * 3 + seed) + 0.2 * Math.sin(a * 7 + seed * 2);
    const peak = i % 2 === 0 ? 1 : 0.55 + rand() * 0.25; // alterna pico y collado
    const h = minH + (maxH - minH) * Math.max(0, Math.min(1, wave * peak + (rand() - 0.5) * 0.25));
    const r = radius + (rand() - 0.5) * depth;
    tops.push({ x: CENTER.x + Math.cos(a) * r, z: CENTER.z + Math.sin(a) * r, y: h });
  }
  const pos = [];
  const col = [];
  const light = new THREE.Vector3(-0.5, 0.75, 0.35).normalize();
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), n = new THREE.Vector3();
  const tint = colors.map((c) => new THREE.Color(c));
  const base = (i, out) => {
    const a = (i / segments) * Math.PI * 2;
    const r = radius + depth * 0.6;
    out.set(CENTER.x + Math.cos(a) * r, -1, CENTER.z + Math.sin(a) * r);
    return out;
  };
  const tri = (p, q, s) => {
    tmpA.subVectors(q, p);
    tmpB.subVectors(s, p);
    n.crossVectors(tmpA, tmpB).normalize();
    if (n.y < 0) n.negate();
    const shade = 0.62 + 0.38 * Math.max(0, n.dot(light));
    const c = tint[Math.floor(rand() * tint.length)].clone().multiplyScalar(shade);
    for (const v of [p, q, s]) {
      pos.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
  };
  const b0 = new THREE.Vector3(), b1 = new THREE.Vector3();
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    const t0 = new THREE.Vector3(tops[i].x, tops[i].y, tops[i].z);
    const t1 = new THREE.Vector3(tops[j].x, tops[j].y, tops[j].z);
    base(i, b0);
    base(j, b1);
    // Ladera de enfrente partida en dos para que se vean facetas
    const mid = new THREE.Vector3().addVectors(t0, b1).multiplyScalar(0.5);
    mid.y *= 0.55 + rand() * 0.2;
    tri(b0.clone(), mid, t0);
    tri(b0.clone(), b1.clone(), mid);
    tri(mid, b1.clone(), t1);
    tri(t0, mid, t1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // Neblina fija hacia el color del horizonte (la niebla normal los borraría a esta distancia)
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.haze = { value: haze };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float haze;\nvoid main() {')
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze);\n#endif');
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

export function buildMountains(scene) {
  const group = new THREE.Group();
  group.name = 'Mountains';
  const hills = ridge({
    radius: 150, depth: 26, minH: 4, maxH: 14, segments: 64, seed: 7, haze: 0.3,
    colors: ['#6f9a5b', '#7ea866', '#5f8a50', '#8bb070'],
  });
  const range = ridge({
    radius: 230, depth: 30, minH: 16, maxH: 48, segments: 48, seed: 19, haze: 0.6,
    colors: ['#6f8aa6', '#7c97b2', '#62809d', '#8aa3bb'],
  });
  group.add(range, hills);
  scene.add(group);
  const mats = [hills.material, range.material];
  return {
    group,
    // De noche se apagan con el cielo (0 = día, 1 = noche)
    update(night) {
      const k = 1 - 0.7 * night;
      for (const m of mats) m.color.setScalar(k);
    },
  };
}
