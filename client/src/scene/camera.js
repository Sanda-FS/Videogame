import * as THREE from 'three';

// Cámara isométrica ortográfica que sigue al jugador.
const VIEW_HEIGHT = 11; // metros visibles en vertical
const OFFSET = new THREE.Vector3(12, 16, 12);

export function createIsoCamera() {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.position.copy(OFFSET);
  camera.lookAt(0, 0, 0);
  resizeCamera(camera);

  const target = new THREE.Vector3();

  return {
    camera,
    target, // punto del suelo que sigue la cámara
    // Direcciones en el suelo según la pantalla (para que W sea "arriba").
    forward: new THREE.Vector3(-OFFSET.x, 0, -OFFSET.z).normalize(),
    right: new THREE.Vector3(OFFSET.z, 0, -OFFSET.x).normalize(),
    follow(pos, dt, snap = false) {
      const k = snap ? 1 : 1 - Math.exp(-dt * 6);
      target.lerp(pos, k);
      camera.position.copy(target).add(OFFSET);
      camera.lookAt(target);
    },
    resize() {
      resizeCamera(camera);
    },
  };
}

function resizeCamera(camera) {
  const aspect = window.innerWidth / window.innerHeight;
  // En pantallas angostas mostramos un poco más de mapa
  const h = aspect < 1 ? VIEW_HEIGHT * 1.3 : VIEW_HEIGHT;
  camera.top = h / 2;
  camera.bottom = -h / 2;
  camera.left = (-h * aspect) / 2;
  camera.right = (h * aspect) / 2;
  camera.updateProjectionMatrix();
}
