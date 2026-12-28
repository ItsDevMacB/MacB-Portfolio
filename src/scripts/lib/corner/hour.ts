// Qué hora es en el cuarto. MENTE es de día, con la cortina recorrida; ALMA, de noche: se corre la cortina, parpadea la barra de luz y se
// prenden el teclado y la pantalla. Todo sale de un solo número (0 = día, 1 = noche): si cambian de tema a la mitad, regresa por donde venía.
// La barra se puede prender y apagar a mano, y la cortina se jala.
import { clamp01, mix, part, smooth, type Span } from '../moment/ease';
import { edgeOf, OPEN, openness, RIGHT, SHUT, spreadAt } from './cloth';
import { times, type Vec3 } from './mat';
import { lightFor, type Light } from './mood';
import { near } from './way';

export interface Hour {
  readonly light: Light;
  /** Qué tan extendido va el paño derecho y qué tan rápido se mueve. */
  readonly spread: number;
  readonly rush: number;
  readonly isLampOn: boolean;
  /** Empieza a anochecer o a amanecer. */
  turn(isNight: boolean): void;
  /** Ya es de noche (o de día), sin transición. */
  place(isNight: boolean): void;
  flipLamp(): void;
  /** Jala la orilla de la cortina hasta ese punto (cm); la mano ya no la suelta hasta `null`. */
  pull(x: number | null): void;
  /** `dim` = 1 a oscuras (la función), `beam` = qué tan prendida está la lente. Regresa si algo cambió. */
  step(dt: number, dim: number, beam: number, tint: Vec3): boolean;
}

const DUSK_SECONDS = 4.2;
const DAWN_SECONDS = 3.6;
/** En qué parte del atardecer pasa cada cosa. */
const NIGHT: Span = [0, 0.9];
const DRAW: Span = [0.1, 0.64];
const WAKE: Span = [0.3, 0.7];
const LAMP_AT = 0.68;
const KEYS: Span = [0.74, 0.9];
const STRIP: Span = [0.82, 1];
/** La pantalla de día casi no alumbra. */
const SCREEN = { day: 0.95, night: 1.1 };
/** La barra prende con dos parpadeos y se apaga de golpe. */
const LAMP_ON = 0.52;
const LAMP_OFF = 0.14;
const BLINKS: readonly (readonly [until: number, light: number])[] = [
  [0.12, 0.62],
  [0.26, 0.08],
  [0.4, 0.86],
  [0.5, 0.3],
];
/** La función necesita oscuridad: esto es lo que queda de cada luz. */
const DARK = 0.05;

const blink = (t: number): number => BLINKS.find(([until]) => t < until)?.[1] ?? 1;

export function createHour(isNight: boolean): Hour {
  let [at, goal] = isNight ? [1, 1] : [0, 0];
  /** Dónde queda la cortina de día y de noche: donde la dejen. */
  let drape: readonly [day: number, night: number] = [OPEN, SHUT];
  let spread = drape[at];
  let rush = 0;
  let held: number | null = null;
  /** Lo que quiso la persona con la barra; `null` = lo que toque a esa hora. */
  let wish: boolean | null = null;
  let isLampOn = isNight;
  let lampAge = LAMP_ON;
  let light = lightFor({
    ...switches(at),
    led: isNight ? 1 : 0,
    open: openness(spread),
    beam: 0,
    tint: [0.4, 0.05, 0.05],
  });

  function switches(t: number): { night: number; screen: number; keys: number; strip: number } {
    return {
      night: smooth(part(t, NIGHT)),
      screen: mix(SCREEN.day, SCREEN.night, smooth(part(t, WAKE))),
      keys: smooth(part(t, KEYS)),
      strip: smooth(part(t, STRIP)),
    };
  }

  function lamp(dt: number): number {
    const wants = wish ?? at > LAMP_AT;
    if (wants !== isLampOn) [isLampOn, lampAge] = [wants, 0];
    lampAge += dt;
    return isLampOn ? blink(lampAge / LAMP_ON) : clamp01(1 - lampAge / LAMP_OFF);
  }

  function draw(dt: number): void {
    const rest = mix(drape[0], drape[1], smooth(part(at, DRAW)));
    const next = near(spread, held ?? rest, dt, held === null ? 14 : 16);
    rush = dt > 0 ? mix(rush, Math.abs(next - spread) / dt, 0.2) : rush;
    spread = next;
  }

  return {
    get light() {
      return light;
    },
    get spread() {
      return spread;
    },
    get rush() {
      return rush;
    },
    get isLampOn() {
      return isLampOn;
    },
    turn(toNight) {
      goal = toNight ? 1 : 0;
      // Si la barra ya estaba como va a quedar, no parpadea de más.
      if (wish !== toNight) wish = null;
    },
    place(toNight) {
      at = goal = toNight ? 1 : 0;
      wish = null;
      [isLampOn, lampAge] = [toNight, LAMP_ON];
      drape = [OPEN, SHUT];
      spread = drape[at];
    },
    flipLamp() {
      wish = !isLampOn;
    },
    pull(x) {
      if (x === null) {
        if (held !== null) drape = goal === 1 ? [drape[0], held] : [held, drape[1]];
        held = null;
        return;
      }
      held = spreadAt(x);
    },
    step(dt, dim, beam, tint) {
      const [before, was, lampWas] = [at, spread, lampAge];
      const step = dt / (goal > at ? DUSK_SECONDS : DAWN_SECONDS);
      at += Math.max(-step, Math.min(step, goal - at));
      if (at === goal && wish === (goal === 1)) wish = null;
      draw(dt);
      const led = lamp(dt);
      const left = mix(1, DARK, dim);
      const now = switches(at);
      const full = lightFor({ ...now, led, open: openness(spread), beam, tint });
      light = dim > 0 ? darken(full, left) : full;
      return before !== at || was !== spread || (lampWas < LAMP_ON && dt > 0) || dim > 0;
    },
  };
}

/** Todo se apaga menos la lente. */
function darken(light: Light, left: number): Light {
  const low = (tone: Vec3): Vec3 => times(tone, left);
  const [r, g, b, night] = light.street;
  return {
    ...light,
    sun: low(light.sun),
    sky: low(light.sky),
    cloth: low(light.cloth),
    fill: low(light.fill),
    pane: low(light.pane),
    led: low(light.led),
    glass: low(light.glass),
    keys: low(light.keys),
    strip: low(light.strip),
    awake: light.awake * left,
    street: [r * left, g * left, b * left, night],
  };
}

/** Por dónde va la orilla de la cortina (cm). */
export const clothEdge = (spread: number): number => edgeOf(RIGHT, spread);
