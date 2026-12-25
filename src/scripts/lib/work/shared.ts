// Lo que comparten las piezas de la agenda (book.ts).

/** La agenda cerrada al inicio del recorrido: termina de llegar, se le quita la liga y hasta entonces sube la tapa. */
export const HOLD = 0.078;
/** Cuándo se jala la liga y cuándo ya quedó atrás. */
export const BAND = [0.021, 0.0745] as const;
/** Vueltas de hoja en el recorrido (0…1): tapa, Sociograma y NoteTify. La última hoja (3K) no se voltea. */
export const FLIPS = [
  [HOLD, 0.15],
  [0.355, 0.45],
  [0.665, 0.76],
] as const;

/** Duraciones dentro del recorrido (fracción del total): boceto, papel, stickers, notas. */
export const T = {
  sketch: 0.045,
  paper: 0.032,
  paperGap: 0.011,
  ink: 0.034,
  stk: 0.026,
  stkGap: 0.01,
  note: 0.03,
  noteGap: 0.012,
};

/** Una pieza que se dibuja a mano en cada cuadro: mide al montar y en cada refresh, y sale entera del avance `t`. */
export interface Prop {
  measure: () => void;
  render: (t: number) => void;
  reset: () => void;
}

export const all = <E extends Element = HTMLElement>(scope: ParentNode, sel: string): E[] => [
  ...scope.querySelectorAll<E>(sel),
];
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/**
 * Inclinación propia de cada pieza (su `rotate` de CSS). GSAP la absorbe en su transform al tocar la rotación:
 * si el tween terminara en 0 todas quedarían derechas. Se lee antes de crear los tweens.
 */
export const tilts = (els: Element[]): number[] => els.map((el) => parseFloat(getComputedStyle(el).rotate) || 0);
/** Posición de `el` dentro de `root` (layout, sin transforms): suma la cadena de offsetParent. */
export const offsetIn = (el: HTMLElement, root: HTMLElement): { x: number; y: number } => {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== root; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y };
};
