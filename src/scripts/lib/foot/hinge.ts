// La bisagra de una letra troquelada: cuánto pesa, cuánto la frena el aire, qué recuerda el doblez y cómo se ve desde la pantalla.
// Sin DOM. Ángulos en radianes: 0 es cerrada, embonada en su hueco; π, colgando pegada a la hoja. El doblez va por abajo de la letra.

export interface Fall {
  readonly a: number;
  readonly w: number;
}

export interface Forces {
  /** Dónde descansa abierta. */
  rest: number;
  /** Cuánto la levanta el puntero que tiene encima. */
  lift: number;
  /** La mano que la lleva: a qué ángulo y qué tan firme (rad/s: 40 la sigue pegada, 12 la sube sin prisa). */
  hold?: { a: number; firm: number };
}

/** El peso la tira y el doblez la regresa a como quedó marcado: juntos deciden cuánto tarda en caer (≈ 0.5 s) y cuánto se mece. */
const WEIGHT = 62;
const FOLD = 32;
/** El aire frena más mientras más rápido va: por eso no se azota. */
const AIR = 3;
const DRAG = 0.24;
/** Con el puntero encima se levanta sin mecerse. */
const STEADY = 9;
/** Pegada a la hoja ya no puede bajar más: rebota tantito. Al cerrar, el hueco la detiene. */
export const FLAT = 3;
const SLAP = 0.3;
const FIT = 0.1;
/** Paso fijo de cálculo: cae igual a 30 que a 120 cuadros por segundo. */
const STEP = 1 / 240;

const clamp = (lo: number, hi: number, v: number): number => Math.min(hi, Math.max(lo, v));

function once(s: Fall, { rest, lift, hold }: Forces, dt: number): Fall {
  let turn: number;
  if (hold) turn = (hold.a - s.a) * hold.firm ** 2 - s.w * hold.firm * 2;
  else {
    const still = rest - lift;
    const mark = still - (WEIGHT * Math.sin(still)) / FOLD;
    const air = AIR + (lift > 0 ? STEADY : 0) + DRAG * Math.abs(s.w);
    turn = WEIGHT * Math.sin(s.a) + FOLD * (mark - s.a) - air * s.w;
  }
  const w = s.w + turn * dt;
  const a = s.a + w * dt;
  if (a < 0) return { a: 0, w: -w * FIT };
  if (a > FLAT) return { a: FLAT, w: -w * SLAP };
  return { a, w };
}

/** Avanza la letra `dt` segundos. */
export function fallOn(s: Fall, forces: Forces, dt: number): Fall {
  const time = Math.min(dt, 0.05);
  const steps = Math.max(1, Math.round(time / STEP));
  let next = s;
  for (let i = 0; i < steps; i++) next = once(next, forces, time / steps);
  return next;
}

/** Ya casi no se mueve: se puede dejar en su lugar y dejar de calcular. */
export const isCalm = (s: Fall, { rest, lift, hold }: Forces): boolean =>
  !hold && Math.abs(s.a - rest + lift) < 0.002 && Math.abs(s.w) < 0.012;

/** Desde dónde se ve la palabra (`perspective` del CSS): qué tan lejos, qué tan arriba del doblez y en qué x. En px. */
export interface Lens {
  far: number;
  up: number;
  x: number;
}

/** Cuánto se agranda un punto de la letra a `r` px del doblez. */
export const grow = ({ far }: Lens, r: number, a: number): number => far / (far - r * Math.sin(a));

/** Dónde se ve ese punto en la pantalla, en px desde el doblez: hacia abajo es positivo. */
export const drop = (lens: Lens, r: number, a: number): number =>
  (lens.up - r * Math.cos(a)) * grow(lens, r, a) - lens.up;

/** Al revés: qué punto de la letra (px desde el doblez) se ve a esa altura de la pantalla. */
export function gripAt({ far, up }: Lens, y: number, a: number): number {
  const q = y + up;
  return (far * (up - q)) / (far * Math.cos(a) - q * Math.sin(a));
}

/** Y a qué ángulo tiene que estar la letra para que el punto `r` quede justo ahí. */
export function angleAt({ far, up }: Lens, r: number, y: number): number {
  const q = y + up;
  const reach = Math.hypot(q, far);
  return clamp(0, FLAT, Math.atan2(far, q) + Math.asin(clamp(-1, 1, (far * (q - up)) / (r * reach))));
}

/** ¿Se ve por enfrente? Se decide desde el ojo, no a los 90° exactos: si no, de canto desaparecería un momento. */
export const isFront = ({ far, up }: Lens, a: number): boolean => far * Math.cos(a) > up * Math.sin(a);
