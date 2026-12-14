// Stickers de las páginas secundarias (My Corner y Privacidad): se arrastran con puntero o flechas,
// recuerdan dónde los dejaste y cada uno corre su animación (lib/sticker-fx.ts) al pasar el mouse,
// al tocarlo o con Enter/Espacio. Mientras una corre, otra no empieza; arrastrar no la dispara.
// Las animaciones (y GSAP con ellas) se descargan solo si hay movimiento: con movimiento reducido no se piden.
import { draggable, setOffset, type Offset } from './drag';
import { load, save } from './storage';

type Fx = typeof import('./sticker-fx');
let fx: Promise<Fx> | null = null;
const loadFx = () => (fx ??= import('./sticker-fx'));

interface Options {
  /** Clave de almacenamiento de las posiciones (Mi rincón usa `rnstk`: su escritorio nuevo no es la libreta vieja). */
  key: 'rnstk' | 'pvstk';
  /** Si hay movimiento (las páginas secundarias marcan `no-anim` cuando no). */
  canPlay: () => boolean;
}

export function initPageStickers(root: HTMLElement, opts: Options): void {
  let offsets = load<Record<string, Offset>>(opts.key, {});
  const running = new WeakSet<HTMLElement>();
  // Con movimiento, se adelanta la descarga para que el primer hover no espere.
  if (opts.canPlay()) void loadFx();

  root.querySelectorAll<HTMLElement>('.stk[data-stk]').forEach((el) => {
    const id = el.dataset.stk!;
    if (offsets[id]) setOffset(el, offsets[id]);
    const drag = draggable(el, {
      liftClass: 'is-lifted',
      stuckClass: 'is-stuck',
      current: () => offsets[id] ?? [0, 0],
      commit: (offset) => {
        offsets = { ...offsets, [id]: offset };
        setOffset(el, offset);
        save(opts.key, offsets);
      },
    });
    const play = () => {
      if (running.has(el) || !opts.canPlay() || drag.wasDrag() || el.classList.contains('is-lifted')) return;
      running.add(el);
      loadFx()
        .then(({ playSticker }) => {
          const tl = playSticker(el, el.dataset.kind ?? '');
          if (!tl) return void running.delete(el);
          tl.eventCallback('onComplete', () => running.delete(el));
        })
        .catch(() => running.delete(el));
    };
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') play();
    });
    el.addEventListener('click', play);
  });
}
