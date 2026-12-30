// Scroll suave con Lenis, sincronizado con el ticker de GSAP para que ScrollTrigger
// lea siempre la misma posición. Con movimiento reducido se apaga y queda el scroll nativo.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);
// En celular, la barra del navegador aparece y se esconde al hacer scroll: eso no es un cambio de tamaño que pida recalcular las escenas.
ScrollTrigger.config({ ignoreMobileResize: true });

// Un arrastre nativo (una imagen o un enlace) termina en `dragend`, sin `mouseup`: ScrollTrigger se quedaba creyendo que el botón
// seguía abajo, nunca daba por terminado el scroll y ya no medía otra vez las escenas al cambiar de tamaño la ventana.
document.addEventListener('dragend', () => document.dispatchEvent(new MouseEvent('mouseup')));

/** Scroll programado con duración (s), curva (0…1 → 0…1) y aviso al llegar. */
export interface Glide {
  duration: number;
  easing: (t: number) => number;
  done?: () => void;
}

let lenis: Lenis | null = null;
let stopped = false;
const tick = (time: number) => lenis?.raf(time * 1000);

export const smooth = {
  enable(): void {
    if (lenis) return;
    lenis = new Lenis();
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    if (stopped) lenis.stop();
  },
  disable(): void {
    if (!lenis) return;
    gsap.ticker.remove(tick);
    lenis.destroy();
    lenis = null;
  },
  /** Bloquea el scroll (splash, intro). */
  stop(): void {
    stopped = true;
    lenis?.stop();
  },
  start(): void {
    stopped = false;
    lenis?.start();
  },
  /**
   * Scroll a un punto. Con `glide` (solo con Lenis) va con duración y curva propias, y `done` avisa al llegar; si la
   * persona mueve la rueda o el dedo a medio camino, Lenis le cede el control y `done` no se llama.
   */
  scrollTo(target: number | HTMLElement, immediate = false, glide?: Glide): void {
    if (lenis) {
      lenis.scrollTo(target, {
        immediate,
        force: true,
        ...(glide && { duration: glide.duration, easing: glide.easing, onComplete: () => glide.done?.() }),
      });
      return;
    }
    if (typeof target === 'number') window.scrollTo({ top: target });
    else target.scrollIntoView({ block: 'start' });
    glide?.done?.();
  },
  /** ¿Hay scroll suave? (Con movimiento reducido no: el scroll es nativo y los saltos, directos.) */
  get on(): boolean {
    return lenis !== null;
  },
};

/** Scroll suave a esa sección; la dirección y el foco pasan con él, para que el teclado y los lectores de pantalla sigan desde ahí. */
export function goToAnchor(id: string): boolean {
  const target = id ? document.getElementById(id) : null;
  if (!target) return false;
  const top = target.getBoundingClientRect().top + window.scrollY;
  if (target.hasAttribute('data-scene-end') && target.classList.contains('is-scene')) {
    // Una escena fija (el sobre de Contacto) se recorre hasta el final: ahí su contenido ya se lee.
    smooth.scrollTo(top + target.offsetHeight - window.innerHeight);
  } else {
    // Respeta scroll-margin-top del destino, para que el menú fijo no tape su inicio.
    smooth.scrollTo(top - (parseFloat(getComputedStyle(target).scrollMarginTop) || 0));
  }
  history.pushState(null, '', `#${id}`);
  if (!target.hasAttribute('tabindex') && !target.matches('a, button, input, select, textarea'))
    target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  return true;
}

/** Enlaces internos (#about, saltar al contenido…). */
export function bindAnchors(scope: HTMLElement): void {
  scope.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!link || e.defaultPrevented) return;
    if (goToAnchor(link.getAttribute('href')?.slice(1) ?? '')) e.preventDefault();
  });
}
