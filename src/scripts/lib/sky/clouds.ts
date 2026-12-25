// Dónde va cada nube en cada cuadro. Dos bancos sin costura forman el mar de nubes (uno detrás del globo y otro que le pasa por
// enfrente), unas cuantas sueltas cruzan despacio y durante el viaje pasan otras de largo. Todo sale del reloj y del avance del vuelo:
// no hay estado que se desacomode. Las medidas son de una pantalla de 1440 × 900 y crecen con ella.
import { BANKS, LOOSE } from '../../../data/sky-atlas';
import { clamp01, part, smooth } from '../moment/ease';
import type { Flight, View } from './flight';

type Quad = readonly [number, number, number, number];
type Bank = keyof typeof BANKS;
type Kind = keyof typeof LOOSE;

export interface Sprite {
  map: 'banks' | 'loose';
  /** Por delante del globo. */
  front: boolean;
  /** Lugar en la pantalla (x, y, ancho, alto) en px y su pedazo de la textura. */
  box: Quad;
  src: Quad;
  /** Opacidad, bruma de la distancia, desenfoque y cuánto ondea la orilla. */
  look: Quad;
  /** Semilla, cuánto se ha deshecho y qué parte de abajo se desvanece. */
  life: readonly [number, number, number];
}

interface BankPlan {
  id: Bank;
  front: boolean;
  /** Por dónde empieza y cuántos px por segundo se va hacia la izquierda. */
  start: number;
  drift: number;
  /** Cuánto se levanta al atravesar la capa. */
  rise: number;
  look: number;
  haze: number;
}

const BANK_PLANS: readonly BankPlan[] = [
  { id: 'far', front: false, start: 900, drift: 4, rise: 0.55, look: 0.82, haze: 0.12 },
  { id: 'near', front: true, start: 0, drift: 9, rise: 1.2, look: 1, haze: 0 },
];

interface Drifter {
  kind: Kind;
  front: boolean;
  /** Su centro al empezar (fracción de la pantalla), tamaño, px por segundo y cada cuántas pantallas vuelve a pasar. */
  x: number;
  y: number;
  k: number;
  drift: number;
  lap: number;
  rise: number;
  look: number;
}

/** El copo de la izquierda y el montón de arriba a la derecha están como en la maqueta de Mac. Las largas pasan de vez en cuando: una por
 * detrás del globo y otra, más tenue, por enfrente. */
const DRIFTERS: readonly Drifter[] = [
  { kind: 'tuft', front: false, x: 0.206, y: 0.386, k: 1, drift: 5, lap: 1.9, rise: 0.5, look: 1 },
  { kind: 'heap', front: false, x: 0.985, y: -0.036, k: 1, drift: 7, lap: 2.2, rise: 0.7, look: 0.82 },
  { kind: 'long', front: false, x: 1.36, y: 0.3, k: 0.8, drift: 11, lap: 2.6, rise: 0.6, look: 0.8 },
  { kind: 'long', front: true, x: 1.12, y: 0.63, k: 0.92, drift: 17, lap: 3.2, rise: 1, look: 0.62 },
];

interface Passer {
  kind: Kind;
  front: boolean;
  /** A qué altura del viaje queda a media pantalla, dónde, de qué tamaño y qué tan rápido pasa (más cerca, más rápido). */
  at: number;
  x: number;
  k: number;
  deep: number;
  blur: number;
}

const PASSERS: readonly Passer[] = [
  { kind: 'tuft', front: false, at: 0.72, x: 0.86, k: 0.9, deep: 0.72, blur: 0 },
  { kind: 'long', front: false, at: 0.98, x: 0.12, k: 1.1, deep: 0.95, blur: 0 },
  { kind: 'heap', front: true, at: 1.42, x: 0.84, k: 1.5, deep: 1.3, blur: 0.4 },
  { kind: 'tuft', front: false, at: 1.62, x: 0.28, k: 1.7, deep: 1.05, blur: 0 },
  { kind: 'long', front: true, at: 1.95, x: 0.12, k: 2, deep: 1.65, blur: 1 },
  { kind: 'heap', front: false, at: 2.25, x: 0.66, k: 2, deep: 1.25, blur: 0.4 },
  { kind: 'heap', front: true, at: 3.95, x: 0.1, k: 1.9, deep: 1.5, blur: 0.8 },
  { kind: 'tuft', front: true, at: 4.35, x: 0.92, k: 1.8, deep: 1.35, blur: 0.4 },
];

const WARP = 0.0009;
const wrap = (v: number, size: number): number => ((v % size) + size) % size;

export const cloudScale = ({ w, h }: View): number => Math.sqrt(w * h) / 1138.4;
/** El mar de nubes crece además con el alto: en un celular parado tiene que asomarse por arriba de la frase y de los avisos. */
const seaScale = (view: View): number => Math.max(cloudScale(view), (view.h / 900) * 0.9);

export interface Weather {
  time: number;
  /** Empujón lateral por el puntero, en px. */
  slide: number;
  /** Lo que mide, desde la orilla de abajo, la parte donde se lee: el mar de nubes siempre se asoma por arriba. */
  low: number;
}

/** En una pantalla de 1440 × 900 la frase empieza a 128 px del borde. Si ocupa más que eso, las nubes suben lo que falta. */
const LOW = 128;

function bankAt(plan: BankPlan, view: View, over: number, { time, slide, low }: Weather): Sprite {
  const patch = BANKS[plan.id];
  const scale = seaScale(view);
  const [w, h] = [patch.w * scale, patch.h * scale];
  const u = wrap(((plan.start + time * plan.drift) * scale - slide * plan.rise) / w, 1);
  const lift = Math.max(0, low - LOW * scale);
  const spare = (patch.h - patch.floor) * scale;
  const [, v0, , v1] = patch.src;
  return {
    map: 'banks',
    front: plan.front,
    box: [0, view.h - patch.floor * scale - lift - over * plan.rise * view.h, view.w, h],
    src: [u, v0, u + view.w / w, v1],
    look: [plan.look, plan.haze, 0, WARP],
    // Si sube más de lo que le sobra (en el viaje, o en un celular chico) se le vería el corte de abajo: ahí se desvanece.
    life: [plan.rise * 7, 0, 0.4 * clamp01(Math.max(over * 5, (lift - spare) / 20))],
  };
}

function drifterAt(d: Drifter, view: View, over: number, { time, slide }: Weather): Sprite {
  const patch = LOOSE[d.kind];
  const scale = cloudScale(view);
  const [w, h] = [patch.w * d.k * scale, patch.h * d.k * scale];
  const lap = Math.max(view.w * d.lap, view.w + w * 1.3);
  // Sale por la izquierda, da la vuelta fuera de cuadro y vuelve a entrar por la derecha.
  const x = wrap(d.x * view.w + w / 2 - time * d.drift * scale + slide * d.rise, lap) - w;
  const y = d.y * view.h - h / 2 - over * d.rise * view.h + Math.sin(time * 0.09 + d.x * 9) * 4 * scale;
  return {
    map: 'loose',
    front: d.front,
    box: [x, y, w, h],
    src: patch.src,
    look: [d.look * (1 - smooth(clamp01(over * 1.4))), 0, 0, WARP * 1.3],
    life: [d.x * 13, 0, 0],
  };
}

function passerAt(p: Passer, view: View, climb: number): Sprite | null {
  const patch = LOOSE[p.kind];
  const scale = cloudScale(view);
  const [w, h] = [patch.w * p.k * scale, patch.h * p.k * scale];
  const y = view.h * (0.5 + (climb - p.at) * p.deep) - h / 2;
  if (y > view.h || y + h < 0) return null;
  return {
    map: 'loose',
    front: p.front,
    box: [p.x * view.w - w / 2, y, w, h],
    src: patch.src,
    look: [1, 0, p.blur, WARP * 1.5],
    life: [p.at * 5, 0, 0],
  };
}

const isSeen = ({ look, box }: Sprite, view: View): boolean =>
  look[0] > 0.004 && box[0] < view.w && box[0] + box[2] > 0 && box[1] < view.h && box[1] + box[3] > 0;

/** Todas las nubes del cuadro, de la más lejana a la más cercana. */
export function cloudsAt(flight: Flight, view: View, weather: Weather): Sprite[] {
  const { up, over, climb } = flight;
  const above =
    up > 0
      ? [
          ...BANK_PLANS.map((plan) => bankAt(plan, view, over, weather)),
          ...DRIFTERS.map((d) => drifterAt(d, view, over, weather)),
        ]
      : [];
  const passing = PASSERS.map((p) => passerAt(p, view, climb)).filter((s) => s !== null);
  return [...above, ...passing].filter((s) => isSeen(s, view));
}

/** Cuánto se borran las nubes de enfrente alrededor del globo mientras se atraviesa la capa: nunca se pierde de vista. */
export const clearing = (progress: number): number =>
  0.75 * smooth(part(progress, [0.22, 0.42])) * (1 - smooth(part(progress, [0.62, 0.84])));
