// El círculo por el que asoma la siguiente tirada del retrato: con el mouse es una lupa que lo sigue y, al tocar, una onda que
// crece desde ahí hasta cubrirlo todo. Siempre es un solo círculo y una sola variable (el radio): no hay dos estados que se crucen.
import gsap from 'gsap';
import { EDGE, RUN_COUNT } from './inks';
import { clamp01, HEIGHT, WIDTH, type Bit, type Point } from './pose';

/** Radio de la lupa y tramo en el que las orillas del papel brincan al pasar la onda, en px del retrato. */
const LENS = 270;
const GUST = 520;
/** Lo que tarda en cubrir y asentarse. Si vuelves a tocar antes de que acabe, termina de prisa y sale la otra. */
const SPREAD = 0.95;
const HURRY = 3.5;
const CORNERS: readonly Point[] = [
  [0, 0],
  [WIDTH, 0],
  [0, HEIGHT],
  [WIDTH, HEIGHT],
];

const apart = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export interface InkWave {
  /** Tirada que se ve y la que asoma por el círculo. */
  readonly run: number;
  readonly next: number;
  readonly at: Point;
  readonly radius: number;
  /** Cuánto levanta la onda la orilla de una pieza al pasar (0 a 1). */
  gust(bit: Bit): number;
  /** Cambia de tirada desde un punto; sin movimiento, de golpe. */
  spread(from: Point): void;
  /** Hacia dónde va la lupa, o null para cerrarla. */
  look(at: Point | null): void;
  /** Avanza la lupa `dt` segundos. */
  step(dt: number): void;
  dispose(): void;
}

export function createInkWave(changed: () => void, still: boolean): InkWave {
  const ring = { x: 0, y: 0, r: 0 };
  let run = 0;
  let born = 0;
  let wave: gsap.core.Tween | null = null;
  let queued: Point | null = null;
  let seen: Point | null = null;
  const next = () => (run + 1) % RUN_COUNT;

  function settle() {
    wave = null;
    run = next();
    ring.r = 0;
    changed();
    const again = queued;
    queued = null;
    if (again) spread(again);
  }

  function spread(from: Point) {
    if (still) {
      settle();
      return;
    }
    if (wave) {
      queued = from;
      wave.timeScale(HURRY);
      return;
    }
    [ring.x, ring.y] = from;
    born = ring.r;
    wave = gsap.to(ring, {
      r: born + Math.max(...CORNERS.map((corner) => apart(corner, from))) + EDGE + GUST,
      duration: SPREAD,
      ease: 'sine.out',
      onUpdate: changed,
      onComplete: settle,
    });
  }

  return {
    get run() {
      return run;
    },
    get next() {
      return next();
    },
    get at(): Point {
      return [ring.x, ring.y];
    },
    get radius() {
      return ring.r;
    },
    gust: ({ center }) =>
      wave ? Math.sin(Math.PI * clamp01((ring.r - born - apart(center, [ring.x, ring.y])) / GUST)) : 0,
    spread,
    look(at) {
      seen = at;
    },
    step(dt) {
      if (wave || (!seen && !ring.r)) return;
      const was = [ring.x, ring.y, ring.r];
      if (seen) {
        const go = ring.r < 1 ? 1 : 1 - Math.exp(-dt * 18);
        ring.x += (seen[0] - ring.x) * go;
        ring.y += (seen[1] - ring.y) * go;
      }
      const want = seen ? LENS : 0;
      const r = ring.r + (want - ring.r) * (1 - Math.exp(-dt * (seen ? 9 : 14)));
      ring.r = Math.abs(want - r) < 0.5 ? want : r;
      if (Math.abs(ring.x - was[0]) + Math.abs(ring.y - was[1]) + Math.abs(ring.r - was[2]) > 0.05) changed();
    },
    dispose() {
      wave?.kill();
    },
  };
}
