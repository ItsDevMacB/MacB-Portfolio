// Qué tan fino se pinta el cuarto. Empieza con lo que da la tarjeta (se mide al prepararlo) y, si no lleva el paso, baja un escalón: primero
// las sombras, que casi no se nota, y luego los pixeles.
import type { Detail } from './gl-room';
import type { Size } from './spots';

export interface Pace {
  sizeFor(size: Size): { dpr: number; detail: Detail };
  /** Recibe lo que tardó el cuadro. `true` = acaba de bajar un escalón. */
  watch(dt: number): boolean;
}

/** Escalones: tope de densidad, lado del mapa de sombra, muestras de cada sombra y cuánto cuesta el pixel respecto al primero. */
const GRADES: readonly (readonly [dpr: number, shadow: number, taps: number, cost: number])[] = [
  [2, 2048, 16, 1],
  [1.5, 1024, 12, 0.94],
  [1.25, 1024, 8, 0.88],
  [1, 1024, 6, 0.85],
  [0.8, 512, 4, 0.8],
  [0.64, 512, 4, 0.8],
];
/** El último escalón es solo para ventanas anchas, donde todavía quedan estos pixeles de lado a lado: con menos se ve borroso. */
const SHARP = 1200;
/** Lo que se le puede dedicar a un cuadro para que salgan 60 por segundo, en ms. */
const BUDGET = 13.5;
/** Un cuadro más lento que esto en el escalón más bajo, en ms: la foto se ve mejor que un cuarto a tirones. */
const LIMIT = 34;
/** Segundos por cuadro que ya se notan, y cuánto espera entre un escalón y otro. */
const SLOW = 0.0235;
const PATIENCE = 1.1;

const dprAt = (k: number): number => Math.min(window.devicePixelRatio || 1, GRADES[k][0]);
const lastFor = ({ w }: Size): number => GRADES.length - (w * dprAt(GRADES.length - 1) >= SHARP ? 1 : 2);

/** Millones de pixeles que se pintan en ese escalón, contando lo que se ahorra. */
const loadAt = (k: number, { w, h }: Size): number => ((w * h) / 1e6) * dprAt(k) ** 2 * GRADES[k][3];

/** Lo que puede tardar la tarjeta en un millón de pixeles (ms): con `fine` sale todo lo fino que da la pantalla; arriba de `most`, ni lo más
    sencillo se mueve bien. Depende de la ventana: un celular pinta la cuarta parte que una computadora. */
export const rangeFor = (size: Size): { fine: number; most: number } => ({
  fine: BUDGET / loadAt(0, size),
  most: LIMIT / loadAt(lastFor(size), size),
});

/** `beat` = cada cuántos segundos pinta el navegador; `speed` = ms que cuesta cada millón de pixeles con todo. */
export function createPace(beat: number, speed: number): Pace {
  const slow = Math.max(SLOW, beat * 1.4);
  let grade = -1;
  let last = GRADES.length - 1;
  let mean = beat;
  let since = 0;
  return {
    sizeFor(size) {
      last = lastFor(size);
      if (grade < 0) {
        const fits = GRADES.findIndex((_, k) => loadAt(k, size) * speed <= BUDGET);
        grade = fits < 0 ? last : fits;
      }
      grade = Math.min(grade, last);
      const [, shadow, taps] = GRADES[grade];
      return { dpr: dprAt(grade), detail: { shadow, taps } };
    },
    watch(dt) {
      since += dt;
      mean += (dt - mean) * 0.06;
      if (mean < slow || since < PATIENCE || grade >= last) return false;
      grade += 1;
      since = 0;
      mean = beat;
      return true;
    },
  };
}
