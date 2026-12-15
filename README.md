<a href="https://main.d2fmunpaysxlhp.amplifyapp.com">
  <img src="docs/capturas/portada.jpg" alt="Intruso en la Red: un hacker se metió al centro de datos, atrápalo leyendo los logs" width="100%" />
</a>

<h1 align="center">Intruso en la Red</h1>

<p align="center">
  <b>Un juego multijugador 3D donde atrapas a un hacker leyendo los logs de un centro de datos.</b><br />
  Hackathon <b>AWS desde Cero</b> · Código Facilito · Reto <b>Videojuegos</b> · Equipo <b>SANDA</b>
</p>

<p align="center">
  <img alt="AWS Serverless" src="https://img.shields.io/badge/AWS-100%25_serverless-FF9900" />
  <img alt="Lambda Node.js 22" src="https://img.shields.io/badge/Lambda-Node.js_22-5FA04E" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-3D_en_el_navegador-1f2a37" />
  <img alt="Tiempo real" src="https://img.shields.io/badge/WebSocket-tiempo_real-8C4FFF" />
  <img alt="Pruebas" src="https://img.shields.io/badge/pruebas-24_automáticas-1f9e8f" />
</p>

<h3 align="center">
  <a href="https://main.d2fmunpaysxlhp.amplifyapp.com">▶ Jugar ahora</a>
</h3>

<p align="center">
  <a href="#el-problema">Problema</a> ·
  <a href="#la-solución">Solución</a> ·
  <a href="#conoce-el-centro-de-datos-por-dentro">Recorrido</a> ·
  <a href="#cómo-hicimos-el-mundo-3d">Mundo 3D</a> ·
  <a href="#por-qué-destaca">Por qué destaca</a> ·
  <a href="#cómo-jugar">Cómo jugar</a> ·
  <a href="#arquitectura-en-aws">AWS</a> ·
  <a href="#correr-en-local">Correr en local</a> ·
  <a href="PROYECTO.md">Diseño completo</a>
</p>

> [!TIP]
> **Pruébalo en un minuto, sin instalar nada:** abre el link, escribe un apodo, crea una sala y presiona **Iniciar partida**. Basta una persona: la sala se completa con bots. Para jugar con amigos, compárteles el código de 4 letras.

<p align="center">
  <img src="docs/capturas/recorrido.gif" alt="Recorrido en primera persona por el pasillo frío del centro de datos" width="80%" /><br />
  <sub>La sala fría en primera persona: racks, pasillo frío, charolas de cables y canaleta de fibra en el techo.</sub>
</p>

## El problema

La ciberseguridad casi siempre se enseña con teoría: diapositivas sobre phishing, listas de puertos, definiciones de lo que es un log. Pero en el trabajo real lo difícil es **leer la evidencia**: notar una línea rara en un registro, desconfiar de un correo urgente o cerrar un puerto a tiempo, **en equipo y bajo presión**.

Además, casi nadie ha visto por dentro un centro de datos: cómo se enfría, de dónde saca energía y cómo se protege.

## La solución

**Intruso en la Red** convierte esas habilidades en un juego de deducción social, en español y en el navegador. Robots de mantenimiento cuidan el centro de datos de una empresa… pero **uno es un hacker infiltrado**.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/capturas/tarea.jpg" alt="Una tarea pendiente brilla en dorado, vista en primera persona" /><br />
      <b>1. Cumple tus tareas</b><br />
      Firewall, cables por VLAN, respaldos, llaves de acceso, phishing… Lo que te toca brilla en dorado.
    </td>
    <td width="50%" valign="top">
      <img src="docs/capturas/terminal.jpg" alt="Terminal Linux con tres comandos posibles" /><br />
      <b>2. Usa comandos de verdad</b><br />
      Investiga en una terminal Linux simulada. Hay 3 comandos posibles y solo uno resuelve la falla.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/capturas/ataque.jpg" alt="Falla de refrigeración en la sala fría" /><br />
      <b>3. Resiste los sabotajes</b><br />
      El hacker tumba la web, abre puertos, deja sin aire la sala fría y secuestra sesiones a distancia.
    </td>
    <td valign="top">
      <img src="docs/capturas/reunion.jpg" alt="Reunión de emergencia con el log de red, el chat y la votación" /><br />
      <b>4. Lee el log y vota</b><br />
      El ataque solo muestra parte de la IP (<code>10.0.1.2*</code>) y varios robots la comparten: hay que cruzar pistas.
    </td>
  </tr>
</table>

Al terminar, una **pantalla educativa** explica qué líneas del log delataban al hacker y repasa los correos de phishing de la partida. Ganes o pierdas, sales sabiendo algo nuevo.

### Tres modos de juego

| Modo | De qué trata |
|---|---|
| 🏢 **Visita guiada** | Para una persona. Entras como visitante, con gafete y torniquete, y un guía te lleva por 14 paradas del centro de datos. |
| 🕵️ **Intruso** | El modo principal: descubre al hacker y despídelo en la votación antes de que comprometa 3 servidores. |
| 🛡️ **Defensa** | Cooperativo: todos son admins y resisten oleadas de ataques que llegan de internet. |

## Conoce el centro de datos por dentro

Presiona `V` y recórrelo en **primera persona**. Cada equipo tiene nombre y una ficha «¿Sabías que?» que explica para qué sirve.

<table>
  <tr>
    <td width="50%"><img src="docs/capturas/noc.jpg" alt="NOC con monitores y mapa de ataques" /><br /><b>NOC / SOC</b> · desde aquí se vigila todo</td>
    <td width="50%"><img src="docs/capturas/sala-fria.jpg" alt="Sala fría con el pasillo frío cerrado" /><br /><b>Sala fría</b> · racks, pasillo frío y aire de precisión</td>
  </tr>
  <tr>
    <td><img src="docs/capturas/mdf.jpg" alt="Cuarto de red con racks y canaleta amarilla de fibra" /><br /><b>MDF / Red</b> · el switch central y la fibra</td>
    <td><img src="docs/capturas/boveda.jpg" alt="Bóveda de credenciales con cajas digitales y HSM" /><br /><b>Bóveda</b> · donde viven las llaves maestras</td>
  </tr>
  <tr>
    <td><img src="docs/capturas/energia.jpg" alt="Cuarto de energía con UPS y baterías" /><br /><b>Energía</b> · UPS, baterías y tablero de transferencia</td>
    <td><img src="docs/capturas/final.jpg" alt="Los robots festejan con confeti" /><br /><b>Final</b> · los admins atraparon al hacker</td>
  </tr>
</table>

<details>
<summary><b>Más capturas:</b> inicio, vista de arriba y mapa</summary>
<br />

![Partida vista desde arriba: las tareas pendientes brillan en dorado](docs/capturas/partida.jpg)

<p>
  <img src="docs/capturas/inicio.jpg" alt="Pantalla de inicio con los tres modos" width="49%" />
  <img src="docs/capturas/mapa.jpg" alt="Mapa de áreas del centro de datos" width="49%" />
</p>

</details>

## Cómo hicimos el mundo 3D

![Del modelo en malla al robot con color, y algunos equipos del centro de datos](docs/capturas/modelos.jpg)

### ¿Por qué Three.js?

- **Se juega con un link.** Corre en el navegador, sin instalar ni descargar un motor: todo el código del juego pesa unos 240 KB comprimido.
- **Un solo lenguaje.** El juego y el servidor en Lambda están en JavaScript, así que el equipo trabaja con las mismas herramientas en los dos lados.
- **Control total.** Programamos justo lo que el juego necesita: dos cámaras (de arriba y en primera persona), paredes que se desvanecen para no taparte, cuartos que se oscurecen si no estás ahí y movimiento suave de los demás jugadores.
- **Combina con serverless.** Para AWS la página son archivos estáticos: Amplify la publica y no hace falta un servidor que dibuje nada.

### ¿Por qué Blender?

- **Necesitábamos equipos reales.** Un aire de precisión, una librería de cintas, un HSM o un torniquete no son fáciles de encontrar en paquetes genéricos, y queríamos que se parecieran a los de verdad.
- **Se puede programar.** Blender se controla con Python, así que nuestros **97 modelos salen de 12 scripts** ([`assets/blender/`](assets/blender)). Cambiar una medida o un color es editar un número y volver a exportar.
- **Es libre** y exporta directo a `.glb`, el formato que Three.js carga sin conversiones.

### Así se hace un modelo

1. **Se arma con piezas simples.** El script junta cajas y cilindros con los bordes biselados. Un rack es un gabinete, las caras de sus servidores y sus luces.
2. **Usa la misma paleta.** Todos los cuartos reutilizan los materiales de [`build_props.py`](assets/blender/build_props.py), por eso el mundo se ve parejo.
3. **Sigue las mismas reglas.** Medidas en metros, el frente hacia el mismo lado y el origen en la base: así cada pieza cae en su lugar dentro del mapa.
4. **Lleva nombres que el código entiende.** `StatusLight` se pone roja durante un ataque, `TeamColor` cambia con cada jugador y `Door_L` / `Door_R` abren la puerta.
5. **Se exporta y se juega.** El script genera el `.glb` y Three.js lo carga.

| Modelo | Cómo lo pensamos |
|---|---|
| 🤖 **Robot** ([script](assets/blender/build_robot.py)) | Cabeza grande, pantalla por cara y antenas de color para reconocer a cada quien desde arriba. Tiene 918 triángulos, y brazos, piernas y cabeza son piezas con su propia articulación: se anima por código, sin esqueleto ni animaciones guardadas. |
| 🗄️ **Rack** ([script](assets/blender/build_props.py)) | Es lo que más se repite, así que es ligero (744 triángulos). Sus luces cambian de color cuando hay un ataque. |
| 🧊 **Pasillo frío** ([script](assets/blender/build_salafria.py)) | Techo y puertas de vidrio, como la contención de un centro de datos real: deja ver los racks y explica por qué se encierra el aire frío. |
| 🔐 **Bóveda** ([script](assets/blender/build_vault.py)) | Cajas digitales y un HSM para volver visible algo abstracto: dónde se guardan las llaves. |

**¿Por qué low-poly?** Para que cargue rápido y corra en computadoras sencillas: los 97 modelos juntos pesan 6.6 MB y la mitad tiene menos de 750 triángulos. Además, con formas simples se distingue mejor lo importante.

## Por qué destaca

| | |
|---|---|
| 🎓 **Se aprende haciendo** | Cada mecánica es una habilidad real de ciberseguridad o de operación de un centro de datos, y el juego explica la respuesta. |
| 🔎 **Deducción con evidencia** | El log es la mecánica central: IP parcial, tareas registradas, `[LOG PURGED]` cuando el hacker borra huellas y coartadas falsas. |
| ⚡ **Tiempo real sin servidores encendidos** | API Gateway WebSocket, Lambda y DynamoDB. Si nadie juega, el costo es casi cero, y crece sala por sala. |
| ⚖️ **El servidor es el árbitro** | Tareas, votos, secuestros y sabotajes se validan en Lambda, con un candado por sala en DynamoDB. |
| 🎮 **Se siente como un juego** | Modelos propios hechos en Blender, día y noche, cinemáticas, música, bots con opinión y movimiento fluido. |
| 🛠️ **Ingeniería completa** | Infraestructura como código, despliegue automático desde GitHub, panel, alarma, presupuesto y 24 pruebas automáticas, varias con partidas completas. |

> [!NOTE]
> Todas las tareas, comandos y sabotajes son **simulados** dentro del juego; no interactúan con sistemas reales.

<details>
<summary><b>Todo lo que tiene el juego</b></summary>

- Pantalla de bienvenida y menú para elegir modo. En la sala de espera el host puede cambiar entre Intruso y Defensa, y cualquiera puede **salir** de la sala (a mitad de partida pide confirmar) y volver al menú.
- Exterior del site: calle, banquetas, barda perimetral con caseta y torniquete, estacionamiento, condensadoras del aire acondicionado, planta de emergencia y un parque con árboles.
- **Ciclo de día y noche** (un día completo dura 25 min): de día sol, cielo azul y nubes; de noche cielo estrellado y luna low-poly, con postes y luces encendidas. El sol no atraviesa el techo: adentro alumbran las lámparas.
- Vista isométrica o en primera persona (tecla `V`).
- Salas de un centro de datos real: Recepción, Oficina, NOC / SOC, MDF / Red, Sala fría (dos filas de racks con pasillo frío, piso técnico y aires de precisión), Respaldos, Energía (UPS y tablero de transferencia, con la planta de emergencia afuera) y la **Bóveda de credenciales** (zona de alta seguridad detrás de MDF / Red, con cajas fuertes digitales, HSM y lector de gafete).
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

## Cómo jugar

| Para todos | | Si eres el hacker | |
|---|---|---|---|
| `WASD` / flechas | Moverte | `Q` | Secuestrar una sesión a distancia |
| `E` | Usar lo que tienes enfrente | `1` `2` `3` `5` `6` `7` | Sabotajes |
| `R` | Reportar a un robot desconectado | `4` | Borrar logs |
| `V` | Vista de arriba o primera persona | `8` | Fingir una tarea en el log |
| `M` | Mapa de áreas | | |
| `T` | Tablet: controles y «¿Sabías que?» | | |
| `N` | Poner o silenciar la música | | |
| `Esc` | Cerrar ventanas, saltar animaciones o soltar el ratón | | |

## Arquitectura en AWS

![Arquitectura en AWS](docs/arquitectura.svg)

Todo es serverless y vive en **us-east-2 (Ohio)**; si nadie juega, no hay nada encendido.

**Qué pasa cuando alguien vota, sabotea o termina una tarea:**

1. El navegador manda la acción por **WebSocket** a API Gateway.
2. **Lambda** toma el candado de esa sala en **DynamoDB**, para que dos acciones a la vez no se pisen.
3. Valida la jugada con las reglas del juego; las respuestas de las tareas nunca salen del servidor, y quién es el hacker se revela hasta que lo despiden o termina la partida.
4. Guarda el resultado y la línea del log de red en **DynamoDB**.
5. Le avisa a toda la sala con `postToConnection`, y cada pantalla se actualiza.

Los movimientos van por un camino más ligero, sin candado: en nuestra medición, uno tardó unos 154 ms (mediana) en llegar de un jugador a otro.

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

Requiere Node.js 22 o más reciente. Sin Docker: `server/local/devServer.js` imita a API Gateway WebSocket y llama a los mismos handlers que corren en Lambda, con una base de datos en memoria.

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

Pruebas automáticas (varias juegan partidas completas contra el servidor local; la segunda usa el código de DynamoDB sobre una base falsa):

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
