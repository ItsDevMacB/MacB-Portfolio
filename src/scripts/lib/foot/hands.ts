// La mano sobre las letras del footer. Al pasar el puntero se levantan un poco; se toman y se llevan a su hueco; al soltarlas, se caen.
// Un toque sin arrastrar las avienta a su lugar. Con el dedo la página sigue subiendo y bajando: para llevarse una letra hay que
// mantenerla presionada, o jalarla hacia arriba cuando la página ya se acabó.
import { clamp01, smooth } from '../moment/ease';
import type { Leaf } from './leaf';

interface Desk {
  /** Donde se siente el puntero: la hoja completa. Si dependiera de la letra, que se mueve, temblaría al salirse y volver a entrar. */
  zone: HTMLElement;
  word: HTMLElement;
  leaves: readonly Leaf[];
  /** Hay algo que mover: que corra la física. */
  wake: () => void;
  signal: AbortSignal;
}

export interface Hands {
  /** En cada cuadro: la página pudo moverse bajo la mano, o la escena cerrar la letra. */
  follow: () => void;
  /** Suelta todo. */
  still: () => void;
}

interface Held {
  leaf: Leaf;
  id: number;
  from: { x: number; y: number; t: number };
  y: number;
  touch: boolean;
  /** Ya la trae la mano (con el dedo, hasta que se mantuvo presionada). */
  on: boolean;
  moved: boolean;
  timer: number;
}

/** Cuánto levanta el puntero a la letra que tiene debajo (radianes) y hasta dónde llega (partes del ancho de la palabra). */
const LIFT = 0.16;
const REACH = 0.16;
/** Hasta dónde cuelgan, en altos de la palabra. */
const HANG = 0.95;
/** El dedo: cuánto hay que mantenerlo (ms) y cuánto se puede mover antes de que cuente como scroll (px). */
const PRESS = 220;
const SLOP = 9;
/** Un toque: más corto que esto (ms) y sin moverse más que esto (px). */
const TAP = 320;
const STILL = 4;

const pageEnds = (): boolean => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;

export function takeHands({ zone, word, leaves, wake, signal }: Desk): Hands {
  const on = { signal };
  let held: Held | null = null;

  /** El punto dentro de la palabra: `y` se cuenta desde el doblez. */
  const place = (x: number, y: number) => {
    const r = word.getBoundingClientRect();
    return { x: x - r.left, y: y - r.bottom, part: (x - r.left) / r.width, h: r.height };
  };
  const under = (e: PointerEvent): Leaf | undefined => {
    const p = place(e.clientX, e.clientY);
    return leaves.find((l) => l.covers(p.x, p.y));
  };

  /** Levanta las letras cercanas a ese punto del ancho; con `null`, ninguna. */
  function breeze(part: number | null): void {
    let changed = false;
    for (const l of leaves) {
      const near = part === null || !l.ready ? 0 : smooth(clamp01(1 - Math.abs(part - l.at) / REACH));
      changed = l.lift(LIFT * near) || changed;
    }
    if (changed) wake();
  }
  function hover(e: PointerEvent): void {
    const p = place(e.clientX, e.clientY);
    breeze(p.y > -p.h && p.y < p.h * HANG ? p.part : null);
    zone.classList.toggle(
      'can-grab',
      leaves.some((l) => l.covers(p.x, p.y)) && !(e.target as Element).closest('a, button'),
    );
  }

  function take(h: Held): void {
    h.on = true;
    breeze(null);
    h.leaf.grab(place(0, h.y).y);
    zone.classList.add('is-grabbing');
    if (!h.touch) zone.setPointerCapture(h.id);
    wake();
  }
  function letGo(toss = false): void {
    if (!held) return;
    const { leaf, timer, on: taken } = held;
    window.clearTimeout(timer);
    held = null;
    zone.classList.remove('is-grabbing');
    if (toss) leaf.toss();
    else if (taken) leaf.letGo();
    wake();
  }

  zone.addEventListener(
    'pointerdown',
    (e) => {
      if (held || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('a, button')) return;
      const leaf = under(e);
      if (!leaf) return;
      const touch = e.pointerType === 'touch';
      const h: Held = {
        leaf,
        id: e.pointerId,
        from: { x: e.clientX, y: e.clientY, t: e.timeStamp },
        y: e.clientY,
        touch,
        on: false,
        moved: false,
        timer: 0,
      };
      held = h;
      if (touch) h.timer = window.setTimeout(() => take(h), PRESS);
      else take(h);
    },
    on,
  );
  zone.addEventListener(
    'pointermove',
    (e) => {
      if (!held) {
        if (e.pointerType !== 'touch') hover(e);
        return;
      }
      if (e.pointerId !== held.id) return;
      // Soltó fuera de la ventana: aquí ya no hay mano.
      if (!e.buttons) {
        letGo();
        return;
      }
      const dx = e.clientX - held.from.x;
      const dy = e.clientY - held.from.y;
      const far = Math.hypot(dx, dy);
      held.y = e.clientY;
      if (!held.on) {
        if (far < SLOP) return;
        if (dy > -Math.abs(dx) || !pageEnds()) {
          window.clearTimeout(held.timer);
          held = null;
          return;
        }
        window.clearTimeout(held.timer);
        take(held);
      }
      if (far > STILL) held.moved = true;
    },
    on,
  );
  zone.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== held?.id) return;
      letGo(!held.moved && e.timeStamp - held.from.t < TAP);
      if (e.pointerType !== 'touch') hover(e);
    },
    on,
  );
  zone.addEventListener('pointercancel', (e) => e.pointerId === held?.id && letGo(), on);
  // Al pasar el puntero a la hoja, la letra avisa que lo perdió: ese aviso no cuenta.
  zone.addEventListener('lostpointercapture', (e) => e.pointerId === held?.id && e.target === zone && letGo(), on);
  zone.addEventListener(
    'pointerleave',
    () => {
      if (held) return;
      breeze(null);
      zone.classList.remove('can-grab');
    },
    on,
  );
  // Con la letra en la mano no se selecciona texto, no sale el menú y la página no se mueve con el dedo.
  zone.addEventListener('mousedown', (e) => held && e.preventDefault(), on);
  zone.addEventListener('contextmenu', (e) => held?.touch && e.preventDefault(), on);
  word.addEventListener('touchmove', (e) => held?.on && e.cancelable && e.preventDefault(), { signal, passive: false });

  return {
    follow() {
      if (!held?.on) return;
      if (held.leaf.ready) held.leaf.pull(place(0, held.y).y);
      else letGo();
    },
    still() {
      letGo();
      breeze(null);
      zone.classList.remove('can-grab');
    },
  };
}
