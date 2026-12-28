// Lee de la página lo que la escena necesita: dónde descansa el globo y dónde hay letras. Así el acomodo vive en un solo lugar
// (styles/sky.css) y lo comparten la versión quieta y la viva. Todo se mide sin transformaciones: da igual si algo viene entrando.
import { spot } from '../moment/ease';
import type { Pose } from './flight';
import { ART, type Disc } from './stage';
import type { Box } from './veil';

function boxOf(el: HTMLElement, root: HTMLElement, open = 1): Box {
  const { x, y } = spot(el, root);
  return { left: x, top: y, right: x + el.offsetWidth, bottom: y + el.offsetHeight, open };
}

/** El lugar del globo es el de su imagen en la versión quieta. */
export function restOf(root: HTMLElement): Pose {
  const head = root.querySelector<HTMLElement>('.sky-head');
  if (!head) throw new Error('Falta el globo en Créditos');
  const { left, top } = boxOf(head, root);
  const k = head.offsetWidth / ART.w;
  return { x: left + ART.cx * k, y: top + ART.cy * k, h: ART.face * k, turn: 0 };
}

/** La luna: arriba a la derecha, de donde viene la luz, y siempre abajo de los créditos. */
export function moonOf(root: HTMLElement): Disc {
  const moon = root.querySelector<HTMLElement>('.sky-moon');
  if (!moon) throw new Error('Falta la luna en Créditos');
  const { left, top, right, bottom } = boxOf(moon, root);
  return [(left + right) / 2, (top + bottom) / 2, (right - left) / 2];
}

/** Dónde se lee, y cuánto se adelgazan ahí las nubes. */
const READING: readonly (readonly [sel: string, open: number])[] = [
  ['.sky-title, .sky-row', 1],
  ['.sky-quote', 0.42],
  ['.sky-card, .sky-bye, .sky-sign', 0.3],
];

export const wordsOf = (root: HTMLElement): Box[] =>
  READING.flatMap(([sel, open]) =>
    [...root.querySelectorAll<HTMLElement>(sel)].filter((el) => el.offsetWidth).map((el) => boxOf(el, root, open)),
  );

/** Lo que mide, desde la orilla de abajo, la parte donde se lee: el mar de nubes se asoma por arriba de la frase. */
export function lowOf(root: HTMLElement): number {
  const quote = root.querySelector<HTMLElement>('.sky-quote');
  if (!quote) throw new Error('Falta la frase en Créditos');
  return root.offsetHeight - boxOf(quote, root).top;
}

/** Dónde quedó lo que lleva tinta: si se movió, hay que volver a escribirlo (ink.ts). */
export const inkedAt = (root: HTMLElement): string =>
  [...root.querySelectorAll('[data-ink]')]
    .map((el) => el.getBoundingClientRect())
    .map(({ x, y, width, height }) => [x, y, width, height].map((v) => v.toFixed(1)).join())
    .join(' ');
