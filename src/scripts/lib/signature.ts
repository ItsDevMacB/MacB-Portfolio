// Firma a mano (data/logo.ts SIGNATURE) que se escribe como con pluma: primero las letras M, a, c, B de izquierda
// a derecha, y cuando terminan, la base (zigzag) de izquierda a derecha y el punto. La usan el footer (home.ts,
// al aparecer) y Créditos (credits.ts, al cargar). En el footer las capas de sombra y luz del grabado son <use>
// de estos mismos trazos: copian sus guiones y se escriben a la vez.
// El marcado marca cada trazo (data/logo.ts signatureAttrs): data-rev = guardado al revés (se dibuja desde su
// final), data-base = la base (zigzag), que se escribe cuando terminan las letras.
import gsap from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';

gsap.registerPlugin(DrawSVGPlugin);

const reversed = (p: SVGPathElement) => p.hasAttribute('data-rev');
const isBase = (p: SVGPathElement | undefined) => !!p?.hasAttribute('data-base');

/** Deja la firma sin trazar: cada trazo queda en la punta donde empieza la pluma. El que va al revés además se
 * oculta: su guion de largo cero con punta redonda se vería como un punto. */
export function hideSignature(paths: SVGPathElement[]) {
  paths.forEach((p) =>
    gsap.set(p, reversed(p) ? { drawSVG: '100% 100%', visibility: 'hidden' } : { drawSVG: '0% 0%' }),
  );
}

/**
 * Escribe la firma. Cada letra dura según su largo (velocidad de pluma pareja), con una pausa breve entre
 * letras (se levanta la pluma) y una más larga antes de la base. Al terminar quita los guiones: queda igual que
 * sin animación. `speed` > 1 escribe más rápido (Créditos, al final de la subida).
 */
export function writeSignature(paths: SVGPathElement[], delay = 0, speed = 1): gsap.core.Timeline {
  hideSignature(paths);
  const tl = gsap.timeline({ delay });
  let at = 0;
  paths.forEach((p, i) => {
    const dot = i === paths.length - 1;
    const base = isBase(p);
    const dur = (dot ? 0.12 : base ? 0.8 : gsap.utils.clamp(0.3, 0.95, p.getTotalLength() / 160)) / speed;
    if (reversed(p)) tl.set(p, { visibility: 'visible' }, at);
    tl.to(p, { drawSVG: '0% 100%', duration: dur, ease: base ? 'sine.inOut' : 'power1.inOut' }, at);
    // Pausa breve entre letras; más larga antes de la base.
    at += dur + (isBase(paths[i + 1]) ? 0.22 : 0.07) / speed;
  });
  tl.set(paths, { clearProps: 'strokeDasharray,strokeDashoffset,visibility' });
  return tl;
}
