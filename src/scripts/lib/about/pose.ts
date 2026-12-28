// Coreografía del retrato: dónde va, qué tan doblada está y cuánta tinta tiene cada pieza según el avance del scroll. Todo sale
// del avance, así que al regresar se despega igual. Medidas en px del lienzo del retrato (data/portrait.json), sin tocar la página.
import { bits, height, width } from '../../../data/portrait.json';

export type Point = readonly [x: number, y: number];
type Rect = readonly [x: number, y: number, w: number, h: number];

export const WIDTH = width;
export const HEIGHT = height;

export interface Bit {
  id: string;
  /** Caja de la pieza en el retrato (con margen para la sombra) y su lugar en la hoja de recortes (0 a 1). */
  box: Rect;
  at: Rect;
  center: Point;
  poly: readonly Point[];
  /** Hacia dónde se levanta: la orilla que ninguna pieza de encima tapa. */
  dir: Point;
  /** De dónde a dónde llega la pieza en esa dirección, medido desde su centro. */
  reach: Point;
  /** Lugar en el que espera, suelta sobre el tapete: desplazamiento y giro. */
  away: readonly [x: number, y: number, turn: number];
  high: number;
  curl: number;
  /** La cara: se levanta y se asienta entera, sin doblarse. */
  face: boolean;
}

export interface Pose {
  x: number;
  y: number;
  turn: number;
  /** Altura de toda la pieza sobre la mesa. */
  z: number;
  /** Línea de doblez y radio de la curva: lo que queda después de la línea se levanta. */
  fold: number;
  radius: number;
}

interface Plan {
  away: readonly [x: number, y: number, turn: number];
  dir: Point;
  /** Altura a la que viaja y cuánto se curva mientras tanto (0 plana, 1 completa). */
  high: number;
  curl: number;
}

/**
 * Todo espera alrededor del busto, como un collage a medio armar. La cara va completa y en su lugar desde el principio, un
 * poco levantada: los papeles del fondo se deslizan por debajo, ella se asienta y el saco se le pega encima.
 */
const PLAN: Record<string, Plan> = {
  hoja: { away: [70, 250, 7], dir: [0.3, -1], high: 16, curl: 0.12 },
  sol: { away: [-190, 150, -40], dir: [-1, 0.25], high: 18, curl: 0.16 },
  tira: { away: [78, -104, 16], dir: [1, -0.2], high: 30, curl: 0.5 },
  busto: { away: [14, -20, -2.4], dir: [0, -1], high: 0, curl: 0 },
  'saco-izq': { away: [-205, 196, -12], dir: [-1, 0.35], high: 150, curl: 1 },
  'saco-der': { away: [176, 168, 13], dir: [1, 0.3], high: 150, curl: 1 },
  solapa: { away: [-420, -60, -24], dir: [-1, 0.2], high: 170, curl: 1 },
};
/** A qué altura espera el busto y cuánto se levanta con el puntero: la cara nunca se dobla. */
const FACE = 'busto';
const HOVER = 74;
const PICKED = 40;

const RAD = Math.PI / 180;
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (t: number, from: number, to: number) => clamp01((t - from) / (to - from));
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const outSine = (t: number) => Math.sin((t * Math.PI) / 2);

/** Las piezas, de abajo hacia arriba: es también el orden en que se pegan. */
export const BITS: readonly Bit[] = bits.map(({ id, box, at, poly }) => {
  const { away, dir, high, curl } = PLAN[id];
  const size = Math.hypot(...dir);
  const to: Point = [dir[0] / size, dir[1] / size];
  const rect: Rect = [box[0] * WIDTH, box[1] * HEIGHT, box[2] * WIDTH, box[3] * HEIGHT];
  const center: Point = [rect[0] + rect[2] / 2, rect[1] + rect[3] / 2];
  const shape = poly.map(([x, y]): Point => [x * WIDTH, y * HEIGHT]);
  const along = shape.map(([x, y]) => (x - center[0]) * to[0] + (y - center[1]) * to[1]);
  return {
    id,
    box: rect,
    at: at as unknown as Rect,
    center,
    poly: shape,
    dir: to,
    reach: [Math.min(...along), Math.max(...along)],
    away: [away[0], away[1], away[2] * RAD],
    high,
    curl,
    face: id === FACE,
  };
});

/** Cuánto tarda una pieza en quedar pegada y cada cuánto despega la siguiente, en partes del recorrido. */
const TAKE = 0.25;
const STEP = (1 - TAKE) / (BITS.length - 1);

/** Avance propio de la pieza `i`: 0 suelta, 1 pegada. */
export const stepOf = (i: number, p: number): number => clamp01((p - i * STEP) / TAKE);

/**
 * Primero se levanta la orilla libre, luego cruza enderezándose y al final se alisa: la línea de doblez barre la pieza de un
 * lado al otro, como cuando pasas la mano para pegarla.
 */
export function poseAt(bit: Bit, t: number, squeeze: number): Pose {
  const [from, to] = bit.reach;
  const go = inOut(bit.face ? t : span(t, 0.12, 0.68));
  const rest = { x: bit.away[0] * squeeze * (1 - go), y: bit.away[1] * (1 - go), turn: bit.away[2] * (1 - go) };
  if (bit.face) return { ...rest, z: HOVER * (1 - inOut(t)), fold: to, radius: 1 };
  const air = Math.sin(Math.PI * span(t, 0.05, 0.72));
  const flat = t < 0.45 ? 1 - outSine(span(t, 0, 0.26)) : inOut(span(t, 0.58, 1));
  return {
    ...rest,
    z: air * bit.high,
    fold: mix(from, to, 1 - bit.curl * (1 - flat)),
    radius: (to - from) * mix(0.72, 1.7, air),
  };
}

/** Cuánta tinta tiene la pieza: le sale detrás de la mano que la alisa. La cara llega ya entintada. */
export const inkedAt = (bit: Bit, t: number): number => (bit.face ? 1 : inOut(span(t, 0.6, 1)));

/** Con el puntero encima, la orilla libre se despega (`lift` de 0 a 1); la cara se levanta entera. */
export function peel(bit: Bit, pose: Pose, lift: number): Pose {
  if (lift <= 0) return pose;
  if (bit.face) return { ...pose, z: pose.z + PICKED * lift, turn: pose.turn - 0.9 * RAD * lift };
  const [from, to] = bit.reach;
  const size = to - from;
  return { ...pose, fold: to - Math.min(230, size * 0.36) * lift, radius: Math.min(120, size * 0.19) };
}

/** Pasa un punto del retrato a la pieza, que puede estar movida y girada. */
function toBit(bit: Bit, pose: Pose, [px, py]: Point): Point {
  const x = px - bit.center[0] - pose.x;
  const y = py - bit.center[1] - pose.y;
  const c = Math.cos(pose.turn);
  const s = Math.sin(pose.turn);
  return [bit.center[0] + x * c + y * s, bit.center[1] - x * s + y * c];
}

function inside(poly: readonly Point[], [x, y]: Point): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}

/** Índice de la pieza de más arriba que está bajo el punto, o −1. */
export function bitUnder(point: Point, poses: readonly Pose[]): number {
  for (let i = BITS.length - 1; i >= 0; i--) {
    if (inside(BITS[i].poly, toBit(BITS[i], poses[i], point))) return i;
  }
  return -1;
}
