// El cuerpo de la mascota en su retícula de 12 × 8: de frente, y de tres cuartos cuando se pone a hacer algo a un lado.
import type { Pen } from './pen';

export type Eyes = 'open' | 'shut' | 'wide' | 'happy' | 'dizzy';
export type Look = readonly [x: number, y: number];

export interface Pose {
  /** Cuánto baja el cuerpo hacia las patas, en unidades: así respira y se agacha. */
  y: number;
  /** De tres cuartos, viendo a la derecha. */
  isTurned: boolean;
  /** Cuánto baja cada brazo desde su lugar; negativo = arriba. */
  arms: readonly [left: number, right: number];
  /** Cuánto levanta cada pata. */
  legs: readonly [number, number, number, number];
  eyes: Eyes;
  look: Look;
  isSitting: boolean;
  /** Chapitas de gusto. */
  isBlushing: boolean;
  /** Con la música puesta trae sus audífonos. */
  hasPhones: boolean;
}

const STAND: Pose = {
  y: 0,
  isTurned: false,
  arms: [0, 0],
  legs: [0, 0, 0, 0],
  eyes: 'open',
  look: [0, 0],
  isSitting: false,
  isBlushing: false,
  hasPhones: false,
};
/** Lo que baja al sentarse. */
const SEAT = 5;

function drawEye(pen: Pen, x: number, y: number, eyes: Eyes): void {
  if (eyes === 'shut') return pen.box(x - 0.5, y + 2, 4, 1, 'k');
  if (eyes === 'happy') {
    pen.box(x, y, 3, 1, 'k');
    pen.box(x - 1, y + 1, 1, 2, 'k');
    return pen.box(x + 3, y + 1, 1, 2, 'k');
  }
  if (eyes === 'open') return pen.box(x, y, 3, 3, 'k');
  if (eyes === 'dizzy') return pen.art(['k.k', '.k.', 'k.k'], x - 0.5, y - 0.5, 4 / 3);
  pen.box(x - 0.5, y - 1, 4, 5, 'k');
  pen.box(x + 1.5, y, 1, 1, 'w');
}

function drawFront(pen: Pen, { arms, legs, eyes, look, isSitting, isBlushing, hasPhones }: Pose, y: number): void {
  const feet = isSitting ? 4 : 9;
  [6, 12, 21, 27].forEach((x, i) => pen.box(x, 24 - feet, 3, feet - legs[i], 'o'));
  pen.box(0, y + 6 + arms[0], 7, 6, 'o');
  pen.box(29, y + 6 + arms[1], 7, 6, 'o');
  pen.box(6, y, 24, 18, 'o');
  if (isBlushing) [7, 26].forEach((x) => pen.box(x, y + 7, 3, 2, 'e'));
  [9, 24].forEach((x) => drawEye(pen, x + look[0], y + 3 + look[1], eyes));
  if (!hasPhones) return;
  pen.box(6, y - 2, 24, 2, 'k');
  [4, 28].forEach((x) => pen.box(x, y - 1, 4, 3, 'k'));
  [3, 29].forEach((x) => pen.box(x, y + 1, 4, 6, 'r'));
}

function drawTurned(pen: Pen, { arms, legs, eyes, look, isBlushing, hasPhones }: Pose, y: number): void {
  const LEGS = [5, 11, 20, 26] as const;
  // El brazo de atrás asoma por arriba del de adelante, en sombra.
  pen.box(28, y + 7 + arms[0], 8, 6, 'a');
  LEGS.forEach((x, i) => {
    const ink = i === 0 ? 'a' : 'o';
    pen.box(x + 1, 16, 3, 4 - legs[i], ink);
    pen.box(x, 20 - legs[i], 3, 4, ink);
  });
  pen.box(6, y, 6, 18, 'a');
  pen.box(12, y, 18, 18, 'o');
  pen.box(26, y + 10 + arms[1], 9, 6, 'o');
  if (isBlushing) pen.box(22, y + 7, 3, 2, 'e');
  [15, 27].forEach((x) => drawEye(pen, x + look[0], y + 4 + look[1], eyes));
  if (!hasPhones) return;
  pen.box(9, y - 2, 18, 2, 'k');
  pen.box(8, y - 1, 3, 4, 'k');
  pen.box(6, y + 2, 6, 7, 'r');
}

export function drawBody(pen: Pen, change: Partial<Pose>): void {
  const pose = { ...STAND, ...change };
  const y = pose.y + (pose.isSitting ? SEAT : 0);
  if (pose.isTurned) drawTurned(pen, pose, y);
  else drawFront(pen, pose, y);
}
