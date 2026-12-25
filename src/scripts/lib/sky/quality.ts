// Cuántos pixeles se pintan. Empieza con lo que da la pantalla y, si la tarjeta no alcanza a llevar el paso, primero baja las nubes (son
// borrosas: casi no se nota) y luego todo lo demás.
import type { View } from './flight';

export interface Quality {
  readonly level: number;
  /** Densidad del lienzo y, respecto a él, la de las capas de nubes. `isSharp` = las letras que pinte se van a ver nítidas. */
  sizeFor(view: View): { dpr: number; detail: number; isSharp: boolean };
  /** Recibe lo que tardó el cuadro. `true` = acaba de bajar un escalón. */
  watch(dt: number): boolean;
}

/** Alcanza justo para 1440 × 900 al doble de densidad: si el lienzo sale con menos pixeles que la pantalla, las letras se ven suaves. */
const MAX_PIXELS = 5.2e6;
const MAX_CLOUD_PIXELS = 1.5e6;
/** Escalones: cuánto queda de las nubes y tope de densidad del lienzo. */
const STEPS: readonly (readonly [clouds: number, dpr: number])[] = [
  [1, 2],
  [0.55, 2],
  [0.4, 1.25],
  [0.3, 0.8],
];
/** Con esta densidad una letra ya se ve nítida, aunque la pantalla tenga más. */
const FINE = 1.75;
/** Segundos por cuadro que ya se notan, y cuánto espera entre un escalón y otro. */
const SLOW = 0.0235;
const PATIENCE = 1.2;
const BEAT = 1 / 60;
/** Cuántos cuadros escucha para saber a qué ritmo pinta el navegador, y cuánto lo espera, en ms. */
const LISTEN = 12;
const DEAF = 700;

/**
 * Cada cuántos segundos pinta el navegador cuando no tiene nada que hacer. Para ahorrar batería, Chrome y el iPhone se limitan a 30 cuadros:
 * eso no es que la tarjeta no alcance, y bajar la calidad no lo arregla. Se escucha antes de prender el cielo.
 */
export function listenBeat(): Promise<number> {
  return new Promise((done) => {
    const gaps: number[] = [];
    let last = 0;
    let frame = 0;
    const finish = (): void => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      // El cuarto más rápido: mientras llegan las imágenes, algunos cuadros se atrasan. Una pestaña escondida no pinta ninguno.
      const calm = gaps.sort((a, b) => a - b)[gaps.length >> 2];
      done(calm ? calm / 1000 : BEAT);
    };
    const next = (ms: number): void => {
      if (last) gaps.push(ms - last);
      last = ms;
      if (gaps.length === LISTEN) return finish();
      frame = requestAnimationFrame(next);
    };
    const timer = window.setTimeout(finish, DEAF);
    frame = requestAnimationFrame(next);
  });
}

export function createQuality(beat = BEAT): Quality {
  const slow = Math.max(SLOW, beat * 1.4);
  let level = 0;
  let pace = beat;
  let since = 0;
  return {
    get level() {
      return level;
    },
    sizeFor({ w, h }) {
      const [clouds, most] = STEPS[level];
      const screen = window.devicePixelRatio || 1;
      const dpr = Math.min(screen, most, Math.sqrt(MAX_PIXELS / (w * h)));
      return {
        dpr,
        detail: Math.min(1, Math.sqrt((MAX_CLOUD_PIXELS * clouds) / (w * h * dpr * dpr))),
        isSharp: dpr >= Math.min(screen, FINE),
      };
    },
    watch(dt) {
      since += dt;
      pace += (dt - pace) * 0.06;
      if (pace < slow || since < PATIENCE || level === STEPS.length - 1) return false;
      level += 1;
      since = 0;
      pace = beat;
      return true;
    },
  };
}
