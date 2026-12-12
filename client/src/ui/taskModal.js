// Ventana de minijuegos 2D sobre la escena (PROYECTO.md 2.4).
const $ = (id) => document.getElementById(id);

export function createTaskModal() {
  const root = $('task-modal');
  const title = $('task-title');
  const prompt = $('task-prompt');
  const body = $('task-body');
  const feedback = $('task-feedback');
  let current = null; // { task, onAnswer }

  root.querySelector('[data-close]').addEventListener('click', close);
  root.addEventListener('click', (e) => {
    if (e.target === root) close();
  });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && current) close();
  });

  function open(task, { onAnswer, fake = false }) {
    current = { task, onAnswer };
    title.textContent = task.label;
    feedback.className = 'hidden';
    body.replaceChildren();

    if (fake) {
      // El hacker solo finge: barra que avanza y no manda nada al servidor
      prompt.textContent = 'Finges que trabajas… nadie más ve esta pantalla.';
      const bar = el('div', { className: 'fake-progress' }, el('div'));
      body.append(bar);
      requestAnimationFrame(() => (bar.firstChild.style.width = '100%'));
      setTimeout(() => current?.task === task && close(), 3200);
    } else if (task.data?.kind === 'firewall') {
      prompt.textContent = task.data.prompt;
      const rows = task.data.rules.map((r) =>
        el('tr', {},
          el('td', { className: 'mono', textContent: r.port }),
          el('td', { textContent: r.service }),
          el('td', { textContent: r.from }),
          el('td', { className: 'mono', textContent: r.action }),
          el('td', {}, button('Bloquear', () => answer(r.id))),
        ),
      );
      body.append(
        el('table', { className: 'fw-table' },
          el('thead', {}, el('tr', {}, ...['Puerto', 'Servicio', 'Origen', 'Acción', ''].map((h) => el('th', { textContent: h })))),
          el('tbody', {}, ...rows),
        ),
      );
    } else if (task.data?.kind === 'choice') {
      prompt.textContent = task.data.prompt;
      if (task.data.terminal) body.append(el('pre', { className: 'term', textContent: task.data.terminal.join('\n') }));
      body.append(
        el('div', { className: 'options' }, ...task.data.options.map((o) => button(task.data.commands ? `$ ${o.text}` : o.text, () => answer(o.id)))),
      );
    } else if (task.data?.kind === 'cables') {
      prompt.textContent = task.data.prompt;
      renderCables(task.data);
    } else if (task.data?.kind === 'order') {
      prompt.textContent = task.data.prompt;
      renderOrder(task.data);
    } else if (task.data?.kind === 'phish') {
      prompt.textContent = task.data.prompt;
      renderPhish(task.data);
    } else if (task.data?.kind === 'terminal') {
      prompt.textContent = 'Escribe comandos de Linux. «help» muestra una pista.';
      renderTerminal(task.data);
    } else {
      prompt.textContent = 'Esta tarea todavía no está disponible en la demo.';
    }

    root.classList.remove('hidden');
  }

  // T_CABLES: elegir cable → elegir puerto. Al conectar los 4 se envía.
  function renderCables(data) {
    const links = {};
    let selected = null;
    const cableBtns = data.cables.map((c) => {
      const b = button(`● Cable ${c.id} · VLAN ${c.vlan} (${c.use})`, () => {
        selected = c.id;
        draw();
      });
      b.style.borderLeft = `8px solid ${c.color}`;
      b.dataset.id = c.id;
      return b;
    });
    const portBtns = data.ports.map((p) => {
      const b = button(`Puerto ${p.id.slice(1)} · VLAN ${p.vlan}`, () => {
        if (!selected) return;
        for (const [k, v] of Object.entries(links)) if (v === p.id) delete links[k];
        links[selected] = p.id;
        selected = null;
        draw();
        if (Object.keys(links).length === data.cables.length) answer(canonical(links));
      });
      b.dataset.id = p.id;
      return b;
    });
    const reset = button('Desconectar todo', () => {
      for (const k of Object.keys(links)) delete links[k];
      selected = null;
      draw();
    });
    function draw() {
      for (const b of cableBtns) {
        b.classList.toggle('selected', b.dataset.id === selected);
        b.classList.toggle('linked', !!links[b.dataset.id]);
      }
      for (const b of portBtns) {
        const cable = Object.keys(links).find((k) => links[k] === b.dataset.id);
        const c = data.cables.find((x) => x.id === cable);
        b.style.borderLeft = c ? `8px solid ${c.color}` : '';
      }
    }
    body.append(
      el('div', { className: 'two-cols' },
        el('div', { className: 'options' }, el('strong', { textContent: 'Cables' }), ...cableBtns),
        el('div', { className: 'options' }, el('strong', { textContent: 'Switch SW-CORE' }), ...portBtns),
      ),
      reset,
    );
  }

  // T_BACKUP: clic en los pasos en orden.
  function renderOrder(data) {
    const chosen = [];
    const list = el('ol', { className: 'order-list' });
    const btns = data.steps.map((s) =>
      button(s.text, (e) => {
        chosen.push(s.id);
        e.currentTarget.disabled = true;
        list.append(el('li', { textContent: s.text }));
        if (chosen.length === data.steps.length) answer(chosen.join('>'));
      }),
    );
    const restart = () => {
      chosen.length = 0;
      list.replaceChildren();
      btns.forEach((b) => (b.disabled = false));
    };
    current.onFail = restart; // si el orden estaba mal, se empieza de nuevo
    body.append(el('div', { className: 'options' }, ...btns), list, button('Empezar de nuevo', restart));
  }

  // T_PHISH_CHECK: marcar cada correo.
  function renderPhish(data) {
    const marks = {};
    const send = button('Enviar revisión', () => answer(canonical(marks)));
    send.disabled = true;
    send.classList.add('primary');
    const cards = data.emails.map((m) => {
      const choice = (value, text) => {
        const b = button(text, () => {
          marks[m.id] = value;
          card.querySelectorAll('.mark').forEach((x) => x.classList.toggle('selected', x === b));
          send.disabled = Object.keys(marks).length < data.emails.length;
        });
        b.classList.add('mark');
        return b;
      };
      const card = el('div', { className: 'mail' },
        el('div', { className: 'mail-from', textContent: `De: ${m.from}` }),
        el('div', { className: 'mail-subject', textContent: m.subject }),
        el('div', { className: 'mail-body', textContent: m.body }),
        el('div', { className: 'mail-actions' }, choice('p', '🎣 Phishing'), choice('l', '✔ Legítimo')),
      );
      return card;
    });
    body.append(...cards, send);
  }

  // Terminal Linux simulada: los comandos de diagnóstico responden aquí; cualquier otro
  // se manda al servidor, que decide si resolvió el problema.
  function renderTerminal(data) {
    const out = el('pre', { className: 'term term-live' });
    const host = `admin@${data.host}:~$`;
    const print = (...lines) => {
      out.textContent += `${lines.join('\n')}\n`;
      out.scrollTop = out.scrollHeight;
    };
    print(...data.intro, '');
    const input = el('input', { className: 'term-input mono', spellcheck: false, autocomplete: 'off', placeholder: 'escribe un comando y Enter' });
    const history = [];
    let hIndex = 0;
    input.addEventListener('keydown', (e) => {
      e.stopPropagation(); // que WASD/E no muevan al robot mientras escribe
      if (e.key === 'ArrowUp' && history.length) {
        hIndex = Math.max(0, hIndex - 1);
        input.value = history[hIndex];
        return;
      }
      if (e.key !== 'Enter') return;
      const raw = input.value.trim();
      input.value = '';
      if (!raw) return;
      history.push(raw);
      hIndex = history.length;
      print(`${host} ${raw}`);
      const cmd = raw.replace(/\s+/g, ' ').toLowerCase();
      if (cmd === 'clear') out.textContent = '';
      else if (cmd === 'help') print(data.hint);
      else if (data.commands[cmd]) print(...data.commands[cmd]);
      else if (/\brm\s+-rf?\s+\/(\s|$)|\bmkfs\b|\bshutdown\b|\breboot\b/.test(cmd)) print('✋ Eso dejaría el servidor fuera de servicio. En producción nunca se hace a ciegas.');
      else answer(raw);
    });
    body.append(out, input);
    setTimeout(() => input.focus(), 50);
  }

  // Sabotajes (PROYECTO.md 2.5): se arreglan en una consola del cuarto afectado.
  function openSabotage(sab, { onFix, consoleId = null }) {
    current = { task: { id: sab.type, label: `⚠ ${sab.label}` }, onAnswer: onFix, consoleId };
    title.textContent = `⚠ ${sab.label}`;
    feedback.className = 'hidden';
    body.replaceChildren();
    if (sab.type === 'S_PORT_OPEN') {
      prompt.textContent = 'Alguien abrió telnet a internet. Bloquea la regla insegura.';
      body.append(
        el('table', { className: 'fw-table' },
          el('thead', {}, el('tr', {}, ...['Puerto', 'Servicio', 'Origen', 'Acción', ''].map((h) => el('th', { textContent: h })))),
          el('tbody', {}, ...sab.data.rules.map((r) =>
            el('tr', {},
              el('td', { className: 'mono', textContent: r.port }),
              el('td', { textContent: r.service }),
              el('td', { textContent: r.from }),
              el('td', { className: 'mono', textContent: r.action }),
              el('td', {}, button('Bloquear', () => answer(r.id))),
            ),
          )),
        ),
      );
    } else if (sab.type === 'S_PHISHING') {
      const m = sab.data.email;
      prompt.textContent = 'Este correo le llegó a toda la empresa. ¿Qué es?';
      body.append(
        el('div', { className: 'mail' },
          el('div', { className: 'mail-from', textContent: `De: ${m.from}` }),
          el('div', { className: 'mail-subject', textContent: m.subject }),
          el('div', { className: 'mail-body', textContent: m.body }),
        ),
        el('div', { className: 'mail-actions' },
          button('🎣 Reportar como phishing', () => answer('phish')),
          button('✔ Es legítimo', () => answer('legit')),
        ),
      );
    } else if (sab.type === 'S_COOLING') {
      prompt.textContent = `${sab.data.unit}: ${sab.data.alarm}. Arriba de 35 °C los servidores se apagan solos para no quemarse. ¿Qué haces?`;
      body.append(el('div', { className: 'options' }, ...sab.data.options.map((o) => button(o.text, () => answer(o.id)))));
    } else if (sab.type === 'S_ROGUE') {
      prompt.textContent = `El switch reporta una MAC desconocida (${sab.data.mac}, fabricante: Raspberry Pi) en el puerto ${sab.data.port}. Revisa este rack: frente, bahías y puertos.`;
      body.append(el('div', { className: 'options' }, button('🔍 Revisar este rack', () => answer(current.consoleId))));
    } else if (sab.type === 'S_BRUTE') {
      prompt.textContent = 'Muchos intentos fallidos de entrar por SSH. Lee /var/log/auth.log y bloquea la IP atacante en el firewall.';
      body.append(
        el('pre', { className: 'term', textContent: sab.data.lines.join('\n') }),
        el('div', { className: 'options' }, ...sab.data.options.map((ip) => button(`$ sudo ufw deny from ${ip}`, () => answer(ip)))),
      );
    } else {
      prompt.textContent = 'Mantén esta consola abierta. Otro robot debe sostener la otra consola de la sala al mismo tiempo.';
      body.append(el('div', { className: 'hold-pulse' }));
    }
    root.classList.remove('hidden');
  }

  function answer(value) {
    if (!current) return;
    setBusy(true);
    current.onAnswer(value);
  }

  function showResult(ok, reason, { hold = false, okText = '✔ ¡Tarea completada!' } = {}) {
    if (!current) return;
    setBusy(false);
    if (!ok && !hold) current.onFail?.();
    feedback.textContent = ok ? okText : hold ? `⏳ ${reason}` : `✖ ${reason ?? 'Incorrecto'}`;
    feedback.className = ok ? 'ok' : hold ? 'wait' : 'bad';
    if (ok) setTimeout(close, 900);
  }

  function setBusy(on) {
    body.querySelectorAll('button').forEach((b) => (b.disabled = on));
  }

  function close() {
    current = null;
    root.classList.add('hidden');
  }

  return {
    open,
    openSabotage,
    close,
    showResult,
    get isOpen() {
      return current !== null;
    },
    get taskId() {
      return current?.task.id ?? null;
    },
  };
}

// Igual que canonical() en server/game/tasks.js
function canonical(pairs) {
  return Object.entries(pairs)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function button(text, onClick) {
  const b = el('button', { type: 'button', textContent: text });
  b.addEventListener('click', onClick);
  return b;
}

export { el };
