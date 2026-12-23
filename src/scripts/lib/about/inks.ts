// Las tintas del retrato. La hoja de recortes viene impresa una sola vez; las demás tiradas salen de ella: cada píxel dice cuánta
// tinta tiene (de 0, el blanco del papel, a 1, tinta llena) y con eso se busca su color en la tirada nueva. El grano se conserva.
import type { Bit, Point } from './pose';

export type RGB = readonly [r: number, g: number, b: number];
/** Papel, tinta y, si lleva, un medio tono aparte (la cara). */
type Duo = readonly [paper: string, ink: string, mid?: string];
type Run = Readonly<Record<string, Duo>>;
/** De menos a más tinta: blanco del papel, papel, medio tono y tinta. */
type Stops = readonly [RGB, RGB, RGB, RGB];

/** Trama con la que se cambia de tinta, en px del retrato: lado y giro de la celda, y ancho de la orilla de puntos. */
export const CELL = 24;
export const TILT: Point = [0.819, 0.574];
export const EDGE = 190;
/** Radio del punto para que la celda quede tapada en la proporción `k` (0 nada, 1 completa). */
export const dotSize = (k: number): number => 0.76 * k ** 0.65;

const WHITE = '#faf6ec';
/** Con qué está impresa la hoja (docs/tools/portrait/pieces.py). Es la tirada 0. */
const PRINTED: Run = {
  hoja: ['#e9a892', '#d3775f'],
  sol: ['#f0c32e', '#dd8a2b'],
  tira: ['#f4efe2', '#8eb5d6'],
  busto: ['#f4efe2', '#1b1a18'],
  'saco-izq': ['#f4efe2', '#9e1b36'],
  'saco-der': ['#c9a274', '#2b1a12'],
  solapa: ['#a9c6de', '#1d3357'],
};
const RUNS: readonly Run[] = [
  PRINTED,
  {
    hoja: ['#83c2b6', '#3f938c'],
    sol: ['#ef6448', '#b82f41'],
    tira: ['#f4efe2', '#ef6448'],
    busto: ['#ffe6d6', '#1d2b60', '#f0705c'],
    'saco-izq': ['#f4efe2', '#2f5da8'],
    'saco-der': ['#e6b7cc', '#46214d'],
    solapa: ['#f0c32e', '#7d470c'],
  },
  {
    hoja: ['#ee8062', '#c14a3a'],
    sol: ['#8ed0c4', '#2f8a84'],
    tira: ['#f4efe2', '#5b3b8f'],
    busto: ['#fdf3c9', '#2b1f63', '#8d76cf'],
    'saco-izq': ['#f4efe2', '#5a3aa0'],
    'saco-der': ['#f0c32e', '#6d3a12'],
    solapa: ['#f4a9b8', '#8f1f4e'],
  },
  {
    hoja: ['#f0c32e', '#dd8a2b'],
    sol: ['#f4a9b8', '#db5a7e'],
    tira: ['#f4efe2', '#3fa7a0'],
    busto: ['#f4f0cf', '#123c3c', '#58a98c'],
    'saco-izq': ['#f4efe2', '#1f705d'],
    'saco-der': ['#ee8062', '#4c1728'],
    solapa: ['#cbb9e6', '#3d2b6d'],
  },
];
export const RUN_COUNT = RUNS.length;
/** Antes de entintarse, los recortes son fotocopias. */
export const COPY = -1;

const LUMA: RGB = [0.299, 0.587, 0.114];
const dot = (a: RGB, b: RGB) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
const rgb = (hex: string): RGB => [channel(hex, 1), channel(hex, 3), channel(hex, 5)];
/** Gris de fotocopia: un poco cálido y con más contraste. */
const grey = (c: RGB): RGB => {
  const l = clamp01((dot(c, LUMA) - 0.5) * 1.12 + 0.5);
  return [l * 0.985, l * 0.97, l * 0.935];
};
const stopsOf = ([paper, ink, mid]: Duo): Stops => {
  const [p, i] = [rgb(paper), rgb(ink)];
  return [rgb(WHITE), p, mid ? rgb(mid) : mix(p, i, 0.5), i];
};

export interface Plate {
  /** Cuánta tinta tiene un color: `dot(blanco − color, axis)`. */
  axis: RGB;
  /** Tinta que corresponde al papel solo y al medio tono. */
  knee: Point;
  /** Colores de la pieza como está impresa y en cualquier tirada. */
  printed: Stops;
  run(index: number): Stops;
}

/** La placa de una pieza: cómo leer su tinta y qué color le toca en cada tirada. */
export function plateOf({ id }: Pick<Bit, 'id'>): Plate {
  const printed = stopsOf(PRINTED[id]);
  const [white, paper, , ink] = printed;
  const far: RGB = [white[0] - ink[0], white[1] - ink[1], white[2] - ink[2]];
  const size = dot(far, far);
  const axis: RGB = [far[0] / size, far[1] / size, far[2] / size];
  const knee = Math.max(0.03, dot([white[0] - paper[0], white[1] - paper[1], white[2] - paper[2]], axis));
  return {
    axis,
    knee: [knee, (knee + 1) / 2],
    printed,
    run: (index) =>
      index === COPY
        ? [grey(printed[0]), grey(printed[1]), grey(printed[2]), grey(printed[3])]
        : stopsOf(RUNS[index][id]),
  };
}

/** Color de la tirada para cierta cantidad de tinta (la misma cuenta que `inkAt` en portrait-gl.ts). */
function inkAt(stops: Stops, s: number, [paper, mid]: Point): RGB {
  if (s < paper) return mix(stops[0], stops[1], clamp01(s / paper));
  if (s < mid) return mix(stops[1], stops[2], (s - paper) / (mid - paper));
  const full = mix(stops[2], stops[3], clamp01((s - mid) / (1 - mid)));
  return s > 1 ? mix(full, [0, 0, 0], Math.min(1, (s - 1) * 0.8)) : full;
}

/** Pasos de la tabla de tinta y hasta cuánta cubre (las sombras más hondas pasan de 1). */
const STEPS = 320;
const DEEPEST = 1.25;

/** Vuelve a imprimir los píxeles de una pieza: para el lienzo sin WebGL. */
export function reprint(px: Uint8ClampedArray, { axis, knee, printed, run }: Plate, index: number): void {
  const stops = run(index);
  const table = new Float32Array((STEPS + 1) * 3);
  for (let i = 0; i <= STEPS; i++) {
    const s = (i / STEPS) * DEEPEST;
    const was = dot(inkAt(printed, s, knee), LUMA);
    inkAt(stops, s, knee).forEach((v, k) => {
      table[i * 3 + k] = (v - was) * 255;
    });
  }
  const white = dot(printed[0], axis);
  const step = STEPS / DEEPEST;
  for (let i = 0; i < px.length; i += 4) {
    if (!px[i + 3]) continue;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const s = white - (r * axis[0] + g * axis[1] + b * axis[2]) / 255;
    const at = Math.min(STEPS, Math.max(0, Math.round(s * step))) * 3;
    const light = r * LUMA[0] + g * LUMA[1] + b * LUMA[2];
    px[i] = table[at] + light;
    px[i + 1] = table[at + 1] + light;
    px[i + 2] = table[at + 2] + light;
  }
}
