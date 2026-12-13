// T_VAULT (Bóveda de credenciales): dos variantes al azar.
//  - rotate: una credencial se filtró o venció. Hay que elegirla y rotarla en el orden que no
//    tira el servicio: generar la nueva → actualizar los servicios → probar → revocar la vieja.
//  - perms: una lista de accesos privilegiados donde uno sobra (mínimo privilegio). Hay que
//    revocar ese, sin quitar uno que el servicio sí necesita.
// Si te equivocas, `explain` dice qué hubiera pasado (sin revelar la respuesta).

const pick = (rand, list) => list[Math.floor(rand() * list.length)];
const shuffle = (list, rand) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ---------- Rotar una credencial ----------

const SECRETS = [
  { name: 'db-web (contraseña de la base de datos)', kind: 'Contraseña', users: ['SRV-WEB'] },
  { name: 'api-pagos (token de la pasarela de pago)', kind: 'Token API', users: ['SRV-WEB'] },
  { name: 'smtp-relay (cuenta de envío de correo)', kind: 'Contraseña', users: ['SRV-MAIL'] },
  { name: 'backup-s3 (llave de acceso al almacenamiento)', kind: 'Llave de acceso', users: ['SRV-BACKUP'] },
  { name: 'ssh-deploy (llave SSH de despliegue)', kind: 'Llave SSH', users: ['SRV-WEB', 'SRV-BACKUP'] },
  { name: 'vpn-sitio (secreto compartido de la VPN)', kind: 'Secreto', users: ['FW-01'] },
];

// Por qué hay que rotarla (la alerta que se ve en la tabla)
const PROBLEMS = [
  { status: '⚠ Apareció en un repositorio público de GitHub', why: 'Un secreto publicado se considera robado: hay que rotarlo ya, aunque «nadie lo haya usado».' },
  { status: '⚠ Venció hace 3 días (política: 90 días)', why: 'Las credenciales vencidas dejan de funcionar o violan la política: se rotan antes de que expiren.' },
  { status: '⚠ La usó una IP desconocida a las 03:12', why: 'Un uso desde una IP que no es nuestra indica que alguien más la tiene.' },
  { status: '⚠ La tenía un empleado que ya se fue', why: 'Si alguien que ya no trabaja aquí conoce el secreto, hay que cambiarlo.' },
];

const STEPS = [
  { id: 'g', text: 'Generar la credencial nueva en la bóveda' },
  { id: 'u', text: 'Actualizar los servicios que la usan con la nueva' },
  { id: 'v', text: 'Probar que los servicios funcionan con la nueva' },
  { id: 'r', text: 'Revocar la credencial vieja' },
];
export const ROTATE_ORDER = 'g>u>v>r';

function makeRotate(rand) {
  const chosen = shuffle(SECRETS, rand).slice(0, 4);
  const badIndex = Math.floor(rand() * chosen.length);
  const problem = pick(rand, PROBLEMS);
  const secrets = chosen.map((s, i) => ({
    id: `k${i + 1}`,
    name: s.name,
    kind: s.kind,
    users: s.users.join(', '),
    age: i === badIndex ? null : `${10 + Math.floor(rand() * 70)} días`,
    status: i === badIndex ? problem.status : '✔ Sin alertas',
  }));
  const bad = secrets[badIndex];
  bad.age = problem.status.includes('Venció') ? '93 días' : `${20 + Math.floor(rand() * 50)} días`;
  return {
    data: {
      kind: 'vault',
      mode: 'rotate',
      prompt: 'Elige la credencial que hay que rotar y luego haz clic en los pasos en el orden que NO tira el servicio.',
      secrets,
      steps: shuffle(STEPS, rand),
    },
    answer: `${bad.id}|${ROTATE_ORDER}`,
    why: { users: bad.users, problem: problem.why },
  };
}

function explainRotate(task, answer) {
  const [secret, order = ''] = String(answer).split('|');
  const right = task.answer.split('|')[0];
  if (secret !== right) return 'Esa credencial no tiene alertas: busca la que se filtró, venció o usó alguien más.';
  const s = order.split('>');
  const users = task.why?.users ?? 'el servicio';
  if (s.indexOf('r') < s.indexOf('u')) return `¡Revocaste la credencial vieja antes de actualizar ${users}: el servicio se cayó! La vieja se revoca hasta el final.`;
  if (s.indexOf('u') < s.indexOf('g')) return 'No puedes poner en los servicios una credencial que todavía no existe: primero se genera.';
  if (s.indexOf('r') < s.indexOf('v')) return `Revocaste la vieja sin probar la nueva: si ${users} no la aceptaba, ya no hay vuelta atrás. Primero se prueba.`;
  if (s.indexOf('v') < s.indexOf('u')) return 'Probaste antes de actualizar los servicios: la prueba no dice nada todavía.';
  return 'El orden no es el correcto: genera, actualiza, prueba y al final revoca.';
}

// ---------- Permiso fuera de lugar ----------

// Accesos que sí se necesitan: `broke` dice qué se rompe si los quitas.
const LEGIT = [
  { who: 'svc-backup', type: 'Servicio', resource: 'Base de datos', perm: 'Lectura', note: 'Respaldo diario 02:00 · último uso: hoy', broke: 'svc-backup lee la base de datos para el respaldo de las 02:00: sin ese permiso el respaldo de hoy falló.' },
  { who: 'svc-web', type: 'Servicio', resource: 'Bóveda: secreto db-web', perm: 'Leer', note: 'La web se conecta a la base de datos · último uso: hace 1 min', broke: 'La web necesita leer su contraseña de la base de datos: la tienda dejó de cargar.' },
  { who: 'ana.soc', type: 'Persona (analista SOC)', resource: 'SIEM / logs', perm: 'Lectura', note: 'Revisa alertas cada turno · último uso: hoy', broke: 'Ana es analista del SOC: sin leer los logs nadie vio las alertas de la noche.' },
  { who: 'carlos.redes', type: 'Persona (admin de redes)', resource: 'Firewall FW-01', perm: 'Administrador', note: 'Administra las reglas · último uso: ayer', broke: 'Carlos administra el firewall: hoy no pudo cerrar un puerto abierto.' },
  { who: 'svc-mail', type: 'Servicio', resource: 'Relevo SMTP', perm: 'Enviar', note: 'Envía las notificaciones · último uso: hace 5 min', broke: 'svc-mail envía los correos de la empresa: las notificaciones dejaron de salir.' },
  { who: 'bot-monitoreo', type: 'Servicio', resource: 'Servidores', perm: 'Lectura de métricas', note: 'Alimenta la pantalla del NOC · último uso: hace 10 s', broke: 'El bot de monitoreo alimenta el NOC: la pantalla se quedó sin datos.' },
];

// El acceso que sobra (uno por tarea)
const EXTRA = [
  { who: 'practicante.luis', type: 'Persona (practicante)', resource: 'Bóveda de credenciales', perm: 'Administrador', note: 'Entró hace 2 semanas · último uso: nunca' },
  { who: 'marta.ventas', type: 'Persona (ya no trabaja aquí)', resource: 'VPN', perm: 'Acceso remoto', note: 'Se fue hace 3 meses · último uso: ayer 23:40' },
  { who: 'svc-web', type: 'Servicio', resource: 'Respaldos', perm: 'Borrar', note: 'La web no administra respaldos · último uso: nunca' },
  { who: 'svc-impresora', type: 'Servicio', resource: 'Dominio (Active Directory)', perm: 'Domain Admin', note: 'Solo imprime · último uso: nunca' },
  { who: 'proveedor-temporal', type: 'Externo', resource: 'Firewall FW-01', perm: 'Administrador (vence: nunca)', note: 'El proyecto terminó en enero · último uso: hace 4 meses' },
];

function makePerms(rand) {
  const extra = pick(rand, EXTRA);
  // Que no se repita la misma cuenta y recurso (p. ej. dos filas de svc-web iguales)
  const legit = shuffle(LEGIT.filter((l) => !(l.who === extra.who && l.resource === extra.resource)), rand).slice(0, 4);
  const rows = shuffle([...legit, { ...extra, extra: true }], rand).map((r, i) => ({ id: `a${i + 1}`, ...r }));
  const why = {};
  for (const r of rows) if (!r.extra) why[r.id] = r.broke;
  return {
    data: {
      kind: 'vault',
      mode: 'perms',
      prompt: 'Mínimo privilegio: revoca el acceso que está fuera de lugar, sin quitar uno que un servicio o una persona sí necesita.',
      grants: rows.map(({ id, who, type, resource, perm, note }) => ({ id, who, type, resource, perm, note })),
    },
    answer: rows.find((r) => r.extra).id,
    why,
  };
}

// ---------- Tarea ----------

export const VAULT_TASK = {
  room: 'boveda',
  target: 'VAULT-HSM',
  label: 'Bóveda de credenciales',
  make(rand) {
    return rand() < 0.5 ? makeRotate(rand) : makePerms(rand);
  },
  // Explicación de un error (qué se hubiera roto), sin decir cuál era la respuesta
  explain(task, answer) {
    if (task.data?.mode === 'rotate') return explainRotate(task, answer);
    return task.why?.[answer] ? `Rompiste algo: ${task.why[answer]}` : 'Ese acceso no está en la lista.';
  },
};
