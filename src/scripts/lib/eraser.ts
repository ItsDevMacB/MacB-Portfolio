// La goma de borrar funciona: al arrastrarla sobre ciertos textos, las letras que toca se van borrando
// por grados (una pasada que la cruza la desaparece) y sueltan migajas enrolladas, unas de goma y otras
// manchadas de grafito. Cada letra se reescribe sola poco después de que la goma deja de tocarla, aunque
// no se suelte. Lo borrado es solo visual: el texto sigue en el DOM.
// Un destino con data-er-whole (p. ej. el «?» dibujado de Preguntas, un <g> de SVG) se borra entero, como una letra.
// Rendimiento: las cajas de las letras se miden una vez al empezar (y al hacer scroll), nunca en cada
// movimiento; a cada letra solo se le escribe opacity y transform.
import gsap from 'gsap';

/** Lo que se borra: una letra (span) o un trazo de SVG entero. */
type Mark = HTMLElement | SVGGraphicsElement;

interface Ch {
  el: Mark;
  /** Cuánto está borrada (0…1). */
  e: number;
  /** Centro y medio ancho/alto, en coordenadas de página. */
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  /** Última vez que la goma la tocó (ms, performance.now). */
  t: number;
}

export interface Eraser {
  /** Mide las letras (llamar antes de tallar). */
  cache: () => void;
  /** Talla en este punto de la pantalla (centro de la goma). */
  rubAt: (x: number, y: number) => void;
  /** Terminó de tallar: arranca la cuenta para reescribir. */
  endRub: () => void;
  /** Letra más cercana a un punto de la pantalla (para la demostración). */
  nearest: (x: number, y: number) => DOMRect | null;
}

interface Options {
  stk: HTMLElement;
  targets: Mark[];
  /** Se llama cada vez que una letra queda borrada del todo. */
  onErased?: () => void;
}

/** Cada letra se reescribe sola tras este tiempo sin que la goma la toque (aunque la goma siga agarrada). */
const RESTORE_IDLE = 1300;
/** Cuánto borra cada px que la goma pasa sobre una letra (más alto = borra más rápido). */
const RUB_RATE = 1 / 3;
const CRUMB_EVERY = 20;
const CRUMB_MAX = 26;
/** Una de cada tantas migajas sale manchada de grafito (del color de la letra). */
const GRAPHITE_EVERY = 2;
// Migajas enrolladas, como las que deja una goma real: un gusanito de goma con contorno, o uno de grafito.
const CURL = 'M-4.2 0.8c1-2.2 2.6-2.4 3.8-0.7s2.8 1.6 4.4-0.7';
const RUBBER = `<svg viewBox="-6 -3 12 6"><path d="${CURL}" fill="none" stroke="#1B1A18" stroke-width="3.4" stroke-linecap="round"/><path d="${CURL}" fill="none" stroke="#E9A88A" stroke-width="2" stroke-linecap="round"/></svg>`;
const graphite = (color: string) =>
  `<svg viewBox="-6 -3 12 6"><path d="${CURL}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" opacity="0.85"/></svg>`;

/** Color de la tinta: el del texto, o el del trazo si es SVG. */
function inkOf(el: Mark): string {
  const cs = getComputedStyle(el);
  // Un trazo con stroke none o url(...) no sirve de color: se usa el del texto.
  return el instanceof SVGElement && cs.stroke.startsWith('rgb') ? cs.stroke : cs.color;
}

/** Parte el texto de cada destino en palabras (que no se cortan) y letras. Solo una vez por destino. */
export function splitLetters(targets: Mark[]): Mark[] {
  const out: Mark[] = [];
  for (const t of targets) {
    if (t.dataset.erWhole !== undefined) {
      out.push(t);
      continue;
    }
    if (!(t instanceof HTMLElement)) continue;
    if (t.dataset.erSplit) {
      out.push(...t.querySelectorAll<HTMLElement>('.er-ch'));
      continue;
    }
    t.dataset.erSplit = '1';
    // Para lectores de pantalla: el texto completo va en una copia oculta a la vista y las letras
    // partidas se ocultan (así no se leen sueltas). Si el destino ya está oculto, no hace falta.
    if (!t.closest('[aria-hidden="true"]')) {
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      // innerText convierte los <br> en saltos (textContent los pierde y pega las palabras).
      sr.textContent = (t.innerText || t.textContent || '').replace(/\s+/g, ' ').trim();
      const vis = document.createElement('span');
      vis.setAttribute('aria-hidden', 'true');
      vis.append(...t.childNodes);
      t.append(sr, vis);
    }
    const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest('.sr-only') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const frag = document.createDocumentFragment();
      for (const part of (node.textContent ?? '').split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          frag.append(part);
          continue;
        }
        const word = document.createElement('span');
        word.className = 'er-w';
        for (const ch of Array.from(part)) {
          const s = document.createElement('span');
          s.className = 'er-ch';
          s.textContent = ch;
          word.append(s);
          out.push(s);
        }
        frag.append(word);
      }
      node.replaceWith(frag);
    }
  }
  return out;
}

let crumbLayer: HTMLElement | null = null;
let crumbsAlive = 0;
let crumbCount = 0;
/** Una migaja que cae con gravedad y giro; una de cada GRAPHITE_EVERY sale manchada del color de la letra. */
export function crumb(x: number, y: number, color: string): void {
  if (crumbsAlive >= CRUMB_MAX) return;
  if (!crumbLayer) {
    crumbLayer = document.createElement('div');
    crumbLayer.className = 'er-crumbs';
    crumbLayer.setAttribute('aria-hidden', 'true');
    document.body.append(crumbLayer);
  }
  const n = document.createElement('span');
  n.className = 'er-crumb';
  const lead = ++crumbCount % GRAPHITE_EVERY === 0;
  n.dataset.kind = lead ? 'graphite' : 'rubber';
  n.innerHTML = lead ? graphite(color) : RUBBER;
  n.style.left = `${x}px`;
  n.style.top = `${y}px`;
  crumbLayer.append(n);
  crumbsAlive++;
  gsap.fromTo(
    n,
    { x: 0, y: 0, rotation: gsap.utils.random(-40, 40), scale: gsap.utils.random(0.8, 1.25), opacity: 1 },
    {
      x: gsap.utils.random(-34, 34),
      y: gsap.utils.random(36, 80),
      rotation: `+=${gsap.utils.random(-160, 160)}`,
      opacity: 0,
      duration: gsap.utils.random(0.55, 0.85),
      ease: 'power2.in',
      onComplete: () => {
        n.remove();
        crumbsAlive--;
      },
    },
  );
}

export function createEraser({ stk, targets, onErased }: Options): Eraser {
  const chars: Ch[] = splitLetters(targets).map((el) => ({ el, e: 0, cx: 0, cy: 0, hw: 0, hh: 0, t: 0 }));
  const art = stk.querySelector<HTMLElement>('.stk-art');
  const tilt = art ? gsap.quickTo(art, 'rotation', { duration: 0.22, ease: 'power3.out' }) : null;
  let prev: [number, number] | null = null;
  let travel = 0;

  const paint = (c: Ch) => {
    if (c.e <= 0) {
      c.el.style.opacity = '';
      c.el.style.transform = '';
      return;
    }
    // Se desvanece y se «barre» un poco hacia donde talla la goma.
    c.el.style.opacity = (1 - c.e * 0.97).toFixed(3);
    c.el.style.transform = `skewX(${(-c.e * 12).toFixed(1)}deg) translateY(${(c.e * 0.04).toFixed(3)}em)`;
  };

  const cache = () => {
    const sx = window.scrollX;
    const sy = window.scrollY;
    for (const c of chars) {
      // Sin el transform de borrado, para medir la letra en su lugar.
      const t = c.el.style.transform;
      c.el.style.transform = '';
      const r = c.el.getBoundingClientRect();
      c.el.style.transform = t;
      c.cx = r.left + r.width / 2 + sx;
      c.cy = r.top + r.height / 2 + sy;
      c.hw = r.width / 2;
      c.hh = r.height / 2;
    }
  };

  /** Reescribe la letra: aparece con un trazo rápido, desde un poco más pequeña (nunca desde cero). */
  const rewrite = (c: Ch) => {
    c.e = 0;
    paint(c);
    c.el.animate(
      [
        { opacity: 0, transform: 'translateY(-0.14em) scale(0.9) rotate(-8deg)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
    );
  };

  // Reloj por letra: cada una regresa sola cuando lleva RESTORE_IDLE sin que la goma la toque, aunque la goma siga
  // agarrada. Corre en el ticker de GSAP solo mientras haya letras borradas.
  let ticking = false;
  const tick = () => {
    const now = performance.now();
    let left = false;
    for (const c of chars) {
      if (c.e <= 0) continue;
      if (now - c.t >= RESTORE_IDLE) rewrite(c);
      else left = true;
    }
    if (!left) {
      gsap.ticker.remove(tick);
      ticking = false;
    }
  };
  const watch = () => {
    if (ticking) return;
    ticking = true;
    gsap.ticker.add(tick);
  };

  const rubAt = (x: number, y: number) => {
    const px = x + window.scrollX;
    const py = y + window.scrollY;
    const dist = prev ? Math.hypot(x - prev[0], y - prev[1]) : 0;
    if (prev && tilt) tilt(gsap.utils.clamp(-16, 16, (x - prev[0]) * 1.4));
    prev = [x, y];
    if (!dist) return;
    const r = stk.offsetWidth * 0.3;
    const now = performance.now();
    let hit: Ch | null = null;
    for (const c of chars) {
      if (Math.abs(px - c.cx) > r + c.hw || Math.abs(py - c.cy) > r + c.hh) continue;
      hit = c;
      c.t = now;
      if (c.e >= 1) continue;
      // Borra según lo que se movió la goma sobre la letra: una pasada que la cruza la desaparece.
      c.e = Math.min(1, c.e + (dist * RUB_RATE) / Math.max(c.hw, 6) + 0.02);
      paint(c);
      if (c.e >= 1) onErased?.();
    }
    if (hit) {
      watch();
      travel += dist;
      // El color se lee al soltar migajas (no al medir): así sigue un cambio de tema.
      const color = travel > CRUMB_EVERY ? inkOf(hit.el) : '';
      while (travel > CRUMB_EVERY) {
        travel -= CRUMB_EVERY;
        crumb(x + gsap.utils.random(-r * 0.6, r * 0.6), y + r * 0.4, color);
      }
    }
  };

  const endRub = () => {
    prev = null;
    travel = 0;
    tilt?.(0);
  };

  const nearest = (x: number, y: number) => {
    let best: Ch | null = null;
    let bestD = Infinity;
    const px = x + window.scrollX;
    const py = y + window.scrollY;
    for (const c of chars) {
      const d = Math.hypot(c.cx - px, c.cy - py);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best ? best.el.getBoundingClientRect() : null;
  };

  return { cache, rubAt, endRub, nearest };
}
