// Para npm run test:dynamo: las pruebas corren el juego guardando con db/dynamo.js (DynamoDB falso)
process.env.DEV_DB = 'fake-dynamo';
