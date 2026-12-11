// Íconos de redes como stickers troquelados: la misma técnica que los stickers del tablero (components/macb/Sticker.astro):
// rellenos de crayón en <g class="f">, tinta temblorosa en <g class="i"> y el borde blanco del troquel, que sale de pintar
// la silueta dos veces. Cada marca conserva su forma y su color reconocibles, pero dibujados a mano (tiras de crayón,
// esquinas chuecas, un brillo de tinta). Las siluetas de GitHub y Discord parten de los glifos de Simple Icons
// (dominio público · CC0), reescalados a 100 × 100; LinkedIn e Instagram están dibujados a mano.
// Sin ids: el dibujo se pinta dos veces. Estilos: stickers.css (arte) y «Redes en estilo scrapbook» en macb.css.
import type { Art } from '../components/macb/sticker-mac';

/** Base lisa (sin crayón) bajo un relleno: las vetas del crayón dejan ver este tono, un poco más oscuro. */
const base = (fill: string, ...ds: string[]) =>
  ds.map((d) => `<path fill="${fill}" fill-rule="evenodd" d="${d}"/>`).join('');
const fill = (color: string, ...ds: string[]) =>
  `<g class="f">${ds.map((d) => `<path fill="${color}" fill-rule="evenodd" d="${d}"/>`).join('')}</g>`;
const ink = (...ds: string[]) => `<g class="i">${ds.map((d) => `<path d="${d}"/>`).join('')}</g>`;
/** Brillo de tinta clara sobre un relleno oscuro. */
const shine = (d: string) => `<g class="i"><path d="${d}" style="stroke:#F4EFE2;stroke-width:3px"/></g>`;

// ---------------------------------------------------------------- LinkedIn
const LI_TILE =
  'M20 11C37 13 63 9 80 12C87 13 90 17 90 24C91 42 88 62 90 78C90 85 86 89 79 89C61 87 40 91 21 88C14 87 10 84 10 77C9 60 11 40 10 23C10 16 14 11 20 11Z';
const LI_DOT = 'M23.6 30.5A6.4 6.4 0 1 0 36.4 30.5A6.4 6.4 0 1 0 23.6 30.5Z';
const LI_I = 'M24 42.5H36.4V74H24Z';
const LI_N =
  'M44.5 42.5H55.4V47C58 43.6 62 41.6 67 41.6C77 41.6 80 48 80 57.6V74H68.6V59C68.6 54.4 67 52 63.6 52C59.4 52 55.8 54.6 55.8 60V74H44.5Z';

// ---------------------------------------------------------------- GitHub
const GH =
  'M50 8c-23.2 0 -42 18.8 -42 42 0 18.6 12 34.3 28.7 39.8 2.1 0.4 2.9 -0.9 2.9 -2 0 -1 0 -3.6 -0.1 -7.1 -11.7 2.5 -14.1 -5.6 -14.1 -5.6C23.5 70.2 20.7 68.9 20.7 68.9c-3.8 -2.6 0.3 -2.6 0.3 -2.6 4.2 0.3 6.4 4.3 6.4 4.3 3.7 6.4 9.8 4.6 12.2 3.5 0.4 -2.7 1.5 -4.6 2.7 -5.6 -9.3 -1.1 -19.1 -4.7 -19.1 -20.8 0 -4.6 1.6 -8.3 4.3 -11.3 -0.5 -1.1 -1.9 -5.3 0.4 -11.1 0 0 3.5 -1.1 11.5 4.3 3.4 -0.9 6.9 -1.4 10.5 -1.4 3.6 0 7.1 0.5 10.5 1.4 8 -5.4 11.5 -4.3 11.5 -4.3 2.3 5.8 0.8 10.1 0.4 11.1 2.7 2.9 4.3 6.7 4.3 11.3 0 16.1 -9.8 19.7 -19.2 20.7 1.5 1.3 2.8 3.8 2.8 7.8 0 5.6 -0.1 10.1 -0.1 11.5 0 1.1 0.7 2.4 2.9 2C80 84.3 92 68.5 92 50c0 -23.2 -18.8 -42 -42 -42';

// ---------------------------------------------------------------- Instagram
const IG_TILE =
  'M24 11C38 12 62 9 76 11C85 12 90 17 90 26C91 42 88 60 90 74C90 84 85 89 76 89C62 88 38 90 24 89C15 89 10 84 10 75C9 60 11 42 10 26C10 17 15 11 24 11Z';
const IG_SUNSET = 'M10 60C28 58 44 72 52 89H24C15 89 10 84 10 75Z';
const IG_DUSK = 'M90 38C74 38 60 24 53 11H76C85 12 90 17 90 26Z';
const IG_RING = 'M30 50A20 20 0 1 0 70 50A20 20 0 1 0 30 50ZM40.5 50A9.5 9.5 0 1 1 59.5 50A9.5 9.5 0 1 1 40.5 50Z';
const IG_SPARK = 'M68.6 27A4.4 4.4 0 1 0 77.4 27A4.4 4.4 0 1 0 68.6 27Z';

// ---------------------------------------------------------------- Discord
const DC =
  'M79.1 23.3a69.3 69.3 0 0 0 -17.1 -5.3 0.3 0.3 0 0 0 -0.3 0.1c-0.7 1.3 -1.6 3 -2.1 4.4 -6.5 -1 -12.9 -1 -19.2 0 -0.6 -1.4 -1.4 -3.1 -2.2 -4.4a0.3 0.3 0 0 0 -0.3 -0.1 69.1 69.1 0 0 0 -17.1 5.3 0.2 0.2 0 0 0 -0.1 0.1C9.9 39.7 6.9 55.5 8.3 71.2a0.3 0.3 0 0 0 0.1 0.2c7.2 5.3 14.1 8.5 21 10.6a0.3 0.3 0 0 0 0.3 -0.1c1.6 -2.2 3.1 -4.5 4.3 -7a0.3 0.3 0 0 0 -0.1 -0.4c-2.3 -0.9 -4.5 -1.9 -6.6 -3.1a0.3 0.3 0 0 1 0 -0.4c0.4 -0.3 0.9 -0.7 1.3 -1a0.3 0.3 0 0 1 0.3 0c13.7 6.3 28.6 6.3 42.2 0a0.3 0.3 0 0 1 0.3 0c0.4 0.3 0.9 0.7 1.3 1a0.3 0.3 0 0 1 0 0.4 43 43 0 0 1 -6.6 3.1 0.3 0.3 0 0 0 -0.1 0.4c1.3 2.4 2.7 4.8 4.3 7a0.3 0.3 0 0 0 0.3 0.1c6.9 -2.1 13.8 -5.3 21 -10.6a0.3 0.3 0 0 0 0.1 -0.2c1.8 -18.1 -2.9 -33.9 -12.4 -47.8a0.2 0.2 0 0 0 -0.1 -0.1zM36.1 61.7c-4.1 0 -7.5 -3.8 -7.5 -8.5 0 -4.7 3.3 -8.5 7.5 -8.5 4.2 0 7.6 3.8 7.5 8.5 0 4.7 -3.3 8.5 -7.5 8.5zm27.9 0c-4.1 0 -7.5 -3.8 -7.5 -8.5 0 -4.7 3.3 -8.5 7.5 -8.5 4.2 0 7.6 3.8 7.5 8.5 0 4.7 -3.3 8.5 -7.5 8.5Z';

export const SOCIAL: Record<'linkedin' | 'github' | 'instagram' | 'discord', Art> = {
  linkedin: {
    svg:
      base('#27518F', LI_TILE) +
      fill('#2F5DA8', LI_TILE) +
      base('#E9E2D0', LI_DOT, LI_I, LI_N) +
      fill('#F4EFE2', LI_DOT, LI_I, LI_N) +
      ink(LI_TILE, LI_DOT, LI_I, LI_N) +
      shine('M17 24C17.6 19.4 20.6 17 25 16.6'),
  },
  github: {
    svg: base('#2A2524', GH) + fill('#3B3533', GH) + ink(GH) + shine('M23 37C22.6 29 26 24 32 21'),
  },
  instagram: {
    svg:
      base('#B81F3E', IG_TILE) +
      fill('#D6284A', IG_TILE) +
      base('#732F95', IG_DUSK) +
      fill('#8E3FB5', IG_DUSK) +
      base('#D98A1C', IG_SUNSET) +
      fill('#F0A12E', IG_SUNSET) +
      base('#E9E2D0', IG_RING, IG_SPARK) +
      fill('#F4EFE2', IG_RING, IG_SPARK) +
      ink(IG_TILE, IG_RING, IG_SPARK) +
      shine('M17 25C17.4 20 20.6 17.4 25.4 17'),
  },
  discord: {
    svg: base('#4752C4', DC) + fill('#5865F2', DC) + ink(DC) + shine('M19 41C21 33 27 27 35 24'),
  },
};

export type SocialName = keyof typeof SOCIAL;
