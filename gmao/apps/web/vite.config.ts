import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    sveltekit({
      // La pantalla es una SPA: se compila a archivos estáticos (web/build) que sirve el Worker de apps/server.
      // `fallback` hace que cualquier ruta abra index.html y SvelteKit la resuelva en el navegador.
      // Por qué así: docs/ingenieria/adr/0002-sveltekit-en-modo-spa.md.
      adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', strict: true }),
    }),
  ],
  server: {
    // En desarrollo, la API la atiende `wrangler dev` (apps/server) en el puerto 8787. El servidor rechaza las
    // escrituras cuyo origen no es el suyo (protección CSRF), así que el proxy presenta la petición como si viniera
    // de 8787; si no, cualquier guardado desde el puerto 5173 respondía «Origen no permitido».
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (req) => {
            if (req.getHeader('origin')) req.setHeader('origin', 'http://localhost:8787');
          });
        },
      },
    },
  },
});
