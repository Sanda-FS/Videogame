import { defineConfig } from 'vite';

// /ws se reenvía al devServer: la página y el WebSocket salen por el mismo puerto.
const wsPort = process.env.WS_PORT || 8080;
const proxy = { '/ws': { target: `ws://localhost:${wsPort}`, ws: true } };
// Dominios de túnel permitidos para que alguien de fuera pruebe la demo.
const allowedHosts = ['.trycloudflare.com'];

export default defineConfig({
  build: {
    target: 'es2022', // main.js usa await de nivel superior
  },
  server: {
    port: 5173,
    host: true, // permite abrir la demo desde otra PC de la misma red
    proxy,
    allowedHosts,
  },
  // npm run build && npm run preview: versión compilada (carga rápido, no se recarga sola)
  preview: {
    port: 4173,
    host: true,
    proxy,
    allowedHosts,
  },
});
