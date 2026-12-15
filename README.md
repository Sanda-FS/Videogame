<p align="center">
  <img src="client/public/logo.png" alt="" width="96" />
</p>

<h1 align="center">Intruso en la Red</h1>

<p align="center">
  <b>Un juego multijugador 3D donde atrapas a un hacker leyendo los logs de un centro de datos.</b><br />
  Hackathon <b>AWS desde Cero</b> (Código Facilito) · Reto: <b>Videojuegos</b> · 100 % serverless en AWS
</p>

<p align="center">
  <a href="https://main.d2fmunpaysxlhp.amplifyapp.com"><b>▶ Jugar ahora</b></a> ·
  <a href="#arquitectura-en-aws">Arquitectura</a> ·
  <a href="PROYECTO.md">Documento de diseño</a> ·
  <a href="infra/DESPLIEGUE.md">Despliegue</a>
</p>

![Partida: las tareas pendientes brillan en dorado](docs/capturas/partida.jpg)

> Sin instalar nada: abre el link, escribe un apodo y presiona **Iniciar partida**. Basta 1 persona; la sala se completa con bots. Para jugar con amigos, compárteles el código de 4 letras.

## El problema

La ciberseguridad casi siempre se enseña con teoría: diapositivas sobre phishing, listas de puertos y definiciones de lo que es un log. Pero en el trabajo real lo difícil es **leer la evidencia**: notar una entrada rara en un registro, desconfiar de un correo urgente o cerrar un puerto abierto a tiempo, y hacerlo **en equipo y bajo presión**. Además, pocas personas han visto por dentro un centro de datos: cómo se enfría, de dónde saca energía y cómo se protege.

## La solución

**Intruso en la Red** convierte esas habilidades en un juego de deducción social (como los de "encuentra al impostor"), en español y en el navegador:

- Robots de mantenimiento cuidan el data center de una empresa, pero **uno es un hacker infiltrado** que sabotea y secuestra sesiones.
- Los admins resuelven **tareas reales simplificadas**: reglas de firewall, comandos en una terminal Linux, cables por VLAN, `ping`/`nslookup`, respaldos, rotación de credenciales y revisión de phishing.
- Cada acción deja una línea en el **log de red**. En las reuniones todos leen ese log, discuten en el chat y votan a quién despedir.
- El hacker solo deja **parte de su IP** (`10.0.1.4*`) y siempre hay 2 o 3 robots que la comparten: hay que cruzar pistas como un analista de un SOC, no adivinar.
- Al final, una **pantalla educativa** explica qué líneas del log delataban al hacker y repasa los correos de phishing de la partida.

| Modo | De qué trata |
|---|---|
| 🏢 **Visita guiada** | Tutorial de un jugador: entras como visitante (con gafete y torniquete) y un guía te lleva por 14 paradas del site: NOC/SOC, firewall, MDF, sala fría, UPS, planta de emergencia y respaldos. |
| 🕵️ **Intruso** | El modo principal: encuentra al hacker leyendo los logs y despídelo en la votación antes de que comprometa 3 servidores. |
| 🛡️ **Defensa** | Cooperativo: todos son admins y resisten oleadas de ataques de internet (fuerza bruta contra SSH, puerto 23 abierto, phishing…). |

<p align="center">
  <img src="docs/capturas/inicio.jpg" alt="Pantalla de inicio con los tres modos" width="49%" />
  <img src="docs/capturas/mapa.jpg" alt="Mapa de áreas del centro de datos" width="49%" />
</p>

## Por qué destaca

- **Aprender haciendo, no leyendo.** Cada mecánica es una habilidad real de ciberseguridad o de operación de un centro de datos, y el juego explica la respuesta cuando te equivocas.
- **Deducción basada en evidencia.** El log es la mecánica central: IP parcial, tareas registradas, `[LOG PURGED]` cuando el hacker borra sus huellas y tareas falsas que no dejan registro.
- **Multijugador en tiempo real y 100 % serverless.** API Gateway WebSocket + Lambda + DynamoDB, sin servidores encendidos: si nadie juega, el costo es casi cero, y escala por sala.
- **Servidor autoritativo.** Tareas, votos, secuestros y sabotajes se validan en Lambda (con un candado por sala en DynamoDB), así que el cliente no puede hacer trampa.
- **Se siente como un juego.** Mundo 3D low-poly modelado con scripts de Blender, ciclo de día y noche, cinemáticas, bots que caminan, trabajan y opinan en la reunión, y movimiento fluido entre jugadores (interpolación con la hora de cada posición).
- **Ingeniería completa.** Infraestructura como código (SAM), despliegue automático desde GitHub (Amplify), panel y alarma en CloudWatch, presupuesto en AWS Budgets y más de 20 pruebas automáticas que juegan partidas completas (también contra el código de DynamoDB).

> Todas las tareas, comandos y sabotajes son **simulados** dentro del juego; no interactúan con sistemas reales.

## Cómo jugar

| Tecla | Acción |
|---|---|
| `WASD` / flechas | Moverse |
| `E` | Interactuar (tareas, sabotajes, botón de emergencia, fichas «¿Sabías que?») |
| `R` | Reportar a un robot desconectado en el piso (convoca reunión) |
| `M` | Abrir o cerrar el mapa de áreas |
| `T` | Sacar o guardar la tablet (controles y «¿Sabías que?») |
| `N` | Poner o silenciar la música (también con el botón de la nota, en el menú y en la tablet) |
| `V` | Cambiar entre vista isométrica y primera persona (en primera persona: clic para mirar con el ratón, `Esc` lo suelta) |
| `Esc` | Cerrar ventanas y saltar animaciones |
| `Q` | Secuestrar sesión a distancia (hacker): abre la lista de robots |
| `1` `2` `3` `5` `6` `7` | Sabotajes (hacker) |
| `4` | Borrar logs (hacker) |
| `8` | Fingir una tarea en el log (hacker) |

## Arquitectura en AWS

![Arquitectura en AWS](docs/arquitectura.svg)

Todo es serverless y vive en **us-east-2 (Ohio)**; si nadie juega, no hay nada encendido.

| Servicio | Para qué |
|---|---|
| **AWS Amplify Hosting** | Publica la página. Está conectado a este repo: cada push a `main` compila `client/` con [`amplify.yml`](amplify.yml) y la publica sola. |
| **Amazon API Gateway (WebSocket)** | Mantiene la conexión en vivo con cada jugador (`$connect`, `$disconnect`, `$default`), con tope de mensajes por segundo. |
| **AWS Lambda** (Node.js 22, arm64) | Servidor autoritativo: valida tareas, votos, secuestros y sabotajes, decide quién gana y mueve a los bots. Son los mismos handlers que corren en local. |
| **Amazon DynamoDB** | Tabla única con salas, jugadores, logs de red y votos; candado por sala para mensajes simultáneos y TTL que borra las salas viejas. |
| **Amazon CloudWatch** | Logs de la Lambda, panel `intruso-prod` (mensajes, tiempos de respuesta, errores, DynamoDB) y alarma de errores. |
| **AWS Budgets** | Aviso si el gasto del mes pasa de 1 USD. |
| **AWS SAM / CloudFormation** | Infraestructura como código: [`infra/template.yaml`](infra/template.yaml) crea todo el backend con un `sam deploy`. |

Cómo desplegar, qué hay creado y cuánto cuesta: [infra/DESPLIEGUE.md](infra/DESPLIEGUE.md).

<details>
<summary><b>Todo lo que tiene el juego</b></summary>

- Pantalla de bienvenida y menú para elegir modo. En la sala de espera el host puede cambiar entre Intruso y Defensa, y cualquiera puede **salir** de la sala (a mitad de partida pide confirmar) y volver al menú.
- Exterior del site: calle, banquetas, barda perimetral con caseta y torniquete, estacionamiento, condensadoras del aire acondicionado, planta de emergencia y un parque con árboles.
- **Ciclo de día y noche** (un día completo dura 25 min): de día sol, cielo azul y nubes; de noche cielo estrellado y luna low-poly, con postes y luces encendidas. El sol no atraviesa el techo: adentro alumbran las lámparas.
- Vista isométrica o en primera persona (tecla `V`).
- Salas de un centro de datos real: Recepción, Oficina, NOC / SOC, MDF / Red, Sala fría (dos filas de racks con pasillo frío, piso técnico y aires de precisión) Respaldos, Energía (UPS y tablero de transferencia, con la planta de emergencia afuera) y la **Bóveda de credenciales** (zona de alta seguridad detrás de MDF / Red, con cajas fuertes digitales, HSM y lector de gafete).
- Fichas «¿Sabías que?»: con `E` sobre cualquier equipo (rack, CRAC, UPS, torniquete…) aparece qué es, en corto y en detalle.
- Lobby con código de sala, multijugador en tiempo real (WebSocket) y bots que completan la sala hasta 4.
- 10 tareas: firewall, reiniciar servicio, cables por VLAN, ping/nslookup, respaldo, revisar phishing, **bóveda de credenciales** (rotar una llave sin tirar el servicio o revocar el permiso que sobra) y 3 en una **terminal Linux** donde se escriben comandos (disco lleno con `journalctl`, minero de criptomonedas con `top`/`kill`, cron malicioso con `crontab`).
- 6 sabotajes / ataques: tumbar la web, phishing, puerto 23 abierto, **falla de refrigeración** (la sala fría se calienta hasta 35 °C), **dispositivo intruso** escondido en un rack (hay que buscarlo rack por rack) y **fuerza bruta contra SSH** (leer `auth.log` y bloquear la IP).
- Pantalla del NOC en vivo con temperatura, energía, servidores comprometidos y alertas.
- Hacker: **secuestrar sesión a distancia** (elige a cualquier robot de una lista; la víctima cae desconectada al piso y pasa a espectador), sabotajes, borrar logs (deja `[LOG PURGED]`) y fingir tareas.
- **IP parcial:** en el log, el secuestro y los sabotajes del hacker solo muestran la decena de su IP (`10.0.1.4*`), y siempre hay 2 o 3 robots que la comparten. Hay que cruzarla con las tareas registradas, los cuartos y los borrados.
- **Espectadores:** los eliminados siguen viendo la partida y en las reuniones escriben en un chat de eliminados 👻 que solo leen otros eliminados.
- **Se ve qué hay que hacer:** tus tareas pendientes brillan en dorado con su nombre y los ataques en rojo; al acercarte, cada equipo dice qué es.
- **Nombres simples:** en el log, el chat y los votos sales con tu apodo, y los bots son Bot 1, Bot 2…
- **Terminal con ayuda:** junto a la consola aparecen 3 comandos posibles; solo uno resuelve la falla.
- **Mapa de áreas** (`M` o botón 🗺️) con los cuartos, las puertas, los servidores y tu posición.
- **Phishing variado** (`server/game/phishing.js`): soporte técnico falso con urgencia (spear phishing), alertas de bloqueo falsas, fraude del director, adjuntos `.exe`/`.docm`, paquetería con enlace acortado y documentos compartidos falsos, con dominios parecidos (typosquatting como `intrus0-it.com` o `lntruso.com`). Al marcar los correos se resaltan las pistas de cada uno y se explica por qué; la pantalla final repasa los correos de phishing de la partida.
- Animaciones (se saltan con un botón o `Esc`): en el lobby los robots esperan en la parada y el **camión** los lleva al centro de datos; al expulsar a alguien un **tornado** se lo lleva y dice si era el hacker; y al final una escena según quién ganó. Mientras duran, el servidor pausa la partida.
- Reuniones con log de red, chat y votación (nadie se vota a sí mismo ni a un desconectado; si hay **empate** todos ven una balanza animada y nadie sale). Pantalla final con las pistas que delataban al hacker, y los eliminados como **caja de cartón con papeles** y su nombre.
- Música de fondo en loop, a volumen bajo: baja más en las reuniones, se calla al cambiar de pestaña y recuerda si la silenciaste.
- Movimiento fluido entre jugadores: cada posición viaja con su hora y los demás la dibujan 140 ms en el pasado, deslizándose entre dos posiciones recibidas.
- Bots que caminan, hacen tareas, arreglan sabotajes, reportan y opinan en la reunión con una heurística que razona sobre el log.

Pendiente: bots con Amazon Bedrock (se recortó; ver [PROYECTO.md §2.7](PROYECTO.md#27-bots)) y más sonidos.

</details>

## Correr en local

Requiere Node.js 22 o más reciente. Sin Docker: `server/local/devServer.js` imita a API Gateway WebSocket y llama a los mismos handlers que irán a Lambda, con una base de datos en memoria.

```bash
npm --prefix server install
npm --prefix client install

npm --prefix server run dev   # ws://localhost:8080
npm --prefix client run dev   # http://localhost:5173
```

Abre `http://localhost:5173`, crea una sala y presiona **Iniciar partida** (se completa con bots). Para jugar con otras personas en tu red, compárteles `http://<tu-ip>:5173/?sala=CÓDIGO`.

### Compartir la demo por internet (túnel)

Para que alguien fuera de tu red pruebe la demo sin desplegar a AWS. La página y el WebSocket salen por el mismo puerto (Vite reenvía `/ws` al servidor del juego), así que basta un túnel.

1. Instala [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) una sola vez (en Windows: `winget install --id Cloudflare.cloudflared`).
2. En una terminal, el servidor del juego: `npm --prefix server run dev`
3. En otra, la versión compilada para compartir (puerto 4173): `npm --prefix client run share`
4. En otra, el túnel: `cloudflared tunnel --url http://localhost:4173`
5. Comparte el enlace `https://….trycloudflare.com` que aparece en la terminal. Para cerrarlo, `Ctrl+C` en las terminales.

No pide cuenta. El enlace cambia cada vez, funciona solo mientras tu PC y las tres terminales sigan abiertas, y cualquiera que lo tenga puede entrar.

Pruebas automáticas (juegan partidas completas contra el servidor local; la segunda usa el código de DynamoDB sobre una base falsa):

```bash
npm --prefix server test
npm --prefix server run test:dynamo
```

## Estructura del repositorio

```
Videogame/
├── amplify.yml              # compilación de la página en Amplify (cada push a main)
├── client/                  # Frontend (Vite + Three.js)
│   ├── index.html
│   ├── vite.config.js       # en local reenvía /ws al servidor del juego
│   ├── src/
│   │   ├── main.js          # juego, red y bucle principal
│   │   ├── style.css        # estilos de la interfaz
│   │   ├── scene/           # mapa, edificio, exterior, cielo, cámaras y carga de .glb
│   │   ├── player/          # controles, robot y jugadores remotos (interpolación)
│   │   ├── net/             # cliente WebSocket
│   │   ├── ui/              # lobby, HUD, tareas, reunión, mapa, cinemáticas, visita guiada
│   │   └── data/            # fichas «¿Sabías que?» y paradas de la visita
│   └── public/              # modelos .glb, sonidos y logo
├── server/                  # backend (Node.js 22): los mismos handlers en local y en Lambda
│   ├── lambda.js            # entrada de Lambda (API Gateway + DynamoDB + candado por sala)
│   ├── handlers/            # connect, disconnect, router, partida, bots, envíos
│   ├── game/                # reglas puras: tareas, sabotajes, logs, votos, bóveda, phishing, rutas
│   ├── ai/                  # heuristic.js: lo que dicen y votan los bots
│   ├── db/                  # memory.js (local) y dynamo.js (AWS), misma interfaz
│   ├── local/               # servidor local que imita a API Gateway, DynamoDB falso, prueba rápida
│   └── test/                # partidas completas automáticas
├── infra/
│   ├── template.yaml        # AWS SAM: API, Lambda, DynamoDB, CloudWatch y presupuesto
│   └── DESPLIEGUE.md        # cómo desplegar y qué hay en AWS
├── assets/blender/          # .blend, scripts que generan los modelos y vista previa del site
├── docs/
│   ├── arquitectura.svg     # diagrama de arquitectura en AWS
│   └── capturas/            # capturas del juego para el README
├── PROYECTO.md
└── README.md
```

## Créditos

- Hecho por el equipo **SANDA** ([Sanda-FS](https://github.com/Sanda-FS)) para AWS desde Cero 2026.
- Modelos 3D: propios, generados con scripts de Blender (`assets/blender/`).
- Íconos del diagrama: [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/), paquete oficial de AWS.
- Librerías: [Three.js](https://threejs.org) y [Vite](https://vite.dev) (licencia MIT).
- Tipografías: Bai Jamjuree e IBM Plex Sans / Mono, de [Google Fonts](https://fonts.google.com) (SIL Open Font License).
- Música de fondo (de uso libre): `client/public/sounds/musica-fondo.ogg` (y su copia `.m4a` para Safari).
- Sonido del obturador de la cámara del gafete: `client/public/sounds/camera-shutter.mp3`.
- Los correos de phishing, dominios, IPs y empresas del juego son ficticios.
