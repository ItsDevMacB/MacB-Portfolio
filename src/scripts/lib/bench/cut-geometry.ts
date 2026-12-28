// Corte de tijeras: posiciones como funciones puras del avance (0–1). Sin DOM: por eso al regresar el scroll todo se
// deshace exactamente igual.
//
// Dos filos rectos que giran alrededor del mismo pivote se cruzan sobre la línea de corte a una distancia
// d = filo / sen(ángulo): con las tijeras abiertas el cruce está junto al pivote y al cerrarlas corre hacia la punta.
// Ese cruce es el frente del corte.
// - Al cerrar, las tijeras se quedan quietas y el corte avanza.
// - Al abrir, el corte se queda y las tijeras se deslizan hacia adelante.

/** Medidas del render de las tijeras, en cm. El pivote queda en el centro del cuadro (docs/tools/bench/bench.py). */
export const SCISSORS = { frameW: 23.6, frameH: 11, blade: 10.6, handle: 11.2, edge: 0.36 } as const;

/** Hasta dónde se cierran (fracción de la hoja que alcanza a cortar) y cuánto se pueden abrir por lado. */
const SHUT = 0.9;
const MAX_HALF = (20 * Math.PI) / 180;
/** Parte de cada tijeretazo que se va en cerrar; el resto es abrir y deslizarse. */
const CLOSE = 0.6;

export const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const inOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const out2 = (t: number): number => 1 - (1 - t) ** 2;

export interface CutPlan {
  /** Ancho de la hoja que se corta, en px. */
  width: number;
  /** Píxeles por centímetro de las tijeras. */
  scale: number;
  snips: number;
  /** Avance de cada tijeretazo. */
  step: number;
  /** Distancia pivote–cruce con las tijeras abiertas y cerradas. */
  open: number;
  shut: number;
}

/** Reparte el ancho en tijeretazos enteros según el tamaño de las tijeras. */
export function planCut(width: number, frame: number): CutPlan {
  const scale = frame / SCISSORS.frameW;
  const shut = SCISSORS.blade * SHUT * scale;
  const least = (SCISSORS.edge * scale) / Math.sin(MAX_HALF);
  const snips = Math.max(3, Math.ceil(width / (shut - least)));
  const step = width / snips;
  return { width, scale, snips, step, open: shut - step, shut };
}

export interface CutPose {
  /** x del frente del corte. */
  front: number;
  /** x del pivote. */
  pivot: number;
  /** Medio ángulo de apertura, en radianes. */
  half: number;
}

/** t = 0–1 a lo largo de todos los tijeretazos. El último se queda cerrado: de ahí las tijeras se van. */
export function cutPose(plan: CutPlan, t: number): CutPose {
  const at = clamp01(t) * (plan.snips - (1 - CLOSE));
  const k = Math.min(plan.snips - 1, Math.floor(at));
  const f = at - k;
  const closing = f < CLOSE;
  const d = closing
    ? lerp(plan.open, plan.shut, inOut(f / CLOSE))
    : lerp(plan.shut, plan.open, inOut((f - CLOSE) / (1 - CLOSE)));
  const start = k * plan.step;
  const pivot = closing ? start - plan.open : start + plan.step - d;
  return { front: pivot + d, pivot, half: Math.asin(Math.min(1, (SCISSORS.edge * plan.scale) / d)) };
}

/** Tijeretazos ya cerrados en t: cuando el número cambia, las tijeras acaban de morder (o de soltar, si vas de regreso). */
export function snipsDone(plan: CutPlan, t: number): number {
  return Math.floor(clamp01(t) * (plan.snips - (1 - CLOSE)) + (1 - CLOSE));
}

/** Salida (0–1): las tijeras siguen de largo y se relajan un poco. */
export function exitPose(plan: CutPlan, t: number): CutPose {
  const from = plan.width - plan.shut;
  const run = plan.shut + (SCISSORS.handle + 1.5) * plan.scale;
  const rest = Math.asin((SCISSORS.edge * plan.scale) / plan.shut);
  return { front: plan.width, pivot: from + run * t * t, half: lerp(rest, 0.13, out2(clamp01(t * 1.6))) };
}

export interface Flap {
  /** x del punto donde el papel sigue unido: de ahí sale el doblez. */
  tip: number;
  /** Ángulo del doblez bajo la horizontal, hacia la izquierda (radianes). A 45° lo cortado cuelga derecho. */
  angle: number;
  /** Radio de la curva. */
  radius: number;
  /** Caída de toda la tira cuando ya no la sostiene nada. */
  fall: number;
}

/**
 * La tira cortada. Al principio es corta y tiesa: solo se levanta la orilla. Conforme crece pesa más y el doblez se
 * inclina hasta que cuelga derecho. `loose` (0–1) es lo que pasa después del último tijeretazo.
 */
export function flapPose(front: number, width: number, height: number, loose: number): Flap {
  const heavy = out2(clamp01(front / Math.min(width, height * 3)));
  const grown = out2(clamp01(front / (height * 1.1)));
  const fat = Math.min(66, Math.max(20, height * 0.17));
  return {
    tip: front + loose * height * 0.35,
    angle: lerp(0.2, 0.8, heavy) + loose * 0.25,
    radius: lerp(9, fat, grown),
    fall: loose * loose * (height + fat * 3),
  };
}
