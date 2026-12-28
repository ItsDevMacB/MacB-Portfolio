// Dónde está cada nube en sus texturas (src/assets/macb/sky). Lo escribe docs/tools/bench/sky-export.py; no se edita a mano.
export interface Patch {
  /** Pedazo de la textura: izquierda, arriba, derecha, abajo (0 a 1). */
  src: readonly [number, number, number, number];
  /** Medidas de la nube en una pantalla de 1440 × 900. */
  w: number;
  h: number;
}
export interface Bank extends Patch {
  /** Renglón que va a ras de la orilla de abajo de la pantalla. */
  floor: number;
}

export const BANKS: Readonly<Record<'near' | 'far', Bank>> = {
  near: { src: [0, 0.0101, 1, 0.64141], w: 3072, h: 500, floor: 404 },
  far: { src: [0, 0.66162, 1, 0.9899], w: 3072, h: 260, floor: 234 },
};

export const LOOSE: Readonly<Record<'heap' | 'tuft' | 'long', Patch>> = {
  heap: { src: [0, 0, 0.60468, 0.63572], w: 620, h: 420 },
  tuft: { src: [0.60988, 0, 1, 0.50454], w: 300, h: 250 },
  long: { src: [0, 0.64379, 0.6827, 0.99193], w: 700, h: 230 },
};
