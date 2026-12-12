// Lo que dice y vota un bot en la reunión sin IA (PROYECTO.md 2.7: fallback de Bedrock).
// Devuelve { message, vote } con vote = id del jugador o 'skip'.
import { ROOMS } from '../game/logs.js';

const pickOne = (list, rand) => list[Math.floor(rand() * list.length)];

export function heuristicMeetingLine({ bot, players, logs, rand = Math.random }) {
  const alive = players.filter((p) => p.alive !== false && p.id !== bot.id);
  if (!alive.length) return { message: 'No tengo nada que decir.', vote: 'skip' };
  const byLabel = new Map(players.map((p) => [p.label, p]));
  const sorted = [...logs].sort((a, b) => a.t - b.t);
  const taskCount = (p) => sorted.filter((l) => l.kind === 'task' && l.actor === p.label).length;

  if (bot.role === 'hacker') {
    // Culpa a alguien que estuvo cerca del último incidente, o a cualquiera.
    const incident = sorted.filter((l) => l.kind === 'hijack' || l.kind === 'sabotage').pop();
    const near = incident
      ? sorted.filter((l) => l.kind === 'enter' && l.room === incident.room && l.t <= incident.t && l.actor !== bot.label)
      : [];
    const suspect = byLabel.get(near.pop()?.actor) ?? alive[Math.floor(rand() * alive.length)];
    if (!suspect || suspect.alive === false) return { message: 'Yo estaba haciendo mis tareas.', vote: 'skip' };
    const room = incident ? ROOMS[incident.room]?.name ?? incident.room : null;
    return {
      message: room
        ? pickOne(
            [
              `${suspect.label} entró a ${room} justo antes del incidente. Muy sospechoso.`,
              `Yo vi a ${suspect.label} en ${room} cuando pasó todo.`,
              `¿Nadie más notó que ${suspect.label} estaba en ${room}?`,
            ],
            rand,
          )
        : `${suspect.label} casi no tiene tareas registradas.`,
      vote: suspect.id,
    };
  }

  // Admin: la IP del secuestro o del sabotaje es la mejor pista.
  const incidents = sorted.filter((l) => (l.kind === 'hijack' || l.kind === 'sabotage') && l.ip);
  for (const line of incidents.reverse()) {
    const owner = sorted.find((l) => l.ip === line.ip && l.actor !== 'BOT-???' && byLabel.has(l.actor));
    const p = owner && byLabel.get(owner.actor);
    if (p && p.id !== bot.id && p.alive !== false) {
      const message = pickOne(
        [
          `El «${line.action}» a ${line.target} salió de ${line.ip}, la misma IP de ${p.label}.`,
          `Revisen la IP ${line.ip}: es la de ${p.label} y es la del «${line.action}».`,
          `${p.label} usa ${line.ip}, y de ahí salió el ataque a ${line.target}. Voto por ${p.label}.`,
          `Coincido: la IP ${line.ip} delata a ${p.label}.`,
        ],
        rand,
      );
      return { message, vote: p.id };
    }
  }

  // Sin IP clara: el que tiene menos tareas registradas (si hay diferencia).
  const ranked = alive.map((p) => ({ p, n: taskCount(p) })).sort((a, b) => a.n - b.n);
  const purged = sorted.some((l) => l.kind === 'purge');
  if (ranked.length > 1 && ranked[0].n < ranked[1].n) {
    return {
      message: `${purged ? 'Alguien borró logs. ' : ''}${ranked[0].p.label} no tiene tareas registradas.`,
      vote: ranked[0].p.id,
    };
  }
  return {
    message: purged
      ? 'Hay un [LOG PURGED], pero no sé de quién. Prefiero saltar.'
      : pickOne(['No veo nada claro en los logs. Salto.', 'Sin pruebas no voto a nadie.', 'Hice mis tareas y no vi nada raro.'], rand),
    vote: 'skip',
  };
}
