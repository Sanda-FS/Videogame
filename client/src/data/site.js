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
  sala_espera: {
    title: 'Sala de espera del lobby',
    short: 'El lobby es la única zona pública del edificio: aquí esperas hasta que alguien de adentro venga por ti.',
    detail:
      'Un lobby bonito y con mucho cristal da buena impresión, pero también es parte de la seguridad: desde recepción se ve quién llega y nadie puede esconderse. Los vidrios de fachada suelen ser laminados (si se rompen, no se caen a pedazos). Más allá de este punto ya no se camina solo: el visitante espera aquí a su anfitrión y entra acompañado, con el gafete a la vista.',
  },
  cafeteria: {
    title: 'Rincón del café',
    short: 'Se come y se bebe aquí, en la oficina. En la sala de servidores, nunca.',
    detail:
      'En los cuartos de equipo está prohibido meter comida o bebida: un café derramado sobre un servidor o un enchufe es un accidente caro, y las migajas atraen plagas que muerden cables. Por eso el personal toma sus descansos en un área aparte, lejos de los racks, y se lava las manos antes de volver a tocar equipo.',
  },
  tablero_phishing: {
    title: 'Tablero anti-phishing',
    short: 'Tres preguntas antes de dar clic: ¿quién lo manda?, ¿por qué tanta prisa?, ¿lo puedo reportar?',
    detail:
      'El phishing es un correo o mensaje falso que se hace pasar por alguien de confianza (tu banco, tu jefe, soporte técnico) para que entregues tu contraseña o abras un archivo con malware. Las señales clásicas: un remitente que casi es el correcto, prisa o amenazas («tu cuenta se cierra hoy»), enlaces raros y faltas de ortografía. Ante la duda no se da clic: se reporta al equipo de seguridad. Las empresas ponen carteles como este y hacen simulacros para entrenar a su gente.',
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
  contencion: {
    title: 'Contención del pasillo frío',
    short: 'Puertas y techo de vidrio encierran el pasillo frío: el aire helado no se escapa ni se mezcla con el caliente.',
    detail:
      'Sin contención, parte del aire frío pasa por encima de los racks y se revuelve con el aire caliente de atrás: el aire acondicionado trabaja de más y algunos servidores se calientan. Al cerrar el pasillo con puertas corredizas y un techo de vidrio o acrílico, todo el frío entra por el frente de los equipos. Es de las formas más baratas de ahorrar energía en un centro de datos. Las puertas se cierran solas: dejarlas abiertas es el error más común.',
  },
  supresion: {
    title: 'Sistema contra incendios con agente limpio',
    short: 'Aquí no hay aspersores de agua: si hay fuego, estos tanques llenan el cuarto con un gas que lo apaga sin dañar los equipos.',
    detail:
      'El agua apagaría el fuego, pero también destruiría los servidores. Por eso las salas de equipo usan un agente limpio (como FM-200 o Novec 1230) o gas inerte: en segundos baja el calor o el oxígeno lo justo para apagar el fuego, no deja residuos y no conduce electricidad. Antes de disparar suena una alarma y hay unos segundos para salir; el botón amarillo del tablero la detiene si es falsa alarma. Detectores de humo muy sensibles en el techo y bajo el piso técnico avisan mucho antes de que haya llamas.',
  },
  crash_cart: {
    title: 'Carrito de emergencia (crash cart)',
    short: 'Monitor, teclado y cables sobre ruedas: se lleva hasta un servidor que ya no responde por la red.',
    detail:
      'Los servidores de un rack no tienen pantalla ni teclado. Normalmente se administran a distancia (SSH, consola remota), pero si uno se cuelga o pierde la red, un técnico empuja este carrito hasta el rack, conecta el monitor y el teclado directo al servidor y ve qué pasó. Lleva también cables de repuesto, etiquetas y herramientas.',
  },
  sensor_ambiental: {
    title: 'Sensor de temperatura y humedad',
    short: 'La sala se mantiene cerca de 22 °C y 45 % de humedad. Si algo se sale de rango, suena una alerta.',
    detail:
      'Los equipos aguantan bien entre 18 y 27 °C. La humedad también importa: muy seca provoca chispas de estática que dañan componentes y muy húmeda condensa agua. Hay sensores repartidos por toda la sala (en el frente de los racks, en los pasillos y bajo el piso) y sus lecturas llegan al NOC: así se detecta un aire acondicionado que falla antes de que los servidores se calienten.',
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
  consola_noc: {
    title: 'Consola del NOC',
    short: 'Cada operador vigila sus pantallas y todos ven el videowall: la media luna es para que nadie le dé la espalda.',
    detail:
      'Un NOC (centro de operaciones de red) o SOC (de seguridad) trabaja 24 horas, en turnos. Cada puesto tiene varios monitores: uno con alertas, otro con gráficas y otro con la herramienta del día. La mesa curva hace que todos miren el videowall y se puedan hablar sin levantarse. Si algo falla, el operador abre un ticket, avisa y sigue el procedimiento.',
  },
  telefono_rojo: {
    title: 'Teléfono rojo',
    short: 'La línea directa de emergencias: con él se escala un incidente grave a quien debe decidir.',
    detail:
      'Cuando un problema es más grande de lo que el turno puede resolver, se «escala»: primero al especialista de guardia, luego al jefe de turno y, si afecta a clientes o a la seguridad, a la dirección. Esa lista de quién llamar y en qué orden está escrita de antemano. Se usa un teléfono aparte porque, si la red se cae, el correo y el chat también.',
  },
  mapa_ataques: {
    title: 'Mapa de ataques',
    short: 'Cada línea es un intento de entrar desde algún lugar del mundo; el punto turquesa es donde el firewall lo bloqueó.',
    detail:
      'Un servidor conectado a internet recibe intentos de acceso a todas horas: robots que prueban contraseñas, buscan puertos abiertos o versiones viejas de programas. Casi todos son automáticos y el firewall los frena. El mapa no sirve para atrapar a nadie, pero ayuda a ver de un vistazo si de pronto llegan muchos más de lo normal.',
  },
  torreta: {
    title: 'Torreta de alerta',
    short: 'Se enciende y gira cuando hay un incidente activo: así se entera todo el cuarto aunque esté mirando otra cosa.',
    detail:
      'En un NOC hay alertas que no pueden esperar: una caída de servicio, un sobrecalentamiento o un ataque en curso. Además del aviso en pantalla, una luz o un sonido llama la atención de todos. Mientras la torreta gire, alguien debe estar atendiendo el problema.',
  },
  dias_sin_incidentes: {
    title: 'Días sin incidentes',
    short: 'Cuenta los días desde el último incidente grave. Cuando algo pasa, vuelve a cero.',
    detail:
      'Es una costumbre que viene de las fábricas. Además del orgullo del equipo, recuerda que la meta es prevenir. Después de cada incidente se hace un «post mortem»: qué pasó, por qué y qué se cambia para que no se repita, sin buscar culpables.',
  },
  relojes: {
    title: 'Relojes de zonas horarias',
    short: 'Muestran la hora real de Ciudad de México, Nueva York, Londres y Tokio.',
    detail:
      'Los centros de datos atienden clientes de todo el mundo, así que importa qué hora es en cada lugar: el mantenimiento se programa cuando allá es de madrugada y hay menos usuarios. Los registros (logs) suelen guardarse en hora UTC, una hora universal, para poder comparar eventos de servidores que están en países distintos.',
  },
  pizarron_incidentes: {
    title: 'Pizarrón de incidentes',
    short: 'Abierto, en curso, cerrado: cada notita es un problema y nadie la olvida hasta que pasa a la última columna.',
    detail:
      'Atender un incidente sigue pasos: detectarlo, registrarlo, contener el daño, encontrar la causa, resolver y documentar. El tablero deja ver quién atiende qué y qué está esperando. En el día a día esto vive en un sistema de tickets, pero un pizarrón a la vista ayuda en los momentos de crisis.',
  },
  runbooks: {
    title: 'Estante de manuales (runbooks)',
    short: 'Un runbook es la receta paso a paso para un problema conocido: así cualquiera del turno lo resuelve igual.',
    detail:
      'A las 3 de la mañana nadie quiere improvisar. Para cada falla común hay un procedimiento escrito: qué revisar, qué comando correr, a quién avisar. El DRP (plan de recuperación ante desastres) dice qué hacer si se pierde el sitio completo: dónde están los respaldos y cuánto tiempo hay para volver a funcionar. Se guarda una copia en papel por si no hay sistemas.',
  },
  jefe_turno: {
    title: 'Puesto del jefe de turno',
    short: 'Desde la tarima se ve todo el cuarto: aquí se coordina el turno y se toman las decisiones en un incidente.',
    detail:
      'En un NOC 24/7 hay tres o cuatro turnos al día. El jefe de turno reparte el trabajo, vigila que ninguna alerta quede sin dueño y decide cuándo escalar. Al cambiar de turno hay una entrega: qué pasó, qué sigue abierto y qué hay que vigilar. Sin esa entrega, los problemas se pierden entre un equipo y otro.',
  },
  patch_panel: {
    title: 'Rack de red y patch panels',
    short: 'Cada cable del edificio termina en un puerto numerado del patch panel; un cable corto lo une al switch.',
    detail:
      'El patch panel es como un tablero de enchufes fijo: los cables largos que recorren el edificio llegan ahí y no se vuelven a mover. Para cambiar qué equipo va a qué switch solo se cambia un cable corto (patch cord). Los colores ayudan a no equivocarse (por ejemplo azul para usuarios, amarillo para servidores) y los organizadores de los lados evitan una maraña de cables.',
  },
  piso_cables: {
    title: 'Cables bajo el piso',
    short: 'Una losa levantada: por debajo viajan los cables de datos hasta cada rack.',
    detail:
      'Los cables pueden ir debajo del piso técnico o arriba, en charolas colgadas del techo. Lo importante es separarlos de los cables de energía (para evitar interferencia) y no tapar el paso del aire frío. Cuando se levanta una losa se pone un cono: un hueco de 60 cm es un accidente esperando a pasar.',
  },
  diagrama_red: {
    title: 'Diagrama de la red',
    short: 'El mapa de cómo se conecta todo: internet, firewall, switches y servidores.',
    detail:
      'Sin diagrama nadie sabe qué depende de qué. Aquí se ve que todo lo que llega de internet pasa por el firewall FW-01 antes del switch central SW-CORE, y de ahí a cada zona. Separar la red en zonas (segmentación) hace que, si un atacante entra por la oficina, no llegue directo a la bóveda. El diagrama se actualiza con cada cambio.',
  },
  mapa_puertos: {
    title: 'Mapa de puertos',
    short: 'La tabla que dice qué puerto va a qué equipo y en qué VLAN.',
    detail:
      'Cuando algo falla a las 3 de la mañana nadie quiere seguir cables con la mano. El mapa de puertos y las etiquetas dicen al instante: puerto 12 → SRV-WEB, VLAN de servidores. Un puerto con algo conectado que no aparece en el mapa es sospechoso: puede ser un equipo que alguien metió sin permiso.',
  },
  proveedores: {
    title: 'Entrada de los proveedores de internet',
    short: 'Aquí llega la fibra de dos proveedores distintos, por dos rutas distintas.',
    detail:
      'Con un solo proveedor, una excavadora que rompa una fibra en la calle deja a toda la empresa sin internet. Por eso se contratan dos (redundancia) y se pide que su fibra entre al edificio por lados distintos. El router de borde usa los dos y, si uno se cae, manda todo por el otro.',
  },
  fibra: {
    title: 'Fibra óptica',
    short: 'Un hilo de vidrio del grosor de un cabello que lleva los datos con luz.',
    detail:
      'La fibra lleva datos por kilómetros sin perder señal y no le afecta la interferencia eléctrica. Pero es vidrio: si se dobla demasiado se rompe o pierde luz, por eso tiene un radio mínimo de curvatura («NO DOBLAR»). Las puntas se limpian antes de conectar: una mota de polvo puede tirar el enlace.',
  },
  mesa_red: {
    title: 'Mesa de trabajo de red',
    short: 'Aquí se arman y prueban los cables: ponchadora, probador y conectores.',
    detail:
      'Un cable de red se arma cortándolo a la medida, acomodando sus 8 hilos de colores en orden (norma T568B) y apretando el conector RJ45 con la ponchadora. Antes de instalarlo se revisa con el probador para ver que lleguen los 8 hilos. Un cable mal ponchado puede funcionar a medias y causar fallas raras que tardan horas en encontrarse.',
  },
  etiquetas: {
    title: 'Etiquetadora',
    short: 'Cada cable lleva una etiqueta en las dos puntas.',
    detail:
      'Sin etiquetas, desconectar un cable es adivinar, y adivinar en un centro de datos puede tumbar un servicio. La etiqueta dice de dónde viene y a dónde va (por ejemplo «R2-PP1-07 → SW-CORE-12»). Es la misma idea que los logs: dejar registro para que cualquiera entienda qué está pasando.',
  },
  repuestos: {
    title: 'Estante de repuestos',
    short: 'Piezas listas para cambiar en minutos: SFP, cables, fuentes de poder y discos.',
    detail:
      'Esperar días a que llegue una pieza significa días con un servicio caído o sin redundancia, así que se guardan repuestos de lo que más falla. Un SFP es el módulo pequeño que se enchufa al switch para conectar fibra. Los discos viejos se borran o se destruyen antes de tirarlos: pueden tener datos de la empresa.',
  },
  zona_restringida: {
    title: 'Zona restringida',
    short: 'La cinta amarilla y negra marca hasta dónde se puede pasar sin permiso.',
    detail:
      'Al entrar a la bóveda hay que detenerse en la franja y mostrar el gafete, aunque la puerta ya te haya dejado pasar. Alrededor de las cajas fuertes y del HSM hay otro marco: ahí solo se entra para una tarea autorizada. Son capas de seguridad (defensa en profundidad): si una falla, la siguiente todavía detiene al intruso.',
  },
  puerta_boveda: {
    title: 'Puerta de la bóveda',
    short: 'Marco reforzado de acero: la entrada a la zona de más alta seguridad del site.',
    detail:
      'La bóveda guarda las llaves y credenciales maestras de la empresa. Su puerta solo abre con gafete más PIN (dos factores) y cada apertura queda en el log de accesos. Una puerta que se queda abierta o que alguien sostiene para otro es justo lo que buscan los intrusos.',
  },
  camaras: {
    title: 'Cámaras de seguridad (CCTV)',
    short: 'Graban todo lo que pasa en la bóveda, día y noche.',
    detail:
      'Las cámaras apuntan a la entrada y a los equipos, sin puntos ciegos. La grabación se guarda en un lugar distinto (para que un intruso no pueda borrarla) y se cruza con los logs: si el lector dice que entró Ana a las 3:00, el video debe mostrar a Ana, no a otra persona con su gafete.',
  },
  detector_movimiento: {
    title: 'Detector de movimiento',
    short: 'Avisa al SOC si algo se mueve en la bóveda cuando no debería haber nadie.',
    detail:
      'Funciona con infrarrojo: detecta el calor de una persona que se mueve. Fuera del horario autorizado, cualquier movimiento genera una alerta en el SOC. Es como una alerta en los logs: no impide la entrada, pero hace que nadie pueda estar ahí sin que se sepa.',
  },
  extintor_co2: {
    title: 'Extintor de CO2',
    short: 'Para fuego en equipos eléctricos: apaga sin mojar ni dejar residuos.',
    detail:
      'El agua conduce la electricidad y arruina los equipos, por eso en un centro de datos se usan extintores de CO2 o de agente limpio. El CO2 desplaza el oxígeno que alimenta el fuego y luego se evapora. Ojo: en un cuarto cerrado también desplaza el aire que respiramos, así que después de usarlo hay que salir.',
  },
  bitacora: {
    title: 'Bitácora de acceso',
    short: 'Todo el que entra firma con su nombre, la hora y el motivo.',
    detail:
      'Aunque el lector de gafetes ya registra la entrada, la bitácora en papel agrega el motivo y la firma de quien acompaña. Si un día los registros electrónicos fallan o los alteran, el papel sirve para comparar. Revisar que ambos registros coincidan es parte de una auditoría.',
  },
  regla_dos_personas: {
    title: 'Regla de dos personas',
    short: 'Nadie trabaja solo en la bóveda: siempre entran dos.',
    detail:
      'Las tareas más delicadas (sacar una llave maestra, cambiar una credencial importante) necesitan a dos personas autorizadas, cada una con su parte del acceso. Así una sola persona, aunque tenga malas intenciones o la hayan engañado, no puede hacer el daño por su cuenta. También se llama «control dual».',
  },
  caja_llaves: {
    title: 'Caja de llaves con PIN',
    short: 'Las llaves físicas también se prestan con registro: quién, cuándo y para qué.',
    detail:
      'Las llaves de los racks y de los gabinetes se guardan en una caja que se abre con PIN. Cada llave que sale queda anotada y el hueco muestra cuál falta. Si una llave no regresa, se cambian las cerraduras: igual que cuando una contraseña se filtra, se cambia.',
  },
  destruccion_datos: {
    title: 'Destrucción segura',
    short: 'Papeles y discos viejos se trituran: nunca van a la basura normal.',
    detail:
      'Un disco que «ya se borró» todavía puede tener datos recuperables. Por eso los discos viejos se borran con herramientas especiales y luego se trituran o se perforan, y se guarda un certificado de destrucción. Los papeles con contraseñas o datos de clientes van a la trituradora. Buscar en la basura es un ataque real (dumpster diving).',
  },
  ceremonia_llaves: {
    title: 'Ceremonia de llaves',
    short: 'Aquí se crean las llaves maestras: con testigos, en una laptop sin red.',
    detail:
      'Las llaves más importantes (por ejemplo la que firma los certificados de la empresa) se generan en una «ceremonia»: varias personas presentes, todo grabado y siguiendo un guion. La laptop nunca se ha conectado a internet (air gap), así nadie puede robar la llave por la red. Las copias se reparten en tarjetas inteligentes y sobres sellados que se guardan en la bóveda.',
  },
  baterias: {
    title: 'Banco de baterías',
    short: 'Las baterías de la UPS: dan energía mientras arranca el generador.',
    detail:
      'Muchas baterías conectadas en serie suman un voltaje alto (aquí 480 V de corriente directa). Aguantan pocos minutos a plena carga: lo justo para que el generador arranque y tome la carga. Se revisan seguido (voltaje, temperatura, resistencia interna) porque una batería débil puede tumbar todo el banco justo cuando más se necesita.',
  },
  pdu: {
    title: 'Tablero PDU',
    short: 'Reparte la energía de la UPS a cada rack, con un breaker por circuito.',
    detail:
      'La PDU (Power Distribution Unit) divide la energía en circuitos. Cada breaker protege un circuito: si hay un corto, se dispara solo ese y no todo el cuarto. Los cables gruesos suben a la charola del techo y viajan hasta la sala fría. Cada rack recibe dos alimentaciones distintas (A y B), por si una falla.',
  },
  seguridad_electrica: {
    title: 'Seguridad eléctrica (LOTO)',
    short: 'Antes de trabajar en un tablero: cortar, poner candado y etiqueta.',
    detail:
      'LOTO (Lock Out, Tag Out) significa que, antes de tocar un circuito, se apaga, se le pone un candado personal y una etiqueta con tu nombre. Nadie puede volver a encenderlo mientras trabajas, porque solo tú tienes la llave. Se usan guantes dieléctricos y se pisa un tapete aislante: el alto voltaje no da segundas oportunidades.',
  },
  pruebas_generador: {
    title: 'Pruebas del generador',
    short: 'El generador se enciende cada mes, aunque no se haya ido la luz.',
    detail:
      'Un generador que nunca se prueba puede no arrancar el día del apagón. Por eso cada mes se enciende y se deja trabajar un rato, y de vez en cuando se le pone carga real. Cada prueba se anota: fecha, minutos y resultado. Es como probar que un respaldo sí se puede restaurar.',
  },
  diagrama_electrico: {
    title: 'Diagrama eléctrico',
    short: 'El camino de la luz: CFE → transformador → ATS → UPS → PDU → racks.',
    detail:
      'La energía de la calle (CFE) llega en alto voltaje y el transformador la baja. El ATS elige la fuente: la red normal o el generador. La UPS limpia la energía y, si se va la luz, sigue dando energía con sus baterías mientras el generador arranca. Al final, la PDU la reparte a cada rack.',
  },
  medidores: {
    title: 'Medidores de energía',
    short: 'Voltaje, carga de la UPS y minutos de batería, en tiempo real.',
    detail:
      'Estos mismos datos llegan al NOC. Si la carga de la UPS sube demasiado, no aguantaría tanto tiempo con baterías; si el voltaje baja, hay un problema en la red eléctrica. Igual que con los servidores, lo que no se mide no se puede vigilar.',
  },
  hidrogeno: {
    title: 'Detector de hidrógeno y extractor',
    short: 'Las baterías sueltan un poco de hidrógeno al cargarse; el extractor lo saca.',
    detail:
      'El hidrógeno no se ve ni huele y, si se junta, puede explotar. Por eso el cuarto de baterías tiene ventilación constante y un detector en el techo (el hidrógeno es más ligero que el aire y sube). Si el detector ve demasiado, enciende la alarma y el extractor a toda velocidad.',
  },
  lavaojos: {
    title: 'Lavaojos de emergencia',
    short: 'Si te salpica ácido de una batería: 15 minutos de agua en los ojos.',
    detail:
      'Algunas baterías tienen ácido que quema la piel y los ojos. El lavaojos está cerca para usarlo en segundos: se empuja la palanca y salen dos chorritos suaves de agua. Se revisa cada semana que funcione, igual que los extintores.',
  },
  camara_termica: {
    title: 'Cámara térmica',
    short: 'Muestra el calor en colores: encuentra conexiones calientes antes de que fallen.',
    detail:
      'Una conexión floja o un breaker dañado se calientan mucho antes de fallar o de provocar un incendio. Con la cámara térmica se revisan los tableros y las baterías sin tocarlos: lo amarillo y blanco es lo más caliente. Es mantenimiento preventivo: arreglar antes de que se rompa.',
  },
  libreria_cintas: {
    title: 'Librería de cintas',
    short: 'Un robot adentro mueve las cintas: guarda años de respaldos sin intervención humana.',
    detail:
      'Las cintas magnéticas (LTO) guardan muchísimos datos por muy poco dinero y duran décadas. Lo mejor: una cinta que no está dentro de la librería está físicamente desconectada, así que ningún hacker ni ransomware puede borrarla por la red. Por eso, aunque parezcan tecnología vieja, se siguen usando.',
  },
  nas: {
    title: 'Arreglo de discos (NAS)',
    short: 'Muchos discos que trabajan juntos: si uno falla, los datos siguen ahí (RAID).',
    detail:
      'RAID reparte los datos entre varios discos para que uno pueda fallar sin perder nada; aquí hay uno en ámbar que hay que cambiar pronto. Pero ojo: RAID no es un respaldo. Si alguien borra un archivo o un ransomware lo cifra, el RAID copia ese daño en todos los discos al instante.',
  },
  rpo_rto: {
    title: 'RPO y RTO',
    short: 'Cuántos datos puedes perder y cuánto tiempo puedes tardar en volver.',
    detail:
      'RPO (Recovery Point Objective): si el último respaldo fue hace 24 horas, puedes perder hasta un día de trabajo. RTO (Recovery Time Objective): cuánto se tarda en tener el servicio funcionando otra vez. La empresa decide estos números y con ellos se planea cada cuánto respaldar y cómo restaurar.',
  },
  estante_cintas: {
    title: 'Estante de cintas',
    short: 'Cintas por día y por semana, con etiqueta; las viejas van a destrucción.',
    detail:
      'Las cintas se rotan: las diarias se reusan cada semana, las semanales cada mes y las mensuales se guardan más tiempo. Cada una lleva etiqueta con fecha y contenido. Cuando una cinta ya no se necesita no se tira a la basura: se destruye, porque tiene datos de la empresa.',
  },
  regla_321: {
    title: 'Regla 3-2-1',
    short: '3 copias de los datos, en 2 tipos de medio, y 1 fuera del edificio.',
    detail:
      'Si solo tienes una copia, cualquier falla te la quita. Con 3 copias en 2 medios distintos (por ejemplo disco y cinta) una falla del mismo tipo no se lleva todo, y la copia fuera del edificio sobrevive a un incendio o una inundación. Hoy se le suma una copia inmutable o desconectada contra el ransomware.',
  },
  prueba_restauracion: {
    title: 'Prueba de restauración',
    short: 'Un respaldo que nunca se ha restaurado no es un respaldo.',
    detail:
      'Cada cierto tiempo se toma un respaldo y se restaura de verdad en otro equipo, para comprobar que los archivos están completos y saber cuánto tarda (eso confirma el RTO). Muchas empresas descubren que sus respaldos no servían justo el día que los necesitaban.',
  },
  calendario_respaldos: {
    title: 'Calendario de respaldos',
    short: 'Completo cada domingo, incremental el resto de la semana.',
    detail:
      'Un respaldo completo copia todo y tarda; el incremental solo copia lo que cambió desde el anterior y es rápido. Así se combinan: completo el domingo e incrementales de lunes a sábado. La X roja es un respaldo que falló: se investiga y se repite ese mismo día, no se deja para después.',
  },
  caja_ignifuga: {
    title: 'Caja ignífuga y maletines',
    short: 'Protege las cintas del fuego; los maletines las llevan a la custodia externa.',
    detail:
      'Una caja ignífuga aguanta horas de fuego sin que el interior se caliente tanto como para dañar las cintas. Aun así, una copia sale del edificio: una empresa de custodia la recoge en maletines cerrados y la guarda en otro lugar. Cada entrega y recolección queda firmada.',
  },
  copia_inmutable: {
    title: 'Copia inmutable',
    short: 'Una copia que nadie puede borrar ni cambiar, ni siquiera un administrador.',
    detail:
      'El ransomware primero busca y borra los respaldos, y luego cifra los datos para pedir rescate. Una copia inmutable (que no se puede modificar durante cierto tiempo) o desconectada de la red (air gap) sobrevive al ataque, y con ella la empresa se recupera sin pagar.',
  },
  transporte_cintas: {
    title: 'Transporte de cintas',
    short: 'Las cintas viajan en un contenedor cerrado con candado.',
    detail:
      'Una cinta perdida en el camino es una fuga de datos. Por eso viajan en contenedores con candado, con una lista de qué cintas van, y quien las recibe firma. Además, las cintas van cifradas: si alguien se roba una, no puede leerla sin la llave.',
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
    say: '¡Qué tal! Soy tu guía hoy. Antes de entrar, toca hacer el trámite de rigor en la caseta del piso: el guardia parece serio, pero si le entregas tu identificación te da tu gafete y te deja pasar.',
    detail:
      'Un centro de datos guarda la información y los sistemas de muchas empresas: páginas web, correos, bancos, tiendas en línea. Por eso la seguridad empieza afuera, antes del edificio: barda perimetral, cámaras, guardias las 24 horas y una sola entrada para personas.',
    goal: { x: -13.2, z: 29.6 },
  },
  {
    info: 'caseta',
    action: 'register',
    goal: { x: -10, z: 26.4 },
    title: 'Caseta de vigilancia',
    say: 'Aquí está el primer filtro. El guardia revisa que estés en la lista… y que no vengas en chanclas a tocar servidores.',
    done: '¡Listo! Ya tienes gafete oficial. El torniquete ya está libre, pasa por él.',
  },
  {
    info: 'torniquete',
    goal: { x: -11.9, z: 13 },
    title: 'Torniquete perimetral',
    say: 'Solo gira para una persona a la vez, así evitamos el famoso «tailgating», que es cuando alguien se pega atrás fingiendo que trabaja aquí. Sigue el andador hacia recepción.',
  },
  {
    info: 'recepcion',
    action: 'checkin',
    goal: { x: -6, z: 1.6 },
    title: 'Recepción',
    say: 'Turno de recepción. Ojo: te van a preguntar el motivo de tu visita; no digas «vengo a ver qué me encuentro» porque nos cierran todo. Checa tu gafete si se te olvida.',
    done: '¡Aprobado! Tu gafete ya abre la puerta de la Oficina. Vamos allá antes de que la recepcionista cambie de opinión.',
  },
  {
    info: 'oficina',
    unlock: { x: 0, z: 5 },
    goal: { x: 2.6, z: 1.4 },
    title: 'Oficina',
    say: 'Aquí trabaja el equipo… y aquí es donde caen los correos trampa de phishing. Si te llega uno diciendo que ganaste un iPhone corporativo, desconfía. Ya te abrí el paso al NOC / SOC.',
  },
  {
    info: 'noc',
    goal: { x: 8.35, z: 1.6 },
    title: 'NOC / SOC',
    say: 'Bienvenido al cuarto de monitoreo, donde el café nunca se acaba. Esas pantallas vigilan temperatura, energía y alertas 24/7. Acércate a la consola del Firewall.',
  },
  {
    info: 'firewall',
    unlock: { x: 10, z: 0 },
    goal: { x: 7.5, z: -8.4 },
    title: 'Firewall',
    say: 'Este es el cadenero de la red: decide quién entra y quién se queda afuera, puerto por puerto. Si alguien abre el puerto 23, toca regaño. Ya puedes pasar al cuarto de red (MDF).',
  },
  {
    info: 'switch',
    unlock: { x: 5, z: -5 },
    goal: { x: 3.4, z: -5 },
    title: 'MDF / Cuarto de red',
    say: 'De este switch salen los nervios de todo el edificio; un cable desconectado aquí y adiós quincena. Esa puerta blindada del fondo lleva a la Bóveda, pero no se abre en visitas. Pasemos a la Sala fría.',
  },
  {
    info: 'piso_tecnico',
    goal: { x: 0, z: -5 },
    title: 'Sala fría',
    say: '¿Sientes el fresquito? Bajo tus pies viaja el aire helado por el piso técnico. Aquí no hace calor… salvo cuando alguien olvida cerrar un rack. Párate en el centro del pasillo frío.',
  },
  {
    info: 'rack',
    goal: { x: -3.3, z: -8.3 },
    title: 'Pasillo frío',
    say: 'Los racks se miran de frente para tomar aire frío y sacar el aire caliente por atrás, como equipo bien organizado. Vamos al fondo a ver el aire de precisión (CRAC).',
  },
  {
    info: 'crac',
    unlock: { x: 0, z: -10 },
    goal: { x: 2, z: -14.3 },
    title: 'Aire de precisión',
    say: 'Sin este aparato, en pocos minutos los servidores se pondrían más calientes que laptop con 50 pestañas abiertas y se apagarían solos. Te abro el cuarto de Energía: ve a la UPS.',
  },
  {
    info: 'ups',
    goal: { x: -2.5, z: -14.5 },
    title: 'Energía',
    say: 'Si se va la luz en la calle, esta UPS aguanta todo con baterías mientras arranca el generador, así nadie pierde ni un bit. Ahora ve al tablero gris de la pared: el ATS.',
  },
  {
    info: 'ats',
    unlock: { x: -5, z: -5 },
    goal: { x: -10, z: -8.5 },
    title: 'Tablero de transferencia',
    say: 'Este tablero decide en segundos si usamos la luz de la CFE o la planta de diésel que ruge afuera. Última parada: regresa por la sala fría, ya te abrí el cuarto de Respaldos.',
  },
  {
    info: 'respaldo',
    unlockAll: true,
    goal: null,
    title: 'Respaldos',
    say: '¡Llegamos al final! Aquí vive la regla 3-2-1: respaldos que sí se prueban, porque un respaldo sin probar es pura fe. Ya puedes recorrer todo el site… salvo la Bóveda, claro. ¿Te animas a jugar?',
  },
];
