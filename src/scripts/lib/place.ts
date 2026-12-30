// Que un cambio de tamaño no te mueva de sección. Al hacer zoom o girar el celular todo cambia de alto y la misma posición cae en
// otra parte: se recuerda qué bloque se estaba viendo (y en qué punto) y se regresa ahí.

/**
 * Lo que de verdad cambia el acomodo. Con dedo cuenta solo el ancho: ocultar o mostrar la barra del navegador cambia el alto (en
 * algunos celulares, también el alto base) y ahí no hay que mover nada; girar o hacer zoom sí cambia el ancho. Con mouse, los dos.
 */
export const viewKey = (): string => {
  const { clientWidth, clientHeight } = document.documentElement;
  return window.matchMedia('(pointer: coarse)').matches ? `${clientWidth}` : `${clientWidth}x${clientHeight}`;
};

/** Esperas entre intentos de regresar: las escenas que llegan tarde cambian el alto después del primero. */
const WAITS_MS = [450, 500, 900];
/** Si la persona hace cualquiera de estas, manda su scroll y se deja de ajustar. */
const HANDS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

/** `blocks` da los bloques de la página, en orden; `isHeld` avisa que la posición la lleva otra cosa (Créditos, Mi rincón). */
export function holdPlace(blocks: () => HTMLElement[], isHeld: () => boolean): void {
  let view = viewKey();
  let spot: { el: HTMLElement; part: number } | null = null;
  let timer = 0;
  let isPending = false;

  const note = (): void => {
    isPending = false;
    // Con el tamaño ya cambiado, la nota buena es la de antes.
    if (timer || viewKey() !== view || isHeld()) return;
    const mid = window.innerHeight / 2;
    spot = null;
    if (window.scrollY < 4) return;
    for (const el of blocks()) {
      const box = el.getBoundingClientRect();
      if (box.height && box.top <= mid && box.bottom > mid) spot = { el, part: (mid - box.top) / box.height };
    }
  };

  const restore = (): void => {
    if (!spot || isHeld()) return;
    const box = spot.el.getBoundingClientRect();
    if (box.height) window.scrollTo(0, box.top + window.scrollY + spot.part * box.height - window.innerHeight / 2);
  };

  const finish = (): void => {
    window.clearTimeout(timer);
    timer = 0;
    view = viewKey();
    note();
  };

  const settle = (pass: number): void => {
    timer = window.setTimeout(() => {
      restore();
      if (pass + 1 < WAITS_MS.length) settle(pass + 1);
      else finish();
    }, WAITS_MS[pass]);
  };

  HANDS.forEach((kind) => window.addEventListener(kind, () => timer && finish(), { passive: true }));
  window.addEventListener(
    'scroll',
    () => {
      if (isPending) return;
      isPending = true;
      requestAnimationFrame(note);
    },
    { passive: true },
  );
  window.addEventListener('resize', () => {
    if (viewKey() === view) return;
    window.clearTimeout(timer);
    settle(0);
  });
  note();
}
