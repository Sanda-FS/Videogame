// Marcas sobre lo que toca hacer: aro en el piso y brillos en cada objeto con una tarea
// pendiente (dorado) o un ataque por arreglar (rojo). Los nombres van en ui/worldLabels.js.
import * as THREE from 'three';

const COLORS = { task: '#ffb51f', alert: '#ff4d4d' };
const STARS = 7;

function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 8 : 29;
    g.lineTo(Math.sin((i * Math.PI) / 4) * r, -Math.cos((i * Math.PI) / 4) * r);
  }
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createTaskMarkers(scene) {
  const map = starTexture();
  const ringGeo = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  const live = new Map(); // id -> { group, ring, stars, kind }

  function build(it, kind) {
    const group = new THREE.Group();
    const color = COLORS[kind];
    const radius = Math.min(1.5, it.reach + 0.45);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    ring.position.y = 0.04;
    group.add(ring);
    const stars = [];
    for (let i = 0; i < STARS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false }));
      s.renderOrder = 9;
      group.add(s);
      stars.push(s);
    }
    it.object.getWorldPosition(group.position).setY(0);
    scene.add(group);
    return { group, ring, stars, kind, radius };
  }

  function drop(id) {
    const m = live.get(id);
    scene.remove(m.group);
    m.ring.material.dispose();
    for (const s of m.stars) s.material.dispose();
    live.delete(id);
  }

  return {
    /** targets: [{ it, kind: 'task' | 'alert' }]. iso = vista de arriba (los brillos se ven a través de los techos grises). */
    update(targets, t, iso) {
      const wanted = new Map(targets.map((x) => [x.it.id, x]));
      for (const [id, m] of live) if (wanted.get(id)?.kind !== m.kind) drop(id);
      for (const [id, { it, kind }] of wanted) {
        if (!live.has(id)) live.set(id, build(it, kind));
        const m = live.get(id);
        const pulse = (Math.sin(t * 3.2) + 1) / 2;
        m.ring.scale.setScalar(m.radius * (0.94 + pulse * 0.12));
        m.ring.material.opacity = 0.5 + pulse * 0.45;
        m.stars.forEach((s, i) => {
          // Cada brillo sube girando alrededor del objeto y se apaga al llegar arriba
          const life = (t * 0.32 + i / STARS) % 1;
          const a = i * 2.4 + t * 0.7;
          s.position.set(Math.sin(a) * m.radius * 0.85, 0.25 + life * 1.7, Math.cos(a) * m.radius * 0.85);
          s.scale.setScalar((0.16 + 0.16 * Math.abs(Math.sin(t * 4 + i * 1.7))) * (iso ? 1.25 : 0.7));
          s.material.opacity = Math.sin(life * Math.PI);
          s.material.depthTest = !iso;
        });
      }
    },
  };
}
