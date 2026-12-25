// Cómo flota el globo: se mece solo, aguanta empujones, se deja jalar con la mano y voltea hacia el puntero. El hombrecito cuelga del
// hilo como un péndulo, así que siente cada tirón un momento después.
import { clamp01, mix } from '../moment/ease';
import type { Pose } from './flight';

export interface Sway {
  /** Avanza el globo; `calm` (0 a 1) apaga el vaivén, por ejemplo mientras sigue pegado al papel del footer. */
  step(dt: number, time: number, flown: Pose, calm: number): Pose;
  /** Empujón en px por segundo. */
  push(x: number, y: number): void;
  /** Lo trae agarrado a esta distancia de su lugar; `null` lo suelta. */
  pull(to: { x: number; y: number } | null): void;
  /** Hacia dónde está el puntero, de −1 a 1. */
  look(x: number, y: number): void;
  readonly yaw: readonly [number, number];
  readonly swing: number;
  /** Cuánto se corre el paisaje con el puntero, de −1 a 1. */
  readonly lean: number;
}

const STIFF = 8.5;
const DRAG = 1.7;
const GRIP = 90;
const GRIP_DRAG = 15;
const SPIN_STIFF = 11;
const SPIN_DRAG = 2;
const ROPE = 13;
const ROPE_DRAG = 1.3;
const TUG = 0.0042;
const MAX_SWING = 0.85;
/** Lo más que se deja jalar, en altos de cara. */
const REACH = 0.62;
const LOOK_SPEED = 4.2;
const YAW: readonly [number, number] = [0.0095, 0.006];

export function createSway(): Sway {
  let [x, y, vx, vy] = [0, 0, 0, 0];
  let [spin, spinSpeed] = [0, 0];
  let [rope, ropeSpeed] = [0, 0];
  let [lookX, lookY, toX, toY] = [0, 0, 0, 0];
  let hand: { x: number; y: number } | null = null;
  let last: { x: number; vx: number } | null = null;

  function float(dt: number, size: number): void {
    const [k, c] = hand ? [GRIP, GRIP_DRAG] : [STIFF, DRAG];
    // Entre más lejos, más se resiste.
    const far = hand ? Math.hypot(hand.x, hand.y) / (size * REACH) : 0;
    const give = far > 0 ? Math.tanh(far) / far : 0;
    const [tx, ty] = hand ? [hand.x * give, hand.y * give] : [0, 0];
    vx += (-k * (x - tx) - c * vx) * dt;
    vy += (-k * (y - ty) - c * vy) * dt;
    x += vx * dt;
    y += vy * dt;
    spinSpeed += (-SPIN_STIFF * spin - SPIN_DRAG * spinSpeed + vx * 0.0032) * dt;
    spin += spinSpeed * dt;
  }

  function hang(dt: number, time: number, at: number): void {
    const speed = last ? (at - last.x) / dt : 0;
    const pull = last ? Math.max(-9000, Math.min(9000, (speed - last.vx) / dt)) : 0;
    last = { x: at, vx: speed };
    ropeSpeed += (-ROPE * rope - ROPE_DRAG * ropeSpeed - pull * TUG + Math.sin(time * 1.15) * 0.22) * dt;
    rope = Math.max(-MAX_SWING, Math.min(MAX_SWING, rope + ropeSpeed * dt));
  }

  return {
    step(dt, time, flown, calm) {
      const alive = clamp01(calm);
      if (dt > 0) {
        float(dt, flown.h);
        const ease = 1 - Math.exp(-dt * LOOK_SPEED);
        lookX = mix(lookX, toX, ease);
        lookY = mix(lookY, toY, ease);
      }
      const pose: Pose = {
        x: flown.x + (x + Math.sin(time * 0.33 + 1) * flown.h * 0.012 + lookX * 7) * alive,
        y: flown.y + (y + Math.sin(time * 0.74) * flown.h * 0.0125 + lookY * 5) * alive,
        h: flown.h,
        turn: flown.turn + (spin + Math.sin(time * 0.45 + 0.6) * 0.014 + lookX * 0.012) * alive,
      };
      if (dt > 0) hang(dt, time, pose.x);
      return pose;
    },
    push(px, py) {
      vx += px;
      vy += py;
      spinSpeed += px * 0.0035;
    },
    pull(to) {
      hand = to;
    },
    look(px, py) {
      toX = px;
      toY = py;
    },
    get yaw() {
      return [lookX * YAW[0], lookY * YAW[1]] as const;
    },
    get swing() {
      return rope;
    },
    get lean() {
      return lookX;
    },
  };
}
