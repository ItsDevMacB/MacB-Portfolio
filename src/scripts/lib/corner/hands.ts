// Las manos de quien visita el cuarto: el puntero recarga la cámara, mueve el aire (las fotos, la planta y el título se mecen a su paso),
// jala la cortina y abre lo que toca. Las teclas de verdad bajan las del teclado rojo.
import type { ViewKey } from '../../../components/corner/view';
import { PAPER_Y, type Swinging } from './cards';
import { clothEdge, type Hour } from './hour';
import type { Vec3 } from './mat';
import { CLOTH_Y, type Shot } from './rig';
import type { Size } from './spots';
import { gustOf, type Things } from './things';
import type { Hit, Point, Touch } from './touch';
import { near } from './way';

export interface HandsHost {
  touch(): Touch;
  cards(): Swinging;
  shot(): Shot;
  size(): Size;
  things: Things;
  hour: Hour;
  open(view: ViewKey, piece?: string): void;
  /** Algo se va a mover: a pintar de corrido. */
  wake(): void;
}

export interface Hands {
  /** Hacia dónde se recarga la cámara: a un lado y hacia arriba, de −1 a 1. */
  readonly lean: readonly [number, number];
  /** Con una vista abierta o en pleno viaje, el cuarto no se toca. */
  hold(isHeld: boolean): void;
  step(dt: number, time: number): boolean;
}

/** Qué tan rápido se recarga la cámara hacia el puntero. */
const LEAN = 3.6;
/** Sin puntero (en el celular) la cámara respira: cuánto y cada cuánto. */
const BREATH = [0.34, 0.27, 0.41] as const;
/** Dónde están la planta y el título, para saber cuándo pasa uno junto a ellos: profundidad y caja (cm). */
const BUSH = { y: 40, x: [-74, -24], z: [6, 54] } as const;
const SIGN = { x: [-70, -22], z: [32, 60] } as const;
/** Por encima de esta altura el aire ya llega a las fotos. */
const LINE_Z = 42;
/** Lo que el dedo puede errarle a algo y aun así abrirlo (px): las fotos son más chicas que una yema. */
const REACH = 18;
const NEAR: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, -REACH],
  [0, REACH],
  [-REACH, 0],
  [REACH, 0],
];

const inside = (v: number, [lo, hi]: readonly [number, number]): boolean => v > lo && v < hi;
const isTyping = (el: EventTarget | null): boolean => el instanceof Element && el.matches('input, textarea, select');

export function bindHands(root: HTMLElement, canvas: HTMLCanvasElement, host: HandsHost, signal: AbortSignal): Hands {
  const labels = new Map(
    [...root.querySelectorAll<HTMLElement>('.rn-spot')].map((el) => [el.dataset.open as ViewKey, el] as const),
  );
  const isCoarse = !window.matchMedia('(hover: hover)').matches;
  const lean: [number, number] = [0, 0];
  let point: Point | null = null;
  let isOnRoom = false;
  let hasMoved = false;
  let isHeld = false;
  let hot: Hit | null = null;
  /** Tiene agarrada la cortina. */
  let isPulling = false;
  let was: { wall: Vec3 | null; bush: Vec3 | null } = { wall: null, bush: null };

  const aspect = (): number => host.size().w / host.size().h;

  const pointAt = (x: number, y: number): Point => {
    const { w, h } = host.size();
    return { x: (x / w) * 2 - 1, y: 1 - (y / h) * 2 };
  };

  function see(e: PointerEvent): void {
    point = pointAt(e.clientX, e.clientY);
    isOnRoom = e.target === canvas;
    hasMoved = true;
    host.wake();
  }

  const under = (p: Point): Hit | null => host.touch().at(host.shot(), aspect(), p, clothEdge(host.hour.spread));

  function hit(): Hit | null {
    return !point || !isOnRoom || isHeld ? null : under(point);
  }

  /** Abre lo que se tocó. El punto sale del clic: con el dedo, el navegador avisa que el puntero se fue antes de mandarlo. */
  function choose({ clientX, clientY }: MouseEvent): void {
    if (isHeld) return;
    for (const [dx, dy] of isCoarse ? NEAR : NEAR.slice(0, 1)) {
      const it = under(pointAt(clientX + dx, clientY + dy));
      if (it && (it.thing === 'letter' || it.thing === 'stack' || it.thing === 'art'))
        return host.open(it.thing, it.id);
    }
  }

  function light(next: Hit | null): void {
    if (next?.thing === hot?.thing && next?.id === hot?.id) return;
    hot = next;
    const { thing } = next ?? {};
    canvas.classList.toggle('is-hot', thing !== undefined && thing !== 'cloth');
    canvas.classList.toggle('is-cloth', thing === 'cloth');
    for (const [view, label] of labels) label.classList.toggle('is-hot', view === thing);
  }

  const clothAt = (): number | null =>
    point && (host.touch().onWall(host.shot(), aspect(), point, CLOTH_Y)?.[0] ?? null);

  function press(e: PointerEvent): void {
    see(e);
    light(hit());
    if (hot?.thing === 'key' && hot.id) host.things.tap(hot.id);
    if (hot?.thing !== 'cloth') return;
    isPulling = true;
    canvas.setPointerCapture(e.pointerId);
    host.hour.pull(clothAt());
  }

  function release(): void {
    if (!isPulling) return;
    isPulling = false;
    host.hour.pull(null);
  }

  canvas.addEventListener('pointerdown', press, { signal });
  canvas.addEventListener('pointerup', release, { signal });
  canvas.addEventListener('pointercancel', release, { signal });
  canvas.addEventListener('click', choose, { signal });
  root.addEventListener('pointermove', see, { signal, passive: true });
  root.addEventListener(
    'pointerleave',
    () => {
      point = null;
      light(null);
    },
    { signal },
  );

  window.addEventListener(
    'keydown',
    (e) => {
      if (isHeld || isTyping(e.target)) return;
      host.things.key(e.code, true);
      host.wake();
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => host.things.key(e.code, false), { signal });
  window.addEventListener('blur', () => host.things.free(), { signal });

  /** El aire que levanta el puntero al pasar enfrente de las cosas. */
  function stir(dt: number): void {
    if (!point || dt <= 0) return;
    const wall = host.touch().onWall(host.shot(), aspect(), point, PAPER_Y);
    const bush = host.touch().onWall(host.shot(), aspect(), point, BUSH.y);
    if (wall && was.wall && isOnRoom) {
      const [vx, vz] = [(wall[0] - was.wall[0]) / dt, (wall[2] - was.wall[2]) / dt];
      const speed = Math.hypot(vx, vz);
      if (wall[2] > LINE_Z) host.cards().blow(wall[0], gustOf(speed, 9) * dt, gustOf(speed, 7) * dt);
      if (inside(wall[0], SIGN.x) && inside(wall[2], SIGN.z))
        host.things.nudge(Math.sign(vx) * gustOf(speed, 1.6) * dt);
    }
    if (bush && was.bush && isOnRoom && inside(bush[0], BUSH.x) && inside(bush[2], BUSH.z)) {
      const [vx, vz] = [(bush[0] - was.bush[0]) / dt, (bush[2] - was.bush[2]) / dt];
      host.things.brush(Math.sign(vx) * gustOf(vx, 170) * dt, Math.sign(vz) * gustOf(vz, 60) * dt);
    }
    was = { wall, bush };
  }

  return {
    lean,
    hold(held) {
      isHeld = held;
      if (!held) return;
      release();
      light(null);
      host.things.free();
    },
    step(dt, time) {
      const isIdle = isHeld || (isCoarse && !hasMoved);
      const breath = isCoarse && !isHeld ? BREATH[0] : 0;
      const goal = [
        isHeld || !point ? breath * Math.sin(time * BREATH[1]) : point.x,
        isHeld || !point ? breath * Math.sin(time * BREATH[2]) : point.y,
      ];
      const before = [...lean];
      for (const k of [0, 1] as const) lean[k] = near(lean[k], goal[k], dt, LEAN);
      if (hasMoved && !isHeld) {
        if (isPulling) host.hour.pull(clothAt());
        else light(hit());
        stir(dt);
        if (point) host.things.point(point.x, point.y);
      } else was = { wall: null, bush: null };
      hasMoved = false;
      return !isIdle && (Math.abs(lean[0] - before[0]) > 4e-4 || Math.abs(lean[1] - before[1]) > 4e-4);
    },
  };
}
