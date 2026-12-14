# Intruso en la Red

Juego web multijugador 3D low-poly de deducción social: robots de mantenimiento cuidan el data center de una empresa, pero uno es un **hacker infiltrado**. Para descubrirlo hay que **leer los logs de la red**.

Proyecto para el hackathon **AWS desde Cero** (Código Facilito, Reto 4: Videojuegos). El diseño completo está en [PROYECTO.md](PROYECTO.md).

**▶ Jugar en línea: https://main.d2fmunpaysxlhp.amplifyapp.com** (sin instalar nada; basta 1 persona, la sala se completa con bots).

> Todas las tareas, comandos y sabotajes son **simulados** dentro del juego; no interactúan con sistemas reales.

## Qué tiene

Juego completo y desplegado en AWS, con **3 modos**:

| Modo | De qué trata |
|---|---|
| 🏢 **Visita guiada** | Llegas caminando desde la banqueta, en la caseta de vigilancia entregas tu identificación y el guardia te da un **gafete de visitante** con tu nombre, la foto de tu robot y el motivo de tu visita. Cruzas el torniquete de la barda y en recepción te piden el gafete y el motivo: si coinciden, te dicen «Aceptado, adelante» y el gafete abre las puertas del recorrido. Luego un guía te lleva por la oficina, NOC/SOC, firewall, MDF, sala fría (pasillo frío, piso técnico, aire de precisión), UPS, planta de emergencia y respaldos: 14 paradas, cada una con una explicación corta y otra detallada. Es para un jugador, sin servidor, y sirve de tutorial. |
| 🕵️ **Intruso** | El modo original: uno de los robots es un hacker que sabotea desde dentro y secuestra sesiones a distancia; hay que descubrirlo leyendo los logs y despedirlo en la votación. |
| 🛡️ **Defensa** | Todos son admins y cooperan contra ataques externos (actor `INTERNET`) que llegan en oleadas cada vez más seguidas. Ganan si resisten el turno; pierden si comprometen 3 servidores o vence un ataque crítico. |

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
- **Mapa de áreas** (`M` o botón 🗺️) con los cuartos, las puertas, los servidores y tu posición.
- **Phishing variado** (`server/game/phishing.js`): soporte técnico falso con urgencia (spear phishing), alertas de bloqueo falsas, fraude del director, adjuntos `.exe`/`.docm`, paquetería con enlace acortado y documentos compartidos falsos, con dominios parecidos (typosquatting como `intrus0-it.com` o `lntruso.com`). Al marcar los correos se resaltan las pistas de cada uno y se explica por qué; la pantalla final repasa los correos de phishing de la partida.
- Animaciones (se saltan con un botón o `Esc`): en el lobby los robots esperan en la parada y el **camión** los lleva al centro de datos; al expulsar a alguien un **tornado** se lo lleva y dice si era el hacker; y al final una escena según quién ganó. Mientras duran, el servidor pausa la partida.
- Reuniones con log de red, chat y votación (nadie se vota a sí mismo ni a un desconectado; si hay **empate** todos ven una balanza animada y nadie sale). Pantalla final con las pistas que delataban al hacker, y los eliminados como **caja de cartón con papeles** y su nombre.
- Movimiento fluido entre jugadores: cada posición viaja con su hora y los demás la dibujan 140 ms en el pasado, deslizándose entre dos posiciones recibidas.
- Bots que caminan, hacen tareas, arreglan sabotajes, reportan y opinan en la reunión con una heurística que razona sobre el log.

Pendiente: bots con Amazon Bedrock (se recortó; ver [PROYECTO.md §2.7](PROYECTO.md#27-bots)) y más sonidos.

## Cómo jugar

| Tecla | Acción |
|---|---|
| `WASD` / flechas | Moverse |
| `E` | Interactuar (tareas, sabotajes, botón de emergencia, fichas «¿Sabías que?») |
| `R` | Reportar a un robot desconectado en el piso (convoca reunión) |
| `M` | Abrir o cerrar el mapa de áreas |
| `T` | Sacar o guardar la tablet (controles y «¿Sabías que?») |
| `V` | Cambiar entre vista isométrica y primera persona (en primera persona: clic para mirar con el ratón, `Esc` lo suelta) |
| `Esc` | Cerrar ventanas y saltar animaciones |
| `Q` | Secuestrar sesión a distancia (hacker): abre la lista de robots |
| `1` `2` `3` `5` `6` `7` | Sabotajes (hacker) |
| `4` | Borrar logs (hacker) |
| `8` | Fingir una tarea en el log (hacker) |

## En AWS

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

## Estructura

```
amplify.yml      Compilación de la página en Amplify (cada push a main)
client/          Vite + Three.js
  src/scene/     Mapa, edificio, exterior, cielo, cámaras y carga de modelos
  src/ui/        Bienvenida, lobby, HUD, tareas, reuniones, mapa, cinemáticas, visita guiada y gafete
  src/data/      Textos de las fichas «¿Sabías que?» y paradas de la visita
  src/player/    Controles, robots y jugadores remotos (interpolación)
  src/net/       Cliente WebSocket
  public/        Modelos .glb, sonidos y logo
server/
  lambda.js      Entrada de AWS Lambda (API Gateway + DynamoDB)
  handlers/      Handlers de WebSocket (los mismos en local y en Lambda)
  game/          Reglas puras: tareas, sabotajes, logs, votos, bóveda, phishing, navegación de bots
  ai/            Lo que dicen y votan los bots (heurística)
  db/            Base en memoria (local) y DynamoDB (AWS), con la misma interfaz
  local/         Servidor local que imita a API Gateway, DynamoDB falso y prueba rápida
  test/          Pruebas de partidas completas
infra/           Plantilla de AWS SAM y guía de despliegue
docs/            Diagrama de arquitectura
assets/blender/  Archivos .blend y scripts que generan los modelos
```

## Créditos

- Hecho por el equipo **SANDA** ([Sanda-FS](https://github.com/Sanda-FS)) para AWS desde Cero 2026.
- Modelos 3D: propios, generados con scripts de Blender (`assets/blender/`).
- Íconos del diagrama: [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/), paquete oficial de AWS.
- Librerías: [Three.js](https://threejs.org) y [Vite](https://vite.dev) (licencia MIT).
- Tipografías: Bai Jamjuree e IBM Plex Sans / Mono, de [Google Fonts](https://fonts.google.com) (SIL Open Font License).
- Sonido del obturador de la cámara del gafete: `client/public/sounds/camera-shutter.mp3`.
- Los correos de phishing, dominios, IPs y empresas del juego son ficticios.
