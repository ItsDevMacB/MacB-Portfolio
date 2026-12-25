// El viaje al cielo como función de un solo avance: 0 = en el footer, 0.5 = dentro de la nube, 1 = arriba. Subir y bajar son la misma
// cuenta al derecho y al revés, así se puede interrumpir a la mitad y regresar sin brincos.
import { clamp01, mix, part, smooth, type Span } from '../moment/ease';

export interface View {
  w: number;
  h: number;
}

/** El globo: centro de la cara, alto de la cara y giro (radianes). */
export interface Pose {
  x: number;
  y: number;
  h: number;
  turn: number;
}

/** La hoja de la página al despegar: su matriz de CSS y la cuenta al revés, de la pantalla a la hoja, para el sombreador. */
export interface Sheet {
  css: DOMMatrix;
  back: Float32Array;
}

export interface Flight {
  balloon: Pose;
  sheet: Sheet | null;
  /** Qué tanto se le nota la orilla rasgada a la hoja: al soltarse sale de fuera de la pantalla, no de golpe. */
  torn: number;
  /** Niebla: cuánta hay al centro y hacia dónde es más espesa (−1 arriba, 1 abajo). */
  fog: number;
  tilt: number;
  /** Qué tan adentro de la nube: a la mitad del viaje todo es del mismo color. */
  deep: number;
  /** Pantallas de altura que se han subido: mueve las nubes que pasan. */
  climb: number;
  /** 0 = el aire de abajo, 1 = el de arriba de las nubes. */
  up: number;
  /** Qué tan arriba está todavía el mar de nubes: 1 = nos tapa, 0 = ya en su lugar. */
  over: number;
  /** Lo que se lee (letras, botones): entra al final. */
  ui: number;
}

/** Donde empieza quien abre Créditos sin pasar por la home. */
export const INSIDE = 0.5;
export const UP_SECONDS = 3.7;
export const DOWN_SECONDS = 3;
const SCREENS = 6;

const LEAVE: Span = [0, 0.46];
const TEAR: Span = [0, 0.07];
const GROW: Span = [0.03, 0.55];
const CROSS: Span = [0.02, 0.6];
const HOVER = 0.47;
const FOG_IN: Span = [0.2, 0.46];
const FOG_OUT: Span = [0.54, 0.88];
const EMERGE: Span = [0.46, 1];
const UI: Span = [0.86, 1];

const wide = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const settle = (t: number) => 1 - (1 - t) ** 3.2;

/** Matriz de la hoja: cae, se hace chica y se acuesta hacia atrás, como vista desde un globo que sube. */
export function sheetAt(s: number, view: View): Sheet {
  const m = new DOMMatrix();
  const lens = new DOMMatrix();
  lens.m34 = -1 / (view.h * 1.25);
  const drop = view.h * (0.1 * s + 1.02 * s ** 2.1);
  const size = 1 - 0.56 * s ** 0.9;
  const css = m
    .translate(view.w / 2 - view.w * 0.05 * s, view.h / 2 + drop)
    .multiply(lens)
    .rotateAxisAngle(1, 0, 0, 58 * s ** 1.15)
    .rotateAxisAngle(0, 0, 1, -8 * s + 3 * Math.sin(s * 7))
    .scale(size)
    .translate(-view.w / 2, -view.h / 2);
  return { css, back: invert(css) };
}

/** De la matriz de 4×4 solo importa cómo mueve el plano de la hoja (z = 0): una de 3×3, que aquí se voltea. */
function invert(m: DOMMatrix): Float32Array {
  const [a, b, c, d, e, f, g, h, i] = [m.m11, m.m21, m.m41, m.m12, m.m22, m.m42, m.m14, m.m24, m.m44];
  const A = e * i - f * h;
  const B = f * g - d * i;
  const C = d * h - e * g;
  const det = a * A + b * B + c * C || 1e-6;
  // Por columnas, como lo pide WebGL.
  return new Float32Array(
    [A, B, C, c * h - b * i, a * i - c * g, b * g - a * h, b * f - c * e, c * d - a * f, a * e - b * d].map(
      (v) => v / det,
    ),
  );
}

function balloonAt(p: number, view: View, from: Pose, rest: Pose): Pose {
  const cross = wide(part(p, CROSS));
  const grow = wide(part(p, GROW));
  const hover = view.h * HOVER;
  const lift = wide(part(p, [0.01, 0.44]));
  const land = part(p, [0.5, 1]);
  // Antes de soltarse se agacha tantito; al llegar arriba se pasa y se acomoda.
  const dip = Math.sin(Math.PI * part(p, [0, 0.045])) * from.h * 0.09;
  const y =
    mix(mix(from.y, hover, lift), rest.y, smooth(land)) + dip - Math.sin(Math.PI * settle(land)) * view.h * 0.045;
  const arc = Math.sin(Math.PI * cross);
  return {
    x: mix(from.x, rest.x, cross) + arc * view.w * 0.02,
    y,
    h: Math.exp(mix(Math.log(from.h), Math.log(rest.h), grow)),
    turn: mix(from.turn, 0, cross) + arc * Math.sign(rest.x - from.x) * 0.1,
  };
}

export function flightAt(p: number, view: View, from: Pose, rest: Pose): Flight {
  const below = p < 0.5;
  const thick = below ? smooth(part(p, FOG_IN)) : 1 - smooth(part(p, FOG_OUT));
  return {
    balloon: balloonAt(p, view, from, rest),
    sheet: p < LEAVE[1] ? sheetAt(part(p, LEAVE) ** 1.35, view) : null,
    torn: smooth(part(p, TEAR)),
    fog: mix(-0.5, 1.5, thick),
    tilt: below ? -1 : 1,
    deep: 0.86 * (1 - smooth(clamp01(Math.abs(p - INSIDE) / 0.075))),
    climb: SCREENS * wide(clamp01(p)),
    up: smooth(part(p, [0.42, 0.58])),
    over: 1 - settle(part(p, EMERGE)),
    ui: smooth(part(p, UI)),
  };
}
