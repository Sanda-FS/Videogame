import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Modelos de Blender (ver assets/blender/). Todos miran a +Z con origen en la base.
const MODELS = [
  'robot', 'rack', 'switch', 'router', 'terminal',
  'mesa_juntas', 'boton_emergencia', 'piso', 'pared', 'puerta', 'boveda',
];

// Equipos del site: si un modelo todavía no existe, se usa una caja (ver world.js).
const OPTIONAL = [
  'crac', 'ups', 'generador', 'recepcion', 'torniquete', 'piso_tecnico', 'dispositivo', 'extintor', 'lector', 'hsm',
  // Lobby de la recepción (build_lobby.py): fachada de cristal y sala de espera
  'pared_cristal', 'puerta_cristal', 'sillon', 'butaca', 'mesa_centro', 'tapete', 'planta', 'letrero_logo',
  // Oficina (build_office.py): café, escritorios, cuadros y tablero anti-phishing
  'cocineta', 'garrafon', 'mesa_comida', 'escritorio', 'silla_oficina',
  'cuadro_montanas', 'cuadro_lago', 'cuadro_bosque', 'tablero_phishing',
  // sala fría (build_salafria.py)
  'contencion_puerta', 'contencion_techo', 'supresion_incendio', 'carrito_emergencia', 'sensor_ambiental',
  'aviso_comer', 'aviso_personal',
  // NOC / SOC (build_soc.py)
  'consola_noc', 'relojes', 'pantalla_mapa', 'pantalla_graficas', 'dias_sin_incidentes', 'torreta',
  'pizarron_incidentes', 'telefono_rojo', 'estante_manuales', 'jefe_turno',
  // MDF / Red (build_red.py)
  'rack_red', 'piso_levantado', 'diagrama_red', 'mapa_puertos', 'entrada_proveedores', 'carrete_fibra',
  'mesa_trabajo_red', 'etiquetadora', 'estante_repuestos',
  // Bóveda (build_boveda.py)
  'cinta_marco', 'cinta_entrada', 'puerta_boveda', 'camara_seg', 'detector_mov', 'extintor_co2', 'bitacora',
  'letrero_dos_personas', 'caja_llaves', 'destruccion_segura', 'mesa_ceremonia',
  // Energía (build_energia.py)
  'banco_baterias', 'tablero_pdu', 'tapete_aislante', 'estacion_seguridad', 'pizarron_generador', 'diagrama_electrico',
  'medidores', 'extractor', 'detector_h2', 'lavaojos', 'carrito_termico',
  // Respaldos (build_respaldos.py)
  'libreria_cintas', 'nas_discos', 'letrero_rpo_rto', 'estante_cintas', 'cartel_321', 'pantalla_restauracion',
  'calendario_respaldos', 'caja_ignifuga', 'copia_inmutable', 'carrito_cintas',
];

export async function loadAssets(base = '/models/') {
  const loader = new GLTFLoader();
  const entries = await Promise.all(
    [...MODELS, ...OPTIONAL].map(async (name) => {
      const optional = OPTIONAL.includes(name);
      const gltf = await loader.loadAsync(`${base}${name}.glb`).catch((err) => {
        if (optional) return null;
        throw err;
      });
      if (!gltf) return [name, null];
      gltf.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      return [name, gltf.scene];
    }),
  );
  return Object.fromEntries(entries);
}

// Copia de un modelo con materiales propios (para cambiar color o transparencia
// en una sola instancia sin afectar a las demás).
export function cloneWithOwnMaterials(template) {
  const root = template.clone(true);
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const cloned = mats.map((m) => {
      if (!cache.has(m)) cache.set(m, m.clone());
      return cache.get(m);
    });
    o.material = Array.isArray(o.material) ? cloned : cloned[0];
  });
  root.userData.materials = [...cache.values()];
  return root;
}

export function findMaterial(root, name) {
  let found = null;
  root.traverse((o) => {
    if (found || !o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    found = mats.find((m) => m.name === name) ?? null;
  });
  return found;
}

// Muchas copias de un modelo estático en pocas llamadas de dibujo (pisos).
// transforms: [{ x, z, rotY, color?, sx? }]  (sx = escala en X del mundo, para medias losas)
export function instanceModel(template, transforms) {
  const group = new THREE.Group();
  template.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(template.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const place = new THREE.Matrix4();
  const out = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();

  template.traverse((o) => {
    if (!o.isMesh) return;
    local.multiplyMatrices(inv, o.matrixWorld);
    const inst = new THREE.InstancedMesh(o.geometry, o.material, transforms.length);
    inst.castShadow = o.castShadow;
    inst.receiveShadow = o.receiveShadow;
    transforms.forEach((t, i) => {
      q.setFromAxisAngle(up, t.rotY ?? 0);
      place.compose(new THREE.Vector3(t.x, t.y ?? 0, t.z), q, new THREE.Vector3(1, 1, 1));
      // la escala va en ejes del mundo (antes de girar no sabríamos cuál es X)
      if (t.sx && t.sx !== 1) place.premultiply(new THREE.Matrix4().makeTranslation(-t.x, 0, -t.z)).premultiply(new THREE.Matrix4().makeScale(t.sx, 1, 1)).premultiply(new THREE.Matrix4().makeTranslation(t.x, 0, t.z));
      out.multiplyMatrices(place, local);
      inst.setMatrixAt(i, out);
      if (t.color) inst.setColorAt(i, color.set(t.color));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    group.add(inst);
  });
  return group;
}
