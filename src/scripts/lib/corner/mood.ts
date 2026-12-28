// La luz de Mi rincón a cada hora. MENTE es de día: el sol entra por atrás, por donde está abierta la cortina. ALMA es de noche: cortina
// cerrada, barra de luz, teclado y pantalla. En medio pasa la tarde. Las unidades son las de Blender (irradiancia / π): así cada luz pesa
// lo mismo que en la vista previa (docs/tools/bench/room.py).
import { lerp, times, type Vec3 } from './mat';

export interface Light {
  sun: Vec3;
  /** Lo que rebota del día en el cuarto (horneado). */
  sky: Vec3;
  /** Lo que atraviesa la tela. */
  cloth: Vec3;
  /** Luz pareja de todos lados: sin ella las sombras se irían a negro. */
  fill: Vec3;
  /** El día que se refleja en lo que brilla. */
  pane: Vec3;
  led: Vec3;
  glass: Vec3;
  keys: Vec3;
  strip: Vec3;
  /** La lente del proyector. */
  beam: Vec3;
  /** Qué tan prendida está la pantalla de la laptop. */
  awake: number;
  /** Con qué color se ve la calle y qué tan de noche es. */
  street: readonly [number, number, number, number];
}

export interface Switches {
  /** 0 = día, 1 = noche. */
  night: number;
  /** Cuánta abertura deja la cortina: 0 cerrada, 1 como en la vista previa. */
  open: number;
  led: number;
  screen: number;
  keys: number;
  strip: number;
  beam: number;
  /** Color promedio de lo que muestra la pantalla, en luz lineal. */
  tint: Vec3;
}

const NOON: Vec3 = [2.5, 2.06, 1.46];
const DUSK: Vec3 = [2.5, 1.06, 0.36];
const MOON: Vec3 = [0.06, 0.098, 0.2];
const SKY_DUSK: Vec3 = [0.62, 0.36, 0.34];
const SKY_NIGHT: Vec3 = [0.02, 0.03, 0.07];
const CLOTH_DAY: Vec3 = [1.25, 1.12, 0.92];
const CLOTH_DUSK: Vec3 = [0.72, 0.36, 0.2];
const CLOTH_NIGHT: Vec3 = [0.006, 0.009, 0.02];
const FILL_DAY: Vec3 = [0.361, 0.37, 0.386];
const FILL_DUSK: Vec3 = [0.17, 0.13, 0.15];
const FILL_NIGHT: Vec3 = [0.048, 0.054, 0.083];
const PANE_DAY: Vec3 = [1.4, 1.41, 1.1];
const PANE_DUSK: Vec3 = [1.5, 0.76, 0.44];
const PANE_NIGHT: Vec3 = [0.03, 0.045, 0.1];
/** El color de cada luz fija; se hornearon en blanco y con su fuerza de verdad. */
const LED: Vec3 = [1, 0.82, 0.61];
const STRIP: Vec3 = [1, 0.36, 0.1];
const KEYS: Vec3 = [0.46, 0.012, 0.007];
const BEAM: Vec3 = [1, 0.95, 0.86];

/** De una a otra pasando por la de en medio. */
function by(t: number, a: Vec3, mid: Vec3, b: Vec3): Vec3 {
  return t < 0.5 ? lerp(a, mid, t * 2) : lerp(mid, b, t * 2 - 1);
}

export function lightFor({ night, open, led, screen, keys, strip, beam, tint }: Switches): Light {
  const street = by(night, [1, 1, 1], [1.15, 0.72, 0.5], [1, 1, 1]);
  return {
    sun: open > 0 ? by(night, NOON, DUSK, MOON) : [0, 0, 0],
    sky: times(by(night, [1, 1, 1], SKY_DUSK, SKY_NIGHT), open),
    // Con la cortina cerrada alumbra también el otro paño.
    cloth: times(by(night, CLOTH_DAY, CLOTH_DUSK, CLOTH_NIGHT), 1 + 0.35 * (1 - Math.min(1, open))),
    fill: by(night, FILL_DAY, FILL_DUSK, FILL_NIGHT),
    pane: by(night, PANE_DAY, PANE_DUSK, PANE_NIGHT),
    led: times(LED, led),
    glass: times(tint, screen),
    keys: times(KEYS, keys),
    strip: times(STRIP, strip),
    beam: times(BEAM, beam),
    awake: screen,
    street: [...street, night],
  };
}
