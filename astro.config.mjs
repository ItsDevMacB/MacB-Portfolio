// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Dominio de producción: con él el Layout agrega las etiquetas hreflang entre /es y /en.
  site: 'https://itsmacb.dev',

  integrations: [react()],

  // Español en la raíz (/), inglés bajo /en/. Textos en src/i18n/ui.ts, rutas en src/i18n/utils.ts.
  i18n: {
    locales: ['es', 'en'],
    defaultLocale: 'es',
    routing: { prefixDefaultLocale: false },
  },

  vite: {
    plugins: [tailwindcss()]
  }
});
