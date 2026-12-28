// La luz del cielo según la hora: 0 = día, 1 = noche. Cambiar de tema es ver pasar la tarde completa: hora dorada, el sol en el horizonte,
// hora azul y noche. De regreso amanece, con colores más rosas. Los colores van tal como se ven.
import { clamp01, mix, part, smooth, type Span } from '../moment/ease';

type Rgb = readonly [number, number, number];
type Rgba = readonly [number, number, number, number];

export interface Light {
  /** El aire en cuatro alturas, de arriba a abajo de la pantalla. */
  air: readonly [Rgb, Rgb, Rgb, Rgb];
  /** Las nubes tienen dos tonos, como en la pintura: el de la sombra y el de la luz. */
  shade: Rgb;
  lit: Rgb;
  /** El aire que empaña a las de lejos. */
  mist: Rgb;
  /** Tinte del globo y cuánto volumen se le nota; luz en su orilla y de dónde le llega. */
  tone: Rgba;
  rim: Rgb;
  aim: Rgb;
  /** Color del sol, y cuánto alumbra el aire y las nubes que tiene cerca. */
  heat: Rgb;
  blaze: number;
  /** La tinta de abajo (ink.ts): contra el cielo y contra una nube. */
  pale: Rgb;
  blue: Rgb;
}

const DAY: Light = {
  air: [
    [0.18, 0.361, 0.631],
    [0.18, 0.361, 0.631],
    [0.243, 0.427, 0.694],
    [0.18, 0.361, 0.631],
  ],
  shade: [0.62, 0.725, 0.875],
  lit: [0.94, 0.96, 1],
  mist: [0.4, 0.57, 0.81],
  tone: [1, 1, 1, 0.16],
  rim: [0.08, 0.07, 0.05],
  aim: [0.62, -0.6, 0.5],
  heat: [1, 0.93, 0.78],
  blaze: 0.055,
  pale: [1, 1, 1],
  blue: [0.094, 0.271, 0.588],
};
/** Hora dorada: todavía hay azul arriba, pero la luz ya viene baja y tibia. */
const GOLD: Light = {
  air: [
    [0.176, 0.318, 0.576],
    [0.255, 0.4, 0.627],
    [0.525, 0.53, 0.624],
    [0.82, 0.66, 0.525],
  ],
  shade: [0.6, 0.604, 0.733],
  lit: [1, 0.906, 0.765],
  mist: [0.57, 0.56, 0.68],
  tone: [1, 0.955, 0.865, 0.22],
  rim: [0.24, 0.16, 0.06],
  aim: [0.76, -0.4, 0.5],
  heat: [1, 0.8, 0.46],
  blaze: 0.42,
  pale: [1, 0.985, 0.955],
  blue: [0.141, 0.243, 0.518],
};
/** El sol toca las nubes. */
const SUNSET: Light = {
  air: [
    [0.125, 0.176, 0.408],
    [0.31, 0.267, 0.478],
    [0.72, 0.412, 0.443],
    [0.953, 0.6, 0.38],
  ],
  shade: [0.447, 0.345, 0.514],
  lit: [1, 0.71, 0.553],
  mist: [0.55, 0.376, 0.51],
  tone: [1, 0.845, 0.755, 0.3],
  rim: [0.38, 0.17, 0.05],
  aim: [0.88, -0.06, 0.46],
  heat: [1, 0.52, 0.24],
  blaze: 0.62,
  pale: [1, 0.965, 0.925],
  blue: [0.243, 0.165, 0.408],
};
/** Hora azul: el sol ya se fue y queda su resplandor detrás de las nubes. */
const DUSK: Light = {
  air: [
    [0.055, 0.082, 0.231],
    [0.11, 0.137, 0.337],
    [0.286, 0.239, 0.431],
    [0.525, 0.349, 0.447],
  ],
  shade: [0.255, 0.243, 0.435],
  lit: [0.655, 0.533, 0.71],
  mist: [0.255, 0.235, 0.427],
  tone: [0.79, 0.75, 0.88, 0.3],
  rim: [0.17, 0.1, 0.14],
  aim: [0.72, -0.3, 0.55],
  heat: [0.86, 0.38, 0.34],
  blaze: 0.3,
  pale: [1, 0.96, 0.95],
  blue: [0.149, 0.125, 0.345],
};
const NIGHT: Light = {
  air: [
    [0.022, 0.036, 0.112],
    [0.038, 0.066, 0.18],
    [0.063, 0.106, 0.263],
    [0.112, 0.176, 0.372],
  ],
  shade: [0.165, 0.225, 0.42],
  lit: [0.47, 0.565, 0.8],
  mist: [0.1, 0.155, 0.335],
  tone: [0.66, 0.73, 0.92, 0.32],
  rim: [0.08, 0.12, 0.24],
  aim: [0.62, -0.6, 0.5],
  heat: [0.5, 0.3, 0.4],
  blaze: 0,
  pale: [1, 0.973, 0.918],
  blue: [0.086, 0.137, 0.353],
};
/** El alba: la misma luz baja, más fresca y rosada. */
const DAWN: Light = {
  ...SUNSET,
  air: [
    [0.149, 0.22, 0.463],
    [0.345, 0.337, 0.561],
    [0.769, 0.498, 0.561],
    [0.988, 0.718, 0.549],
  ],
  shade: [0.482, 0.42, 0.612],
  lit: [1, 0.784, 0.725],
  mist: [0.58, 0.45, 0.6],
  heat: [1, 0.62, 0.42],
};
const MORNING: Light = {
  ...GOLD,
  air: [
    [0.184, 0.337, 0.608],
    [0.286, 0.443, 0.678],
    [0.569, 0.588, 0.722],
    [0.871, 0.729, 0.678],
  ],
  shade: [0.62, 0.643, 0.792],
  lit: [1, 0.925, 0.871],
  heat: [1, 0.86, 0.66],
};

type Hour = readonly [at: number, light: Light];
/** Las horas por las que pasa el cielo, de día a noche. */
const EVENING: readonly Hour[] = [
  [0, DAY],
  [0.27, GOLD],
  [0.47, SUNSET],
  [0.68, DUSK],
  [1, NIGHT],
];
const SUNRISE: readonly Hour[] = [
  [0, DAY],
  [0.27, MORNING],
  [0.47, DAWN],
  [0.68, DUSK],
  [1, NIGHT],
];

const blend = <T extends readonly number[]>(a: T, b: T, t: number): T =>
  a.map((v, i) => mix(v, b[i], t)) as unknown as T;

function between(a: Light, b: Light, t: number): Light {
  const [a0, a1, a2, a3] = a.air.map((tone, i) => blend(tone, b.air[i], t));
  return {
    air: [a0, a1, a2, a3],
    shade: blend(a.shade, b.shade, t),
    lit: blend(a.lit, b.lit, t),
    mist: blend(a.mist, b.mist, t),
    tone: blend(a.tone, b.tone, t),
    rim: blend(a.rim, b.rim, t),
    aim: blend(a.aim, b.aim, t),
    heat: blend(a.heat, b.heat, t),
    blaze: mix(a.blaze, b.blaze, t),
    pale: blend(a.pale, b.pale, t),
    blue: blend(a.blue, b.blue, t),
  };
}

export function lightAt(mood: number, isDawn = false): Light {
  if (mood <= 0) return DAY;
  if (mood >= 1) return NIGHT;
  const hours = isDawn ? SUNRISE : EVENING;
  const next = hours.findIndex(([at]) => at > mood);
  const [[from, a], [to, b]] = [hours[next - 1], hours[next]];
  return between(a, b, (mood - from) / (to - from));
}

/** El aire de abajo, donde está la página: de aquí se despega. */
const LOW_DAY: readonly [Rgb, Rgb] = [
  [0.33, 0.545, 0.815],
  [0.735, 0.848, 0.955],
];
const LOW_NIGHT: readonly [Rgb, Rgb] = [
  [0.05, 0.07, 0.17],
  [0.12, 0.15, 0.275],
];

/** Los cuatro tonos del aire en fila, como los pide el sombreador. `up`: 0 = el de abajo, 1 = el de arriba de las nubes. */
export function airOf(light: Light, mood: number, up: number): Float32Array {
  const dark = clamp01(mood);
  const [top, foot] = LOW_DAY.map((tone, i) => blend(tone, LOW_NIGHT[i], dark));
  const tones = light.air.map((tone, i) => blend(blend(top, foot, i / 3), tone, up));
  return new Float32Array(tones.flat());
}

/** Cuándo se acaba de meter. */
export const SUNDOWN = 0.6;
const SINK: Span = [0, SUNDOWN];
/** De fuera de la pantalla, arriba a la derecha, hasta hundirse en las nubes. Entra ya por debajo de los créditos. */
const PATH: readonly (readonly [number, number])[] = [
  [1.1, -0.04],
  [0.94, 0.42],
  [0.865, 1.06],
];

/** Dónde va el sol, en fracciones de la pantalla. */
export function sunAt(mood: number): readonly [number, number] {
  const t = part(mood, SINK);
  const [a, b, c] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
  const [p, q, r] = PATH;
  return [a * p[0] + b * q[0] + c * r[0], a * p[1] + b * q[1] + c * r[1]];
}

/** Cuánto se ven las estrellas, que salen de una en una, y la luna, que primero es una mancha pálida. */
export const starsAt = (mood: number): number => part(mood, [0.6, 1]);
export const moonGlowAt = (mood: number): number => smooth(part(mood, [0.5, 0.92]));
