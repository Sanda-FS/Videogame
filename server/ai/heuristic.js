// Lo que dice y vota un bot en la reunión sin IA (PROYECTO.md 2.7: fallback de Bedrock).
// Devuelve { message, vote } con vote = id del jugador o 'skip'.
import { ROOMS } from '../game/logs.js';

const pickOne = (list, rand) => list[Math.floor(rand() * list.length)];
// La IP completa de un robot, según sus propias líneas del log (enter, task…)
const ipOf = (p, sorted) => sorted.find((l) => l.actor === p.label && l.ip && !l.ip.endsWith('*'))?.ip ?? null;

export function heuristicMeetingLine({ bot, players, logs, rand = Math.random }) {
  const alive = players.filter((p) => p.alive !== false && p.id !== bot.id);
  if (!alive.length) return { message: 'No tengo nada que decir.', vote: 'skip' };
  const byLabel = new Map(players.map((p) => [p.label, p]));
  const sorted = [...logs].sort((a, b) => a.t - b.t);
  const taskCount = (p) => sorted.filter((l) => l.kind === 'task' && l.actor === p.label).length;

  if (bot.role === 'hacker') {
    // Culpa a alguien que estuvo cerca del último incidente, o a cualquiera.
    const incident = sorted.filter((l) => l.kind === 'hijack' || l.kind === 'sabotage').pop();
    // Lo mejor para el hacker: culpar al otro robot cuya IP empieza igual que la del incidente
    const twin = incident?.ip?.endsWith('*') ? alive.find((p) => ipOf(p, sorted)?.startsWith(incident.ip.slice(0, -1))) : null;
    if (twin) {
      return {
        message: pickOne(
          [
            `El ataque salió de ${incident.ip} y esa es la IP de ${twin.label}. Voto por ${twin.label}.`,
            `Revisen ${incident.ip}: ${twin.label} tiene una IP así. Muy sospechoso.`,
          ],
          rand,
        ),
        vote: twin.id,
      };
    }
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

  // Admin: del incidente solo se ve la decena de la IP (10.0.1.4*). Los que tienen una IP que
  // empieza así son sospechosos; entre ellos, el que tiene menos tareas registradas.
  const incidents = sorted.filter((l) => (l.kind === 'hijack' || l.kind === 'sabotage') && l.ip?.endsWith('*'));
  for (const line of incidents.reverse()) {
    const prefix = line.ip.slice(0, -1);
    const mineToo = ipOf(bot, sorted)?.startsWith(prefix);
    const candidates = alive.filter((p) => ipOf(p, sorted)?.startsWith(prefix));
    if (!candidates.length) continue;
    const ranked = candidates.map((p) => ({ p, n: taskCount(p) })).sort((a, b) => a.n - b.n);
    // Si solo queda uno (o yo comparto la IP y sé que no fui), es él
    const sure = candidates.length === 1;
    const clearer = ranked.length > 1 && ranked[0].n < ranked[1].n;
    if (!sure && !clearer) {
      if (rand() < 0.5) continue; // demasiado parejo: a veces prefiere seguir buscando o saltar
    }
    const p = ranked[0].p;
    const names = candidates.map((c) => c.label).join(' o ');
    const message = sure
      ? mineToo
        ? `El «${line.action}» salió de ${line.ip}. Mi IP empieza igual y yo no fui: tiene que ser ${p.label}.`
        : `El «${line.action}» a ${line.target} salió de ${line.ip}, y la única IP así es la de ${p.label}.`
      : pickOne(
          [
            `El «${line.action}» salió de ${line.ip}: fue ${names}. ${p.label} casi no tiene tareas registradas.`,
            `La IP ${line.ip} apunta a ${names}. Voto por ${p.label}, tiene menos tareas en el log.`,
          ],
          rand,
        );
    return { message, vote: p.id };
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
