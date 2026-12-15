# 🛰️ Intruso en la Red

> Juego web multijugador 3D low-poly de deducción social: robots de mantenimiento cuidan el data center de una empresa, pero uno es un **hacker infiltrado**. Para descubrirlo hay que **leer los logs de la red**.

**Hackathon:** AWS desde Cero (Código Facilito), Reto 4: Videojuegos
**Periodo:** 11 dic 2026, 17:00 → 14 dic 2026, 23:59 (UTC-6)
**Editor:** VS Code
**Demo en línea:** https://main.d2fmunpaysxlhp.amplifyapp.com

---

## 1. Objetivo

Hacer una experiencia multijugador en el navegador que sea divertida y que además enseñe **ciberseguridad básica**: leer logs, reconocer phishing, configurar un firewall y diagnosticar fallas de red. Todo corre sobre servicios serverless de AWS.

- **Vertical:** educación en ciberseguridad (registros de actividad, actividad inusual, phishing, puertos de red y respuesta a incidentes), con retos breves y una explicación al final de cada partida.

### Criterios del jurado y cómo los cubrimos

| Criterio | Peso | Cómo lo cubrimos |
|---|---|---|
| Uso de AWS | 35% | Amplify Hosting conectado a GitHub, API Gateway WebSocket, Lambda, DynamoDB, CloudWatch (logs, panel y alarma), Budgets, SAM / CloudFormation (IaC) |
| Impacto | 25% | Entrenamiento de ciberseguridad jugado en equipo, en español |
| Innovación | 25% | Deducción basada en logs reales con IP parcial; servidor autoritativo serverless; bots que razonan sobre la evidencia del log |
| Funcional / entregables | 15% | Demo en línea, repo público, README, diagrama, video < 5 min |

---

## 2. Gameplay

### 2.1 Flujo de partida (6–8 min)

1. **Lobby:** el jugador escribe un apodo y crea o se une a una sala con un código de 4 letras. La sala admite de 4 a 8 jugadores, y si faltan se completan con bots al empezar (el host también puede agregar o quitar bots en el lobby; basta 1 persona para jugar). Mientras esperan, los robots están en la **parada del camión** del personal, afuera de la barda. Ahí nadie se mueve hasta que el anfitrión inicia la partida.
2. **Llegada y roles:** al empezar, el camión recoge a los robots, los deja en la entrada del site y cruzan el torniquete (animación de ~6 s; se salta con un botón o `Esc`). Después se revela el rol: 1 hacker en secreto; los demás son admins. Mientras corre la animación el servidor pausa la partida (`pausedUntil`), así que saltarla no da ventaja.
3. **Fase de trabajo:** los admins hacen tareas y el hacker sabotea y finge que trabaja.
4. **Reunión:** se convoca con el botón de emergencia en la mesa de juntas o al encontrar a un robot desconectado en el piso (secuestrado).
5. **Discusión (60 s):** todos ven el **log de red** reciente y debaten en un **chat de texto** (solo activo durante la reunión, máximo 120 caracteres por mensaje). Los bots también escriben ahí.
6. **Votación (30 s):** se vota por un jugador o se salta. Nadie puede votar por sí mismo ni por un robot que ya se desconectó (su tarjeta desaparece para todos). Si hay empate (entre robots o contra «saltar»), todos ven la animación de la balanza y nadie sale. El más votado es expulsado: un **tornado** se lo lleva y se dice si era el hacker o un admin (~4.5 s, la partida se pausa igual que en la llegada).
7. Si nadie ha ganado, vuelve la fase de trabajo.
8. **Resultado y aprendizaje:** primero una escena corta según quién ganó (los admins festejan con confeti y el hacker desconectado a un lado, o el hacker se ríe frente a los racks en rojo), y luego se revela quién era el hacker y una **pantalla final educativa** explica las pistas clave de los logs que lo delataban (o que se pasaron por alto).

### 2.2 Condiciones de victoria

- **Admins ganan:** cuando terminan todas las tareas (las de los bots admins también cuentan) **o** expulsan al hacker.
- **Hacker gana:** cuando compromete **3 servidores**, **o** cuando un sabotaje crítico no se resuelve a tiempo, **o** cuando quedan muy pocos admins activos (despedidos por error o secuestrados): 2 con 5 admins o más al empezar; 1 en partidas chicas.

### 2.3 Roles

**Admin (robot de mantenimiento)**
- Hace sus 3 tareas asignadas.
- Arregla sabotajes.
- Reporta robots desconectados (en el piso) y convoca reuniones.

**Hacker**
- **Secuestrar sesión (remoto):** el hacker elige de una lista a cualquier robot activo, esté donde esté. La víctima queda eliminada: su robot cae desconectado al piso de su cuarto (los demás lo pueden reportar) y el jugador pasa a **espectador** (sin colisiones, tareas ni votos; en las reuniones solo escribe en el chat de eliminados). Compromete el servidor del cuarto de la víctima (ver tabla en 3.1); en la recepción y en energía, que no tienen servidor, solo la elimina. Un servidor ya comprometido no vuelve a contar. Enfriamiento de 45 s.
- **Sabotajes:** tienen un enfriamiento de 40 s; los tipos están en la sección 2.5.
- **Borrar logs:** elimina sus últimas 3 entradas, pero deja una línea `[LOG PURGED]` visible. Tiene un enfriamiento de 60 s.
- **Tareas falsas:** puede pararse en una tarea para fingir que trabaja, pero esto no genera un log de tarea completada.

### 2.4 Tareas (minijuegos en pantalla 2D sobre el 3D)

| ID | Cuarto | Tarea | Qué enseña |
|---|---|---|---|
| `T_RESTART` | Sala de servidores | Elegir el comando correcto para reiniciar el servicio caído (`systemctl restart nginx`) | Linux / servicios |
| `T_FIREWALL` | SOC | Bloquear el puerto sospechoso en una tabla de reglas | Firewall / puertos |
| `T_CABLES` | Cuarto de red | Conectar los cables del switch por color o VLAN | Redes físicas |
| `T_PING` | Cuarto de red | Con salidas de `ping` y `nslookup`, elegir la IP que falla | Diagnóstico de red |
| `T_BACKUP` | Respaldos | Ordenar los pasos de un respaldo | Buenas prácticas |
| `T_VAULT` | Bóveda | Una de dos, al azar. **Rotar una credencial**: elegir la que se filtró, venció o usó una IP desconocida y poner los pasos en el orden que no tira el servicio (generar → actualizar servicios → probar → revocar la vieja). **Permiso fuera de lugar**: revocar el acceso que sobra sin quitar uno que sí se necesita. Si fallas, te dice qué se hubiera roto | Gestión de secretos / mínimo privilegio |
| `T_PHISH_CHECK` | Oficina | Revisar 3 correos y marcar cada uno como phishing o legítimo. Al enviar se resaltan las pistas de cada correo; si fallas uno, llegan correos nuevos | Phishing |

> Todas las tareas, comandos y sabotajes son **simulados** dentro del juego; no interactúan con sistemas reales.

### 2.5 Sabotajes

| ID | Efecto | Cómo se arregla | Tiempo límite |
|---|---|---|---|
| `S_WEB_DOWN` | Cae el servidor web; luces rojas en todo el mapa | 2 admins en consolas distintas a la vez | 45 s (crítico) |
| `S_PHISHING` | Llega un correo falso a todos, elegido de un banco de correos variados (`server/game/phishing.js`) | Cualquier admin lo reporta en la terminal de la oficina | 60 s |
| `S_PORT_OPEN` | Se abre el puerto 23 (telnet) en el firewall | Cerrar la regla en el SOC | 50 s (crítico) |

- **Dónde se arreglan:** `S_WEB_DOWN` en las dos consolas de la sala de servidores (rack `SRV-WEB` y terminal de `T_RESTART`), sostenidas por **dos robots distintos** a la vez (cada uno solo puede sostener una); `S_PORT_OPEN` en la terminal del firewall o en `FW-01`, bloqueando la regla de telnet; `S_PHISHING` en la terminal de correo de la oficina o en `SRV-MAIL`, marcándolo como phishing.
- **Si se vence:** un sabotaje crítico da la victoria al hacker. Si nadie reporta el phishing, el hacker roba credenciales y **compromete `SRV-MAIL`** (cuenta para los 3 servidores).
- Solo puede haber un sabotaje a la vez. Mientras hay uno crítico, el botón de emergencia no funciona; reportar a un robot desconectado sí, y la reunión cancela el sabotaje.
- El enfriamiento de 40 s empieza cuando termina el sabotaje.
- Cada sabotaje deja en el log una línea `BOT-???` con la IP **parcial** del hacker (igual que el secuestro): es una pista.
- Aviso para todos con cuenta regresiva; `S_WEB_DOWN` pone en rojo las luces de todo el mapa y los otros, las de sus consolas.

### 2.6 Logs de red (mecánica central)

Cada acción relevante genera una línea:

```
19:04:12  BOT-ROJO   10.0.1.12 → SRV-WEB    ssh login OK
19:04:30  BOT-AZUL   10.0.1.15 → SW-CORE    task T_CABLES done
19:04:38  BOT-VERDE  10.0.1.18 → CUARTO-RED enter
19:04:41  BOT-???    10.0.1.4* → SW-CORE    session hijack
19:04:55  [LOG PURGED]
```

- **Logs de movimiento:** cada vez que un robot cambia de cuarto, el servidor genera una línea `enter` con su nombre, IP y cuarto (lo detecta cuando `move` trae un `room` distinto al último guardado).
- La línea de `session hijack` aparece **sin autor real** (`BOT-???`) y con la IP **parcial**: solo la decena (`10.0.1.4*`). Al empezar, las IP se reparten en parejas (o tríos) que comparten la decena, así que la IP apunta a 2–3 sospechosos y hay que cruzarla con otras pistas (tareas registradas, cuartos, borrados). Así no se resuelve de inmediato.
- Los admins deducen al hacker cruzando la evidencia: quién estaba en ese cuarto según los logs de movimiento, y quién no tiene tareas registradas.
- Otras contradicciones que delatan al hacker: un robot que aparece en un cuarto donde no podía estar y accesos relacionados con un sabotaje (justo antes o durante).
- Borrar logs nunca elimina toda la evidencia: la línea `[LOG PURGED]` funciona como **alerta de auditoría** y deja un hueco en la línea de tiempo que también se puede investigar.
- "Sus últimas 3 entradas" son las 3 líneas más recientes del hacker (movimientos, secuestros o sabotajes; el servidor sabe cuáles son suyas aunque la IP salga parcial).

### 2.7 Bots

- Los bots se mueven entre cuartos con reglas simples (waypoints): pasan por las puertas y rodean la mesa de juntas.
- **Bot admin:** va a sus consolas y tarda 10–16 s en cada tarea; entre tarea y tarea a veces da una vuelta. Si hay un sabotaje deja todo y va a arreglarlo (en `S_WEB_DOWN` cada bot elige la consola libre). Si ve a un robot desconectado en el piso de su cuarto, lo reporta.
- **Bot hacker:** secuestra a distancia cuando se le recarga (prefiere víctimas de otro cuarto), sabotea al azar, borra sus huellas y finge tareas.
- Un **bot admin** completa sus tareas de verdad (tarda un tiempo en cada una y genera su log). Un **bot hacker** solo finge, igual que un hacker humano.
- **En la reunión** cada bot decide qué decir y por quién votar con una heurística (`server/ai/heuristic.js`) que corre dentro de la misma Lambda, sin llamadas externas: un admin busca qué robots tienen una IP que empieza como la del incidente y, entre ellos, vota al que tenga menos tareas registradas (si está muy parejo, a veces salta). El bot hacker culpa al otro robot con su misma decena de IP, o a quien entró al cuarto del incidente.
- **Mejora pendiente: Amazon Bedrock.** El plan era que una Lambda mandara a Bedrock el log reciente y el rol del bot, y que respondiera en JSON (con la heurística como respaldo si fallaba o tardaba más de 4 s):
  ```json
  { "message": "BOT-VERDE entró al cuarto de red justo antes del hijack a SW-CORE.", "vote": "BOT-VERDE" }
  ```
  No entró en la entrega: el acceso a Bedrock en la cuenta de plan gratuito quedó en duda y se recortó como estaba previsto (sección 6). El banco de phishing también quedó escrito a mano en vez de pre-generado.

---

## 3. Mundo 3D

- **Estilo:** oficina corporativa low-poly con colores claros, iluminación suave y acentos de color por equipo.
- **Cámara:** isométrica, sigue al jugador.
- **Controles:** `WASD` para moverse, `E` para interactuar (tareas, sabotajes y botón de emergencia), `R` para reportar, `M` para el mapa de áreas, `Q` para secuestrar sesión (abre la lista de robots), y para el hacker `1`–`3` sabotajes y `4` borrar logs (también con botones en su panel).
- **Mapa de áreas (`M` o botón 🗺️):** plano con los nombres de los cuartos, sus puertas y un marcador con tu posición. No pausa nada ni bloquea mensajes del servidor; se cierra solo al empezar una reunión.
- **Pantalla final:** los robots eliminados (despedidos o secuestrados) aparecen como una **caja de cartón con papeles** y su nombre de usuario.
- **Colores de estado** (sobre el tema claro, en HUD, luces y logs):
  - Turquesa `#39D6C3`: actividad normal.
  - Ámbar `#FFB84D`: advertencias.
  - Coral `#F36B6B`: incidentes críticos.
- **Accesibilidad:** el color nunca va solo; cada estado lleva también un icono o una etiqueta. Logs, tareas activas y alertas con buen contraste y fáciles de leer.
- **Interfaz responsiva:** lobby, HUD, reunión y votación se adaptan a distintos tamaños de pantalla.

### 3.1 Mapa (8 cuartos)

```
       patio de la planta de emergencia
             ┌─────────────┬────────────┐
             │   ENERGÍA   │   BÓVEDA   │
┌────────────┼─────┤ ├─────┼──────┤ ├───┤
│  RESPALDOS │   SALA DE   │  CUARTO DE │
│            │  SERVIDORES │    RED     │
├────────────┴──────┬──────┴────────────┤
│      OFICINA      │       SOC /       │
│ (spawn + juntas)  │     FIREWALL      │
├────────┤ ├────────┼───────────────────┘
│     RECEPCIÓN     │
└────────┤ ├────────┘
      entrada principal
```

Se entra al edificio por la recepción y de ahí se pasa a la oficina. En las partidas la entrada principal está cerrada; la recepción se puede recorrer y sale en los logs de movimiento, pero no tiene servidor. El cuarto de energía (UPS y tablero de transferencia) está detrás de la sala de servidores, con la planta de emergencia afuera; tampoco tiene servidor.

La **bóveda de credenciales** es la zona de alta seguridad: está detrás del cuarto de red y solo se entra desde ahí (junto a la puerta hay un lector de gafete con PIN). Adentro hay una pared de cajas fuertes digitales, cuya consola es la tarea `T_VAULT`, y el gabinete de los HSM, que guardan las llaves maestras. Ese gabinete es su servidor, `VAULT-HSM`. Los modelos salen de `assets/blender/build_vault.py`.

Los otros seis cuartos tienen un servidor que el hacker puede comprometer (necesita 3 de 6):

| Cuarto | Servidor |
|---|---|
| Oficina | `SRV-MAIL` |
| Sala de servidores | `SRV-WEB` |
| Cuarto de red | `SW-CORE` |
| SOC / Firewall | `FW-01` |
| Respaldos | `SRV-BACKUP` |
| Bóveda de credenciales | `VAULT-HSM` |

### 3.2 Assets

**Modelados en Blender** (exportar `.glb`, menos de 5 MB en total):
- `robot.glb`: dron o bot de mantenimiento con pantalla-cara. El color se cambia por código.
- `rack.glb`, `switch.glb`, `router.glb`, `terminal.glb` (escritorio + monitor).
- `mesa_juntas.glb`, `boton_emergencia.glb`.
- Piezas modulares: `piso.glb`, `pared.glb`, `puerta.glb`.

Al final todo el mundo 3D (edificio, exterior, muebles, equipos y robot) se genera con scripts de Blender (`assets/blender/build_*.py`); no se usaron modelos de terceros. El único recurso externo es un sonido de cámara, acreditado en el README.

---

## 4. Arquitectura AWS

Diagrama: [`docs/arquitectura.svg`](docs/arquitectura.svg). Todo vive en **us-east-2 (Ohio)**; los pasos y nombres exactos están en [`infra/DESPLIEGUE.md`](infra/DESPLIEGUE.md).

```
 GitHub (push a main) ──▶ AWS Amplify Hosting ── compila client/ con amplify.yml y lo publica
                                 │ HTTPS
 Navegador (Three.js + Vite) ◀───┘
        │ WSS
        ▼
 API Gateway (WebSocket)  $connect · $disconnect · $default  (tope 200 mensajes/s)
        │ invoca                       ▲ postToConnection (respuestas y avisos)
        ▼                              │
 AWS Lambda (Node.js 22, arm64, 512 MB) ── servidor autoritativo + bots (heurística)
        │ lee / escribe
        ▼
 Amazon DynamoDB  IntrusoGame-prod (bajo demanda, candado por sala, TTL)

 Amazon CloudWatch: logs de la Lambda (7 días), panel intruso-prod y alarma de errores
 AWS Budgets: aviso al pasar 1 USD al mes
 Infraestructura como código: AWS SAM → CloudFormation (stack intruso-sanda, infra/template.yaml)
```

### 4.1 Decisiones técnicas (argumento de innovación)

- **Servidor autoritativo serverless:** las acciones críticas (tareas, sabotajes, votos, hijack) se validan en Lambda, así que el cliente no puede hacer trampa.
- **Movimiento ligero:** el cliente manda su posición cada 100 ms, solo si se movió, con su hora. Los demás clientes lo dibujan ~140 ms en el pasado, deslizándolo entre dos posiciones recibidas, así se ve fluido aunque los mensajes lleguen irregulares. Lambda reenvía las posiciones y solo escribe en DynamoDB cuando cambia el cuarto (para generar el log `enter`) y, como mucho, una vez por segundo una posición aproximada para que los bots sepan dónde está cada quien.
- **Bots sin servidor encendido:** el host manda `tick` cada segundo y en cada tick Lambda avanza a los bots, vence sabotajes y cierra reuniones. La ruta de cada bot viaja una sola vez como `botPlan` (puntos con hora de llegada) y cada navegador la anima solo; los `enter` de los bots se registran con la hora real en que cruzan la puerta.
- **Sin servidores encendidos:** el costo es cero cuando nadie juega y escala por sala.
- **Bots sin servicios extra:** la heurística de los bots corre en la misma Lambda, así que no agrega latencia ni costo. Bedrock queda como mejora, con esta heurística de respaldo.
- **Candado por sala:** en Lambda llegan varios mensajes de la misma sala a la vez; cada uno toma un candado en DynamoDB (se vence solo a los 3 s). El movimiento no lo toma porque solo reenvía posiciones.
- **Despliegue continuo:** cada push a `main` publica la página (Amplify conectado a GitHub); el backend se publica con `sam deploy`.
- **Observabilidad:** panel de CloudWatch con mensajes por minuto, tiempos de respuesta, errores y uso de DynamoDB, más una alarma de errores y un presupuesto mensual.
- **Desarrollo local sin Docker:** `sam local` no soporta WebSocket, así que `server/local/devServer.js` imita a API Gateway: llama a los mismos handlers que irán a Lambda, con una base de datos en memoria (`server/db/memory.js`) que tiene la misma interfaz que tendrá la de DynamoDB. `npm --prefix server run dev` levanta el servidor y `npm --prefix server test` juega una partida completa automática.
- **Costo bajo:** antes de desplegar, revisar en la consola los servicios disponibles, el uso del Free Tier y el saldo de créditos. Para reducir consumo: partidas cortas, mensajes pequeños, límite de 8 jugadores por sala y borrado automático de salas terminadas (`ttl`). Los jugadores solo necesitan un navegador.

### 4.2 Modelo de datos (DynamoDB, tabla única `IntrusoGame`)

| PK | SK | Atributos |
|---|---|---|
| `ROOM#ABCD` | `META` | `status` (lobby/playing/meeting/ended), `hostId`, `hackerId`, `compromised[]`, `round`, `meeting` (`discussionEndsAt`, `votingEndsAt`, `botQueue[]` con lo que dirán y votarán los bots), `sabotage` (`type`, `deadline`, `data`, `answer`, `holds` de `S_WEB_DOWN`), `buttonReadyAt`, `initialAdmins`, `createdAt`, `ttl` |
| `ROOM#ABCD` | `PLAYER#<id>` | `nickname`, `color`, `label` (BOT-ROJO…), `ip`, `seat`, `isBot`, `role`, `tasks[]` (con la respuesta, que nunca sale del servidor), `frozenUntil` (quedó del congelamiento; ya siempre es 0), `down` (desconectado en el piso hasta la siguiente reunión), `hijackedAt`, `hijackReadyAt`, `sabotageReadyAt`, `wipeReadyAt`, `alive`, `room` (último cuarto, para los logs de movimiento), `x`/`z`/`posAt` (posición aproximada), `brain` (solo bots: modo, ruta y entradas pendientes), `connectionId` (vacío en los bots) |
| `ROOM#ABCD` | `LOG#<timestamp>#<id>` | `id`, `actor`, `ip`, `target`, `action`, `room`, `kind` (enter/task/hijack/sabotage/fix/purge/meeting/system) |
| `ROOM#ABCD` | `VOTE#<round>#<voterId>` | `targetId` |
| `CONN#<connectionId>` | `META` | `roomCode`, `playerId` |
| `PHISH` | `#<n>` | `from`, `subject`, `body`, `clues[]` |

`ttl` borra las salas automáticamente después de 2 horas.

### 4.3 Protocolo WebSocket

**Cliente → servidor** (`{ "action": "...", ...datos }`)

| action | datos |
|---|---|
| `createRoom` | `nickname` |
| `joinRoom` | `roomCode`, `nickname` |
| `startGame` | — (solo el host) |
| `move` | `x`, `z`, `rot`, `room` |
| `completeTask` | `taskId`, `answer` |
| `sabotage` | `type` |
| `fixSabotage` | `type`, `consoleId`, `answer` (en `S_WEB_DOWN` no hay respuesta: el cliente lo repite cada segundo mientras sostiene la consola) |
| `hijack` | `targetId` |
| `wipeLogs` | — |
| `callMeeting` | `reason` (`button` / `report`), `targetId` (el robot desconectado, si es `report`) |
| `vote` | `targetId` o `skip` (solo después de la discusión) |
| `chat` | `text` (máx. 120 caracteres, solo durante la reunión, como mucho 1 mensaje cada 0.7 s) |
| `meetingTimeout` | — (el cliente avisa que se acabó el tiempo de votación; el servidor cierra la reunión solo si de verdad terminó) |
| `returnToLobby` | — (solo el host, al terminar la partida) |
| `addBot` / `removeBot` | — (solo el host, en el lobby) |
| `tick` | — (solo el host, cada segundo: mueve a los bots, vence sabotajes y cierra reuniones) |

**Servidor → cliente**

| type | datos |
|---|---|
| `roomState` | `code`, `status`, `hostId`, `you` (tu id), `compromised`, `sabotage` (el activo o `null`), `players[]` (`id`, `nickname`, `label`, `color`, `isBot`, `x`, `z`, `rot`, `alive`, `down`, `hijacked`, `frozenUntil`); sin roles |
| `roleAssigned` | `role`, `tasks[]` (sin la respuesta; las del hacker van sin datos porque son falsas). Solo a ese jugador |
| `playerMoved` | `id`, `x`, `z`, `rot` |
| `taskResult` | `taskId`, `ok`, `reason`, `hold` (solo a quien la intentó; también responde a `fixSabotage`, con `taskId` = tipo de sabotaje) |
| `taskProgress` | `done`, `total` (barra de progreso global de tareas) |
| `hackerState` | `hijackReadyAt`, `sabotageReadyAt`, `wipeReadyAt`, `compromised` (solo al hacker, cada vez que cambian) |
| `botPlan` | `id`, `points[]` (`x`, `z`, `t`: ruta del bot con hora de llegada a cada punto) |
| `playerHijacked` | `id`, `x`, `z` (la víctima cae al piso y pasa a espectador) |
| `chatMessage` | `id`, `text` (humanos y bots) |
| `voteCast` | `voterId` (quién ya votó, no por quién) |
| `sabotageStarted` | `sabotage` (`type`, `label`, `hint`, `critical`, `room`, `consoles[]`, `deadline`, `data`: reglas del firewall o el correo falso; sin respuesta) |
| `sabotageEnded` | `sabotageType`, `fixed`, `by` (quién lo arregló), `compromised` |
| `meetingStarted` | `round`, `reason`, `calledBy`, `reportedId`, `logs[]` (con `kind`), `compromised`, `discussionEndsAt`, `votingEndsAt`, `positions[]` (todos vuelven a la mesa; un sabotaje activo se cancela); los mensajes de los bots llegan como `chatMessage` |
| `voteResult` | `expelledId` (o `null` si hubo empate o se saltó), `wasHacker`, `tie` (empate: todos ven la animación de la balanza y la partida se pausa 4 s), `counts` |
| `gameOver` | `winner`, `reason`, `hackerId`, `hackerLabel`, `hackerNickname`, `clues[]` (pistas para la pantalla final), `progress`, `compromised` |
| `error` / `notice` | `message` (`notice` es un aviso que no es error, como la confirmación de borrar logs) |

- Todos los mensajes con tiempos llevan `now` (hora del servidor) para que el cliente calcule la diferencia de reloj.
- El log **solo se ve en las reuniones** (en `meetingStarted`) y en las pistas finales, así que no se usa `logEntry` en vivo: investigar obliga a convocar una reunión.
- **Sin temporizadores en el servidor:** Lambda no puede esperar 60 s. Las fechas límite se guardan en DynamoDB y se comprueban cuando llega un mensaje. Los enfriamientos (`hijackReadyAt`, `sabotageReadyAt`…) se comparan con la hora, la votación empieza al pasar `discussionEndsAt`, y la reunión se cierra con `meetingTimeout`, con el `tick` del host o cuando ya votaron todos. Cerrarla no hace nada si ya estaba cerrada, así que no importa que dos clientes avisen a la vez.

---

## 5. Estructura del repositorio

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

---

## 6. Plan de trabajo

Estado al 14 dic 2026.

### Viernes 11 (noche)
- [x] Cuenta de AWS lista (plan gratuito, región us-east-2) con presupuesto mensual. *Bedrock no se probó: quedó fuera.*
- [ ] Repo en GitHub **público** (hoy es privado: hay que cambiarlo antes de entregar).
- [x] Modelos 3D en Blender exportados a `client/public/models/`.
- [x] Escena base con Vite + Three.js: mapa cargado, cámara isométrica y robot caminando con WASD.

### Sábado 12
- [x] `infra/template.yaml` con API Gateway WebSocket, Lambda y DynamoDB; `sam deploy`.
- [x] Lobby: crear y unirse a sala.
- [x] Movimiento sincronizado entre 2 pestañas (y fluido entre dispositivos).
- [x] Asignación de roles.
- [x] Tareas funcionando (10, más de las 3 planeadas).
- [x] Registro de logs.

### Domingo 13
- [x] Sabotajes (6, incluidos `S_WEB_DOWN`, `S_PORT_OPEN` y `S_PHISHING`).
- [x] Secuestro remoto con espectadores (reemplazó al congelamiento).
- [x] Reunión, panel de logs, votación y empate.
- [x] Condiciones de victoria.
- [x] Bots: movimiento por waypoints y heurística en la reunión.
- [ ] Bots con Bedrock (recortado, ver 2.7).
- [x] Banco de phishing variado (escrito a mano en vez de generado con Bedrock).

### Lunes 14 (entrega antes de 23:59)
- [x] Frontend desplegado en Amplify (conectado a GitHub) y backend en AWS.
- [ ] Probado con 3 o más personas reales en dispositivos distintos.
- [x] Pantalla final educativa (rol revelado + pistas) y tutorial (visita guiada).
- [ ] Sonidos de juego (solo hay el de la cámara del gafete).
- [x] README: descripción, cómo jugar, arquitectura, servicios AWS usados y créditos.
- [x] Diagrama de arquitectura en `docs/`.
- [x] Panel de CloudWatch, alarma de errores y presupuesto.
- [ ] Video de 3:30–4:00 (nunca más de 5:00): objetivo → demo → arquitectura AWS → fragmentos de código.
- [ ] Entrega por el canal oficial.

### Extras que entraron
- Modos **Visita guiada** (tutorial de un jugador) y **Defensa** (cooperativo contra ataques de internet).
- Bóveda de credenciales, terminal Linux, ciclo de día y noche, cinemáticas, mapa de áreas.

### Si falta tiempo, recortar en este orden
1. `T_BACKUP`, `T_PING`, `T_PHISH_CHECK`
2. Borrar logs
3. Bots con Bedrock (se quedan con la heurística) ← **recortado**
4. Partidas de 8 jugadores (bajar a 4–5)

### Si sobra tiempo
- Bots con Amazon Bedrock.
- Tabla de puntuaciones o historial de partidas (guardado en DynamoDB).
- Más mapas, tareas, sabotajes y aspectos cosméticos para los robots.
- Sonidos y efectos visuales adicionales.

---

## 7. Parámetros del juego

| Parámetro | Valor |
|---|---|
| Jugadores por sala | 4–8 (mínimo 1 persona; al empezar se completa con bots hasta 4) |
| Tarea de un bot admin | 10–16 s (60% de las veces pasea entre una tarea y otra) |
| `tick` del host | cada 1 s |
| Primer secuestro | 25 s después de empezar o de cada reunión |
| Recarga del botón de emergencia | 15 s |
| Hackers | 1 |
| Tareas por admin | 3 |
| Enfriamiento de hijack | 45 s |
| Enfriamiento de sabotaje | 40 s (desde que termina; el primero, 15 s después de empezar) |
| Duración de los sabotajes | `S_WEB_DOWN` 45 s · `S_PHISHING` 60 s · `S_PORT_OPEN` 50 s |
| Ventana para sostener las consolas de `S_WEB_DOWN` | 2.5 s |
| Enfriamiento de borrar logs | 60 s (el primero, 15 s después de empezar) |
| Servidores para que gane el hacker | 3 |
| Discusión / votación | 60 s / 30 s |
| Frecuencia de envío de movimiento | 100 ms |
| Pausa por empate en la votación | 4 s |

---

## 8. Guion del video (máx. 5 min, objetivo 4)

1. **0:00–0:30:** problema (la ciberseguridad se aprende leyendo teoría aburrida) y la idea.
2. **0:30–2:00:** demo de una partida con tareas, sabotaje, secuestro remoto, reunión con logs (IP parcial), votación y bots.
3. **2:00–3:15:** arquitectura AWS con el diagrama (`docs/arquitectura.svg`), explicando para qué sirve cada servicio; mostrar el panel de CloudWatch con la partida en vivo y un push que publica solo.
4. **3:15–3:45:** fragmentos de código (router de Lambda, candado por sala en DynamoDB, interpolación del movimiento), sin credenciales.
5. **3:45–4:00:** impacto y cierre.
