// Scroll suave con Lenis, sincronizado con el ticker de GSAP para que ScrollTrigger
// lea siempre la misma posición. Con movimiento reducido se apaga y queda el scroll nativo.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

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
  scrollTo(target: number | HTMLElement, immediate = false): void {
    if (lenis) {
      lenis.scrollTo(target, { immediate, force: true });
    } else if (typeof target === 'number') {
      window.scrollTo({ top: target });
    } else {
      target.scrollIntoView({ block: 'start' });
    }
  },
};

/**
 * Enlaces internos (#about, saltar al contenido…): scroll suave y el foco pasa al
 * destino, para que el teclado y los lectores de pantalla sigan desde ahí.
 */
export function bindAnchors(scope: HTMLElement): void {
  scope.addEventListener('click', (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    const id = link?.getAttribute('href')?.slice(1);
    if (!link || !id || e.defaultPrevented) return;
    const target = document.getElementById(id);
    if (!target) return;
    e.preventDefault();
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
  });
}
