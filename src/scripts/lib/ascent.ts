// «Subir al cielo»: al tocar el globo del footer, el globo se va hacia arriba, la página baja (la cámara
// sube) y desde arriba entra el cielo hasta quedar dentro de una nube; entonces se abre Créditos, que
// empieza justo con ese color (scripts/credits.ts sigue la subida atravesando nubes).
// El velo (.ascent en Home.astro) mide 200vh de alto: la mitad de abajo es el degradado que entra primero y
// la de arriba, el color de dentro de la nube (macb.css, distinto en MENTE y ALMA).
import gsap from 'gsap';

const DURATION = 0.85;

export function runAscent(link: HTMLAnchorElement, root: HTMLElement): void {
  const veil = root.querySelector<HTMLElement>('.ascent');
  const scroller = root.querySelector<HTMLElement>('.scroller');
  const balloon = link.querySelector<SVGSVGElement>('svg');
  const go = () => {
    location.href = link.href;
  };
  if (!veil || !scroller) return go();
  const H = window.innerHeight;
  const tl = gsap.timeline({ onComplete: go });
  tl.set(veil, { visibility: 'visible' }, 0)
    // Entra desde arriba: primero el borde azul cielo, al final el color de dentro de la nube.
    .fromTo(veil, { yPercent: -100 }, { yPercent: 0, duration: DURATION, ease: 'power1.inOut' }, 0)
    .to(scroller, { y: H * 0.3, duration: DURATION, ease: 'power2.in' }, 0);
  if (balloon) {
    tl.to(balloon, { y: -H * 0.95, duration: DURATION, ease: 'power2.in' }, 0).to(
      balloon,
      { keyframes: { rotation: [0, -8, 6, -4] }, duration: DURATION, ease: 'sine.inOut' },
      0,
    );
  }
}

/** Al volver con «atrás» (la página sale del bfcache tal como se fue), todo vuelve a su lugar. */
export function resetAscent(root: HTMLElement): void {
  gsap.killTweensOf(root.querySelectorAll('.ascent, .scroller, .foot-balloon svg'));
  gsap.set(root.querySelectorAll('.ascent, .scroller, .foot-balloon svg'), { clearProps: 'all' });
}
