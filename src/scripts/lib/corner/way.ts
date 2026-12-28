// Un avance que se puede regresar a medio camino sin brincos. Todo lo que pasa en Mi rincón (la hoja, la cámara, la carta que se abre) es
// una cuenta de este número: si la persona se arrepiente, se recorre al revés y ya.
import { mix } from '../moment/ease';

/** Qué parte de lo que falta se recorre en `dt` segundos: igual de rápido a 30 que a 60 cuadros. */
export const elapsed = (dt: number, speed: number): number => 1 - Math.exp(-dt * speed);

/** Se acerca a `to` y, cuando ya casi, llega. */
export function near(from: number, to: number, dt: number, speed: number): number {
  const next = mix(from, to, elapsed(dt, speed));
  return Math.abs(to - next) < 1e-4 ? to : next;
}

/** Arranca y llega sin velocidad ni tirón. */
export const glide = (t: number): number => t * t * t * (t * (6 * t - 15) + 10);

export interface Way {
  readonly at: number;
  readonly goal: number;
  /** Avisa `true` al llegar y `false` si antes le cambiaron el rumbo. */
  go(goal: number): Promise<boolean>;
  /** Se pone ahí de golpe, sin que nadie lo vea. */
  place(at: number): void;
  /** `seconds` = lo que tarda en recorrer una unidad. Regresa si se movió. */
  step(dt: number, seconds: number): boolean;
}

/** Cuánto tarda en tomar velocidad: también suaviza el cambio de rumbo. */
const INERTIA = 9;

export function createWay(start = 0): Way {
  let [at, goal, speed] = [start, start, 0];
  let arrive: ((isThere: boolean) => void) | null = null;
  const tell = (isThere: boolean): void => {
    const done = arrive;
    arrive = null;
    done?.(isThere);
  };
  return {
    get at() {
      return at;
    },
    get goal() {
      return goal;
    },
    go(to) {
      tell(false);
      goal = to;
      if (at === goal) return Promise.resolve(true);
      return new Promise((done) => (arrive = done));
    },
    place(to) {
      [at, goal, speed] = [to, to, 0];
      tell(false);
    },
    step(dt, seconds) {
      if (at === goal) return false;
      const way = Math.sign(goal - at);
      speed = mix(speed, way / seconds, elapsed(dt, INERTIA));
      at += speed * dt;
      if ((goal - at) * way > 0) return true;
      [at, speed] = [goal, 0];
      tell(true);
      return true;
    },
  };
}
