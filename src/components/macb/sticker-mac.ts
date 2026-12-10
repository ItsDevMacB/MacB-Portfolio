// Arte de los stickers inspirados en Mac Miller (portadas y objetos): dibujos propios con la misma técnica que
// el resto (components/macb/Sticker.astro): rellenos en <g class="f"> (crayón) y tinta en <g class="i">
// (temblor). Las imágenes de docs/assets-src/stickers/ fueron solo la referencia.
// Las clases a-… marcan las piezas que anima scripts/lib/sticker-fx.ts. Sin ids: el dibujo se pinta dos veces.
import { MAN } from '../../data/logo';
import type { MacKind } from '../../data/stickers';

export interface Art {
  /** viewBox; por defecto 0 0 100 100. */
  vb?: string;
  /** Rellenos en <g class="f"> y tinta en <g class="i">. */
  svg: string;
}

// ---------------------------------------------------------------- Ayudas de geometría
const n = (v: number) => +v.toFixed(2);

/** Cápsula (rectángulo de puntas redondas) de (x1, y1) a (x2, y2) con radio r: un dedo, una pierna. */
function capsule(x1: number, y1: number, x2: number, y2: number, r: number) {
  const L = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / L) * r;
  const ny = ((x2 - x1) / L) * r;
  return `M${n(x1 + nx)} ${n(y1 + ny)}L${n(x2 + nx)} ${n(y2 + ny)}A${r} ${r} 0 0 0 ${n(x2 - nx)} ${n(y2 - ny)}L${n(x1 - nx)} ${n(y1 - ny)}A${r} ${r} 0 0 0 ${n(x1 + nx)} ${n(y1 + ny)}Z`;
}

/** Escala y mueve un trazo hecho solo de comandos absolutos M/L/C (pares x y). */
function place(d: string, s: number, tx: number, ty: number) {
  let i = 0;
  return d.replace(/-?\d*\.?\d+(?:e-?\d+)?/g, (m) => String(n(i++ % 2 === 0 ? +m * s + tx : +m * s + ty)));
}

/** Refleja en x (eje vertical en `axis`) un trazo de comandos absolutos M/L/C. */
function mirror(d: string, axis: number) {
  let i = 0;
  return d.replace(/-?\d*\.?\d+/g, (m) => String(n(i++ % 2 === 0 ? 2 * axis - +m : +m)));
}

const polar = (r: number, a: number): [number, number] => [n(50 + r * Math.cos(a)), n(50 + r * Math.sin(a))];

/** Base lisa (sin crayón) debajo de un relleno: las vetas del crayón dejan ver este tono, un poco más oscuro,
 * y no el borde claro del troquel ni lo que haya debajo. Hace falta en rellenos oscuros y en lo que va encima
 * de uno (sin base, se ven «peludos»). */
const base = (fill: string, ...ds: string[]) =>
  ds.map((d) => `<path fill="${fill}" fill-rule="evenodd" d="${d}"/>`).join('');

// ---------------------------------------------------------------- Swimming
// La caja angosta de la portada, la ventanilla de avión con su nube y el hombrecito de traje rosa sentado al fondo
// con los pies descalzos asomando. La nube vive en un <svg> anidado: su viewport la recorta a la ventanilla.
const SW_BOX = 'M17 4H55Q59 4 59 8V91H13V8Q13 4 17 4Z';
const SW_IN = 'M18.5 9.5H53.5V89H18.5Z';
const SW_WIN_OUT = capsule(36, 24, 36, 30, 9);
const SW_WIN_IN = capsule(36, 24, 36, 30, 5.6);
const SW_CLOUD =
  'M31 30.6C29.2 30.6 29.2 27.8 31.3 27.8 31.5 25.6 34.6 25 35.4 27 36.6 25.8 39.4 26.4 39 28.6 40.6 28.8 40.6 30.6 39 30.6Z';
const SW_PANTS = 'M28.6 76L19.6 88.4C18.4 90.4 21 92.4 22.6 91L36 80.6 49.4 91C51 92.4 53.6 90.4 52.4 88.4L43.4 76Z';
const SW_JACKET =
  'M27.2 77C26 72 25.8 67 27.4 63.8 28.8 61.2 31.4 60.4 34 60.4H38C40.6 60.4 43.2 61.2 44.6 63.8 46.2 67 46 72 44.8 77Z';
const SW_FOOT_L = 'M21 89.6C18.6 92.6 12.6 96.2 9.4 94.8 7.6 93.8 9.2 90.6 12.2 89 14.8 87.6 19 87.4 21 89.6Z';
const SW_FOOT_R = mirror(SW_FOOT_L, 36);
const SW_HAIR =
  'M30.2 53C30.4 49.2 32.8 47.4 36 47.4 39.2 47.4 41.6 49.2 41.8 53 40.2 51 37.8 50.4 36 50.6 34.2 50.4 31.8 51 30.2 53Z';
const SW_HEAD = 'M30.1 54.2A5.9 5.9 0 1 0 41.9 54.2A5.9 5.9 0 1 0 30.1 54.2Z';
const SW_HAND_L = 'M24.9 77.6A2.5 2.5 0 1 0 29.9 77.6A2.5 2.5 0 1 0 24.9 77.6Z';
const SW_HAND_R = 'M42.1 77.6A2.5 2.5 0 1 0 47.1 77.6A2.5 2.5 0 1 0 42.1 77.6Z';

// ---------------------------------------------------------------- Circles
// Disco gris como la foto en blanco y negro: cabeza rapada y una mano tatuada que le tapa la cara. Dos
// «fantasmas» (doble exposición) y un círculo de tinta aparecen al animarlo.
const CI_SWEATER = 'M18 64.6C24 60.6 34 58.8 44 59.6L60 60.6C70 61.4 77.6 64.2 82 67V82H18Z';
/** La figura (cabeza y mano) va dentro de la foto: escalada 0,8. */
const CI_FIG = 'translate(10 6) scale(.8)';
const CI_ARM = capsule(60, 58, 65.6, 74, 6.4);
const CI_CUFF = capsule(63.4, 72.6, 66, 78, 6.6);
const CI_PALM =
  'M44.4 40.6C49 36.6 58.4 38.4 62.8 43.8L66.2 56.4C66.8 60.6 63.2 64 58.6 63.4 53 62.6 48.2 58.6 45.6 53.4Z';
const CI_FINGERS = [
  capsule(46.4, 42, 36.6, 25.6, 3.3),
  capsule(51.2, 40.6, 44, 21.4, 3.4),
  capsule(56, 41.6, 51.2, 23, 3.3),
  capsule(60.6, 44.6, 58.2, 29.4, 2.9),
];
const CI_THUMB = capsule(47.6, 52.4, 37.4, 58.4, 3.4);
const CI_HEAD = '<ellipse cx="47" cy="45" rx="15.6" ry="18"/>';
const CI_EAR = '<ellipse cx="31.8" cy="47" rx="3.3" ry="5"/>';
/** La mano (dedos, palma, pulgar y antebrazo) en un solo color: para la foto y para los fantasmas. */
const ciHand = (fill: string) =>
  `<g fill="${fill}"><path d="${CI_ARM}"/>${CI_FINGERS.map((d) => `<path d="${d}"/>`).join('')}<path d="${CI_PALM}"/><path d="${CI_THUMB}"/></g>`;

// ---------------------------------------------------------------- The Divine Feminine
// La ventana de rayos: aro festoneado de 16 lóbulos, 16 radios y la ventanita redonda con el cielo rosado.
const DV_N = 16;
function lobes(notch: number, ctrl: number) {
  let d = '';
  for (let i = 0; i <= DV_N; i++) {
    const a = (i * 2 * Math.PI) / DV_N - Math.PI / 2;
    const [x, y] = polar(notch, a);
    if (i === 0) d += `M${x} ${y}`;
    else {
      const [cx, cy] = polar(ctrl, a - Math.PI / DV_N);
      d += `Q${cx} ${cy} ${x} ${y}`;
    }
  }
  return d + 'Z';
}
const DV_RIM_OUT = lobes(40.5, 50.3);
const DV_RIM_IN = lobes(34.6, 42.6);
const DV_SPOKES = Array.from({ length: DV_N }, (_, i) => {
  const a = (i * 2 * Math.PI) / DV_N - Math.PI / 2;
  const [a1, a2] = [1.9 / 20, 1.7 / 36];
  const p = [polar(20, a - a1), polar(36, a - a2), polar(36, a + a2), polar(20, a + a1)];
  return `M${p.map(([x, y]) => `${x} ${y}`).join('L')}Z`;
}).join('');
const DV_RING = 'M50 28.6A21.4 21.4 0 1 1 49.99 28.6ZM50 33.2A16.8 16.8 0 1 0 50.01 33.2Z';
const DV_CLOUDS = [
  [
    '#EBB9B2',
    'M35.6 57.6C32.4 57.6 32.4 52.6 36.4 52.4 36.4 48.2 41.8 46.4 44.6 49.6 46.6 45.4 53.8 45.6 54.8 50.4 58.8 49.4 62.4 53.4 60.4 57.6Z',
  ],
  ['#F7EDE6', 'M47.4 42.6C45.4 42.6 45.4 39.4 48.4 39.4 49.2 36.4 54.2 36.2 55.2 39 58 38 60.6 40.8 58.8 42.6Z'],
  ['#F2D2CB', 'M37 44.6C35.6 44.6 35.6 42.4 37.6 42.4 38 40.6 41 40.4 41.6 42 43.4 41.6 44.6 43.4 43.6 44.6Z'],
];

// ---------------------------------------------------------------- Dedos cruzados
// Mano de plastilina color crema con uñas amarillas: pulgar curvo abajo a la izquierda, índice hacia arriba a la
// izquierda, el medio alto con otro dedo cruzado por delante y el meñique a la derecha; la muñeca es una tira
// doblada. Cada dedo es un tubo curvo (tube) con punta redonda.
const DD_SKIN = '#F3E6CC';
const DD_NAIL = '#EDB21C';
const DD_FINGERS: [string, number, string][] = [
  // [línea central (curva cúbica), grosor, uña (centro x y, giro)]; de atrás hacia adelante.
  ['M50.4 44C51.4 34 52.4 26 52.6 21.6', 7.4, '52.6 23.4 85'],
  ['M41.6 44C42.4 30 42.2 16 40.8 8.4', 11, '39 9.6 62'],
  ['M27.6 46C26 34 20 26.6 12.8 22', 8.8, '14.2 22.4 32'],
  ['M24 52C18 40.6 10 38 7 45.4', 8.2, '7.6 44.2 -25'],
];
const DD_FRONT: [string, number, string] = ['M35.6 44C34.6 32 35.2 20 38.6 13.2', 9.8, '38.8 15.2 68'];
/** Tubo de grosor `w` a lo largo de una curva 'M x y C x1 y1 x2 y2 x y', con puntas redondas: un dedo curvo. */
function tube(d: string, w: number) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = (d.match(/-?\d*\.?\d+/g) ?? []).map(Number);
  const at = (t: number) => {
    const u = 1 - t;
    return [
      u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
      u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
    ];
  };
  const N = 14;
  const pts = Array.from({ length: N + 1 }, (_, i) => at(i / N));
  const r = w / 2;
  const side = (k: number) =>
    pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(N, i + 1)];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] - ((b[1] - a[1]) / L) * r * k, p[1] + ((b[0] - a[0]) / L) * r * k];
    });
  const L = side(1);
  const R = side(-1).reverse();
  const f = ([x, y]: number[]) => `${n(x)} ${n(y)}`;
  return `M${L.map(f).join('L')}A${r} ${r} 0 0 0 ${f(R[0])}L${R.map(f).join('L')}A${r} ${r} 0 0 0 ${f(L[0])}Z`;
}
const ddFinger = ([d, w, nl]: [string, number, string], cls = '') => {
  const [x, y, rot] = nl.split(' ');
  const body = tube(d, w);
  return (
    `<g${cls ? ` class="${cls}"` : ''}>${base('#E2D2B2', body)}<g class="f"><path fill="${DD_SKIN}" d="${body}"/>` +
    `<ellipse fill="${DD_NAIL}" cx="${x}" cy="${y}" rx="${n(w * 0.3)}" ry="${n(w * 0.22)}" transform="rotate(${rot} ${x} ${y})"/></g>` +
    `<g class="i"><path d="${body}"/></g></g>`
  );
};
const DD_PALM =
  'M19.6 46C19 42 21 40.4 24.6 40.4H50.4C54 40.4 55.2 42.6 55 46.4L54 73C53.8 77.6 51.2 79.2 47.4 79.2H26.4C22.6 79.2 20.8 77.4 20.6 73.2Z';
const DD_WRIST = 'M28.4 76H41.6L40.6 95.4Q40.4 97.6 38.2 97.6H30.6Q28.4 97.6 28.4 95.4Z';

// ---------------------------------------------------------------- GO:OD AM
// Despertador digital: dígitos rojos de siete segmentos («GO:OD» y «AM»), botón de posponer arriba.
const RJ_BODY = 'M12 16H88Q94 16 94 22V50Q94 56 88 56H12Q6 56 6 50V22Q6 16 12 16Z';
const RJ_SCREEN = 'M14 21.5H86Q89 21.5 89 24.5V47.5Q89 50.5 86 50.5H14Q11 50.5 11 47.5V24.5Q11 21.5 14 21.5Z';
const RJ_DIGITS =
  'M25 27H14.5V45H25V36.6H20.5M28.5 27H38.5V45H28.5ZM50 27H60V45H50ZM63.5 27H71L73.5 29.6V42.4L71 45H63.5Z';
const RJ_AM = 'M77.4 31.4L79 26.6 80.6 31.4M78 29.8H80M82 31.4V26.6L83.6 29.4 85.2 26.6V31.4';
const RJ_SNOOZE = 'M33 16V12.4Q33 10 35.4 10H64.6Q67 10 67 12.4V16Z';

// ---------------------------------------------------------------- Gorra Don't Trip
const GR_CROWN =
  'M27 49.6C25 30 39 13.6 59 13 79 12.4 92.6 26 92.6 45.6 92.6 51.6 89.6 54.6 84.6 54.6H33C29.2 54.6 27.4 53 27 49.6Z';
const GR_BRIM =
  'M29.4 47.6C19 49 8.6 54.4 5.8 60.8 4.2 65.2 9 68 18 67.6 34 67 54 61.6 69 55.4 56 52.4 41 49.6 29.4 47.6Z';
const GR_UNDER =
  'M5.8 60.8C4.2 65.2 9 68 18 67.6 34 67 54 61.6 69 55.4 52 59 30 63.4 16.6 63.8 10.4 64 7.2 62.8 5.8 60.8Z';
/** «Don't / Trip» a mano, letra inflada: tinta gruesa debajo y crema encima. */
const GR_TEXT =
  'M40.4 26.6V37.8M40.4 26.6C48.2 26.4 49.4 37.6 40.4 37.8' +
  'M53.2 31.4C50.2 31.4 49.8 37.8 53 37.8 56.2 37.8 56.4 31.4 53.2 31.4' +
  'M59.2 31.4V37.8M59.2 33.6C60.2 30.6 64.4 30.8 64.4 34V37.8' +
  'M68 26.6L67.4 29.4' +
  'M71.2 27.4V35.8C71.2 37.8 72.8 38.4 74.4 37.4M69 31.2H74' +
  'M43 41.4H54M48.5 41.4V52.4' +
  'M57.6 45.6V52.4M57.6 47.6C58.6 45.6 60.4 45 62.2 45.4' +
  'M65 45.6V52.4M65 42.2V42.4' +
  'M68.6 45.6V56M68.6 46.8C69.4 44.8 74.6 44.6 74.6 48.6 74.6 52.4 69.6 52.6 68.6 51';

// ---------------------------------------------------------------- Vinil
const VN_LOVE =
  'M17 37.6L21.4 37.2M25.6 28.6C25 32.6 24.6 36.4 24.8 40 26.6 39.8 28.6 39.4 30.2 39.2' +
  'M33.6 36.4C31.6 36.2 31.2 40 33.2 40 35.2 40 35.6 36.4 33.6 36.4M37.4 36.2L39 39.8 40.8 35.8' +
  'M43 38.2C45.2 38 45.6 35.8 44.2 35.8 42.2 35.8 42.2 40 44.4 40 45.4 40 46.2 39.4 46.6 38.8';
const VN_ALWAYS =
  'M52.4 27.6C50.8 27.4 50.4 30.2 52.2 30 53.2 29.9 53.6 28.6 53.6 27.6V30.2M55.8 24.6V30.2' +
  'M57.8 27.8L58.8 30.2 60 28 61.2 30.2 62.2 27.6M65 27.6C63.4 27.4 63 30.2 64.8 30 65.8 29.9 66.2 28.6 66.2 27.6V30.2' +
  'M68 27.8L69.4 30.2M70.8 27.8L68.8 33M74 28C72.8 27.6 72 28.8 73.2 29.2 74.4 29.6 74.2 30.6 72.6 30.4M76.4 29L80.4 28.8';
const VN_MAC =
  'M45.4 77.6L47 70.6 49.4 75.6 51.6 70.6 52.8 77.6M56.4 75.2C54.8 74.8 54.2 77.8 56 77.6 57 77.5 57.4 76.2 57.4 75.2V77.8' +
  'M61.2 75.4C59.6 74.8 58.8 77.8 60.8 78 61.4 78 62 77.6 62.4 77.2M65.4 78L66.8 71.2 69 76 71 71 72.2 78' +
  'M74 75V78M74 73V73.1M76 70.6V78M78 70.6V78M80.2 76.6C81.8 76.6 82.4 75 81.4 74.8 80 74.6 79.6 78 81.4 78 82 78 82.4 77.6 82.8 77.2' +
  'M84.4 75V78M84.4 76.2C85 75 86 74.8 86.8 75';

// ---------------------------------------------------------------- Balloonerism
// La cabeza-globo del cuadro: rasgos chuecos (un ojo vertical, otro de lado, la nariz al revés) y el hombrecito
// colgado del hilo. El hombrecito es el mismo trazo del logo (data/logo.ts), escalado.
const CB_HEAD =
  'M42 6C22 6 9 20 9 38 9 52 18 62 28 67 33 69.6 38 71 42 71 46 71 51 69.6 56 67 66 62 75 52 75 38 75 20 62 6 42 6Z';
const CB_HAIR =
  'M10.4 33C11 16.4 25 6 42 6 59 6 73 16.4 73.6 33 68 22.4 58.4 17.6 49 18.4 44.6 15 39.4 15 35 18.4 25.6 17.6 15.6 23.6 10.4 33Z';
const CB_BEARD =
  'M17.6 52.6C22.6 63.6 33 71 42 71 51 71 61.4 63.6 66.4 52.6 60.4 60.6 52.4 63.2 47.2 63 45 58.4 39 58.4 36.8 63 31.6 63.2 23.6 60.6 17.6 52.6Z';
const CB_NOSE =
  'M38.2 16.4C36.4 20.4 37.2 24.6 39 30.4L39.8 46.2C40.4 49.4 43.6 49.4 44.2 46.2L45 30.4C46.8 24.6 47.6 20.4 45.8 16.4 43.8 15 40.2 15 38.2 16.4Z';
const CB_MOUTH = 'M33.4 57.6C36.4 54.6 47.6 54.6 50.6 57.6 47.6 62.8 36.4 62.8 33.4 57.6Z';
const CB_KNOT = 'M38.8 70.8H45.2L43.6 75H40.4Z';
const CB_MAN_S = 0.13;
const CB_HAND: [number, number] = [42, 88];
const CB_MAN = place(MAN.d, CB_MAN_S, CB_HAND[0] - MAN.hand.x * CB_MAN_S, CB_HAND[1] - MAN.hand.y * CB_MAN_S);

// ---------------------------------------------------------------- Labios
const LB_UP =
  'M5 31C12 22 22 13 33 12.6 40 12.4 45 16.2 50 16.2 55 16.2 60 12.4 67 12.6 78 13 88 22 95 31 88 28.4 80 26.4 72 26.2 64 26.2 57 27.6 50 27.6 43 27.6 36 26.2 28 26.2 20 26.4 12 28.4 5 31Z';
const LB_LOW =
  'M5 31C12 34 20 36.6 28 37.2 36 37.8 43 38 50 38 57 38 64 37.8 72 37.2 80 36.6 88 34 95 31 90 43.4 76 53 50 53 24 53 10 43.4 5 31Z';
const LB_IN = 'M8 30.8C20 26.4 36 26.6 50 27.2 64 26.6 80 26.4 92 30.8 80 35.6 64 37.6 50 37.8 36 37.6 20 35.6 8 30.8Z';
const LB_TEETH = 'M16 30C30 25.8 70 25.8 84 30 75 34.4 62 36 50 36.2 38 36 25 34.4 16 30Z';
const LB_GAPS = 'M32.2 26H37.6V36H32.2ZM47.4 25.8H52.6V37.2H47.4ZM62.4 26H67.8V36H62.4Z';

export const MAC_ART: Record<MacKind, Art> = {
  swimming: {
    vb: '0 0 72 100',
    svg:
      base('#201B1A', SW_BOX) +
      base('#3E3532', SW_IN) +
      `<g class="f"><path fill="#2A2524" d="${SW_BOX}"/><path fill="#4A403C" d="${SW_IN}"/></g>` +
      base('#7FA6C8', SW_WIN_IN) +
      `<g class="f"><path fill="#8EB5D6" d="${SW_WIN_IN}"/></g>` +
      `<svg x="30" y="18" width="12" height="18" viewBox="30 18 12 18"><path class="a-cloud" fill="#FFFFFF" d="${SW_CLOUD}"/></svg>` +
      base('#B1B3BB', SW_WIN_OUT + SW_WIN_IN) +
      `<g class="f"><path fill="#C9CBD3" fill-rule="evenodd" d="${SW_WIN_OUT}${SW_WIN_IN}"/></g>` +
      `<g class="i"><path d="${SW_BOX}"/><path d="${SW_IN}" style="stroke-width:1.6px;stroke:#5E5450"/><path d="${SW_WIN_OUT}"/><path d="${SW_WIN_IN}" style="stroke-width:2px"/></g>` +
      base('#C47C87', SW_PANTS) +
      base('#CC8892', SW_JACKET) +
      base('#D49C7C', SW_HEAD, SW_HAND_L, SW_HAND_R) +
      `<g class="f"><path fill="#D98E98" d="${SW_PANTS}"/><path fill="#E3A0A8" d="${SW_JACKET}"/><path fill="#F4EFE2" d="M33.6 60.4L36 68 38.4 60.4Z"/><path fill="#2F5DA8" d="M35.2 61.6H36.8L37.4 69 36 71 34.6 69Z"/>` +
      `<path fill="#E9B597" d="${SW_HEAD}"/><path fill="#E9B597" d="${SW_HAND_L}"/><path fill="#E9B597" d="${SW_HAND_R}"/></g>` +
      base('#2A1F1A', SW_HAIR) +
      `<g class="i" style="stroke-width:2.2px"><path d="${SW_PANTS}"/><path d="${SW_JACKET}"/><path d="M33.6 60.4L35.6 65.6M38.4 60.4L36.4 65.6M30.8 66.4V75.6M41.2 66.4V75.6"/><path d="${SW_HEAD}"/><path d="${SW_HAND_L}"/><path d="${SW_HAND_R}"/></g>` +
      `<g class="a-ft1">${base('#D49C7C', SW_FOOT_L)}<g class="f"><path fill="#E9B597" d="${SW_FOOT_L}"/></g><g class="i" style="stroke-width:2.2px"><path d="${SW_FOOT_L}"/></g></g>` +
      `<g class="a-ft2">${base('#D49C7C', SW_FOOT_R)}<g class="f"><path fill="#E9B597" d="${SW_FOOT_R}"/></g><g class="i" style="stroke-width:2.2px"><path d="${SW_FOOT_R}"/></g></g>`,
  },
  circles: {
    svg:
      `<g class="f"><path fill="#F7F4EC" d="M8 8H92V92H8Z"/><path fill="#CFCBC3" d="M18 18H82V82H18Z"/></g><g class="i"><path d="M8 8H92V92H8Z" style="stroke-width:2px"/></g>` +
      `<g class="a-ghost" opacity=".22" transform="translate(13 1) scale(.8)">${ciHand('#F4EFE2')}</g>` +
      `<g transform="${CI_FIG}"><g fill="#9C978F">${CI_EAR}${CI_HEAD}</g><g class="f" fill="#ACA79E">${CI_EAR}${CI_HEAD}</g>` +
      `<g class="i" style="stroke-width:2.6px">${CI_EAR}${CI_HEAD}<path d="M36.4 34.4C38.6 30.6 42.4 28.4 46.4 27.8" style="stroke:#E6E2DA;stroke-width:2.6px"/></g></g>` +
      base('#2F2B28', CI_SWEATER) +
      `<g class="f"><path fill="#3A3633" d="${CI_SWEATER}"/></g>` +
      `<g transform="${CI_FIG}">${ciHand('#A9A49B')}<g class="f">${ciHand('#C4BFB6')}</g>` +
      `<g class="i" style="stroke-width:2.6px"><path d="${CI_ARM}"/>${CI_FINGERS.map((d) => `<path d="${d}"/>`).join('')}<path d="${CI_PALM}"/><path d="${CI_THUMB}"/>` +
      `<path d="M50.4 47.4C52.6 45.4 55 47.6 57.4 45.6M50.6 53C53 51.6 55.6 53.8 58.4 52M61.4 63.6C63.6 62 66.2 64.4 68.4 62.8M41.6 34.6L44.4 33.2M47.6 32.2L50.4 31.2" style="stroke:#5E5952;stroke-width:1.6px"/></g>` +
      base('#2F2B28', CI_CUFF) +
      `<g class="f"><path fill="#3A3633" d="${CI_CUFF}"/></g><g class="i" style="stroke-width:2.6px"><path d="${CI_CUFF}"/></g></g>` +
      `<g class="i"><path d="M18 18H82V82H18Z" style="stroke-width:1.8px"/></g>` +
      `<g transform="${CI_FIG}"><g class="a-ghost" opacity="0">${ciHand('#F4EFE2')}</g><g class="a-ghost" opacity="0"><g fill="#F4EFE2">${CI_EAR}${CI_HEAD}</g></g></g>`,
  },
  divine: {
    svg:
      `<g class="f"><path fill="#BFD5E6" d="${DV_RIM_OUT}"/><g class="a-sky"><circle fill="#8EB5D6" cx="50" cy="50" r="18"/>${DV_CLOUDS.map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join('')}</g>` +
      `<path fill="#F4F7F2" fill-rule="evenodd" d="${DV_RIM_OUT}${DV_RIM_IN}"/><path fill="#F4F7F2" d="${DV_SPOKES}"/><path fill="#F4F7F2" fill-rule="evenodd" d="${DV_RING}"/></g>` +
      `<g class="i"><path d="${DV_RIM_OUT}"/><path d="${DV_RIM_IN}" style="stroke-width:2.2px"/><path d="${DV_SPOKES}" style="stroke-width:2px"/><path d="${DV_RING}" style="stroke-width:2.4px"/></g>`,
  },
  dedos: {
    vb: '0 0 62 100',
    svg:
      base('#D8C6A4', DD_WRIST) +
      `<g class="f"><path fill="#E4D2B0" d="${DD_WRIST}"/></g><g class="i"><path d="${DD_WRIST}"/><path d="M33.6 78.6L31.6 95.6" style="stroke-width:1.6px"/></g>` +
      DD_FINGERS.map((f) => ddFinger(f)).join('') +
      ddFinger(DD_FRONT, 'a-idx') +
      base('#E2D2B2', DD_PALM) +
      `<g class="f"><path fill="${DD_SKIN}" d="${DD_PALM}"/></g><g class="i"><path d="M19.6 45L20.6 73.2C20.8 77.4 22.6 79.2 26.4 79.2H47.4C51.2 79.2 53.8 77.6 54 73L55 45.4"/><path d="M46.6 40.6V47.4M31.2 40.6L32 46.6M24.8 52C25.6 56 26.2 60 26.4 63" style="stroke-width:1.6px"/></g>`,
  },
  reloj: {
    vb: '0 0 100 66',
    svg:
      `<g class="a-snooze"><g class="f"><path fill="#9D9D9F" d="${RJ_SNOOZE}"/></g><g class="i"><path d="${RJ_SNOOZE}"/></g></g>` +
      base('#141110', 'M16 54H27V60H16ZM73 54H84V60H73Z', RJ_BODY) +
      base('#0A0707', RJ_SCREEN) +
      `<g class="f"><path fill="#1B1A18" d="M16 54H27V60H16ZM73 54H84V60H73Z"/><path fill="#2A2524" d="${RJ_BODY}"/><path fill="#110D0C" d="${RJ_SCREEN}"/></g>` +
      `<g class="i"><path d="M16 54V60H27V54M73 54V60H84V54"/><path d="${RJ_BODY}"/><path d="${RJ_SCREEN}" style="stroke-width:1.6px;stroke:#3B3431"/></g>` +
      `<g class="a-digits"><path d="${RJ_DIGITS}" fill="none" stroke="#F0412E" stroke-opacity=".3" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${RJ_DIGITS}" fill="none" stroke="#FF5A3D" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${RJ_AM}" fill="none" stroke="#FF5A3D" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path class="a-dot" fill="#FF5A3D" d="M42.2 30.2H45.4V33.4H42.2ZM42.2 38.6H45.4V41.8H42.2Z"/></g>`,
  },
  gorra: {
    vb: '0 0 100 76',
    svg:
      `<g class="f"><path fill="#C56A2D" d="${GR_CROWN}"/><path fill="#B35E25" d="${GR_BRIM}"/><path fill="#7E4019" d="${GR_UNDER}"/><ellipse fill="#B35E25" cx="59.4" cy="13.4" rx="4.2" ry="2.2"/></g>` +
      `<g class="i"><path d="${GR_CROWN}"/><path d="${GR_BRIM}"/><path d="${GR_UNDER}"/><ellipse cx="59.4" cy="13.4" rx="4.2" ry="2.2"/><path d="M59.4 15.6C50.6 22 45.4 33 45.6 54.4M59.4 15.6C70.4 22 76.6 35 77.6 54.4" style="stroke-width:2px"/>` +
      `<circle cx="51.6" cy="23.2" r=".9" class="fill-ink"/><circle cx="72.4" cy="24" r=".9" class="fill-ink"/>` +
      `<path d="${GR_TEXT}" transform="rotate(-7 57 40)" style="stroke-width:6px"/></g>` +
      `<g class="f"><path d="${GR_TEXT}" transform="rotate(-7 57 40)" fill="none" stroke="#F6EBD6" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g>`,
  },
  vinil: {
    svg:
      `<g class="a-disc"><g class="f"><circle fill="#2F5DA8" cx="50" cy="50" r="42"/><g fill="none" stroke="#24498A" stroke-width="1"><circle cx="50" cy="50" r="36.5"/><circle cx="50" cy="50" r="31"/><circle cx="50" cy="50" r="25"/><circle cx="50" cy="50" r="19.5"/></g>` +
      `<circle fill="#B9B5E8" cx="50" cy="50" r="14"/><path d="M42 46H58M44 54H56" fill="none" stroke="#9893CF" stroke-width="1.4" stroke-linecap="round"/></g>` +
      `<g class="i"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="14" style="stroke-width:2px"/><circle class="fill-ink" cx="50" cy="50" r="1.9"/>` +
      `<path d="${VN_LOVE}${VN_ALWAYS}" style="stroke:#F4EFE2;stroke-width:1.5px"/><path d="${VN_MAC}" transform="translate(-9 -2.4)" style="stroke:#F4EFE2;stroke-width:1.5px"/></g></g>` +
      `<g class="f"><path d="M23 31C29 22.4 38.6 16.6 49.6 15.6M77.6 69.4C73.4 77 66.4 82.4 58.6 84.4" fill="none" stroke="#FFFFFF" stroke-opacity=".55" stroke-width="3" stroke-linecap="round"/></g>`,
  },
  cabeza: {
    vb: '0 0 84 106',
    svg:
      `<g class="a-head"><g class="f"><ellipse fill="#E9B597" cx="10" cy="42" rx="4.4" ry="7.4"/><ellipse fill="#E9B597" cx="74" cy="42" rx="4.4" ry="7.4"/><path fill="#E9B597" d="${CB_HEAD}"/><path fill="#D99A7B" d="${CB_KNOT}"/>` +
      `<circle fill="#E58A8A" fill-opacity=".55" cx="23" cy="52" r="7"/><circle fill="#E58A8A" fill-opacity=".55" cx="61" cy="49" r="7.4"/><path fill="#8A5A3C" fill-opacity=".8" d="${CB_BEARD}"/></g>${base('#1F1A19', CB_HAIR)}<g class="f"><path fill="#3A3230" d="${CB_HAIR}"/>` +
      `<path fill="#EFA88E" d="${CB_NOSE}"/><ellipse fill="#FFFFFF" cx="27" cy="40" rx="6.2" ry="10.4" transform="rotate(-12 27 40)"/><ellipse fill="#FFFFFF" cx="57.4" cy="33.4" rx="11.4" ry="6.2"/>` +
      `<path fill="#C2414B" d="${CB_MOUTH}"/><path fill="#FFFFFF" d="M39.4 56.8H41.8V59.2H39.4ZM42.2 56.8H44.6V59.2H42.2Z"/></g>` +
      `<g class="i"><ellipse cx="10" cy="42" rx="4.4" ry="7.4"/><ellipse cx="74" cy="42" rx="4.4" ry="7.4"/><path d="${CB_HEAD}"/><path d="${CB_KNOT}"/><path d="${CB_HAIR}" style="stroke-width:2px"/>` +
      `<path d="${CB_NOSE}" style="stroke-width:2.2px"/><path d="M39.6 20.4C40.6 19.2 41.6 19.6 41.8 20.8M42.4 20.8C42.6 19.6 43.6 19.2 44.6 20.4" style="stroke-width:1.8px"/>` +
      `<ellipse cx="27" cy="40" rx="6.2" ry="10.4" transform="rotate(-12 27 40)" style="stroke-width:2.2px"/><ellipse cx="57.4" cy="33.4" rx="11.4" ry="6.2" style="stroke-width:2.2px"/>` +
      `<g class="a-pup"><circle cx="27.6" cy="42" r="3.8" style="fill:#7A5230;stroke-width:1.4px"/><circle class="fill-ink" cx="27.8" cy="42.2" r="1.7"/></g>` +
      `<g class="a-pup"><circle cx="56" cy="33.6" r="4.4" style="fill:#7A5230;stroke-width:1.4px"/><circle class="fill-ink" cx="55.6" cy="33.8" r="2"/></g>` +
      `<path d="M47 41.4C51 44.6 60 44.4 66 40.6M20.4 52.4C23.6 53.6 28.6 53 32 50.6" style="stroke-width:1.8px"/><path d="${CB_MOUTH}" style="stroke-width:2.2px"/></g></g>` +
      `<path class="a-string" d="M42 75C40 79.6 44 83.4 42 88" fill="none" stroke="var(--stk-ink)" stroke-width="1.3" stroke-linecap="round"/>` +
      `<g class="a-man"><g class="i"><path class="fill-ink" d="${CB_MAN}"/></g></g>`,
  },
  labios: {
    vb: '0 0 100 64',
    svg:
      `<g class="f"><path fill="#3A1418" d="${LB_IN}"/><path fill="#FBF7EE" d="${LB_TEETH}"/><path fill="#1B1A18" d="${LB_GAPS}"/></g>` +
      `<g class="a-low"><g class="f"><path fill="#D6284A" d="${LB_LOW}"/><path d="M34 45.6C41 47.6 50 48 60 46.4" fill="none" stroke="#F7B8C2" stroke-width="2.6" stroke-linecap="round"/></g><g class="i"><path d="${LB_LOW}"/></g></g>` +
      `<g class="f"><path fill="#D6284A" d="${LB_UP}"/><path d="M60 18.6C66 16.6 72 17 77 19.4" fill="none" stroke="#F7B8C2" stroke-width="2.2" stroke-linecap="round"/></g>` +
      `<g class="i"><path d="${LB_UP}"/></g>`,
  },
};
