// La hoja: lo que la home tiene a la vista, que se suelta y cae junto. La página completa mide casi 20 000 px, y moverla entera pone a la
// tarjeta a pintar pedazos que nadie ve; por eso solo se mueve lo que asoma: la barra, el footer y, en pantallas altas, lo que quede arriba
// de él. El hueco del lienzo (stage.ts) recorta la hoja a la pantalla y le pone la orilla rasgada.

export interface PageSheet {
  /** Con todo un momento en su lugar, mide lo que se le pida y junta lo que se ve. Al salir, al volver y si cambia la ventana en el aire. */
  tear<T>(look: () => T): T;
  /** Acomoda los pedazos como una sola hoja; `null` = en su lugar. */
  lay(css: DOMMatrix | null): void;
  /** Los pedazos vuelven a ser la página. */
  mend(): void;
}

/** La orilla rasgada de la barra: lo que queda detrás de ella todavía se alcanza a ver. */
const FRAY = 12;

/** Lo que se ve de un elemento. Si empieza muy arriba, solo lo de adentro que asoma; el footer se queda entero. */
function inSight(el: Element, top: number, whole: HTMLElement): HTMLElement[] {
  if (!(el instanceof HTMLElement)) return [];
  const box = el.getBoundingClientRect();
  if (!box.width || box.bottom <= top || box.top >= window.innerHeight) return [];
  const isLong = el !== whole && el.childElementCount > 0 && box.top < -window.innerHeight / 2;
  if (isLong) return [...el.children].flatMap((kid) => inSight(kid, top, whole));
  // Lo que ya está acomodado con su propia matriz se queda quieto: la hoja se la borraría.
  return getComputedStyle(el).transform === 'none' ? [el] : [];
}

export function createPageSheet(root: HTMLElement, foot: HTMLElement): PageSheet {
  const [page, nav, bar] = ['.scroller', '.nav', '.progress'].map((sel) => root.querySelector<HTMLElement>(sel));
  if (!page || !nav || !bar) throw new Error('A la home le falta la página o la barra');
  let pieces: HTMLElement[] = [];
  let laid: DOMMatrix | null = null;

  function lay(css: DOMMatrix | null): void {
    if (css === laid) return;
    laid = css;
    const transform = css ? css.toString() : '';
    for (const el of pieces) el.style.transform = transform;
  }

  function release(els: readonly HTMLElement[]): void {
    for (const el of els) Object.assign(el.style, { transform: '', transformOrigin: '', willChange: '' });
  }

  return {
    lay,
    mend() {
      release(pieces);
      pieces = [];
      laid = null;
    },
    tear(look) {
      const before = laid;
      lay(null);
      const answer = look();
      const seen = [...inSight(page, nav.getBoundingClientRect().bottom - FRAY, foot), nav, bar];
      const spots = seen.map((el) => el.getBoundingClientRect());
      // Lo que ya estaba suelto conserva su capa y su lugar: si no, habría que pintarlo todo otra vez.
      release(pieces.filter((el) => !seen.includes(el)));
      seen.forEach((el, i) => {
        // Todos giran alrededor de la misma esquina de la pantalla: así se mueven como una sola hoja.
        el.style.transformOrigin = `${-spots[i].left}px ${-spots[i].top}px`;
        el.style.willChange = 'transform';
      });
      pieces = seen;
      lay(before);
      return answer;
    },
  };
}
