// Cuentas que comparten las partes de la frase. Un momento («beat») es la posición dentro de la escena: ver moment.ts.
export interface Point {
  x: number;
  y: number;
}
export type Span = readonly [from: number, to: number];

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Qué parte de un tramo ya pasó, de 0 a 1. */
export const part = (beat: number, [from, to]: Span): number => clamp01((beat - from) / (to - from));
export const smooth = (t: number): number => t * t * (3 - 2 * t);
export const out3 = (t: number): number => 1 - (1 - t) ** 3;
/** Se pasa un poco y regresa. */
export const back = (t: number, over = 2): number => 1 + (over + 1) * (t - 1) ** 3 + over * (t - 1) ** 2;
export const px = (v: number): string => `${v.toFixed(1)}px`;
export const deg = (v: number): string => `${v.toFixed(2)}deg`;

/** Esquina de un elemento dentro del tablero, sin contar transformaciones: no hace falta quitarlas para medir. */
export function spot(el: HTMLElement, world: HTMLElement): Point {
  let x = 0;
  let y = 0;
  for (let at: HTMLElement | null = el; at && at !== world; at = at.offsetParent as HTMLElement | null) {
    x += at.offsetLeft;
    y += at.offsetTop;
  }
  return { x, y };
}
