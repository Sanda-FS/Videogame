# Intruso en la Red

Juego web multijugador 3D low-poly de deducción social: robots de mantenimiento cuidan el data center de una empresa, pero uno es un **hacker infiltrado**. Para descubrirlo hay que **leer los logs de la red**.

Proyecto para el hackathon **AWS desde Cero** (Código Facilito, Reto 4: Videojuegos). El diseño completo está en [PROYECTO.md](PROYECTO.md).

> Todas las tareas, comandos y sabotajes son **simulados** dentro del juego; no interactúan con sistemas reales.

## Estado actual

Demo local jugable de principio a fin, con **3 modos**:

| Modo | De qué trata |
|---|---|
| 🏢 **Visita guiada** | Llegas caminando desde la banqueta, en la caseta de vigilancia entregas tu identificación y el guardia te da un **gafete de visitante** con tu nombre, la foto de tu robot y el motivo de tu visita. Cruzas el torniquete de la barda y en recepción te piden el gafete y el motivo: si coinciden, te dicen «Aceptado, adelante» y el gafete abre las puertas del recorrido. Luego un guía te lleva por la oficina, NOC/SOC, firewall, MDF, sala fría (pasillo frío, piso técnico, aire de precisión), UPS, planta de emergencia y respaldos: 14 paradas, cada una con una explicación corta y otra detallada. Es para un jugador, sin servidor, y sirve de tutorial. |
| 🕵️ **Intruso** | El modo original: uno de los robots es un hacker que sabotea desde dentro; hay que descubrirlo leyendo los logs. |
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
- Hacker: secuestrar sesión, sabotajes y borrar logs (deja `[LOG PURGED]`).
- **Phishing variado** (`server/game/phishing.js`): soporte técnico falso con urgencia (spear phishing), alertas de bloqueo falsas, fraude del director, adjuntos `.exe`/`.docm`, paquetería con enlace acortado y documentos compartidos falsos, con dominios parecidos (typosquatting como `intrus0-it.com` o `lntruso.com`). Al marcar los correos se resaltan las pistas de cada uno y se explica por qué; la pantalla final repasa los correos de phishing de la partida.
- Animaciones (se saltan con un botón o `Esc`): en el lobby los robots esperan en la parada y el **camión** los lleva al centro de datos; al expulsar a alguien un **tornado** se lo lleva y dice si era el hacker; y al final una escena según quién ganó. Mientras duran, el servidor pausa la partida.
- Reuniones con log de red, chat y votación; pantalla final con las pistas que delataban al hacker.
- Bots que caminan, hacen tareas, arreglan sabotajes, reportan y opinan en la reunión (heurística; Bedrock pendiente).

Pendiente: despliegue en AWS (Lambda + API Gateway WebSocket + DynamoDB + Amplify), bots con Amazon Bedrock y sonidos.

## Cómo jugar

| Tecla | Acción |
|---|---|
| `WASD` / flechas | Moverse |
| `E` | Interactuar (tareas, sabotajes, botón de emergencia, fichas «¿Sabías que?») |
| `R` | Reportar a un robot congelado |
| `Q` | Secuestrar sesión (hacker) |
| `1` `2` `3` `5` `6` `7` | Sabotajes (hacker) |
| `4` | Borrar logs (hacker) |
| `V` | Cambiar entre vista isométrica y primera persona (en primera persona: clic para mirar con el ratón, `Esc` lo suelta) |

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

Pruebas automáticas (juegan partidas completas contra el servidor local):

```bash
npm --prefix server test
```

## Estructura

```
client/          Vite + Three.js
  src/scene/     Mapa, edificio, exterior, cielo, cámaras y carga de modelos
  src/ui/        Bienvenida, lobby, HUD, tareas, reuniones, visita guiada y gafete
  src/data/      Textos de las fichas «¿Sabías que?» y paradas de la visita
  src/player/    Controles, robots y jugadores remotos
  src/net/       Cliente WebSocket
  public/models/ Modelos .glb (robot y props)
server/
  handlers/      Handlers de WebSocket (los mismos que irán a Lambda)
  game/          Reglas puras: tareas, sabotajes, logs, navegación de bots
  ai/            Lo que dicen y votan los bots (heurística; Bedrock después)
  db/            Base de datos en memoria (misma interfaz que tendrá DynamoDB)
  local/         Servidor local que imita a API Gateway
  test/          Pruebas de partidas completas
assets/blender/  Archivos .blend y scripts que generan los modelos
```
