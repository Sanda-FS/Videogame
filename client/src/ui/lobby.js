// Pantalla de entrada: apodo + crear sala o unirse con código.
export function createLobby({ onCreate, onJoin }) {
  const root = document.getElementById('lobby');
  const form = root.querySelector('form');
  const nickname = root.querySelector('#lobby-nickname');
  const code = root.querySelector('#lobby-code');
  const error = root.querySelector('#lobby-error');
  const buttons = root.querySelectorAll('button');

  nickname.value = localStorage.getItem('intruso.nickname') ?? '';
  const fromUrl = new URLSearchParams(location.search).get('sala');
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
    const mode = e.submitter?.value;
    if (mode === 'join') {
      if (code.value.length !== 4) {
        showError('El código tiene 4 letras');
        code.focus();
        return;
      }
      busy(true);
      onJoin(nick, code.value);
    } else {
      busy(true);
      onCreate(nick);
    }
  });

  function showError(message) {
    error.textContent = message;
    error.classList.toggle('hidden', !message);
    busy(false);
  }

  return {
    showError,
    hide() {
      root.classList.add('hidden');
    },
    show() {
      root.classList.remove('hidden');
      busy(false);
    },
  };
}
