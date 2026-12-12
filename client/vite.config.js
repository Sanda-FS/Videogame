import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022', // main.js usa await de nivel superior
  },
  server: {
    port: 5173,
    host: true, // permite abrir la demo desde otra PC de la misma red
  },
});
