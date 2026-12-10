// La goma de borrar funciona: al arrastrarla sobre ciertos textos, las letras que toca se van borrando
// por grados (tallar varias veces las desaparece) y sueltan migajas. Poco después de dejar de tallar,
// las letras se reescriben solas, una por una. Lo borrado es solo visual: el texto sigue en el DOM.
// Rendimiento: las cajas de las letras se miden una vez al empezar (y al hacer scroll), nunca en cada
// movimiento; a cada letra solo se le escribe opacity y transform.
import gsap from 'gsap';

interface Ch {
  el: HTMLElement;
  /** Cuánto está borrada (0…1). */
  e: number;
  /** Centro y medio ancho/alto, en coordenadas de página. */
  cx: number;
  cy: number;
  hw: number;
  hh: number;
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
  targets: HTMLElement[];
  /** Se llama cada vez que una letra queda borrada del todo. */
  onErased?: () => void;
}

const RESTORE_AFTER = 2600;
const STAGGER = 45;
const CRUMB_EVERY = 22;
const CRUMB_MAX = 26;
const CRUMB =
  '<svg viewBox="-5 -3 10 6"><rect x="-4" y="-2" width="8" height="4" rx="1.6" fill="#E9A88A" stroke="#1B1A18" stroke-width="1.2"/></svg>';

/** Parte el texto de cada destino en palabras (que no se cortan) y letras. Solo una vez por destino. */
function split(targets: HTMLElement[]): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const t of targets) {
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
function crumb(x: number, y: number) {
  if (crumbsAlive >= CRUMB_MAX) return;
  if (!crumbLayer) {
    crumbLayer = document.createElement('div');
    crumbLayer.className = 'er-crumbs';
    crumbLayer.setAttribute('aria-hidden', 'true');
    document.body.append(crumbLayer);
  }
  const n = document.createElement('span');
  n.className = 'er-crumb';
  n.innerHTML = CRUMB;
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
  const chars: Ch[] = split(targets).map((el) => ({ el, e: 0, cx: 0, cy: 0, hw: 0, hh: 0 }));
  const art = stk.querySelector<HTMLElement>('.stk-art');
  const tilt = art ? gsap.quickTo(art, 'rotation', { duration: 0.22, ease: 'power3.out' }) : null;
  let prev: [number, number] | null = null;
  let travel = 0;
  let restoreTimer = 0;
  let pending: number[] = [];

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

  const cancelRestore = () => {
    window.clearTimeout(restoreTimer);
    pending.forEach((id) => window.clearTimeout(id));
    pending = [];
  };

  const restore = () => {
    pending = [];
    chars
      .filter((c) => c.e > 0)
      .forEach((c, i) => {
        pending.push(
          window.setTimeout(() => {
            c.e = 0;
            paint(c);
            // Reescrita: aparece con un trazo rápido, desde un poco más pequeña (nunca desde cero).
            c.el.animate(
              [
                { opacity: 0, transform: 'translateY(-0.14em) scale(0.9) rotate(-8deg)' },
                { opacity: 1, transform: 'none' },
              ],
              { duration: 300, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' },
            );
          }, i * STAGGER),
        );
      });
  };

  const rubAt = (x: number, y: number) => {
    cancelRestore();
    const px = x + window.scrollX;
    const py = y + window.scrollY;
    const dist = prev ? Math.hypot(x - prev[0], y - prev[1]) : 0;
    if (prev && tilt) tilt(gsap.utils.clamp(-16, 16, (x - prev[0]) * 1.4));
    prev = [x, y];
    if (!dist) return;
    const r = stk.offsetWidth * 0.3;
    let hit = false;
    for (const c of chars) {
      if (Math.abs(px - c.cx) > r + c.hw || Math.abs(py - c.cy) > r + c.hh) continue;
      hit = true;
      if (c.e >= 1) continue;
      // Cada pasada borra según lo que se movió la goma sobre la letra: tallar 2 o 3 veces la desaparece.
      c.e = Math.min(1, c.e + dist / (Math.max(c.hw, 6) * 5) + 0.015);
      paint(c);
      if (c.e >= 1) onErased?.();
    }
    if (hit) {
      travel += dist;
      while (travel > CRUMB_EVERY) {
        travel -= CRUMB_EVERY;
        crumb(x + gsap.utils.random(-r * 0.6, r * 0.6), y + r * 0.4);
      }
    }
  };

  const endRub = () => {
    prev = null;
    travel = 0;
    tilt?.(0);
    cancelRestore();
    if (chars.some((c) => c.e > 0)) restoreTimer = window.setTimeout(restore, RESTORE_AFTER);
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
