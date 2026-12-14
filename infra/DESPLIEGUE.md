# Despliegue en AWS

Arquitectura (sin Bedrock: los bots usan la heurística de `server/ai/heuristic.js`):

```
Navegador ──https──▶ AWS Amplify Hosting        página (client/dist, ~7.5 MB)
    └──wss──▶ API Gateway WebSocket  ($connect · $disconnect · $default)
                 └──▶ Lambda nodejs22.x arm64   server/lambda.js → mismos handlers que en local
                        └──▶ DynamoDB            tabla única IntrusoGame-prod (bajo demanda, TTL)
                      CloudWatch Logs (7 días) · AWS SAM (infra/template.yaml)
```

Todo se crea en **us-east-1** con un solo comando (`sam deploy`). La página se sube aparte a Amplify.

## 0. Una sola vez: herramientas y sesión

1. **AWS CLI**: ya está instalado (`aws --version`).
2. **SAM CLI**: instalar con `winget install Amazon.SAM-CLI` (o el MSI de la documentación de AWS) y abrir una terminal nueva. Comprobar con `sam --version`.
3. **Iniciar sesión** (lo hace el dueño de la cuenta; nunca se pegan llaves en el chat ni en el repo):
   ```powershell
   aws login --region us-east-1
   ```
   Abre el navegador para entrar con la cuenta de la consola. Si tu versión no tiene `aws login`, crea un usuario de IAM con llaves de acceso y usa `aws configure`.
   Comprobar: `aws sts get-caller-identity`.

## 1. Backend (WebSocket + Lambda + DynamoDB)

Desde la carpeta del proyecto:

```powershell
sam build -t infra/template.yaml
sam deploy --guided
```

Respuestas para la primera vez (`--guided`):

| Pregunta | Respuesta |
|---|---|
| Stack Name | `intruso-sanda` |
| AWS Region | `us-east-1` |
| Parameter StageName | `prod` |
| Parameter AlertEmail | tu correo (alerta al pasar el 80 % de 5 USD) o vacío |
| Confirm changes before deploy | `y` |
| Allow SAM CLI IAM role creation | `y` |
| Disable rollback | `n` |
| Save arguments to configuration file | `y` (las siguientes veces basta `sam build -t infra/template.yaml; sam deploy`) |

Al terminar, en **Outputs** sale `WebSocketUrl`, algo como
`wss://abc123.execute-api.us-east-1.amazonaws.com/prod`.

Prueba rápida del backend ya desplegado:

```powershell
node server/local/smoke.js wss://abc123.execute-api.us-east-1.amazonaws.com/prod
```

Debe imprimir cuatro ✔ (conexión, sala, segundo jugador y movimiento).

## 2. Página (Amplify Hosting)

1. Compilar con la URL del WebSocket (PowerShell):
   ```powershell
   $env:VITE_WS_URL = "wss://abc123.execute-api.us-east-1.amazonaws.com/prod"
   npm --prefix client run build
   Compress-Archive -Path client/dist/* -DestinationPath sanda-web.zip -Force
   ```
   El zip debe tener `index.html` en la raíz (por eso `client/dist/*` y no la carpeta).
2. Consola de AWS → **Amplify** → *Create new app* → **Deploy without Git** → nombre `sanda` → arrastrar `sanda-web.zip` → *Save and deploy*.
3. Amplify da una URL `https://main.xxxx.amplifyapp.com`. Esa es la liga del juego.

Para publicar cambios de la página: repetir el paso 1 y en Amplify subir el zip nuevo (*Deploy updates*).

## 3. Revisar que todo funciona

- Abrir la liga de Amplify, crear una sala de Intruso y entrar desde otro dispositivo con el código.
- Logs de Lambda: `sam logs -n GameFunction --stack-name intruso-sanda --tail`.
- Datos: consola → DynamoDB → `IntrusoGame-prod` → *Explore items* (las salas se borran solas con el TTL).

## Costos (estimado, plan gratuito con créditos)

| Servicio | Por partida de 15 min con 4 personas |
|---|---|
| API Gateway WebSocket (~45 000 mensajes a 1 USD/millón) | ~0.045 USD |
| Lambda (~12 000 invocaciones; 1 millón gratis al mes) | 0 |
| DynamoDB bajo demanda | ~0.01 USD |
| Amplify (7.5 MB por visita a 0.15 USD/GB) | ~0.001 USD por visita |

Unos **6 centavos por partida**. El API tiene un tope de 100 mensajes por segundo para que nadie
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
sam delete --stack-name intruso-sanda
```

Y en Amplify: la app → *App settings* → *General* → *Delete app*.
