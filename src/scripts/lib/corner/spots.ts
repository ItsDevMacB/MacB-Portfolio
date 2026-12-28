// Dónde va cada etiqueta de Mi rincón. Cada una señala un punto del cuarto, visto con la misma cámara que lo pinta: sirve para la versión
// viva (en cada cuadro) y para la quieta (su foto se tomó con esa cámara). La etiqueta y su flecha salen de ese punto con puro CSS
// (styles/corner.css, .rn-spot).
import type { ViewKey } from '../../../components/corner/view';
import { hangUp, PAPER_Y, type Print, type Spot } from './cards';
import { depthOf, through, type Mat4, type Vec3 } from './mat';
import { LID, lens, type Layout, type Shot } from './rig';

export interface Size {
  w: number;
  h: number;
}

export interface Px {
  x: number;
  y: number;
}

export interface Spots {
  /** Acomoda todo para esa cámara. */
  lay(shot: Shot, layout: Layout, size: Size): void;
}

/** El título de papel, desde su centro (cm): sale de room_life.py y no cambia. `line` = la altura de su segunda palabra, la más ancha. */
const TITLE = {
  es: { left: -20.2, right: 20.3, top: 12, line: -5.6, low: -11.4 },
  en: { left: -22, right: 22.1, top: 12.5, line: -5.6, low: -10.7 },
} as const;
const titleBox = (): (typeof TITLE)['es' | 'en'] => TITLE[document.documentElement.lang === 'en' ? 'en' : 'es'];
/** La barra de luz, de punta a punta, y las teclas de la laptop: su etiqueta queda acostada debajo, sobre el trackpad. */
const LAMP: readonly [Vec3, Vec3] = [through(LID, [-22, -1.5, 23]), through(LID, [22, -1.5, 23])];
const KEYPAD: Vec3 = [0, 34, 7.9];
/** Lo mínimo para un dedo. */
const FINGER = 44;
/** Lo que queda libre entre la etiqueta de la carta y la orilla de abajo (px), y los tamaños de «Texto más grande». */
const SILL = 13;
const SCALES = ['k125', 'k150'] as const;

/** Dónde se ve un punto del cuarto, en px de la ventana. */
export function seenAt(eye: Mat4, p: Vec3, { w, h }: Size): Px {
  const [x, y] = through(eye, p);
  const k = depthOf(eye, p);
  return { x: ((x / k) * 0.5 + 0.5) * w, y: (0.5 - (y / k) * 0.5) * h };
}

/** Las obras que cuelgan, en su orden: qué son y qué forma tienen. */
export const printsOf = (root: HTMLElement): readonly Print[] =>
  [...root.querySelectorAll<HTMLElement>('.sh-piece')].map((piece) => ({
    id: piece.dataset.piece ?? '',
    ratio: parseFloat(piece.style.getPropertyValue('--ar')) || 1,
  }));

/** Lo que señala cada etiqueta. */
function targets({ letter, isTall }: Layout, hung: readonly Spot[]): Readonly<Record<ViewKey, Vec3>> {
  const { at, size } = hung[hung.length >> 1];
  // La carta: su orilla de arriba o, en pantallas paradas, la de abajo.
  return {
    art: [at[0], PAPER_Y, at[1] - size[1] - 0.6],
    stack: KEYPAD,
    letter: through(letter, isTall ? [-2, -6.4, 0.3] : [1.5, 6.3, 0.3]),
  };
}

export function createSpots(root: HTMLElement): Spots {
  const find = (sel: string): HTMLElement | null => root.querySelector<HTMLElement>(sel);
  const [title, sub, lamp] = [find('.rn-title'), find('.rn-sub'), find('.rn-lamp')];
  const spots = [...root.querySelectorAll<HTMLElement>('.rn-spot')];
  const letterTag = find('.rn-spot[data-open="letter"] .rn-tag');
  const prints = printsOf(root);
  let hung: readonly Spot[] = [];
  let laid: Layout | null = null;
  /** Para qué ventana, acomodo, idioma y tamaño de letra son las medidas de ahora. */
  let cut = '';
  /** Hasta dónde puede bajar el punto de la carta. */
  let lowest = Infinity;
  const put = (el: HTMLElement | null, { x, y }: Px): void => {
    if (el) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };

  /** Los tamaños: siempre los de la cámara en su lugar. Así nada se vuelve a medir mientras se mueve. */
  function trim(layout: Layout, size: Size): void {
    const scale = SCALES.find((one) => root.classList.contains(one));
    const key = [size.w, size.h, layout.isTall, document.documentElement.lang, scale].join();
    if (key === cut) return;
    cut = key;
    const eye = lens(layout.desk, size.w / size.h);
    const { left, right, line } = titleBox();
    const [from, to] = [left, right].map((x) => seenAt(eye, through(layout.title, [x, -1, line]), size).x);
    title?.style.setProperty('--wide', `${(to - from).toFixed(1)}px`);
    // En pantallas paradas la etiqueta va debajo de la carta: en las bajitas sube lo necesario para que no se corte.
    const under = layout.isTall && letterTag ? letterTag.offsetTop + letterTag.offsetHeight + SILL : -Infinity;
    lowest = size.h - under;
    if (!lamp) return;
    const [a, b] = LAMP.map((p) => seenAt(eye, p, size).x);
    lamp.style.width = `${(b - a).toFixed(1)}px`;
    lamp.style.height = `${FINGER}px`;
  }

  return {
    lay(shot, layout, size) {
      if (laid !== layout) {
        laid = layout;
        hung = hangUp(prints, layout).spots;
      }
      trim(layout, size);
      const eye = lens(shot, size.w / size.h);
      const at = (p: Vec3): Px => seenAt(eye, p, size);
      const points = targets(layout, hung);
      for (const spot of spots) {
        const { x, y } = at(points[spot.dataset.open as ViewKey]);
        put(spot, { x, y: spot.dataset.open === 'letter' ? Math.min(y, lowest) : y });
      }

      const { left, top, line, low } = titleBox();
      const inTitle = (x: number, z: number): Px => at(through(layout.title, [x, -1, z]));
      put(title, { x: inTitle(left, line).x, y: inTitle(left, top).y });
      // En pantallas paradas la frase va en el piso (corner.css): junto al título taparía las obras.
      put(sub, layout.isTall ? { x: 0, y: 0 } : inTitle(left + 2, low - 1.6));

      const [a, b] = LAMP.map(at);
      put(lamp, { x: a.x, y: (a.y + b.y) / 2 - FINGER / 2 });
    },
  };
}
