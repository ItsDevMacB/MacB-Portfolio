// El lápiz de la mascota: pinta rectángulos y dibujos de letras en su lienzo, siempre en pixeles enteros de la pantalla.
import { INKS, type Ink, type Sprite } from './art';

/** Un pixel de la mascota (una celda de su retícula de 12 × 8) son 3 unidades: así caben medios pasos y utilería más fina. */
export const CELL = 3;
/** Lo que mide de frente, con los brazos, en unidades. */
export const BODY = { w: 36, h: 24 } as const;
/** El lienzo, en unidades, y dónde queda en él la esquina de la mascota: arriba le cabe el paracaídas, y a los lados, lo que saca. */
export const SHEET = { w: 104, h: 80, x: 34, y: 50 } as const;

export interface Pen {
  box(x: number, y: number, w: number, h: number, ink: Ink): void;
  /** Un dibujo hecho de letras; cada una mide `size` unidades. */
  art(rows: Sprite, x: number, y: number, size: number): void;
  /** Una línea de una unidad de grueso. */
  line(from: readonly [number, number], to: readonly [number, number], ink: Ink): void;
  /** Lo que se pinte adentro se ve así de transparente, movido de lugar o volteado como en un espejo. */
  within(change: { fade?: number; x?: number; y?: number; isFlipped?: boolean }, paint: () => void): void;
  clear(): void;
  /** Pixeles de pantalla por celda. */
  fit(cell: number): void;
}

export function createPen(canvas: HTMLCanvasElement): Pen {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('La mascota no tiene dónde dibujarse');
  let cell = CELL;
  let [left, top, isFlipped] = [0, 0, false];
  const edge = (units: number): number => Math.round((units * cell) / CELL);

  const pen: Pen = {
    box(x, y, w, h, ink) {
      const at = SHEET.x + (isFlipped ? BODY.w - (x + left) - w : x + left);
      const [x0, y0] = [edge(at), edge(SHEET.y + y + top)];
      ctx.fillStyle = INKS[ink];
      ctx.fillRect(x0, y0, edge(at + w) - x0, edge(SHEET.y + y + top + h) - y0);
    },
    art(rows, x, y, size) {
      rows.forEach((row, j) => {
        // Las letras iguales que van juntas se pintan de una vez.
        for (const { 0: run, index } of row.matchAll(/([a-z])\1*/g)) {
          pen.box(x + index * size, y + j * size, run.length * size, size, run[0] as Ink);
        }
      });
    },
    line([x0, y0], [x1, y1], ink) {
      const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= steps; i += 1) {
        pen.box(Math.round(x0 + ((x1 - x0) * i) / steps), Math.round(y0 + ((y1 - y0) * i) / steps), 1, 1, ink);
      }
    },
    within(change, paint) {
      const before = [left, top, isFlipped, ctx.globalAlpha] as const;
      left += change.x ?? 0;
      top += change.y ?? 0;
      isFlipped = change.isFlipped ?? isFlipped;
      ctx.globalAlpha *= change.fade ?? 1;
      paint();
      [left, top, isFlipped, ctx.globalAlpha] = before;
    },
    clear: () => ctx.clearRect(0, 0, canvas.width, canvas.height),
    fit(size) {
      cell = size;
      canvas.width = edge(SHEET.w);
      canvas.height = edge(SHEET.h);
    },
  };
  return pen;
}
