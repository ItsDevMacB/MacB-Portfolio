// Anillo «¿Continuar?»: sigue al puntero con un poco de inercia mientras pasa por el globo y el hombrecito. Lleva dos
// capas de letras: la de abajo contrasta con el cielo y la de arriba, recortada con la silueta de los dos, con ellos.
import gsap from 'gsap';

export interface Ring {
  off: () => void;
}

const RADIUS = 90;
const FOLLOW = 0.24;

export function createRing(splash: HTMLElement, ready: () => boolean): Ring {
  const need = (sel: string) => {
    const el = splash.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en el splash`);
    return el;
  };
  const zone = need('.sp-logo-zone');
  const box = need('.sp-logo');
  const ring = need('.sp-ring');
  const ink = need('.ring-ink');
  const at = { x: 0, y: 0, tx: 0, ty: 0, live: false };

  const tick = () => {
    at.x += (at.tx - at.x) * FOLLOW;
    at.y += (at.ty - at.y) * FOLLOW;
    ring.style.translate = `${at.x.toFixed(1)}px ${at.y.toFixed(1)}px`;
    ink.style.setProperty('--mx', `${(RADIUS - at.x).toFixed(1)}px`);
    ink.style.setProperty('--my', `${(RADIUS - at.y).toFixed(1)}px`);
  };
  const point = (e: PointerEvent): [number, number] => {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function on(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || !ready()) return;
    const [x, y] = point(e);
    Object.assign(at, { x, y, tx: x, ty: y });
    ink.style.setProperty('--lw', `${box.offsetWidth}px`);
    ink.style.setProperty('--lh', `${box.offsetHeight}px`);
    tick();
    ring.classList.add('is-on');
    if (at.live) return;
    at.live = true;
    gsap.ticker.add(tick);
  }
  function off() {
    ring.classList.remove('is-on');
    if (!at.live) return;
    at.live = false;
    gsap.ticker.remove(tick);
  }
  zone.addEventListener('pointerenter', on);
  zone.addEventListener('pointermove', (e) => {
    // Si la carga terminó con el puntero ya encima, el anillo aparece al primer movimiento.
    if (!ring.classList.contains('is-on')) return on(e);
    [at.tx, at.ty] = point(e);
  });
  zone.addEventListener('pointerleave', off);
  return { off };
}
