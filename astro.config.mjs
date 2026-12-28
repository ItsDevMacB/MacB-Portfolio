// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Dominio de producción: con él el Layout agrega las etiquetas hreflang entre /es y /en.
  site: 'https://macb-portfolio.itsmacb-dev.workers.dev',

  // Español en la raíz (/), inglés bajo /en/. Textos en src/i18n/ui.ts, rutas en src/i18n/utils.ts.
  i18n: {
    locales: ['es', 'en'],
    defaultLocale: 'es',
    routing: { prefixDefaultLocale: false },
  },

  // Mi rincón cambió su ruta en español (antes /my-corner/): los enlaces viejos siguen llegando.
  redirects: {
    '/my-corner': '/mi-rincon',
  },

  vite: {
    plugins: [tailwindcss()],
    // Las imágenes chicas no se meten al CSS en base64: la hoja de estilos frena el primer dibujo y ellas son de más abajo. Cada una se
    // pide cuando hace falta.
    build: { assetsInlineLimit: (file) => (/\.(avif|webp|png)$/.test(file) ? false : undefined) },
    // Solo en `astro dev`: el contador de corazones se lee del sitio publicado (el Worker no corre aquí).
    // Únicamente GET: en local el corazón se anima pero nunca se suma (home.ts tampoco manda el POST).
    server: {
      proxy: {
        '/api/hearts': {
          target: 'https://macb-portfolio.itsmacb-dev.workers.dev',
          changeOrigin: true,
          bypass: (req) => (req.method === 'GET' ? undefined : false),
        },
      },
    },
  },
});
