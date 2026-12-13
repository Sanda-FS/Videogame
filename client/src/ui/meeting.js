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
  const chatLog = $('chat-log');
  const chatForm = $('chat-form');
  const chatInput = $('chat-input');

  let m = null; // { meeting, players, youId, myVote, voted:Set, alive, revealedCounts }
  let timeoutSentAt = 0;

  skip.addEventListener('click', () => vote('skip'));
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text || !m?.alive) return;
    onChat(text);
    chatInput.value = '';
  });

  function vote(targetId) {
    if (!m || m.myVote || !m.alive || !m.votingOpen) return;
    m.myVote = targetId;
    onVote(targetId);
    renderVotes();
  }

  function open(meeting, players, youId) {
    const me = players.get(youId);
    m = { meeting, players, youId, myVote: null, voted: new Set(), alive: me?.alive !== false, votingOpen: false, revealedCounts: null };
    timeoutSentAt = 0;
    const caller = players.get(meeting.calledBy);
    const reported = meeting.reportedId ? players.get(meeting.reportedId) : null;
    sub.textContent =
      meeting.reason === 'report'
        ? `${caller?.label ?? 'Alguien'} reportó a ${reported?.label ?? 'un robot'} congelado · Servidores comprometidos: ${meeting.compromised}/3`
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
    chatInput.disabled = !m.alive;
    chatInput.placeholder = m.alive ? 'Escribe tu sospecha… (Enter)' : 'Los expulsados no pueden escribir';
    renderVotes();
    root.classList.remove('hidden');
    if (m.alive) chatInput.focus();
  }

  function renderVotes() {
    if (!m) return;
    const canVote = m.alive && m.votingOpen && !m.myVote && m.revealedCounts === null;
    voteList.replaceChildren(
      ...[...m.players.entries()].map(([id, p]) => {
        const b = el('button', { type: 'button', className: 'vote-btn' },
          robotIcon(p.color),
          el('span', { textContent: `${p.label}${id === m.youId ? ' (tú)' : ''}` }),
        );
        if (m.voted.has(id)) b.append(el('span', { className: 'voted', textContent: '✓', title: 'Ya votó', 'aria-label': 'Ya votó' }));
        const received = m.revealedCounts?.[id] ?? 0;
        if (received > 0) b.append(el('span', { className: 'vote-tally', textContent: '× '.repeat(received).trim(), title: `${received} ${received === 1 ? 'voto recibido' : 'votos recibidos'}`, 'aria-label': `${received} votos recibidos` }));
        if (p.alive === false) b.classList.add('dead');
        if (m.myVote === id) b.classList.add('mine');
        b.title = p.nickname;
        b.disabled = !canVote || p.alive === false;
        b.addEventListener('click', () => vote(id));
        return b;
      }),
    );
    skip.disabled = !canVote;
    skip.textContent = m.myVote === 'skip' ? 'Saltaste el voto ✓' : 'Saltar voto';
    const skipped = m.revealedCounts?.skip ?? 0;
    if (skipped > 0) skip.textContent += ` · ${'× '.repeat(skipped).trim()}`;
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
    chat(from, text) {
      if (!m) return;
      const p = m.players.get(from);
      const line = el('div', {},
        el('span', { className: 'who', style: `color:${p?.color ?? '#333'}`, textContent: `${p?.label ?? '???'}: ` }),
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
