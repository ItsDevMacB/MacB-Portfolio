// Mi arte: qué obra está puesta y en cuál de sus dos versiones. Es lo mismo en la versión quieta (se ve la imagen) que en la viva, donde
// show.ts la proyecta. Estilos: styles/corner-show.css.
import type { CornerWords } from '../../../components/corner/view';
import { bindFlick } from './flick';

export interface Piece {
  id: string;
  /** Dónde va la imagen, y las dos versiones. */
  frame: HTMLElement;
  images: readonly HTMLImageElement[];
}

/** Lo que pasó: hacia dónde se fue la que estaba, o que solo cambió de versión. */
export type Change = { kind: 'turn'; way: 1 | -1 } | { kind: 'swap' } | { kind: 'open' };

export interface ReelBox {
  readonly pieces: readonly Piece[];
  readonly at: number;
  /** Versión puesta de cada obra: 0 o 1. */
  sideOf(at: number): number;
  /** Se abrió la función en esa obra. */
  open(id?: string): void;
  turn(by: 1 | -1): void;
  swap(to: number): void;
  reread(): void;
  watch(onChange: (change: Change) => void): void;
}

/** Lo que tarda en irse el texto antes de que entre el otro (corner-show.css, .is-changing). */
const HUSH = 190;
/** Con menos de esto fuera de la vista (px) ya se da por leída la historia. */
const REST = 10;

export function createReel(root: HTMLElement, words: () => CornerWords, isCalm: () => boolean): ReelBox {
  const view = root.querySelector<HTMLElement>('.rn-show');
  const count = view?.querySelector<HTMLElement>('[data-count]');
  if (!view || !count) throw new Error('Falta la función de Mi rincón');
  const items = [...view.querySelectorAll<HTMLElement>('.sh-piece')];
  const pieces = items.map((item): Piece => {
    const frame = item.querySelector<HTMLElement>('.sh-frame');
    if (!frame) throw new Error('A una obra le falta su cuadro');
    return { id: item.dataset.piece ?? '', frame, images: [...frame.querySelectorAll('img')] };
  });
  const sides = pieces.map(() => 0);
  let at = 0;
  let timer = 0;
  let tell: (change: Change) => void = () => undefined;

  /** La historia que no cabe se recorre, también con el teclado; mientras quede texto abajo se avisa (corner-show.css, .has-more). */
  function peek(card: HTMLElement): void {
    const spare = card.scrollHeight - card.clientHeight;
    card.tabIndex = spare > REST ? 0 : -1;
    card.parentElement?.classList.toggle('has-more', spare - card.scrollTop > REST);
  }
  const sized = new ResizeObserver((seen) => seen.forEach(({ target }) => peek(target as HTMLElement)));
  for (const card of view.querySelectorAll<HTMLElement>('.sh-card')) {
    sized.observe(card);
    card.addEventListener('scroll', () => peek(card), { passive: true });
  }

  const say = (): void => {
    count.textContent = words()
      .of.replace('{n}', String(at + 1))
      .replace('{t}', String(pieces.length));
  };

  function lay(): void {
    items.forEach((item, i) => {
      if (i === at) item.dataset.at = 'now';
      else delete item.dataset.at;
    });
    say();
  }

  function turn(by: 1 | -1): void {
    at = (at + by + pieces.length) % pieces.length;
    window.clearTimeout(timer);
    tell({ kind: 'turn', way: by });
    if (isCalm()) return lay();
    // El texto se quita, cambia la obra y vuelve con ella.
    view?.classList.add('is-changing');
    say();
    timer = window.setTimeout(() => {
      lay();
      timer = window.setTimeout(() => view?.classList.remove('is-changing'), HUSH);
    }, HUSH);
  }

  bindFlick(view, turn);
  lay();

  return {
    pieces,
    get at() {
      return at;
    },
    sideOf: (n) => sides[n],
    open(id) {
      const n = pieces.findIndex((piece) => piece.id === id);
      at = Math.max(0, n);
      window.clearTimeout(timer);
      view.classList.remove('is-changing');
      lay();
      tell({ kind: 'open' });
    },
    turn,
    swap(to) {
      if (sides[at] === to) return;
      sides[at] = to;
      const item = items[at];
      item.classList.toggle('is-swapped', to === 1);
      item.querySelectorAll<HTMLElement>('[data-to]').forEach((button) => {
        button.setAttribute('aria-pressed', String(Number(button.dataset.to) === to));
      });
      tell({ kind: 'swap' });
    },
    reread: say,
    watch(onChange) {
      tell = onChange;
    },
  };
}
