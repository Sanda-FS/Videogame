// Pantalla de entrada: modo, apodo y crear sala o unirse con código.
// Modos: visita (solo, sin servidor), intruso y defensa (salas en línea).
export function createLobby({ onCreate, onJoin, onVisit }) {
  const root = document.getElementById('lobby');
  const form = root.querySelector('form');
  const nickname = root.querySelector('#lobby-nickname');
  const code = root.querySelector('#lobby-code');
  const error = root.querySelector('#lobby-error');
  const buttons = root.querySelectorAll('button');
  const welcome = document.getElementById('welcome');
  const note = root.querySelector('#lobby-note');

  // Bienvenida → menú. Con un enlace de invitación (?sala=) o al regresar se va directo al menú.
  const params = new URLSearchParams(location.search);
  function showMenu() {
    welcome.classList.add('hidden');
    root.classList.remove('hidden');
    nickname.focus();
  }
  function showWelcome() {
    root.classList.add('hidden');
    welcome.classList.remove('hidden');
  }
  document.getElementById('welcome-start').addEventListener('click', showMenu);
  root.querySelector('#lobby-back').addEventListener('click', showWelcome);
  function showNote(text) {
    note.textContent = text ?? '';
    note.classList.toggle('hidden', !text);
  }
  if (params.get('salida') === 'visita') showNote('Terminaste la visita guiada. ¿Juegas una partida?');
  if (params.has('sala') || params.has('modo') || params.has('salida')) showMenu();
  if (params.has('salida')) history.replaceState(null, '', location.pathname);
  const modeButtons = [...root.querySelectorAll('[data-mode]')];
  const createButton = root.querySelector('#create-button');
  const CREATE_TEXT = { visita: 'Empezar la visita', intruso: 'Crear sala · Intruso', defensa: 'Crear sala · Defensa' };
  let mode = 'intruso';

  function selectMode(next) {
    mode = CREATE_TEXT[next] ? next : 'intruso';
    for (const b of modeButtons) {
      b.classList.toggle('selected', b.dataset.mode === mode);
      b.setAttribute('aria-checked', b.dataset.mode === mode);
    }
    createButton.textContent = CREATE_TEXT[mode];
    localStorage.setItem('intruso.mode', mode);
  }
  modeButtons.forEach((b) => b.addEventListener('click', () => selectMode(b.dataset.mode)));
  selectMode(new URLSearchParams(location.search).get('modo') ?? localStorage.getItem('intruso.mode') ?? 'intruso');

  nickname.value = localStorage.getItem('intruso.nickname') ?? '';
  const fromUrl = params.get('sala');
  if (fromUrl) code.value = fromUrl.toUpperCase();

  code.addEventListener('input', () => {
    code.value = code.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  });

  const busy = (on) => buttons.forEach((b) => (b.disabled = on));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const nick = nickname.value.trim();
    if (!nick) {
      showError('Escribe un apodo');
      nickname.focus();
      return;
    }
    localStorage.setItem('intruso.nickname', nick);
    const action = e.submitter?.value;
    if (action === 'join') {
      if (code.value.length !== 4) {
        showError('El código tiene 4 letras');
        code.focus();
        return;
      }
      busy(true);
      onJoin(nick, code.value);
    } else if (mode === 'visita') {
      onVisit(nick);
    } else {
      busy(true);
      onCreate(nick, mode);
    }
  });

  function showError(message) {
    error.textContent = message;
    error.classList.toggle('hidden', !message);
    busy(false);
  }

  return {
    showError,
    showNote,
    hide() {
      root.classList.add('hidden');
      welcome.classList.add('hidden');
    },
    // Regreso al menú (al salir de una sala o perder la conexión)
    show(message) {
      error.classList.add('hidden');
      showNote(message);
      showMenu();
      busy(false);
    },
  };
}
