// Correos para la tarea «Revisar correo» y el sabotaje de phishing. Se arman con plantillas
// (tipo de engaño, dominio, remitente, asunto y cuerpo) para que casi nunca salgan dos iguales.
// Cada correo trae sus pistas: { text, why }. text es un pedazo exacto del remitente, el asunto
// o el cuerpo (el cliente lo resalta) y why explica por qué delata (o no) el engaño. Las pistas
// se quedan en el servidor y solo se mandan después de responder.
// En AWS, Bedrock pre-genera más plantillas y se guardan en DynamoDB (PROYECTO.md 2.7).

export const COMPANY_DOMAIN = 'intruso.local';

const pick = (rand, list) => list[Math.floor(rand() * list.length)];
const hhmm = (rand) => `${String(8 + Math.floor(rand() * 11)).padStart(2, '0')}:${pick(rand, ['05', '17', '32', '48'])}`;

const COLLEAGUES = ['Laura Méndez', 'Diego Ruiz', 'Sofía Hernández', 'Carlos Ortega', 'Ana Torres', 'Javier Luna', 'Marta Salas'];
const PROJECTS = ['la migración del correo', 'la auditoría del SOC', 'el cambio de VPN', 'la renovación de laptops'];

// Dominios que imitan al de la empresa (typosquatting y trucos parecidos), cada uno con su explicación.
const LOOKALIKES = [
  { domain: 'intrus0-it.com', why: 'Typosquatting: cambiaron la «o» por un cero (intrus0) y no termina en intruso.local.' },
  { domain: 'lntruso.com', why: 'Typosquatting: empieza con «l» minúscula en vez de «i». A simple vista se ve igual.' },
  { domain: 'intruso-soporte.net', why: 'Le agregaron «-soporte» y lo pusieron en .net: cualquiera puede registrar un dominio así.' },
  { domain: 'intruso.local.cuenta-segura.co', why: 'Truco de subdominio: el dominio real es cuenta-segura.co; «intruso.local» solo es el principio.' },
  { domain: 'intrusso.com', why: 'Typosquatting: tiene una «s» de más (intrusso). Los atacantes compran dominios con errores de dedo.' },
];
const FAKE_SECURITY = [
  { domain: 'alertas-intruso.com', why: 'Las alertas reales llegan de @intruso.local; «alertas-intruso.com» es un dominio externo que cualquiera puede comprar.' },
  { domain: 'micros0ft-security.com', why: 'Typosquatting de Microsoft: «micros0ft» lleva un cero en vez de la «o».' },
  { domain: 'seguridad-cuentas.net', why: 'Un dominio genérico de «seguridad» que no es de la empresa ni de ningún proveedor real.' },
];
const FREE_MAIL = [
  { domain: 'gmaii.com', why: 'Typosquatting de Gmail (dos «i» en vez de «il»). Además, un director no te escribe desde un correo personal.' },
  { domain: 'hotmial.com', why: 'Typosquatting de Hotmail (letras cambiadas). Además, un director no te escribe desde un correo personal.' },
  { domain: 'outlook-mail.co', why: 'Parece Outlook pero termina en .co y no es un servicio real. Además, un director no te escribe desde un correo personal.' },
];

// Cada plantilla de phishing devuelve { from, subject, body, clues }.
const PHISH_KINDS = {
  // Spear phishing: se hace pasar por soporte interno, usa nombres y proyectos reales y mete prisa
  soporte(rand) {
    const fake = pick(rand, LOOKALIKES);
    const colleague = pick(rand, COLLEAGUES);
    const project = pick(rand, PROJECTS);
    const user = colleague.split(' ')[0].toLowerCase();
    const urgency = pick(rand, ['en las próximas 2 horas', 'antes de las 18:00 de hoy', 'en los próximos 30 minutos']);
    const subject = pick(rand, ['Tu contraseña vence HOY', 'Acción requerida: valida tu cuenta', 'Último aviso: tu buzón está lleno']);
    const link = `http://${fake.domain}/login`;
    return {
      from: `${colleague} · Soporte TI <${user}.soporte@${fake.domain}>`,
      subject,
      body: `Hola, soy ${colleague} de soporte. Por ${project} necesito que entres ${urgency} a ${link} con tu usuario y contraseña, o perderás el acceso al correo.`,
      clues: [
        { text: fake.domain, why: fake.why },
        { text: urgency, why: 'Te mete prisa para que no te detengas a revisar. Soporte nunca da plazos de minutos para no perder la cuenta.' },
        { text: 'con tu usuario y contraseña', why: 'Nadie de TI te pide tu contraseña, ni por correo ni por teléfono.' },
        { text: `Por ${project}`, why: 'Spear phishing: usa un nombre y un proyecto reales de la empresa para parecer de confianza.' },
      ],
    };
  },

  // Falsa alerta de seguridad o de bloqueo: miedo + enlace para «confirmar tu identidad»
  bloqueo(rand) {
    const fake = pick(rand, FAKE_SECURITY);
    const place = pick(rand, ['Rusia', 'Brasil', 'Vietnam', 'Nigeria', 'Corea del Norte']);
    const minutes = pick(rand, ['30 minutos', '1 hora', '15 minutos']);
    const link = `https://${fake.domain}/verificar`;
    return {
      from: `Centro de Seguridad <no-reply@${fake.domain}>`,
      subject: pick(rand, ['⚠ Inicio de sesión sospechoso detectado', 'Tu cuenta será bloqueada', 'Alerta: acceso no autorizado a tu cuenta']),
      body: `Detectamos un acceso a tu cuenta desde ${place} a las ${hhmm(rand)}. Si no fuiste tú, confirma tu identidad en ${link}. Si no lo haces en ${minutes} tu cuenta será suspendida.`,
      clues: [
        { text: fake.domain, why: fake.why },
        { text: `en ${minutes}`, why: 'La amenaza de bloqueo con plazo corto busca asustarte para que actúes sin pensar.' },
        { text: 'confirma tu identidad', why: 'Una alerta real te pide avisar al SOC o cambiar la contraseña desde el sitio de siempre, no entrar a un enlace del correo.' },
      ],
    };
  },

  // Fraude del director (CEO fraud): urgencia, secreto y dinero
  director(rand) {
    const fake = pick(rand, FREE_MAIL);
    const ask = pick(rand, [
      { text: 'compres 5 tarjetas de regalo y me mandes los códigos', why: 'Las tarjetas de regalo no se rastrean: es la forma favorita de cobrar de los estafadores.' },
      { text: 'hagas una transferencia de $48,000 a este proveedor nuevo', why: 'Una transferencia urgente a una cuenta nueva, sin pasar por compras ni finanzas, es fraude clásico.' },
    ]);
    return {
      from: `Director General <director.general@${fake.domain}>`,
      subject: pick(rand, ['Urgente y confidencial', '¿Estás en tu lugar?', 'Necesito un favor rápido']),
      body: `Estoy en una junta y no puedo hablar. Necesito que ${ask.text}. No le digas a nadie, es una sorpresa.`,
      clues: [
        { text: fake.domain, why: fake.why },
        ask,
        { text: 'No le digas a nadie', why: 'Pedir secreto es para que nadie te advierta del engaño. Confírmalo por otro medio (llamada o en persona).' },
      ],
    };
  },

  // Archivo adjunto peligroso
  adjunto(rand) {
    const v = pick(rand, [
      { from: 'Recursos Humanos <rrhh@intruso-bonos.net>', subject: 'Bono de fin de año aprobado', file: 'bono_2026.exe', what: 'para confirmar tu cuenta bancaria', domain: 'intruso-bonos.net', domWhy: 'RR. HH. escribe desde @intruso.local, no desde «intruso-bonos.net».', fileWhy: 'Un .exe es un programa: al abrirlo puede instalar malware. Un bono nunca viene como programa.' },
      { from: 'Facturación <facturas@proveedor-pagos.com>', subject: 'Factura vencida #48213', file: 'factura_48213.docm', what: 'y habilita el contenido para verla', domain: 'proveedor-pagos.com', domWhy: 'No es ningún proveedor conocido de la empresa: es un dominio genérico.', fileWhy: 'Un .docm trae macros: «habilitar contenido» deja que el documento ejecute código en tu computadora.' },
    ]);
    return {
      from: v.from,
      subject: v.subject,
      body: `Descarga el archivo ${v.file} ${v.what}. Si no lo haces hoy se cancela el trámite.`,
      clues: [
        { text: v.domain, why: v.domWhy },
        { text: v.file, why: v.fileWhy },
        { text: 'Si no lo haces hoy', why: 'Otra vez la prisa: el plazo corto es para que no lo pienses.' },
      ],
    };
  },

  // Paquetería con enlace acortado
  paquete(rand) {
    const short = pick(rand, ['bit.ly/xxpaq', 'tinyurl.com/env-mx7', 'cutt.ly/aduana']);
    const amount = pick(rand, ['$25', '$39', '$18']);
    return {
      from: 'Paquetería Express <no-reply@paquetes-express.co>',
      subject: pick(rand, ['Paquete retenido en aduana', 'Tu envío no pudo entregarse']),
      body: `Paga ${amount} de aduana en ${short} para liberar tu envío. Si no pagas en 24 horas se devolverá.`,
      clues: [
        { text: short, why: 'Un enlace acortado esconde a dónde te lleva. Las paqueterías reales te dan un número de guía.' },
        { text: `Paga ${amount}`, why: 'Te piden un pago pequeño para que no desconfíes; el objetivo es robar los datos de tu tarjeta.' },
        { text: 'paquetes-express.co', why: 'No es una paquetería real: un dominio .co con un nombre genérico.' },
      ],
    };
  },

  // Documento «compartido» en un servicio falso
  compartido(rand) {
    const colleague = pick(rand, COLLEAGUES);
    const doc = pick(rand, ['Nómina_marzo.xlsx', 'Aumentos_2026.pdf', 'Evaluaciones_equipo.docx']);
    return {
      from: `Documentos compartidos <share@drive-intruso.com>`,
      subject: `${colleague} te compartió «${doc}»`,
      body: `${colleague} compartió contigo «${doc}». Para verlo inicia sesión con tu cuenta de la empresa en http://drive-intruso.com/abrir.`,
      clues: [
        { text: 'drive-intruso.com', why: 'Imita un servicio de documentos con el nombre de la empresa, pero no es @intruso.local.' },
        { text: doc, why: 'Un archivo «jugoso» (nóminas, aumentos) es un anzuelo para que hagas clic por curiosidad.' },
        { text: 'inicia sesión con tu cuenta de la empresa', why: 'Te lleva a una página falsa de inicio de sesión para robar tu contraseña.' },
      ],
    };
  },
};

// Correos legítimos: vienen del dominio de la empresa, no tienen prisa ni piden datos o dinero.
const SAFE_DOMAIN = { text: `@${COMPANY_DOMAIN}`, why: `Viene de @${COMPANY_DOMAIN}, el dominio real de la empresa, escrito sin trucos.` };
const LEGIT_KINDS = [
  () => ({
    from: `TI <ti@${COMPANY_DOMAIN}>`,
    subject: 'Mantenimiento programado el sábado',
    body: 'El sábado de 22:00 a 23:00 reiniciaremos los servidores. No necesitas hacer nada.',
    clues: [SAFE_DOMAIN, { text: 'No necesitas hacer nada', why: 'Solo informa: no te pide contraseñas, enlaces ni archivos.' }],
  }),
  () => ({
    from: `Recursos Humanos <rrhh@${COMPANY_DOMAIN}>`,
    subject: 'Calendario de vacaciones',
    body: `Ya está el calendario en https://intranet.${COMPANY_DOMAIN}/vacaciones. Avísale a tu líder qué días tomarás.`,
    clues: [SAFE_DOMAIN, { text: `intranet.${COMPANY_DOMAIN}`, why: 'El enlace se queda en la intranet de la empresa, no lleva a un sitio externo.' }],
  }),
  () => ({
    from: `SOC <soc@${COMPANY_DOMAIN}>`,
    subject: 'Resumen semanal de seguridad',
    body: 'Esta semana bloqueamos 12 intentos de acceso. Recuerda: nunca compartas tu contraseña.',
    clues: [SAFE_DOMAIN, { text: 'nunca compartas tu contraseña', why: 'Un aviso real de seguridad te recuerda cuidar tu contraseña, no te la pide.' }],
  }),
  () => ({
    from: `Cafetería <cafeteria@${COMPANY_DOMAIN}>`,
    subject: 'Menú de la semana',
    body: 'El viernes hay tacos. Los pedidos se hacen en la intranet como siempre.',
    clues: [SAFE_DOMAIN, { text: 'como siempre', why: 'Usa el proceso de siempre: no te pide nada fuera de lo normal.' }],
  }),
  (rand) => {
    const colleague = pick(rand, COLLEAGUES);
    return {
      from: `${colleague} <${colleague.split(' ')[0].toLowerCase()}@${COMPANY_DOMAIN}>`,
      subject: 'Junta del jueves',
      body: 'Movimos la junta del equipo al jueves a las 10:00 en la sala de juntas. Lleva tus pendientes.',
      clues: [SAFE_DOMAIN, { text: 'sala de juntas', why: 'Es un tema normal de trabajo, sin prisa, sin enlaces y sin pedir datos.' }],
    };
  },
  (rand) => {
    const colleague = pick(rand, COLLEAGUES);
    return {
      from: `Comunicación interna <comunicacion@${COMPANY_DOMAIN}>`,
      subject: `¡Feliz cumpleaños, ${colleague.split(' ')[0]}!`,
      body: `Hoy cumple años ${colleague}. A las 17:00 hay pastel en la cafetería.`,
      clues: [SAFE_DOMAIN, { text: 'pastel en la cafetería', why: 'No hay enlaces, archivos ni prisa: solo un aviso.' }],
    };
  },
];

// Las pistas siempre deben aparecer tal cual en el correo (el cliente las resalta).
function checked(email) {
  const all = `${email.from}\n${email.subject}\n${email.body}`;
  email.clues = email.clues.filter((c) => all.includes(c.text));
  return email;
}

/** Un correo de phishing al azar (o del tipo pedido). */
export function makePhishEmail(rand = Math.random, kind = null) {
  const kinds = Object.keys(PHISH_KINDS);
  const k = kind && PHISH_KINDS[kind] ? kind : pick(rand, kinds);
  return checked({ ...PHISH_KINDS[k](rand), phish: true, kind: k });
}

/** Un correo legítimo al azar. */
export function makeLegitEmail(rand = Math.random) {
  return checked({ ...pick(rand, LEGIT_KINDS)(rand), phish: false, kind: 'legit' });
}

/** n correos distintos (asuntos diferentes), con `phishCount` de ellos falsos y de tipos distintos. */
export function makeInbox(rand, n, phishCount) {
  const emails = [];
  const usedKinds = new Set();
  const used = new Set();
  let guard = 0;
  while (emails.filter((e) => e.phish).length < phishCount && guard++ < 50) {
    const e = makePhishEmail(rand);
    if (usedKinds.has(e.kind) || used.has(e.subject)) continue;
    usedKinds.add(e.kind);
    used.add(e.subject);
    emails.push(e);
  }
  while (emails.length < n && guard++ < 100) {
    const e = makeLegitEmail(rand);
    if (used.has(e.subject)) continue;
    used.add(e.subject);
    emails.push(e);
  }
  return emails;
}

/** Lo que ve el cliente antes de responder (sin la respuesta ni las pistas). */
export const publicEmail = ({ phish: _p, clues: _c, kind: _k, ...m }) => m;
/** La revisión que se manda después de responder. */
export const emailReview = (m) => ({ phish: m.phish, clues: m.clues });
