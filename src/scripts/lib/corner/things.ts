// Lo que se mueve en el escritorio porque alguien anda ahí: el mouse sigue al puntero de verdad, las teclas bajan con las del teclado, la
// planta se hace a un lado y el título de papel cae en sus alfileres y se mece. Puros resortes: no sabe de cámaras ni de luces.
import { mix } from '../moment/ease';
import type { Blob } from './gl-room';
import type { Key } from './mesh';
import { mul, pose, rad, type Mat4 } from './mat';
import type { Layout } from './rig';
import { near } from './way';

export interface Things {
  /** Dónde va cada cosa que se movió. */
  places(layout: Layout): readonly (readonly [string, Mat4])[];
  blobs(layout: Layout): readonly Blob[];
  readonly press: Float32Array;
  readonly shove: readonly [number, number];
  /** El título entra desde arriba y queda meciéndose. */
  drop(): void;
  /** Todavía no entra: espera arriba, fuera de la vista. */
  lift(): void;
  /** El puntero, de −1 a 1 en cada sentido. */
  point(x: number, y: number): void;
  key(code: string, isDown: boolean): void;
  /** Toquecito a una tecla con el puntero. */
  tap(code: string): void;
  /** Se soltó todo: la ventana perdió el teclado. */
  free(): void;
  /** El puntero pasó junto a la planta o junto al título. */
  brush(x: number, y: number): void;
  nudge(push: number): void;
  /** Regresa si algo se movió, y si fue algo que hace sombra. */
  step(dt: number): { isMoving: boolean; isShadowy: boolean };
}

/** Cuánto baja una tecla y qué tan rápido; el sombreador recibe 88. */
const DIP = 0.28;
const DOWN = 46;
const UP = 24;
const TAP = 90;
const KEYS = 88;
/** Cuánto recorre el mouse sobre el tapete (cm). */
const PAD = [2.2, 1.4] as const;
/** De qué tan alto cae el título, y el punto del que cuelga, desde su centro. */
const HIGH = 40;
const PIVOT = 12;
/** Resorte y freno del título: al caer, al mecerse y al ladearse. */
const FALL = [86, 10.5] as const;
const SWING = [46, 2.6] as const;
/** Resorte y freno de la planta. */
const BUSH = [30, 3.4] as const;
/** Desde aquí ya no se nota. */
const STILL = 2e-3;

/** Un resorte: dónde va y qué tan rápido. */
type Spring = [at: number, pace: number];

function pull(s: Spring, goal: number, [stiff, calm]: readonly [number, number], dt: number): boolean {
  s[1] += ((goal - s[0]) * stiff - s[1] * calm) * dt;
  s[0] += s[1] * dt;
  if (Math.abs(s[1]) > STILL || Math.abs(goal - s[0]) > STILL) return true;
  [s[0], s[1]] = [goal, 0];
  return false;
}

export function createThings(keys: readonly Key[]): Things {
  const slots = new Map(keys.map(({ code }, i) => [code, i] as const));
  const press = new Float32Array(KEYS);
  const held = new Set<number>();
  const mouse = { at: [0, 0] as [number, number], goal: [0, 0] as [number, number] };
  const [bushX, bushY]: [Spring, Spring] = [
    [0, 0],
    [0, 0],
  ];
  const [fall, swing, spin]: [Spring, Spring, Spring] = [
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  let isLifted = false;

  function stepKeys(dt: number): boolean {
    let isMoving = false;
    for (let i = 0; i < keys.length; i++) {
      const goal = held.has(i) ? DIP : 0;
      if (press[i] === goal) continue;
      press[i] = near(press[i], goal, dt, goal ? DOWN : UP);
      isMoving = true;
    }
    return isMoving;
  }

  function stepMouse(dt: number): boolean {
    const [x, y] = mouse.at;
    mouse.at = [near(x, mouse.goal[0], dt, 11), near(y, mouse.goal[1], dt, 11)];
    return mouse.at[0] !== x || mouse.at[1] !== y;
  }

  const mousePlace = ({ mouse: rest }: Layout): Mat4 => mul(rest, pose([mouse.at[0], mouse.at[1], 0]));

  /** Se mece de su alfiler: gira alrededor de ese punto, no de su centro. */
  function titlePlace({ title }: Layout): Mat4 {
    const lean = pose([0, 0, 0], [0, (swing[0] * 180) / Math.PI, (spin[0] * 180) / Math.PI]);
    return mul(mul(title, pose([0, 0, PIVOT + fall[0]])), mul(lean, pose([0, 0, -PIVOT])));
  }

  return {
    press,
    get shove(): readonly [number, number] {
      return [bushX[0], bushY[0]];
    },
    places: (layout) => [
      ['mouse', mousePlace(layout)],
      ['title-es', titlePlace(layout)],
      ['title-en', titlePlace(layout)],
    ],
    blobs(layout) {
      const at = mousePlace(layout);
      return [{ at: [at[12], at[13]], half: [3, 6], turn: rad(6), lift: 0.2, isWall: false }];
    },
    drop() {
      isLifted = false;
      [fall[0], fall[1]] = [HIGH, 0];
      [swing[0], swing[1]] = [0.05, 0.9];
      [spin[0], spin[1]] = [-0.12, 0];
    },
    lift() {
      isLifted = true;
      [fall[0], fall[1]] = [HIGH, 0];
    },
    point(x, y) {
      mouse.goal = [x * PAD[0], y * PAD[1]];
    },
    key(code, isDown) {
      const i = slots.get(code);
      if (i === undefined) return;
      if (isDown) held.add(i);
      else held.delete(i);
    },
    tap(code) {
      this.key(code, true);
      window.setTimeout(() => this.key(code, false), TAP);
    },
    free: () => held.clear(),
    brush(x, y) {
      bushX[1] += x;
      bushY[1] += y;
    },
    nudge(push) {
      swing[1] += push;
      spin[1] += push * 1.6;
    },
    step(dt) {
      const isBush = [pull(bushX, 0, BUSH, dt), pull(bushY, 0, BUSH, dt)].some(Boolean);
      const isTitle =
        !isLifted && [pull(fall, 0, FALL, dt), pull(swing, 0, SWING, dt), pull(spin, 0, SWING, dt)].some(Boolean);
      const isMouse = stepMouse(dt);
      const isKey = stepKeys(dt);
      return { isMoving: isBush || isTitle || isMouse || isKey, isShadowy: isBush || isTitle || isMouse };
    },
  };
}

/** Cuánto empuja el aire del puntero: crece con su velocidad (cm/s), pero nunca de más. */
export const gustOf = (speed: number, most: number): number => mix(0, most, 1 - Math.exp(-Math.abs(speed) / 90));
