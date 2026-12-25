// La mascota en la mano: distingue un toque de un jalón, la sigue sin dejar que se salga de la pantalla y, al soltarla, dice con cuánta
// fuerza iba.
import type { Edges, Point } from './ways';

/** Hasta aquí es un toque; más lejos, ya la trae agarrada. */
const SLOP = 4;
/** Con cuánto de atrás se calcula la fuerza, en ms. */
const WINDOW = 90;
const MARGIN = 6;

export interface HandHost {
  /** Desde su lugar hasta donde está ahorita (puede venir volando) y hasta las orillas de la pantalla. */
  where(): { at: Point; edges: Edges };
  lift(): void;
  drag(to: Point): void;
  drop(at: Point, speed: Point, edges: Edges): void;
  tap(): void;
}

interface Sample extends Point {
  t: number;
}

const within = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

export function bindHand(pet: HTMLElement, host: HandHost, signal: AbortSignal): void {
  let start: { x: number; y: number; at: Point; edges: Edges } | null = null;
  let at: Point = { x: 0, y: 0 };
  let trail: readonly Sample[] = [];
  let isHeld = false;
  let wasHeld = false;

  function move(e: PointerEvent): void {
    if (!start) return;
    let [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
    if (!isHeld && Math.hypot(dx, dy) <= SLOP) return;
    if (!isHeld) {
      isHeld = true;
      // Pudo venir volando: se agarra donde va ahorita, no donde iba al tocarla.
      start = { x: e.clientX, y: e.clientY, ...host.where() };
      at = start.at;
      host.lift();
      [dx, dy] = [0, 0];
    }
    const { edges } = start;
    at = {
      x: within(start.at.x + dx, MARGIN - edges.left, edges.right - MARGIN),
      y: within(start.at.y + dy, MARGIN - edges.top, edges.bottom - MARGIN),
    };
    trail = [...trail.filter((s) => e.timeStamp - s.t < WINDOW), { x: at.x, y: at.y, t: e.timeStamp }];
    host.drag(at);
  }

  function end(e: PointerEvent): void {
    if (!start) return;
    const { edges } = start;
    start = null;
    if (!isHeld) return;
    isHeld = false;
    wasHeld = true;
    // Lo que se quedó quieto antes de soltarla ya no cuenta como fuerza.
    const first = trail.find((s) => e.timeStamp - s.t < WINDOW);
    const seconds = first ? Math.max(0.016, (e.timeStamp - first.t) / 1000) : 1;
    const speed = first ? { x: (at.x - first.x) / seconds, y: (at.y - first.y) / seconds } : { x: 0, y: 0 };
    host.drop(at, speed, edges);
  }

  pet.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      const here = host.where();
      start = { x: e.clientX, y: e.clientY, ...here };
      at = here.at;
      trail = [];
      wasHeld = false;
      pet.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  pet.addEventListener('pointermove', move, { signal });
  pet.addEventListener('pointerup', end, { signal });
  pet.addEventListener('pointercancel', end, { signal });
  pet.addEventListener(
    'click',
    (e) => {
      const isDrop = wasHeld;
      wasHeld = false;
      if (!isDrop || e.detail === 0) host.tap();
    },
    { signal },
  );
}
