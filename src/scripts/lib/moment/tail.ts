// El hilo de la frase no se corta: sale de la hoja rasgada, cruza suelto el escritorio de Trabajos por debajo del pliego y se mete bajo
// la tapa de la agenda, justo donde va su elástico. Pasa por dos cajas que recortan (la portadilla y la escena fija): cada una lleva
// su pedazo de hilo y su aguja, y juntas se ven como una sola.
import { clamp01, deg, px, spot } from './ease';

const NS = 'http://www.w3.org/2000/svg';
/** Lo que se va de lado el hilo mientras cruza suelto la portadilla. */
const SWAY = 34;
/** Ancho del lienzo del hilo: cabe la curva y su sombra. */
const LANE = 2 * SWAY + 40;

/** Curva del hilo suelto, de 0 a 1: sale y llega derecho, para empatar con la puntada de arriba y con el elástico. */
const sway = (t: number): number => SWAY * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);

export interface Tail {
  /** Dónde va el elástico, a lo ancho de la ventana. */
  x: number;
  /** De la orilla de la portadilla hasta que la aguja queda escondida bajo la tapa. */
  length: number;
  /** `tip`: px que lleva cosidos; null, todavía no sale. */
  render(tip: number | null): void;
  dispose(): void;
}

/** Nada que coser si la agenda va en hojas sueltas o falta una de sus partes. */
export function makeTail(root: ParentNode, needle: HTMLElement): Tail | null {
  const intro = root.querySelector<HTMLElement>('.w-intro');
  const sticky = root.querySelector<HTMLElement>('.work:not(.is-flow) .work-sticky');
  const pad = sticky?.querySelector<HTMLElement>(':scope > .pad');
  const band = pad?.querySelector<HTMLElement>('.cv-band');
  if (!intro || !sticky || !pad || !band) return null;
  const x = spot(band, sticky).x + band.offsetWidth / 2;
  const cover = spot(band, sticky).y;
  const long = needle.offsetWidth;

  const piece = (host: HTMLElement, before: Node | null, from: number, height: number, loose: boolean) => {
    const aside = (y: number) => (loose ? sway(clamp01(y / height)) : 0);
    const steps = loose ? Math.ceil(height / 14) : 1;
    const line = Array.from({ length: steps + 1 }, (_, i) => {
      const y = (height * i) / steps;
      return `${(LANE / 2 + aside(y)).toFixed(1)} ${y.toFixed(1)}`;
    }).join('L');
    const wrap = document.createElement('div');
    wrap.className = 'mo-tail';
    wrap.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'mo-thread');
    svg.style.cssText = `left:${px(x - LANE / 2)};width:${LANE}px;height:${px(height)}`;
    for (const layer of ['th-cast', 'th-base', 'th-shine']) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('class', layer);
      path.setAttribute('d', `M${line}`);
      svg.append(path);
    }
    const twin = needle.cloneNode(true) as HTMLElement;
    twin.removeAttribute('style');
    wrap.append(svg, twin);
    host.insertBefore(wrap, before);
    return { wrap, svg, twin, from, height, aside };
  };
  const pieces = [
    piece(intro, intro.firstChild, 0, intro.offsetHeight, true),
    piece(sticky, pad, intro.offsetHeight, cover + 8, false),
  ];
  const length = intro.offsetHeight + cover + long;

  return {
    x,
    length,
    render(tip) {
      const out = tip === null || tip >= length;
      for (const { svg, twin, from, height, aside } of pieces) {
        const here = (tip ?? 0) - from;
        svg.style.visibility = tip === null || here <= 0 ? 'hidden' : 'visible';
        svg.style.clipPath = here < height ? `inset(0 0 ${(100 * (1 - clamp01(here / height))).toFixed(2)}% 0)` : '';
        // Cada caja recorta lo suyo: la aguja se dibuja en las dos mientras las cruza.
        const near = here > -long && here < height + long;
        twin.style.visibility = out || !near ? 'hidden' : 'visible';
        if (!out && near) {
          const lean = (Math.atan2(aside(here + 6) - aside(here - 6), 12) * 180) / Math.PI;
          twin.style.transform = `translate3d(${px(x + aside(here))},${px(here)},0) rotate(${deg(90 - lean)})`;
        }
      }
    },
    dispose() {
      for (const { wrap } of pieces) wrap.remove();
    },
  };
}
