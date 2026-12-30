// Trabajos: lo que la página necesita saber antes de cargar la agenda (book.ts): dónde descansa cada hoja y si cabe con la escena fija.

/** Dónde se queda quieta cada hoja ya armada: 0 la tapa, 1 a 3 los proyectos. Pestañas y foco llevan aquí. */
export const REST = [0.02, 0.305, 0.625, 0.93] as const;

/** ¿Se ve el escritorio alrededor de la agenda? (Solo en pantallas anchas; en tableta se oculta.) */
export function deskShown(work: HTMLElement): boolean {
  const desk = work.querySelector<HTMLElement>('.wk-desk');
  return Boolean(desk && desk.getClientRects().length);
}

/**
 * ¿La hoja cabe en la pantalla con la escena fija? Se mide con el CSS de la escena (sin .is-flow): la ficha no debe salirse de su hoja
 * y el collage no debe quedar diminuto. (No se usa el scrollHeight de la hoja: las notas y sellos salen a propósito unos píxeles del
 * lienzo.) Si no cabe (celulares), Trabajos usa las hojas sueltas.
 */
export function bookFits(work: HTMLElement): boolean {
  const wasFlow = work.classList.contains('is-flow');
  const y = window.scrollY;
  work.classList.remove('is-flow');
  const fits = [...work.querySelectorAll<HTMLElement>('.pg-in')].every((inner) => {
    const txt = inner.querySelector<HTMLElement>('.pg-txt');
    const canvas = inner.querySelector<HTMLElement>('.pg-canvas');
    return (!txt || txt.offsetHeight <= inner.clientHeight + 1) && (!canvas || canvas.offsetWidth >= 470);
  });
  work.classList.toggle('is-flow', wasFlow);
  // Las dos versiones miden distinto y el navegador mueve la posición para «anclar» lo que se ve: se regresa a donde estaba.
  if (window.scrollY !== y) window.scrollTo(0, y);
  return fits;
}
