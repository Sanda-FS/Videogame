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
    } else if (task.data?.kind === 'vault') {
      prompt.textContent = task.data.prompt;
      if (task.data.mode === 'rotate') renderRotate(task.data);
      else renderGrants(task.data);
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
    body.append(el('div', { className: 'options' }, ...btns), list, restartControl(restart));
  }

  // T_VAULT (rotar): elegir la credencial con alerta y luego los pasos en orden.
  function renderRotate(data) {
    let secret = null;
    const chosen = [];
    const rows = data.secrets.map((s) => {
      const pickBtn = button('Rotar esta', () => {
        secret = s.id;
        draw();
      });
      const tr = el('tr', { className: s.status.startsWith('⚠') ? 'alert' : '' },
        el('td', {}, el('strong', { textContent: s.name }), el('div', { className: 'muted', textContent: s.kind })),
        el('td', { textContent: s.users }),
        el('td', { className: 'mono', textContent: s.age }),
        el('td', { textContent: s.status }),
        el('td', {}, pickBtn),
      );
      tr.dataset.id = s.id;
      return tr;
    });
    const list = el('ol', { className: 'order-list' });
    const stepBtns = data.steps.map((st) => {
      const b = button(st.text, () => {
        if (!secret) return;
        chosen.push(st.id);
        b.disabled = true;
        list.append(el('li', { textContent: st.text }));
        if (chosen.length === data.steps.length) answer(`${secret}|${chosen.join('>')}`);
      });
      return b;
    });
    const stepsBox = el('div', { className: 'vault-steps' },
      el('strong', { textContent: 'Pasos de la rotación (haz clic en orden)' }),
      el('div', { className: 'options' }, ...stepBtns),
      list,
    );
    const restart = () => {
      secret = null;
      chosen.length = 0;
      list.replaceChildren();
      draw();
    };
    function draw() {
      for (const tr of rows) tr.classList.toggle('selected', tr.dataset.id === secret);
      stepsBox.classList.toggle('locked', !secret);
      stepBtns.forEach((b, i) => (b.disabled = !secret || chosen.includes(data.steps[i].id)));
    }
    current.onFail = restart; // si se cayó el servicio, se empieza de nuevo
    body.append(
      el('table', { className: 'fw-table vault-table rotate' },
        el('thead', {}, el('tr', {}, ...['Credencial', 'La usa', 'Edad', 'Estado', ''].map((h) => el('th', { textContent: h })))),
        el('tbody', {}, ...rows),
      ),
      stepsBox,
      restartControl(restart),
    );
    draw();
  }

  // T_VAULT (permisos): revocar el acceso que sobra.
  function renderGrants(data) {
    const revokeButtons = [];
    const rows = data.grants.map((g) => {
      const revoke = button('Revocar', () => answer(g.id));
      revokeButtons.push(revoke);
      return el('tr', {},
        el('td', {}, el('strong', { className: 'mono', textContent: g.who }), el('div', { className: 'muted', textContent: g.type })),
        el('td', { textContent: g.resource }),
        el('td', { textContent: g.perm }),
        el('td', { className: 'muted', textContent: g.note }),
        el('td', {}, revoke),
      );
    });
    const restart = () => revokeButtons.forEach((b) => (b.disabled = false));
    body.append(
      el('table', { className: 'fw-table vault-table' },
        el('thead', {}, el('tr', {}, ...['Cuenta', 'Recurso', 'Permiso', 'Uso', ''].map((h) => el('th', { textContent: h })))),
        el('tbody', {}, ...rows),
      ),
      restartControl(restart),
    );
  }

  // T_PHISH_CHECK: marcar cada correo. Al enviar, el servidor manda la revisión con las pistas
  // (showReview); si fallaste también manda otros correos.
  function renderPhish(data) {
    const marks = {};
    current.marks = marks;
    current.cards = {};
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
      const card = mailCard(m, m.id, el('div', { className: 'mail-actions' }, choice('p', '🎣 Phishing'), choice('l', '✔ Legítimo')));
      return card;
    });
    body.append(...cards, send);
  }

  // Tarjeta de correo; guarda sus partes en current.cards[key] para resaltar las pistas después.
  function mailCard(m, key, ...extra) {
    const parts = {
      from: el('span', { textContent: m.from }),
      subject: el('div', { className: 'mail-subject', textContent: m.subject }),
      body: el('div', { className: 'mail-body', textContent: m.body }),
    };
    const card = el('div', { className: 'mail' }, el('div', { className: 'mail-from' }, 'De: ', parts.from), parts.subject, parts.body, ...extra);
    current.cards[key] = { card, parts };
    return card;
  }

  // Revisión del phishing: cada correo dice si era falso o legítimo, si acertaste, y resalta
  // sus pistas con una explicación. review = { id: { phish, clues } }.
  function showReview(review, { ok, reason = null, next = null }) {
    if (!current?.cards) return;
    setBusy(false);
    current.reviewing = true;
    for (const [id, r] of Object.entries(review)) {
      const c = current.cards[id];
      if (!c) continue;
      const mark = current.marks?.[id];
      const right = mark === (r.phish ? 'p' : 'l');
      c.card.classList.add(right ? 'right' : 'wrong', 'reviewed');
      c.card.querySelector('.mail-actions')?.remove();
      for (const part of Object.values(c.parts)) highlight(part, r.clues);
      c.card.append(
        el('div', { className: 'mail-verdict' },
          el('strong', { textContent: r.phish ? '🎣 Era phishing' : '✔ Era legítimo' }),
          el('span', { textContent: right ? ' · acertaste' : ' · te equivocaste' }),
        ),
        el('ol', { className: 'mail-clues' }, ...r.clues.map((cl) => el('li', {}, el('mark', { textContent: cl.text }), ` ${cl.why}`))),
      );
    }
    body.querySelectorAll(':scope > button').forEach((b) => b.remove());
    const one = Object.keys(review).length === 1;
    const summary = ok ? `✔ ¡Bien! Así se reconoce ${one ? 'este correo' : 'cada correo'}:` : `✖ ${reason ?? 'Te equivocaste'}`;
    body.prepend(el('div', { className: `review-summary ${ok ? 'ok' : 'bad'}`, textContent: summary }));
    feedback.className = 'hidden';
    const done = button(ok ? 'Listo' : 'Revisar otros correos', () => {
      if (!next) return close();
      current.task = next;
      current.reviewing = false;
      body.replaceChildren();
      feedback.className = 'hidden';
      prompt.textContent = next.data.prompt;
      renderPhish(next.data);
    });
    done.classList.add('primary');
    body.append(done);
    root.querySelector('.task-card')?.scrollTo({ top: 0 });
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
    // Al lado, los comandos posibles: un clic lo escribe y Enter lo ejecuta
    const suggest = data.suggest?.length
      ? el('aside', { className: 'term-suggest' },
          el('strong', { textContent: 'Comandos posibles' }),
          ...data.suggest.map((cmd) => {
            const b = button(`$ ${cmd}`, () => {
              input.value = cmd;
              input.focus();
            });
            b.title = 'Escribirlo en la terminal';
            return b;
          }),
          el('small', { textContent: 'Elige uno y presiona Enter. Uno resuelve la falla.' }),
        )
      : null;
    body.append(el('div', { className: suggest ? 'term-row' : '' }, el('div', { className: 'term-main' }, out, input), ...(suggest ? [suggest] : [])));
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
      current.cards = {};
      current.marks = {};
      const pickAnswer = (value) => {
        current.marks.email = value === 'phish' ? 'p' : 'l';
        answer(value);
      };
      body.append(
        mailCard(m, 'email',
          el('div', { className: 'mail-actions' },
            button('🎣 Reportar como phishing', () => pickAnswer('phish')),
            button('✔ Es legítimo', () => pickAnswer('legit')),
          ),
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

  function restartControl(restart) {
    return button('Empezar de nuevo', () => {
      setBusy(false);
      restart();
      feedback.textContent = '';
      feedback.className = 'hidden';
    });
  }

  function showResult(ok, reason, { hold = false, okText = '✔ ¡Tarea completada!' } = {}) {
    if (!current || current.reviewing) return; // la revisión del phishing se cierra con su botón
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
    showReview,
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

// Envuelve en <mark> cada pista que aparezca en el texto del nodo (la primera vez que aparece).
function highlight(node, clues) {
  const text = node.textContent;
  const ranges = [];
  clues.forEach((c, i) => {
    const at = text.indexOf(c.text);
    if (at >= 0 && !ranges.some((r) => at < r.end && at + c.text.length > r.start)) ranges.push({ start: at, end: at + c.text.length, n: i + 1 });
  });
  if (!ranges.length) return;
  ranges.sort((a, b) => a.start - b.start);
  const out = [];
  let pos = 0;
  for (const r of ranges) {
    out.push(text.slice(pos, r.start), el('mark', { textContent: text.slice(r.start, r.end) }, el('sup', { textContent: r.n })));
    pos = r.end;
  }
  out.push(text.slice(pos));
  node.replaceChildren(...out);
}

function button(text, onClick) {
  const b = el('button', { type: 'button', textContent: text });
  b.addEventListener('click', onClick);
  return b;
}

export { el };
