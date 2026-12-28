// Pasar de una hoja (o de una obra) a la otra con las flechas del teclado o con el dedo. Para que el dedo llegue hasta aquí, el navegador no
// se puede quedar con los movimientos de lado: `touch-action: pan-y` en la vista y en lo que se recorra dentro de ella.

/** Cuánto hay que arrastrar (px) y qué tanto más de lado que hacia arriba. */
const FAR = 46;
const SLANT = 1.4;

export function bindFlick(view: HTMLElement, turn: (by: 1 | -1) => void): void {
  view.addEventListener('keydown', (e) => {
    // Con Alt o Cmd, la flecha es el «atrás» del navegador.
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    turn(e.key === 'ArrowRight' ? 1 : -1);
  });
  let from: { x: number; y: number } | null = null;
  view.addEventListener('pointerdown', (e) => {
    // El segundo dedo es para acercar: ya no se pasa de hoja.
    from = e.pointerType === 'mouse' || !e.isPrimary ? null : { x: e.clientX, y: e.clientY };
  });
  view.addEventListener('pointerup', (e) => {
    if (!from) return;
    const [x, y] = [e.clientX - from.x, e.clientY - from.y];
    from = null;
    if (Math.abs(x) > FAR && Math.abs(x) > Math.abs(y) * SLANT) turn(x < 0 ? 1 : -1);
  });
  view.addEventListener('pointercancel', () => (from = null));
}
