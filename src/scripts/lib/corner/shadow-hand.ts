// La mano que se mete en la luz del proyector: sigue al puntero (o al dedo) y en la pared cae la sombra de un perrito. Con un clic, abre el
// hocico. La dibuja cinema-shader.ts (dog).
import { clamp01, mix } from '../moment/ease';
import type { Hand } from './cinema';
import type { Size } from './spots';
import { elapsed, near } from './way';

export interface ShadowHand {
  readonly isBusy: boolean;
  /** Ya se puede jugar: si nadie se ha dado cuenta, sale la pista. */
  wake(): void;
  rest(): void;
  step(dt: number, size: Size): Hand;
}

const DARK = 0.94;
/** Ancho de la palma: una parte del lado corto de la ventana, con topes (px). */
const PALM = { part: 0.086, least: 50, most: 78 } as const;
/** El dedo taparía la sombra: se asoma más arriba. */
const ABOVE = 74;
/** Lo que se inclina al moverla rápido, y su postura. */
const LEAN = { rest: -0.06, most: 0.4, by: 1 / 2600 } as const;
/** Cuándo sale la pista y cuánto se queda, en ms. */
const HINT = { after: 2600, stay: 4200 } as const;
/** Encima de lo que se lee o se toca, la mano sale de la luz. */
const AWAY = '.sh-card, .rn-steps';

export function createHand(view: HTMLElement): ShadowHand {
  const at = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let [dark, wants] = [0, 0];
  let [bite, isBiting] = [0, false];
  let [turn, speed] = [LEAN.rest as number, 0];
  let isAwake = false;
  let hasPlayed = false;
  let timer = 0;

  const hint = (isOn: boolean): void => void view.classList.toggle('is-hinting', isOn);

  function follow(e: PointerEvent): void {
    const isFinger = e.pointerType !== 'mouse';
    [goal.x, goal.y] = [e.clientX, e.clientY - (isFinger ? ABOVE : 0)];
    const isAway = (e.target as Element).closest(AWAY) !== null;
    const isIn = isAwake && !isAway && (!isFinger || e.buttons > 0);
    // Aparece donde está la mano, no viene corriendo desde donde se quedó.
    if (isIn && dark < 0.02) [at.x, at.y] = [goal.x, goal.y];
    wants = isIn ? DARK : 0;
    if (!isIn || hasPlayed) return;
    hasPlayed = e.pointerType !== 'mouse' || e.movementX ** 2 + e.movementY ** 2 > 0;
  }

  view.addEventListener('pointermove', follow, { passive: true });
  view.addEventListener('pointerdown', (e) => {
    follow(e);
    isBiting = wants > 0;
    hint(false);
  });
  for (const kind of ['pointerup', 'pointercancel'] as const) {
    view.addEventListener(kind, (e) => {
      isBiting = false;
      if (e.pointerType !== 'mouse') wants = 0;
    });
  }
  view.addEventListener('pointerleave', () => (wants = 0));

  return {
    get isBusy() {
      return (
        Math.abs(dark - wants) > 0.01 || (dark > 0 && Math.hypot(goal.x - at.x, goal.y - at.y) > 0.4) || bite > 0.01
      );
    },
    wake() {
      isAwake = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!hasPlayed) hint(true);
        timer = window.setTimeout(() => hint(false), HINT.stay);
      }, HINT.after);
    },
    rest() {
      isAwake = false;
      [wants, isBiting] = [0, false];
      window.clearTimeout(timer);
      hint(false);
    },
    step(dt, { w, h }) {
      const from = at.x;
      const k = elapsed(dt, 17);
      [at.x, at.y] = [mix(at.x, goal.x, k), mix(at.y, goal.y, k)];
      speed = mix(speed, dt > 0 ? (at.x - from) / dt : 0, elapsed(dt, 9));
      dark = near(dark, wants, dt, 9);
      bite = near(bite, isBiting ? 1 : 0, dt, isBiting ? 26 : 13);
      const lean = Math.max(-LEAN.most, Math.min(LEAN.most, speed * LEAN.by));
      turn = near(turn, LEAN.rest + lean, dt, 8);
      const size = PALM.least + (PALM.most - PALM.least) * clamp01((Math.min(w, h) * PALM.part - PALM.least) / 28);
      return { x: at.x, y: at.y, size, dark, turn, bite };
    },
  };
}
