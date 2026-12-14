# Despliegue en AWS

Arquitectura (sin Bedrock: los bots usan la heurística de `server/ai/heuristic.js`):

```
Navegador ──https──▶ AWS Amplify Hosting        página (client/dist, ~7.5 MB)
    └──wss──▶ API Gateway WebSocket  ($connect · $disconnect · $default)
                 └──▶ Lambda nodejs22.x arm64   server/lambda.js → mismos handlers que en local
                        └──▶ DynamoDB            tabla única IntrusoGame-prod (bajo demanda, TTL)
                      CloudWatch Logs (7 días) · AWS SAM (infra/template.yaml)
```

Todo vive en **us-east-2 (Ohio)** con el perfil de AWS CLI `sanda`. El backend se crea con un
solo comando (`sam deploy`) y la página la publica Amplify sola con cada push a `main`.

## Lo que hay desplegado

| Pieza | Nombre en AWS |
|---|---|
| Página (Amplify conectado a GitHub, rama `main`) | app `sanda-github` (`d2fmunpaysxlhp`) → **https://main.d2fmunpaysxlhp.amplifyapp.com** |
| Stack de CloudFormation (SAM) | `intruso-sanda` |
| API Gateway WebSocket, etapa `prod` | `intruso-ws-prod` → `wss://wm0t8k8quc.execute-api.us-east-2.amazonaws.com/prod` |
| Lambda | `intruso-game-prod` |
| DynamoDB | `IntrusoGame-prod` |
| CloudWatch Logs | `/aws/lambda/intruso-game-prod` (7 días) |
| Panel de CloudWatch | `intruso-prod` (mensajes, tiempos de respuesta, errores, DynamoDB y últimos errores) |
| Alarma de CloudWatch | `intruso-prod-errores` (la Lambda tuvo errores en 5 min; sin correo) |
| Presupuesto (Budgets) | `intruso-prod-mensual`: 1 USD al mes, solo aviso en la consola |

En la consola: elegir la región **Ohio (us-east-2)** arriba a la derecha; CloudFormation →
`intruso-sanda` → *Resources* lista todo lo del backend.

## 0. Una sola vez: herramientas y sesión

1. **AWS CLI** v2 (`aws --version`).
2. **SAM CLI**: `winget install Amazon.SAM-CLI` y abrir una terminal nueva. Comprobar con `sam --version`.
3. **Iniciar sesión** (lo hace el dueño de la cuenta; nunca se pegan llaves en el chat ni en el repo):
   ```powershell
   aws login --profile sanda --region us-east-2
   ```
   Abre el navegador para entrar. La sesión dura 12 h y se renueva sola. Si sale un error de
   credenciales vencidas, repetir el comando. Comprobar: `aws sts get-caller-identity --profile sanda`.

## 1. Backend (WebSocket + Lambda + DynamoDB)

Desde la carpeta del proyecto (primera vez y cada cambio en `server/` o `infra/`):

```powershell
sam build -t infra/template.yaml
```
```powershell
sam deploy --stack-name intruso-sanda --region us-east-2 --profile sanda --capabilities CAPABILITY_IAM --resolve-s3
```

Parámetros opcionales: `--parameter-overrides StageName=prod BudgetUsd=1 AlertEmail=<correo>` (con
correo, avisa al pasar el 80 % del presupuesto o si se pronostica que lo pasará). La URL del WebSocket sale en **Outputs** → `WebSocketUrl`; si el stack ya
existía, no cambia.

Prueba rápida del backend desplegado (debe imprimir cuatro ✔: conexión, sala, segundo jugador y un bot que agrega el anfitrión):

```powershell
node server/local/smoke.js wss://wm0t8k8quc.execute-api.us-east-2.amazonaws.com/prod
```

## 2. Página

### Automático desde GitHub (recomendado)

`amplify.yml` (en la raíz del repo) compila `client/` con la URL del WebSocket. Una sola vez, en la
consola de **Amplify** (región Ohio):

1. *Create new app* → **GitHub** → autorizar a AWS Amplify en GitHub (organización `Sanda-FS`,
   repositorio `Videogame`) → rama `main`.
2. Marcar **My app is a monorepo** y escribir `client` como carpeta.
3. Revisar que detecte `amplify.yml` y crear la app. Desde ahí cada push a `main` compila y publica
   solo. Ya está hecho: app `sanda-github` (`d2fmunpaysxlhp`) → https://main.d2fmunpaysxlhp.amplifyapp.com.
   Ver cómo va la compilación: consola → Amplify → `sanda-github` → `main`, o
   `aws amplify list-jobs --app-id d2fmunpaysxlhp --branch-name main --region us-east-2 --profile sanda`.

El backend no se publica con esto: un cambio en `server/` o `infra/` sigue siendo el paso 1.

### A mano, sin Git (solo si se arma en otra cuenta sin GitHub)

1. Compilar con la URL del WebSocket y empaquetar (el zip lleva `index.html` en la raíz). No usar `Compress-Archive` de Windows PowerShell 5.1: guarda las rutas con `\` y Amplify responde 404 a `assets/`, así que la página sale sin estilos:
   ```powershell
   $env:VITE_WS_URL = "wss://wm0t8k8quc.execute-api.us-east-2.amazonaws.com/prod"; npm --prefix client run build; python -c "import shutil; shutil.make_archive('sanda-web', 'zip', 'client/dist')"
   ```
2. Subir el zip a una app de Amplify sin Git (rama `main`; su id sale en la consola):
   ```powershell
   $d = aws amplify create-deployment --app-id <id-de-la-app> --branch-name main --region us-east-2 --profile sanda | ConvertFrom-Json
   Invoke-WebRequest -Uri $d.zipUploadUrl -Method Put -InFile sanda-web.zip -ContentType application/zip
   aws amplify start-deployment --app-id <id-de-la-app> --branch-name main --job-id $d.jobId --region us-east-2 --profile sanda
   ```
   O en la consola: **Amplify** → la app → `main` → *Deploy updates* → arrastrar `sanda-web.zip`.
3. En uno o dos minutos `https://main.<id-de-la-app>.amplifyapp.com` muestra la versión nueva.

Para crear la app desde cero (otra cuenta): consola → **Amplify** → *Create new app* →
**Deploy without Git** → nombre `sanda` → arrastrar el zip, o
`aws amplify create-app --name sanda` + `aws amplify create-branch --branch-name main` y luego el paso 2.

## 3. Revisar que todo funciona

- Abrir la liga de Amplify, crear una sala de Intruso y entrar desde otro dispositivo con el código.
- Logs de Lambda:
  ```powershell
  sam logs -n GameFunction --stack-name intruso-sanda --region us-east-2 --profile sanda --tail
  ```
- Datos: consola → DynamoDB → `IntrusoGame-prod` → *Explore table items* (las salas se borran solas con el TTL).
- Panel: consola → **CloudWatch** → *Dashboards* → `intruso-prod` (o el link `DashboardUrl` de los
  Outputs del stack). Alarma: CloudWatch → *Alarms* → `intruso-prod-errores`.
- Gasto: consola → **Billing and Cost Management** → *Budgets* → `intruso-prod-mensual`.

## Costos (estimado, plan gratuito con créditos)

| Servicio | Por partida de 15 min con 4 personas |
|---|---|
| API Gateway WebSocket (~90 000 mensajes a 1 USD/millón; la posición va cada 100 ms) | ~0.09 USD |
| Lambda (~24 000 invocaciones de 512 MB; 1 millón gratis al mes) | 0 |
| DynamoDB bajo demanda | ~0.01 USD |
| Amplify (7.5 MB por visita a 0.15 USD/GB) | ~0.001 USD por visita |
| Panel, alarma y presupuesto (3 paneles, 10 alarmas y 2 presupuestos gratis) | 0 |

Unos **10 centavos por partida**. El API tiene un tope de 200 mensajes por segundo (ráfagas de 400) para que nadie
se coma los créditos, y los logs se guardan 7 días.

## Notas técnicas

- **Orden de los mensajes:** en local `devServer.js` atiende un mensaje a la vez. En Lambda llegan
  varios al mismo tiempo, así que cada mensaje toma un **candado por sala** en DynamoDB
  (`lockRoom`/`unlockRoom` en `server/db/dynamo.js`; se vence solo a los 3 s si una Lambda falla).
  El movimiento no toma candado: solo reenvía posiciones. Sin el candado, dos jugadores que entran
  a la vez quedan con el mismo color (lo comprueba `server/test/lambda.test.js`).
- **Concurrencia de Lambda:** las cuentas nuevas pueden tener un límite bajo de ejecuciones
  simultáneas (Service Quotas → Lambda → *Concurrent executions*). Para la demo alcanza; si se
  llena, se puede pedir aumento ahí mismo.
- **Pruebas sin AWS:** `npm --prefix server test` juega con la base en memoria y
  `npm --prefix server run test:dynamo` corre las mismas pruebas guardando con `db/dynamo.js` sobre
  un DynamoDB falso (`server/local/fakeDynamo.js`).

## Borrar todo (al terminar el concurso)

```powershell
sam delete --stack-name intruso-sanda --region us-east-2 --profile sanda
```

Y la página:

```powershell
aws amplify delete-app --app-id d2fmunpaysxlhp --region us-east-2 --profile sanda
```
