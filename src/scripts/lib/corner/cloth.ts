// La cortina de Mi rincón: dos paños. El izquierdo no se mueve; el derecho se recorre y por ahí entra el día. Las medidas son las de PANELS en
// docs/tools/bench/room_desk.py, y la forma de los pliegues está en shaders.ts (`draped`).
export interface Panel {
  /** Orilla que no se mueve, hacia dónde corre la tela, cuántos cm de tela son, qué tan extendida va y semilla de sus pliegues. */
  from: number;
  way: 1 | -1;
  long: number;
  spread: number;
  seed: number;
  /** Cuántos cm de tela siguen del otro lado de la orilla fija: solo se ven en ventanas muy anchas. */
  back: number;
}

/** Extendida del todo todavía hace pliegues: ancho visto entre ancho de tela. */
export const SHUT = 0.835;
export const LEFT: Panel = { from: -124, way: 1, long: 194, spread: SHUT, seed: 1.3, back: 120 };
export const RIGHT: Panel = { from: 118, way: -1, long: 96, spread: SHUT, seed: 4.1, back: 300 };
/** Cómo está de día y hasta dónde se puede juntar. */
export const OPEN = 0.395;
export const TIGHT = 0.25;
/** De qué altura a qué altura llega la tela (cm). */
export const CLOTH_Z = [-66, 78] as const;

export const edgeOf = ({ from, way, long }: Panel, spread: number): number => from + way * long * spread;
/** Dónde acaba el paño izquierdo: de ahí a la orilla del derecho entra la luz. */
export const GAP_FROM = edgeOf(LEFT, SHUT);
const NOMINAL = edgeOf(RIGHT, OPEN) - GAP_FROM;

/** Cuánta luz deja pasar: 0 cerrada, 1 como se horneó, algo más si se junta del todo. */
export const openness = (spread: number): number => Math.max(0, (edgeOf(RIGHT, spread) - GAP_FROM) / NOMINAL);
/** Qué tan extendido va el paño para que su orilla quede en `x`. */
export const spreadAt = (x: number): number => Math.min(SHUT, Math.max(TIGHT, (RIGHT.from - x) / RIGHT.long));
