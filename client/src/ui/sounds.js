// Efectos de sonido compartidos. Agrega aquí nuevos sonidos y reprodúcelos
// desde la acción de juego que los dispara.
const effects = {
  cameraShutter: new Audio('/sounds/camera-shutter.mp3'),
};

for (const audio of Object.values(effects)) {
  audio.preload = 'auto';
  audio.volume = 0.7;
}

export function playSound(name) {
  const audio = effects[name];
  if (!audio) return;
  audio.currentTime = 0;
  audio.play().catch(() => {}); // El navegador puede bloquear audio si no hubo interacción.
}
