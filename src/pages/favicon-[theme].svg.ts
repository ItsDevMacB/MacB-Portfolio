// Favicon según el tema del sitio: el logo en blanco sobre el papel del splash (naranja en MENTE, noche en
// ALMA). Se genera desde la misma geometría del logo (data/logo.ts) al construir el sitio.
// El layout lo enlaza y lib/prefs.ts lo cambia cuando cambia el tema.
import type { APIRoute, GetStaticPaths } from 'astro';
import { LOGO_FRAME, LOGO_STATIC } from '../data/logo';

export const getStaticPaths: GetStaticPaths = () => [{ params: { theme: 'mind' } }, { params: { theme: 'soul' } }];

const BG = { mind: '#B56B37', soul: '#2A2524' } as const;

export const GET: APIRoute = ({ params }) => {
  const bg = BG[params.theme === 'soul' ? 'soul' : 'mind'];
  // viewBox del logo (8 4 468 468) con un margen de 30 alrededor.
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-22 -26 528 528">` +
    `<rect x="-22" y="-26" width="528" height="528" fill="${bg}"/>` +
    `<g fill="#fff"><path fill-rule="evenodd" d="${LOGO_FRAME}"/><path fill-rule="evenodd" d="${LOGO_STATIC.cutout}"/>` +
    `<path d="${LOGO_STATIC.shine}"/><path d="${LOGO_STATIC.band}"/></g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
};
