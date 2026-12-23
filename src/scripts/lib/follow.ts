// Seguir al puntero sin ocupar el hilo principal. Aquí solo se avisa hacia dónde ir, a lo mucho cada EVERY ms; quien llama
// escribe el destino y la transición de CSS de cada pieza (curva --follow) hace el recorrido en el compositor.
// Escribir `transform` en cada cuadro obliga a Chrome a rearmar las capas de toda la página: ~4 ms por cuadro.

const EVERY = 90;

/** Llama a `aim` con el puntero en px dentro de `host`, y a `rest` cuando se va. Solo con mouse. */
export function followPointer(
  host: HTMLElement,
  aim: (x: number, y: number, box: DOMRect) => void,
  rest: () => void,
): () => void {
  let box: DOMRect | null = null;
  let last: PointerEvent | null = null;
  let timer = 0;

  function go() {
    timer = 0;
    if (!last) return;
    box ??= host.getBoundingClientRect();
    aim(last.clientX - box.left, last.clientY - box.top, box);
    last = null;
    timer = window.setTimeout(go, EVERY);
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    last = e;
    if (!timer) go();
  };
  const onLeave = () => {
    last = null;
    window.clearTimeout(timer);
    timer = 0;
    rest();
  };
  const forget = () => {
    box = null;
  };

  host.addEventListener('pointermove', onMove, { passive: true });
  host.addEventListener('pointerleave', onLeave);
  window.addEventListener('scroll', forget, { passive: true });
  window.addEventListener('resize', forget);
  return () => {
    window.clearTimeout(timer);
    host.removeEventListener('pointermove', onMove);
    host.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('scroll', forget);
    window.removeEventListener('resize', forget);
  };
}
