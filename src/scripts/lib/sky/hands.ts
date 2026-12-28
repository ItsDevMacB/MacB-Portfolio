// Lo que la persona puede hacer con el globo: que voltee a verla, traerlo de la mano y darle un empujón.
import { clamp01 } from '../moment/ease';

interface Point {
  x: number;
  y: number;
}

export interface HandsHost {
  /** Hacia dónde está el puntero, de −1 a 1. */
  look(x: number, y: number): void;
  /** Trae agarrado el globo a esta distancia de donde lo tomó; `null` = lo soltó. */
  pull(to: Point | null): void;
  /** Empujón en px por segundo. */
  push(x: number, y: number): void;
}

/** Hasta aquí cuenta como toque; más lejos, ya lo trae agarrado. */
const TAP = 6;
const PUSH = 230;

/** Se va hacia el lado contrario de donde lo tocan. Con el teclado no hay lado: se elige uno. */
function awayFrom(e: MouseEvent, el: HTMLElement): Point {
  if (e.detail === 0) return { x: Math.random() < 0.5 ? -1 : 1, y: -0.4 };
  const box = el.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2 - e.clientX, box.top + box.height / 2 - e.clientY];
  const far = Math.hypot(x, y) || 1;
  return { x: x / far, y: y / far - 0.25 };
}

function bindBalloon(poke: HTMLElement, { pull, push }: HandsHost, signal: AbortSignal): void {
  let from: Point | null = null;
  let isDragged = false;
  const drop = (): void => {
    from = null;
    pull(null);
  };
  poke.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      from = { x: e.clientX, y: e.clientY };
      isDragged = false;
      poke.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  poke.addEventListener(
    'pointermove',
    (e) => {
      if (!from) return;
      const to = { x: e.clientX - from.x, y: e.clientY - from.y };
      isDragged ||= Math.hypot(to.x, to.y) > TAP;
      if (isDragged) pull(to);
    },
    { signal },
  );
  poke.addEventListener('pointerup', drop, { signal });
  poke.addEventListener('pointercancel', drop, { signal });
  poke.addEventListener(
    'click',
    (e) => {
      const wasDragged = isDragged;
      isDragged = false;
      if (wasDragged) return;
      const to = awayFrom(e, poke);
      push(to.x * PUSH, to.y * PUSH);
    },
    { signal },
  );
}

export function bindHands(root: HTMLElement, poke: HTMLElement, host: HandsHost, signal: AbortSignal): void {
  bindBalloon(poke, host, signal);
  const side = (at: number, size: number): number => clamp01(at / Math.max(1, size)) * 2 - 1;
  root.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'touch') host.look(side(e.clientX, window.innerWidth), side(e.clientY, window.innerHeight));
    },
    { passive: true, signal },
  );
  document.documentElement.addEventListener('pointerleave', () => host.look(0, 0), { signal });
}
