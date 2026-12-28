// El tendedero: el cordón, las obras y sus pinzas. Cada papel cuelga de su pinza y se mece con un resorte: el aire apenas lo mueve, el
// puntero lo empuja al pasar y con un clic se voltea.
import type { Card } from './gl-room';
import { pose, scaled, STILL_AIR, type Mat4, type Vec3 } from './mat';
import { CLOTH_Y, sag, type Layout } from './rig';

export interface Print {
  id: string;
  /** Ancho entre alto de la imagen. */
  ratio: number;
}

export interface Rope {
  points: Float32Array;
  normals: Float32Array;
  index: Uint16Array;
}

export interface Line {
  rope: Rope;
  /** En el orden en que cuelgan. */
  spots: readonly Spot[];
  pins: readonly Mat4[];
}

export interface Spot {
  id: string;
  at: readonly [number, number];
  size: readonly [number, number];
  trim: readonly [number, number, number, number];
}

/** El cordón pasa enfrente de la cortina, y el papel cuelga un poco más cerca de ella. */
export const ROPE_Y = CLOTH_Y - 3.4;
export const PAPER_Y = CLOTH_Y - 3.0;
/** Lado de una obra cuadrada; las demás crecen a lo ancho y pierden algo de alto. */
const SIDE = 9.2;
const STRETCH = 0.56;
/** Margen blanco del papel: arriba y a los lados, y abajo. */
const EDGE = 0.7;
const FOOT = 1.9;
const THICK = 0.13;
const TURNS = 6;
const STEPS = 48;
/** Pinzas chicas, de las de colgar fotos. */
const PIN = 0.7;
/** Desde este ancho lleva una pinza en cada esquina. */
const TWO_PINS = 14;

function rope(cord: Layout['cord']): Rope {
  const points = new Float32Array((STEPS + 1) * TURNS * 3);
  const normals = new Float32Array(points.length);
  const index = new Uint16Array(STEPS * TURNS * 6);
  for (let i = 0; i <= STEPS; i++) {
    const x = cord.from + ((cord.to - cord.from) * i) / STEPS;
    for (let j = 0; j < TURNS; j++) {
      const a = (j / TURNS) * Math.PI * 2;
      const n: Vec3 = [0, Math.cos(a), Math.sin(a)];
      const k = (i * TURNS + j) * 3;
      normals.set(n, k);
      points.set([x, ROPE_Y + n[1] * THICK, sag(cord, x) + n[2] * THICK], k);
    }
  }
  let at = 0;
  for (let i = 0; i < STEPS; i++) {
    for (let j = 0; j < TURNS; j++) {
      const a = i * TURNS + j;
      const b = i * TURNS + ((j + 1) % TURNS);
      index.set([a, b, a + TURNS, b, b + TURNS, a + TURNS], at);
      at += 6;
    }
  }
  return { points, normals, index };
}

export function hangUp(prints: readonly Print[], { cord, hang }: Layout): Line {
  let at = hang.from;
  const spots = prints.map(({ id, ratio }): Spot => {
    const w = SIDE * ratio ** STRETCH * hang.scale;
    const h = w / ratio;
    const edge = EDGE * hang.scale;
    const wide = w + edge * 2;
    const mid = at + wide / 2;
    at += wide + hang.gap;
    return {
      id,
      at: [mid, sag(cord, mid) - 0.6],
      size: [wide, h + edge + FOOT * hang.scale],
      trim: [edge, edge, w, h],
    };
  });
  const pins = spots.flatMap(({ at: [x], size: [w] }) => {
    const xs = w > TWO_PINS * hang.scale ? [x - w / 2 + 1.6, x + w / 2 - 1.6] : [x];
    // La pendiente del cordón ahí: la pinza va derecha con él.
    return xs.map((q) => {
      const lean = (Math.atan(sag(cord, q) - sag(cord, q + 1)) * 180) / Math.PI;
      return scaled(pose([q, ROPE_Y, sag(cord, q)], [0, lean, 0]), PIN * hang.scale);
    });
  });
  return { rope: rope(cord), spots, pins };
}

interface Swing {
  /** Inclinación, torsión, curva y vuelta: valor y velocidad de cada una. */
  now: [number, number, number, number];
  pace: [number, number, number, number];
  turnTo: number;
}

/** Qué tan duro es cada resorte y cuánto tarda en calmarse. */
const STIFF = [38, 60, 90, 60] as const;
const CALM = [1.5, 2.2, 4, 12] as const;

export interface Swinging {
  readonly cards: readonly Card[];
  /** Mueve los papeles. `true` = todavía se están moviendo. */
  step(dt: number, time: number, breeze: number): boolean;
  /** Aire en ese punto del cordón: `push` en radianes por segundo. */
  blow(x: number, push: number, twist: number): void;
  /** Voltea una obra (o la regresa). */
  flip(id: string, isBack: boolean): void;
  dress(id: string, art: WebGLTexture | null): void;
  /** Se descuelga: el papel va por su cuenta, centrado en ese lugar. `null` = regresa a su pinza. */
  carry(id: string, flight: Loose | null): void;
}

/** Un papel suelto: dónde va y cómo se tuerce. */
export interface Loose {
  model: Mat4;
  sway: Card['sway'];
}

export function swinging(spots: readonly Spot[], isStill: boolean): Swinging {
  const state = new Map<string, Swing>(
    spots.map(({ id }) => [id, { now: [0, 0, 0, 0], pace: [0, 0, 0, 0], turnTo: 0 }]),
  );
  const arts = new Map<string, WebGLTexture | null>();
  const loose = new Map<string, Loose>();
  const model = pose([0, PAPER_Y, 0]);
  let cards: readonly Card[] = [];
  const hangAll = (): void => {
    cards = spots.map(({ id, at, size, trim }) => {
      const flight = loose.get(id);
      const art = arts.get(id) ?? null;
      if (flight) return { at: [0, 0], size, trim, sway: flight.sway, model: flight.model, art };
      return { at, size, trim, sway: [...state.get(id)!.now], model, art };
    });
  };
  hangAll();
  return {
    get cards() {
      return cards;
    },
    step(dt, time, breeze) {
      let isMoving = false;
      spots.forEach(({ id, at: [x] }) => {
        const s = state.get(id)!;
        const goal = isStill ? STILL_AIR : air(time, x, breeze, s.turnTo);
        for (let k = 0; k < 4; k++) {
          const pull = (goal[k] - s.now[k]) * STIFF[k] - s.pace[k] * CALM[k];
          s.pace[k] += pull * dt;
          s.now[k] += s.pace[k] * dt;
          isMoving ||= Math.abs(s.pace[k]) > 2e-3 || Math.abs(goal[k] - s.now[k]) > 2e-3;
        }
        // Hacia atrás está la cortina: rebota.
        if (s.now[0] > 0.03) {
          s.now[0] = 0.03;
          s.pace[0] *= -0.3;
        }
      });
      hangAll();
      return isMoving;
    },
    blow(x, push, twist) {
      spots.forEach(({ id, at: [at], size: [w] }) => {
        const near = Math.exp(-(((x - at) / (w * 0.75)) ** 2));
        const s = state.get(id)!;
        s.pace[0] -= push * near;
        s.pace[1] += twist * near * Math.sign(x - at || 1);
        s.pace[2] += push * near * 0.5;
      });
    },
    flip(id, isBack) {
      const s = state.get(id);
      if (s) s.turnTo = isBack ? Math.PI : 0;
    },
    dress(id, art) {
      arts.set(id, art);
      hangAll();
    },
    carry(id, flight) {
      if (flight) loose.set(id, flight);
      else loose.delete(id);
      hangAll();
    },
  };
}

/** Hacia dónde lo lleva el aire: tres ondas que no se repiten juntas, y cada papel a su tiempo. */
function air(time: number, x: number, breeze: number, turn: number): readonly [number, number, number, number] {
  const wave = Math.sin(time * 0.9 - x * 0.09) + 0.6 * Math.sin(time * 1.7 - x * 0.2 + 1.3);
  return [
    -breeze * (0.035 + 0.022 * wave),
    breeze * 0.05 * Math.sin(time * 0.75 - x * 0.15 + 0.6),
    breeze * 0.02 * wave,
    turn,
  ];
}
