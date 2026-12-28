// Las tres hojas de la carta: pasar de una a otra con los botones, las flechas o el dedo. Al llegar a la última se escribe la firma y cae el
// sello. Los movimientos de cada hoja son CSS (styles/corner-letter.css, data-at).
import type { CornerWords } from '../../../components/corner/view';
import { bindFlick } from './flick';

export interface Sheets {
  /** Se abrió la carta: empieza en la primera hoja. Si hay movimiento, la firma y el sello esperan su turno. */
  open(isMoving: boolean): void;
  /** Regresa cuando ya está la primera hoja al frente: así se puede volver a doblar. */
  rewind(): Promise<void>;
  turn(by: number): void;
  reread(): void;
}

/** Lo que tarda una hoja en irse a un lado (corner-letter.css, --slide). */
const SLIDE = 720;
/** Lo que espera el sello a que termine la firma. */
const STAMP_LAG = 0.12;

export function createSheets(root: HTMLElement, words: () => CornerWords): Sheets {
  const $ = <E extends Element = HTMLElement>(sel: string): E => {
    const el = root.querySelector<E>(sel);
    if (!el) throw new Error(`Falta ${sel} en la carta`);
    return el;
  };
  const view = $('.rn-letter');
  const sheets = [...root.querySelectorAll<HTMLElement>('.ca-sheet')];
  const [prev, next] = [
    $<HTMLButtonElement>('[data-act="sheet-prev"]'),
    $<HTMLButtonElement>('[data-act="sheet-next"]'),
  ];
  const count = $('.rn-letter [data-count]');
  const stamp = $('.ca-stamp');
  const strokes = [...root.querySelectorAll<SVGPathElement>('.ca-sign path')];
  const last = sheets.length - 1;
  let at = 0;
  /** La firma y el sello ya se estamparon (o no hace falta: no hay movimiento). */
  let isSigned = true;
  /** La firma, mientras se escribe. */
  let pen: { progress(at: number): { kill(): void } } | null = null;

  function tell(): void {
    count.textContent = words()
      .sheet.replace('{n}', String(at + 1))
      .replace('{t}', String(sheets.length));
  }

  function lay(): void {
    sheets.forEach((sheet, i) => {
      sheet.dataset.at = i < at ? 'past' : i > at ? 'next' : 'now';
      sheet.style.setProperty('--n', String(i < at ? i : i - at - 1));
      sheet.ariaHidden = i === at ? null : 'true';
    });
    // El botón que se apaga no se queda con el foco.
    const held = document.activeElement;
    prev.disabled = at === 0;
    next.disabled = at === last;
    if (held === prev && at === 0) next.focus({ preventScroll: true });
    if (held === next && at === last) prev.focus({ preventScroll: true });
    tell();
  }

  /** La pluma se pide hasta que hace falta. */
  async function sign(): Promise<void> {
    isSigned = true;
    const { writeSignature } = await import('../signature');
    for (const path of strokes) path.style.visibility = '';
    pen = writeSignature(strokes, SLIDE / 1000 - 0.3, 1.5).call(
      () => {
        stamp.classList.remove('is-armed');
        stamp.classList.add('is-inked');
      },
      undefined,
      `>${STAMP_LAG}`,
    );
  }

  function go(to: number): void {
    const want = Math.max(0, Math.min(last, to));
    if (want === at) return;
    at = want;
    lay();
    view.scrollTop = 0;
    if (at === last && !isSigned) void sign();
  }

  bindFlick(view, (by) => go(at + by));
  lay();

  return {
    open(isMoving) {
      pen?.progress(1).kill();
      pen = null;
      at = 0;
      lay();
      view.scrollTop = 0;
      isSigned = !isMoving;
      stamp.classList.toggle('is-armed', isMoving);
      stamp.classList.remove('is-inked');
      for (const path of strokes) path.style.visibility = isMoving ? 'hidden' : '';
    },
    async rewind() {
      if (at === 0) return;
      go(0);
      await new Promise((done) => setTimeout(done, SLIDE * 0.7));
    },
    turn: (by) => go(at + by),
    reread: tell,
  };
}
