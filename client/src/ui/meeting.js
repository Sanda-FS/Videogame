// Reunión: log de red, chat y votación (PROYECTO.md 2.1 pasos 5 y 6).
import { el } from './taskModal.js';

const $ = (id) => document.getElementById(id);

const ROW_CLASS = { hijack: 'hijack', sabotage: 'hijack', purge: 'purge', system: 'system', task: 'task', fix: 'task' };

const fmtTime = (t) => new Date(t).toLocaleTimeString('es-MX', { hour12: false });

export function createMeeting({ onVote, onChat, onTimeout }) {
  const root = $('meeting');
  const sub = $('meeting-sub');
  const phase = $('meeting-phase');
  const clock = $('meeting-clock');
  const logBody = $('log-table').querySelector('tbody');
  const voteList = $('vote-list');
  const skip = $('vote-skip');
  const note = $('vote-note');
  const summary = $('vote-summary');
  const chatLog = $('chat-log');
  const chatForm = $('chat-form');
  const chatInput = $('chat-input');

  // { meeting, players, youId, myVote, voted:Set, alive, muted:Set, silenced, revealedCounts }
  let m = null;
  let timeoutSentAt = 0;

  skip.addEventListener('click', () => vote('skip'));
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    // Los eliminados escriben en su propio canal (solo los leen otros eliminados)
    if (!text || !m || (m.alive && m.silenced)) return;
    onChat(text);
    chatInput.value = '';
  });

  function vote(targetId) {
    if (!m || m.myVote || !m.alive || m.silenced || !m.votingOpen) return;
    m.myVote = targetId;
    onVote(targetId);
    renderVotes();
  }

  function open(meeting, players, youId) {
    const me = players.get(youId);
    // Robots con la sesión secuestrada al empezar la reunión: no votan ni escriben (lo decide el servidor)
    const muted = new Set(meeting.mutedIds ?? []);
    m = { meeting, players, youId, myVote: null, voted: new Set(), alive: me?.alive !== false, muted, silenced: muted.has(youId), votingOpen: false, revealedCounts: null };
    timeoutSentAt = 0;
    const caller = players.get(meeting.calledBy);
    const reported = meeting.reportedId ? players.get(meeting.reportedId) : null;
    sub.textContent =
      meeting.reason === 'report'
        ? `${caller?.label ?? 'Alguien'} encontró a ${reported?.label ?? 'un robot'} desconectado en el piso · Servidores comprometidos: ${meeting.compromised}/3`
        : `${caller?.label ?? 'Alguien'} presionó el botón de emergencia · Servidores comprometidos: ${meeting.compromised}/3`;

    logBody.replaceChildren(
      ...(meeting.logs.length
        ? meeting.logs.map((l) =>
            el('tr', { className: ROW_CLASS[l.kind] ?? '' },
              el('td', { textContent: fmtTime(l.t) }),
              el('td', { textContent: l.actor }),
              el('td', { textContent: l.ip }),
              el('td', { textContent: l.target ? `→ ${l.target}` : '' }),
              el('td', { textContent: l.action }),
            ),
          )
        : [el('tr', {}, el('td', { textContent: 'Sin actividad registrada.' }))]),
    );
    const scroll = logBody.closest('.log-scroll');
    requestAnimationFrame(() => (scroll.scrollTop = scroll.scrollHeight));

    chatLog.replaceChildren();
    chatInput.disabled = m.alive && m.silenced;
    chatInput.placeholder = !m.alive
      ? 'Chat de eliminados: solo te leen otros eliminados'
      : m.silenced ? 'Tu sesión fue secuestrada: no puedes escribir' : 'Escribe tu sospecha… (Enter)';
    const others = [...muted].filter((id) => id !== youId).map((id) => players.get(id)?.label ?? 'Un robot');
    const lines = [];
    if (m.silenced) lines.push('🔌 Tu sesión fue secuestrada: no puedes votar en esta reunión (ni escribir en el chat).');
    if (others.length) lines.push(`🔌 ${others.join(', ')} ${others.length === 1 ? 'tenía' : 'tenían'} la sesión secuestrada: no ${others.length === 1 ? 'vota' : 'votan'} en esta reunión.`);
    note.textContent = lines.join(' ');
    note.classList.toggle('hidden', !lines.length);
    summary.classList.add('hidden');
    renderVotes();
    root.classList.remove('hidden');
    if (!m.silenced || !m.alive) chatInput.focus();
    tieEl?.remove();
    tieEl = null;
  }

  // Animación del empate: una balanza que no se decide, con los robots empatados a cada lado
  let tieEl = null;
  function showTie(counts) {
    if (!m) return;
    const max = Math.max(0, ...Object.values(counts ?? {}));
    const tied = Object.entries(counts ?? {}).filter(([, n]) => n === max && max > 0).map(([id]) => id);
    const chip = (id) =>
      id === 'skip'
        ? el('span', { className: 'tie-chip skip', textContent: 'Saltar' })
        : el('span', { className: 'tie-chip', style: `--robot-color:${m.players.get(id)?.color ?? '#8a97a6'}` }, robotIcon(m.players.get(id)?.color ?? '#8a97a6'), m.players.get(id)?.label ?? 'Robot');
    const left = tied.filter((_, i) => i % 2 === 0);
    const right = tied.filter((_, i) => i % 2 === 1);
    tieEl = el('div', { className: 'tie-overlay', role: 'status', 'aria-live': 'assertive' },
      el('div', { className: 'tie-card' },
        el('div', { className: 'tie-title', textContent: '¡Empate!' }),
        el('div', { className: 'tie-scale' },
          el('div', { className: 'tie-beam' },
            el('div', { className: 'tie-pan left' }, ...left.map(chip)),
            el('div', { className: 'tie-pan right' }, ...right.map(chip)),
          ),
          el('div', { className: 'tie-post' }),
        ),
        el('div', { className: 'tie-sub', textContent: `${max} ${max === 1 ? 'voto' : 'votos'} cada uno: nadie es despedido` }),
      ),
    );
    root.querySelector('.meeting-card').append(tieEl);
  }

  function renderVotes() {
    if (!m) return;
    const canVote = m.alive && !m.silenced && m.votingOpen && !m.myVote && m.revealedCounts === null;
    const revealed = m.revealedCounts !== null;
    voteList.replaceChildren(
      ...[...m.players.entries()].map(([id, p]) => {
        const b = el('button', { type: 'button', className: 'vote-btn' },
          robotIcon(p.color),
          el('span', { textContent: `${p.label}${id === m.youId ? ' (tú)' : ''}` }),
        );
        if (m.muted.has(id) && p.alive !== false) b.append(el('span', { className: 'muted-tag', textContent: '🔌 sin voto', title: 'Le secuestraron la sesión: no vota en esta reunión' }));
        if (m.voted.has(id)) b.append(el('span', { className: 'voted', textContent: '✓', title: 'Ya votó', 'aria-label': 'Ya votó' }));
        const received = m.revealedCounts?.[id] ?? 0;
        if (received > 0) b.append(el('span', { className: 'vote-tally', textContent: '× '.repeat(received).trim(), title: `${received} ${received === 1 ? 'voto recibido' : 'votos recibidos'}`, 'aria-label': `${received} votos recibidos` }));
        // Conteo con número: al revelar, cada robot activo muestra cuántos votos recibió (también 0)
        if (revealed && p.alive !== false) b.append(el('span', { className: 'vote-count', textContent: String(received), 'aria-label': `${received} votos` }));
        if (p.alive === false) b.classList.add('dead');
        if (m.myVote === id) b.classList.add('mine');
        b.title = p.nickname;
        // No se puede votar por uno mismo (saltar sí)
        b.disabled = !canVote || p.alive === false || id === m.youId;
        if (id === m.youId) b.title = 'No puedes votar por ti mismo';
        b.addEventListener('click', () => vote(id));
        return b;
      }),
    );
    skip.disabled = !canVote;
    // Con los votos revelados, la lista se ve con color normal (no deslavada como botón apagado)
    voteList.classList.toggle('revealed', revealed);
    skip.classList.toggle('revealed', revealed);
    skip.textContent = m.myVote === 'skip' ? 'Saltaste el voto ✓' : 'Saltar voto';
    const skipped = m.revealedCounts?.skip ?? 0;
    if (skipped > 0) skip.textContent += ` · ${'× '.repeat(skipped).trim()}`;
    if (revealed) skip.textContent += ` · ${skipped} ${skipped === 1 ? 'voto' : 'votos'}`;
    renderSummary();
  }

  // Conteo final, claro y en números: votos por robot, por «saltar» y quién no votó.
  function renderSummary() {
    if (!m || m.revealedCounts === null) return summary.classList.add('hidden');
    const counts = m.revealedCounts;
    const parts = [];
    for (const [id, p] of m.players) {
      if (p.alive === false) continue;
      const n = counts[id] ?? 0;
      parts.push([p.label, n]);
    }
    parts.sort((a, b) => b[1] - a[1]);
    const skipped = counts.skip ?? 0;
    const cast = Object.values(counts).reduce((a, n) => a + n, 0);
    const voters = [...m.players].filter(([id, p]) => p.alive !== false && !m.muted.has(id)).length;
    const missing = Math.max(0, voters - cast);
    const item = (name, n) => el('span', {}, `${name}: `, el('strong', { textContent: String(n) }));
    summary.replaceChildren(
      el('span', { textContent: 'Conteo final →' }),
      ...parts.map(([name, n]) => item(name, n)),
      item('Saltar', skipped),
      ...(missing ? [item('No votaron', missing)] : []),
    );
    summary.classList.remove('hidden');
  }

  return {
    open,
    get isOpen() {
      return m !== null;
    },
    close() {
      m = null;
      root.classList.add('hidden');
    },
    // Lista nueva de jugadores (llega con cada roomState): quien se desconectó ya no sale
    updatePlayers(players) {
      if (!m) return;
      m.players = players;
      renderVotes();
    },
    voteCast(voterId) {
      if (!m) return;
      m.voted.add(voterId);
      renderVotes();
    },
    revealVotes(counts) {
      if (!m) return;
      m.revealedCounts = counts ?? {};
      phase.textContent = 'Resultado';
      clock.textContent = 'Votos revelados';
      renderVotes();
    },
    showTie,
    chat(from, text, ghost = false) {
      if (!m) return;
      const p = m.players.get(from);
      const line = el('div', { className: ghost ? 'ghost' : '', title: ghost ? 'Chat de eliminados' : '' },
        el('span', { className: 'who', style: `color:${p?.color ?? '#333'}`, textContent: `${ghost ? '👻 ' : ''}${p?.label ?? '???'}: ` }),
        document.createTextNode(text),
      );
      chatLog.append(line);
      chatLog.scrollTop = chatLog.scrollHeight;
    },
    // Llamar cada cuadro con la hora del servidor
    tick(serverNow) {
      if (!m) return;
      const { discussionEndsAt, votingEndsAt } = m.meeting;
      const voting = serverNow >= discussionEndsAt;
      if (voting !== m.votingOpen) {
        m.votingOpen = voting;
        renderVotes();
      }
      const left = Math.max(0, Math.ceil(((voting ? votingEndsAt : discussionEndsAt) - serverNow) / 1000));
      phase.textContent = voting ? 'Votación' : 'Discusión';
      clock.textContent = `${left} s`;
      // Lambda no tiene temporizador: avisamos al servidor cuando se acaba el tiempo
      if (serverNow >= votingEndsAt && Date.now() - timeoutSentAt > 2000) {
        timeoutSentAt = Date.now();
        onTimeout();
      }
    },
  };
}

function robotIcon(color) {
  const wrap = el('span', { className: 'vote-robot', style: `--robot-color:${color}` });
  wrap.innerHTML = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="6" width="16" height="12" rx="3"/><path d="M12 2v4M9 11h.01M15 11h.01M9 15h6"/></svg>';
  return wrap;
}
