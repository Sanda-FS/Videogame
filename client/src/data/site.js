// Contenido educativo del centro de datos: qué es cada cosa (corto y detallado) y el
// recorrido del Modo Visita. Se muestra al interactuar con los equipos y en la visita.

export const INFO = {
  caseta: {
    title: 'Caseta de vigilancia',
    short: 'El primer filtro está afuera: un guardia revisa que tengas cita antes de dejarte pasar la barda.',
    detail:
      'Los centros de datos tienen barda perimetral, cámaras que graban las 24 horas y una sola entrada para personas. Las visitas se agendan con anticipación: el guardia busca tu nombre en la lista del día y, si no estás, no entras. Desde la caseta también se vigilan las cámaras y se controla la pluma de los autos.',
  },
  recepcion: {
    title: 'Recepción y registro de visitas',
    short: 'Nadie entra sin identificarse: se registra quién eres, a qué vienes y a qué hora.',
    detail:
      'En un centro de datos real te piden identificación, te toman foto y te dan un gafete temporal que solo abre las puertas que necesitas, y casi siempre acompañado. En recepción vuelven a revisar el gafete y el motivo de tu visita: si algo no coincide, no pasas. Todo queda en una bitácora: si algo pasa, se sabe quién estaba dentro, dónde y a qué hora. Al salir, el gafete se devuelve, se desactiva y te regresan tu identificación.',
  },
  torniquete: {
    title: 'Torniquete perimetral',
    short: 'Solo pasa una persona por vuelta: así nadie se cuela detrás de otro.',
    detail:
      'Colarse detrás de alguien que sí tiene acceso se llama «tailgating» y es uno de los ataques físicos más comunes. Los torniquetes, las esclusas de doble puerta (mantrap) y las cámaras lo evitan. Cada paso queda en un log de accesos, igual que los logs de red.',
  },
  condensadores: {
    title: 'Condensadoras del aire de precisión',
    short: 'El calor que los servidores sueltan adentro sale aquí afuera, por estos ventiladores.',
    detail:
      'El aire de precisión (CRAC) enfría la sala, pero ese calor tiene que ir a algún lado: un refrigerante lo lleva por tubos hasta las condensadoras del patio, que lo sueltan al aire. Por eso están afuera, en un patio cercado y con unidades de sobra: si una falla, las demás aguantan la carga.',
  },
  oficina: {
    title: 'Oficina',
    short: 'Aquí trabaja la gente, y aquí llegan los correos de phishing.',
    detail:
      'La mayoría de los ataques empiezan con una persona, no con una máquina: un correo falso que pide la contraseña o un archivo adjunto con malware. Por eso las empresas capacitan a su personal para revisar el remitente, desconfiar de la urgencia y reportar en lugar de dar clic.',
  },
  server_rack: {
    title: 'Rack de servidores',
    short: 'Un gabinete estándar de 19 pulgadas donde se atornillan servidores, switches y discos.',
    detail:
      'La altura de un rack se mide en unidades (1U = 4.45 cm); uno típico tiene 42U. Cada servidor tiene dos fuentes de poder conectadas a circuitos distintos (A y B), para que un corte de un lado no lo apague. Las luces del frente avisan si un disco o un ventilador fallan.',
  },
  rack: {
    title: 'Fila de racks y pasillo frío',
    short: 'Los racks se ponen en filas que se miran de frente: el aire frío entra por delante y sale caliente por detrás.',
    detail:
      'Este acomodo se llama pasillo frío / pasillo caliente. El aire frío sale por las losas perforadas del piso técnico al pasillo frío, los servidores lo aspiran por el frente y lo expulsan por atrás al pasillo caliente, de donde regresa al aire acondicionado. Mezclar los dos aires desperdicia energía y calienta los equipos.',
  },
  piso_tecnico: {
    title: 'Piso técnico elevado',
    short: 'Un piso de losas removibles a unos 60 cm del suelo real: abajo corren el aire frío y los cables.',
    detail:
      'Debajo del piso técnico viaja el aire frío que empuja el aire de precisión, además de bandejas de cables eléctricos y de datos. Las losas perforadas se colocan solo en el pasillo frío, justo frente a los servidores que necesitan enfriarse.',
  },
  crac: {
    title: 'Aire de precisión (CRAC)',
    short: 'Mantiene la sala entre 18 y 27 °C y controla la humedad, las 24 horas.',
    detail:
      'Un CRAC (Computer Room Air Conditioner) no es un aire acondicionado de casa: trabaja sin parar, controla la humedad (muy seca genera estática, muy húmeda condensa agua) y siempre hay unidades de sobra (redundancia N+1). Si falla y nadie reacciona, en pocos minutos los servidores se apagan solos para no quemarse.',
  },
  ups: {
    title: 'UPS y banco de baterías',
    short: 'Si se va la luz, las baterías mantienen todo encendido mientras arranca el generador.',
    detail:
      'La UPS (Uninterruptible Power Supply) está siempre entre la red eléctrica y los servidores, así que un corte no se nota ni un milisegundo. Sus baterías aguantan solo unos minutos: lo suficiente para que el generador diésel arranque y tome la carga a través de un interruptor de transferencia automática (ATS).',
  },
  generador: {
    title: 'Planta de emergencia (generador)',
    short: 'Un motor diésel que da energía por horas o días si la luz no regresa. Va afuera: hace ruido, saca humo y necesita aire.',
    detail:
      'Se prueba cada mes con carga real, porque un generador que no arranca el día del apagón no sirve de nada. Junto a ella está su tanque de diésel, con combustible para 24 a 72 horas, y hay contratos de reabastecimiento de emergencia. Su cable llega por un tubo enterrado al tablero de transferencia (ATS) del cuarto de energía.',
  },
  ats: {
    title: 'Tablero de transferencia (ATS)',
    short: 'Decide de dónde toma la luz el edificio: de la CFE o de la planta de emergencia.',
    detail:
      'Aquí llegan dos cables por tubos enterrados: el del transformador de la CFE y el de la planta. Si la luz normal falla, el ATS (Automatic Transfer Switch) arranca la planta y cambia la carga en segundos; mientras, la UPS sostiene todo con sus baterías. El camino completo es: CFE → transformador → ATS → UPS → racks (por la charola negra del techo).',
  },
  boveda: {
    title: 'Bóveda de credenciales',
    short: 'Guarda contraseñas, tokens y llaves cifradas, y registra quién usó cada una y cuándo.',
    detail:
      'En lugar de escribir contraseñas en el código o en un archivo, los servicios se las piden a la bóveda (como HashiCorp Vault o AWS Secrets Manager), que solo se las da a quien tiene permiso. Las credenciales se rotan seguido y siempre en este orden: generar la nueva, actualizar los servicios, probar y, al final, revocar la vieja. Si revocas primero, tiras el servicio.',
  },
  hsm: {
    title: 'HSM (módulo de seguridad de hardware)',
    short: 'Un equipo blindado que guarda las llaves maestras: las usa por dentro y nunca las deja salir.',
    detail:
      'Un HSM (Hardware Security Module) firma y descifra sin que la llave salga nunca del equipo. Si alguien intenta abrirlo o manipularlo, borra sus llaves (por eso tiene sellos contra manipulación). Las acciones críticas piden a varias personas a la vez (control dual): nadie tiene todo el poder solo.',
  },
  lector: {
    title: 'Lector de gafete de la bóveda',
    short: 'Para entrar a la bóveda se necesita gafete y PIN: algo que tienes y algo que sabes.',
    detail:
      'Es autenticación de dos factores aplicada a una puerta. Solo unas cuantas personas tienen acceso (mínimo privilegio) y cada entrada queda en el log de acceso físico, igual que los logs de la red. Un acceso que nadie usa o de alguien que ya se fue es un riesgo: se revisa y se quita.',
  },
  transformador: {
    title: 'Transformador',
    short: 'Baja el alto voltaje de la línea de la CFE al voltaje que usa el edificio.',
    detail:
      'Es la entrada de la luz normal. Un centro de datos grande suele tener dos acometidas de subestaciones distintas, para que una falla en la calle no deje sin energía al edificio. Por eso tiene aviso de alto voltaje y postes que lo protegen de los autos.',
  },

  respaldo: {
    title: 'Respaldos: regla 3-2-1',
    short: '3 copias de tus datos, en 2 medios distintos, con 1 fuera del edificio.',
    detail:
      'Un respaldo que nunca se ha probado restaurar no es un respaldo. Contra el ransomware se usan copias inmutables o desconectadas de la red, porque el atacante intenta borrar los respaldos antes de cifrar los datos.',
  },
  switch: {
    title: 'Switch y cableado estructurado (MDF)',
    short: 'El cuarto principal de telecomunicaciones: de aquí sale la red a todo el edificio.',
    detail:
      'El MDF (Main Distribution Frame) concentra los switches principales y la llegada de los proveedores de internet. Los cables se etiquetan y se ordenan por colores y VLANs (redes virtuales que separan, por ejemplo, la red de oficina de la de servidores). Un cable mal conectado puede tirar un servicio entero.',
  },
  router: {
    title: 'Router de borde',
    short: 'Conecta la red de la empresa con internet y decide por dónde viaja cada paquete.',
    detail:
      'Herramientas como ping y nslookup ayudan a diagnosticar: ping comprueba si un equipo responde y cuánto tarda; nslookup traduce un nombre (como un sitio web) a su dirección IP. Casi siempre hay dos proveedores de internet distintos, por si uno falla.',
  },
  firewall: {
    title: 'Firewall',
    short: 'Decide qué conexiones pueden entrar y salir, puerto por puerto.',
    detail:
      'La regla de oro es negar todo y abrir solo lo necesario: por ejemplo HTTPS (443) al público y SSH (22) solo desde la red interna. Servicios viejos sin cifrado, como telnet (23), nunca deberían estar abiertos a internet.',
  },
  noc: {
    title: 'NOC / SOC: el centro de monitoreo',
    short: 'Pantallas que muestran en tiempo real la temperatura, la energía, la red y las alertas de seguridad.',
    detail:
      'El NOC (Network Operations Center) vigila que todo funcione; el SOC (Security Operations Center) busca ataques en los logs. Trabajan 24/7 con turnos, y cada alerta sigue un procedimiento: detectar, contener, erradicar, recuperar y documentar lo aprendido.',
  },
  terminal: {
    title: 'Consola de administración',
    short: 'Desde aquí los administradores entran a los servidores Linux por SSH.',
    detail:
      'Casi todos los servidores de internet usan Linux. Los administradores trabajan con comandos: systemctl maneja servicios, df y du muestran el espacio en disco, top muestra qué consume la CPU y crontab programa tareas automáticas (que un atacante también puede usar para volver a entrar).',
  },
  emergencia: {
    title: 'Botón de emergencia',
    short: 'Convoca a todo el equipo a una reunión para revisar los logs juntos.',
    detail:
      'En un incidente real se abre un «cuarto de guerra»: el equipo se reúne, comparte lo que sabe y decide qué contener primero. Revisar los logs con calma es la forma de encontrar al responsable.',
  },
};

// Modo Visita: cada paso se muestra al llegar a su punto; goal = la siguiente parada.
// action: 'register' = en la caseta entregas tu identificación y te dan el gafete; después el
// guardia libera el torniquete y la puerta principal. 'checkin' = en recepción muestras el
// gafete y dices el motivo; si coincide, el gafete abre las puertas. En los dos, la meta y el
// texto done aparecen al terminar.
export const TOUR = [
  {
    title: 'Bienvenido al centro de datos',
    short: 'Estás en la banqueta, afuera de la barda. Para entrar hay que pasar por la caseta de vigilancia: camina a la ventanilla (el marcador del piso).',
    detail:
      'Un centro de datos guarda la información y los sistemas de muchas empresas: páginas web, correos, bancos, tiendas en línea. Por eso la seguridad empieza afuera, antes del edificio: barda perimetral, cámaras, guardias las 24 horas y una sola entrada para personas.',
    goal: { x: -13.2, z: 29.6 },
  },
  {
    info: 'caseta',
    action: 'register',
    goal: { x: -10, z: 26.4 },
    title: 'Caseta de vigilancia',
    short: 'El guardia te pide una identificación para registrarte.',
    done: 'Encontró tu nombre en la lista de visitas, se quedó con tu identificación y te dio tu gafete de visitante. Ya liberó el torniquete: pasa por él.',
  },
  { info: 'torniquete', goal: { x: -11.9, z: 13 }, title: 'Torniquete perimetral', short: 'Giró una sola vez y quedó en el log de accesos. Sigue el andador hasta la puerta principal y ve al mostrador de recepción.' },
  {
    info: 'recepcion',
    action: 'checkin',
    goal: { x: -6, z: 1.6 },
    title: 'Recepción',
    short: 'Antes de dejarte pasar, la recepcionista revisa tu gafete.',
    done: 'Aceptado: tu gafete solo abre las puertas del recorrido. Pasa a la oficina, a la consola de correo.',
  },
  { info: 'oficina', goal: { x: 2.6, z: 1.4 }, title: 'Oficina', short: 'Aquí trabaja el personal. Sigue al NOC / SOC: la pantalla grande de la pared.' },
  { info: 'noc', goal: { x: 5.5, z: 1.6 }, title: 'NOC / SOC', short: 'La pantalla muestra temperatura, energía y alertas en vivo. Sigue a la consola del firewall.' },
  { info: 'firewall', goal: { x: 7.5, z: -8.4 }, title: 'Firewall', short: 'Cada conexión que entra o sale pasa por aquí. Sigue al cuarto de red (MDF), junto al switch.' },
  { info: 'switch', goal: { x: 3.4, z: -5 }, title: 'MDF / Cuarto de red', short: 'De aquí sale la red a todo el edificio. Entra a la sala fría.' },
  { info: 'piso_tecnico', goal: { x: 0, z: -5 }, title: 'Sala fría', short: 'Bajo tus pies corre el aire frío. Párate en el pasillo frío, entre las dos filas de racks.' },
  { info: 'rack', goal: { x: -3.3, z: -8.3 }, title: 'Pasillo frío', short: 'Ve al aire de precisión (CRAC) del fondo.' },
  { info: 'crac', goal: { x: 2, z: -14.3 }, title: 'Aire de precisión', short: 'Sin él la sala se calentaría en minutos. Pasa por la puerta del fondo al cuarto de energía: la UPS.' },
  { info: 'ups', goal: { x: -2.5, z: -14.5 }, title: 'Energía', short: 'Si se va la luz, nada se apaga. Ahora ve al tablero gris de la pared: el ATS.' },
  {
    info: 'ats',
    goal: { x: -10, z: -8.5 },
    title: 'Tablero de transferencia',
    short: 'Del otro lado de esta pared, afuera, están la planta de emergencia con su tanque de diésel y el transformador de la CFE: sus cables llegan aquí por tubos enterrados. Por último, regresa por la sala fría al cuarto de respaldos.',
  },
  { info: 'respaldo', goal: null, title: 'Respaldos', short: '¡Terminaste el recorrido! Ya sabes cómo funciona un centro de datos por dentro. ¿Lo defiendes?' },
];
