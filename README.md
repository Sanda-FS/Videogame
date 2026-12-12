# Intruso en la Red

Juego web multijugador 3D low-poly de deducción social: robots de mantenimiento cuidan el data center de una empresa, pero uno es un **hacker infiltrado**. Para descubrirlo hay que **leer los logs de la red**.

Proyecto para el hackathon **AWS desde Cero** (Código Facilito, Reto 4: Videojuegos). El diseño completo está en [PROYECTO.md](PROYECTO.md).

> Todas las tareas, comandos y sabotajes son **simulados** dentro del juego; no interactúan con sistemas reales.

## Estado actual

Demo local jugable de principio a fin:

- Lobby con código de sala, multijugador en tiempo real (WebSocket) y bots que completan la sala hasta 4.
- 6 tareas (firewall, reiniciar servicio, cables por VLAN, ping/nslookup, respaldo, revisar phishing).
- Hacker: secuestrar sesión, 3 sabotajes y borrar logs (deja `[LOG PURGED]`).
- Reuniones con log de red, chat y votación; pantalla final con las pistas que delataban al hacker.
- Bots que caminan, hacen tareas, arreglan sabotajes, reportan y opinan en la reunión (heurística; Bedrock pendiente).

Pendiente: despliegue en AWS (Lambda + API Gateway WebSocket + DynamoDB + Amplify) y bots con Amazon Bedrock.

## Cómo jugar

| Tecla | Acción |
|---|---|
| `WASD` / flechas | Moverse |
| `E` | Interactuar (tareas, sabotajes, botón de emergencia) |
| `R` | Reportar a un robot congelado |
| `Q` | Secuestrar sesión (hacker) |
| `1` `2` `3` | Sabotajes (hacker) |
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
client/          Vite + Three.js (escena, UI, red)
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
