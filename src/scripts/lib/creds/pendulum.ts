// El péndulo del gafete: gravedad, freno del aire y un poco de retraso de la tarjeta respecto a la cinta. Sin DOM.
// Ángulos en radianes; positivo es hacia la izquierda (como `rotate()` de CSS con el eje arriba).

export interface Swing {
  /** Ángulo de la cinta y su velocidad. */
  readonly a: number;
  readonly w: number;
  /** La tarjeta cuelga del broche: se atrasa al arrancar y se pasa al frenar. */
  readonly lag: number;
  readonly lagV: number;
  /** Cuánto se estira la cinta, en px. */
  readonly pull: number;
  readonly pullV: number;
}

export interface Forces {
  /** Empujón lateral, en rad/s². */
  push: number;
  /** La mano que lo jala: a qué ángulo y cuánto estira la cinta. */
  hold?: { a: number; pull: number };
}

export const REST: Swing = { a: 0, w: 0, lag: 0, lagV: 0, pull: 0, pullV: 0 };

/** Un vaivén completo tarda ≈ 1.75 s y a los 5 ya casi no se nota. */
const GRAVITY = 12.9;
const AIR = 1.2;
/** La mano: resorte firme, sin rebote. */
const GRIP = 240;
const GRIP_DRAG = 26;
const CLIP = { back: 95, drag: 7.5, inertia: 0.42 } as const;
const STRETCH = { back: 420, drag: 17 } as const;
/** Paso fijo de cálculo: da lo mismo a 30 que a 120 cuadros por segundo. */
const STEP = 1 / 240;
export const MAX_ANGLE = 1.05;

function once(s: Swing, { push, hold }: Forces, dt: number): Swing {
  const turn = hold ? (hold.a - s.a) * GRIP - s.w * GRIP_DRAG : -GRAVITY * Math.sin(s.a) - AIR * s.w + push;
  const w = s.w + turn * dt;
  const lagV = s.lagV + (-CLIP.back * s.lag - CLIP.drag * s.lagV - CLIP.inertia * turn) * dt;
  const pullV = s.pullV + (((hold?.pull ?? 0) - s.pull) * STRETCH.back - s.pullV * STRETCH.drag) * dt;
  const a = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, s.a + w * dt));
  return { a, w, lag: s.lag + lagV * dt, lagV, pull: s.pull + pullV * dt, pullV };
}

/** Avanza el péndulo `dt` segundos. */
export function swingOn(s: Swing, forces: Forces, dt: number): Swing {
  const time = Math.min(dt, 0.05);
  const steps = Math.max(1, Math.round(time / STEP));
  let next = s;
  for (let i = 0; i < steps; i++) next = once(next, forces, time / steps);
  return next;
}

/** Ya casi no se mueve: se puede dejar derecho y dejar de calcular. */
export const isCalm = (s: Swing): boolean =>
  Math.abs(s.a) < 0.0012 &&
  Math.abs(s.w) < 0.006 &&
  Math.abs(s.lag) < 0.002 &&
  Math.abs(s.lagV) < 0.02 &&
  Math.abs(s.pull) < 0.08 &&
  Math.abs(s.pullV) < 0.8;
