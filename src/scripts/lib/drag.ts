// Arrastre de stickers con puntero (mouse, lápiz o dedo) y con las flechas del teclado.
// La posición vive en la propiedad CSS `translate`, separada de la rotación del sticker.

export type Offset = [number, number];

interface DragOptions {
  /** Posición guardada actual. */
  current: () => Offset;
  /** Se llama al soltar (o al mover con teclado) con la nueva posición. */
  commit: (offset: Offset) => void;
  /** En pantallas táctiles, mantener presionado 250 ms antes de arrastrar (para no bloquear el scroll). */
  longPressTouch?: boolean;
  /** Clases para el sticker levantado y recién pegado. */
  liftClass?: string;
  stuckClass?: string;
  /** Caja de la que no puede salir (su sección). Al tocar el borde se suelta y se llama a `onHit`. */
  contain?: () => HTMLElement | null;
  /** Choque contra el borde: posición actual, empujón para volver adentro, lado y punto del choque (px de pantalla). */
  onHit?: (offset: Offset, hit: Hit) => void;
  /** Empezó a moverse (ya cuenta como arrastre), se movió, y terminó (al soltar o al chocar). */
  onStart?: (e: PointerEvent) => void;
  onMove?: (e: PointerEvent) => void;
  onEnd?: () => void;
}

export type Side = 'left' | 'right' | 'top' | 'bottom';
export interface Hit {
  push: Offset;
  side: Side;
  at: [number, number];
}

/** Cuánto se sale `el` de `box` (lo que ya asomaba al empezar, `allow`, no cuenta). */
function overflow(el: HTMLElement, box: HTMLElement, allow: Record<Side, number>): Hit | null {
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const out = {
    left: b.left - r.left - allow.left,
    right: r.right - b.right - allow.right,
    top: b.top - r.top - allow.top,
    bottom: r.bottom - b.bottom - allow.bottom,
  };
  const side = (Object.keys(out) as Side[]).sort((x, y) => out[y] - out[x])[0];
  if (out[side] <= 0) return null;
  const push: Offset = [
    out.left > 0 ? out.left : out.right > 0 ? -out.right : 0,
    out.top > 0 ? out.top : out.bottom > 0 ? -out.bottom : 0,
  ];
  const cx = Math.min(Math.max(r.left + r.width / 2, b.left), b.right);
  const cy = Math.min(Math.max(r.top + r.height / 2, b.top), b.bottom);
  const at: [number, number] =
    side === 'left' ? [b.left, cy] : side === 'right' ? [b.right, cy] : side === 'top' ? [cx, b.top] : [cx, b.bottom];
  return { push, side, at };
}

/** Lo que el sticker ya se salía de su caja antes de moverlo (para no castigarlo por su lugar de inicio). */
function slack(el: HTMLElement, box: HTMLElement | null | undefined): Record<Side, number> {
  if (!box) return { left: 0, right: 0, top: 0, bottom: 0 };
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return {
    left: Math.max(0, b.left - r.left),
    right: Math.max(0, r.right - b.right),
    top: Math.max(0, b.top - r.top),
    bottom: Math.max(0, r.bottom - b.bottom),
  };
}

export const setOffset = (el: HTMLElement, [x, y]: Offset) => {
  el.style.translate = `${x}px ${y}px`;
};

/** Convierte una flecha en un desplazamiento (12 px, o 48 px con Shift). */
export function arrowStep(e: KeyboardEvent): Offset | null {
  const step = e.shiftKey ? 48 : 12;
  const map: Record<string, Offset> = {
    ArrowLeft: [-step, 0],
    ArrowRight: [step, 0],
    ArrowUp: [0, -step],
    ArrowDown: [0, step],
  };
  return map[e.key] ?? null;
}

/** Hace arrastrable un sticker. Devuelve si el último clic fue en realidad un arrastre. */
export function draggable(el: HTMLElement, opts: DragOptions) {
  let drag: {
    id: number;
    x0: number;
    y0: number;
    base: Offset;
    moved: boolean;
    active: boolean;
    timer: number;
    allow: Record<Side, number>;
  } | null = null;
  let justDragged = false;
  /** Tras un choque, el clic que llega al soltar no cuenta como toque. */
  const swallowClick = () => {
    justDragged = true;
    window.setTimeout(() => (justDragged = false), 350);
  };

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const touch = e.pointerType === 'touch';
    drag = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      base: opts.current(),
      moved: false,
      active: !(touch && opts.longPressTouch),
      timer: 0,
      allow: slack(el, opts.contain?.()),
    };
    if (!drag.active) {
      const d = drag;
      d.timer = window.setTimeout(() => {
        d.active = true;
        if (opts.liftClass) el.classList.add(opts.liftClass);
      }, 250);
    }
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* sin captura */
    }
  });

  el.addEventListener('pointermove', (e) => {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    if (!d.active) {
      if (Math.abs(dx) + Math.abs(dy) > 10) {
        window.clearTimeout(d.timer);
        drag = null;
      }
      return;
    }
    if (!d.moved) {
      if (Math.abs(dx) + Math.abs(dy) < 4) return;
      d.moved = true;
      if (opts.liftClass) el.classList.add(opts.liftClass);
      opts.onStart?.(e);
    }
    const offset: Offset = [d.base[0] + dx, d.base[1] + dy];
    setOffset(el, offset);
    opts.onMove?.(e);
    const box = opts.contain?.();
    const hit = box && opts.onHit ? overflow(el, box, d.allow) : null;
    if (hit) {
      // Tocó el borde de su sección: se suelta del puntero y rebota hacia adentro.
      drag = null;
      if (opts.liftClass) el.classList.remove(opts.liftClass);
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* sin captura */
      }
      swallowClick();
      opts.onEnd?.();
      opts.onHit!(offset, hit);
    }
  });

  const end = (e: PointerEvent, cancelled: boolean) => {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    window.clearTimeout(d.timer);
    drag = null;
    if (opts.liftClass) el.classList.remove(opts.liftClass);
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      /* sin captura */
    }
    if (!d.moved) return;
    opts.onEnd?.();
    if (cancelled) {
      setOffset(el, d.base);
      return;
    }
    justDragged = true;
    window.setTimeout(() => (justDragged = false), 0);
    if (opts.stuckClass) {
      const cls = opts.stuckClass;
      el.classList.add(cls);
      window.setTimeout(() => el.classList.remove(cls), 240);
    }
    opts.commit([Math.round(d.base[0] + e.clientX - d.x0), Math.round(d.base[1] + e.clientY - d.y0)]);
  };
  el.addEventListener('pointerup', (e) => end(e, false));
  el.addEventListener('pointercancel', (e) => end(e, true));

  // Mientras se arrastra con el dedo, la página no hace scroll.
  el.addEventListener(
    'touchmove',
    (e) => {
      if (drag?.active) e.preventDefault();
    },
    { passive: false },
  );

  el.addEventListener('keydown', (e) => {
    const step = arrowStep(e);
    if (!step) return;
    e.preventDefault();
    const [x, y] = opts.current();
    const next: Offset = [x + step[0], y + step[1]];
    const box = opts.contain?.();
    if (box && opts.onHit) {
      const allow = slack(el, box);
      setOffset(el, next);
      const hit = overflow(el, box, allow);
      if (hit) {
        opts.onHit(next, hit);
        return;
      }
    }
    opts.commit(next);
  });

  return { wasDrag: () => justDragged };
}
