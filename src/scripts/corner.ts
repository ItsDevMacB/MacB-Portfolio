// La página de Mi rincón cuando se abre por su cuenta. Primero está la foto del escritorio; en cuanto el cuarto vivo (lib/corner) está
// listo, toma su lugar sin que se note: es la misma cámara. Quien pidió menos movimiento se queda con la foto. Desde el footer no se pasa
// por aquí: se levanta la esquina con lib/corner/trip.ts.
import { mountCorner } from './lib/corner/mount';
import { isPlainClick } from './lib/plain-click';
import { loadPrefs, loadTheme, moves } from './lib/prefs';
import { session } from './lib/storage';

const root = document.querySelector<HTMLElement>('.corner.rn');
if (root) start(root);

function start(root: HTMLElement): void {
  const corner = mountCorner(
    root,
    { theme: loadTheme(), isCalm: !moves(loadPrefs()) },
    { onBack: leave, onWrite: leave },
  );

  /** Baja una hoja en blanco sobre el escritorio y del otro lado abre la página que sigue. */
  async function cover(open: () => void): Promise<void> {
    if (!corner.isLive || corner.mood.isCalm) return open();
    if (!(await corner.fly('leaf'))) return;
    session.set('corner-down', '1');
    open();
  }

  /** «volver» y «escríbeme»: los dos van a la home. */
  function leave(e: MouseEvent): void {
    const link = (e.target as Element).closest('a');
    if (!link || !isPlainClick(e)) return;
    e.preventDefault();
    void cover(() => location.assign(link.href));
  }

  /** La dirección sigue siendo la de Mi rincón, en español o en inglés. */
  const isHere = (): boolean =>
    [...root.querySelectorAll<HTMLAnchorElement>('a[hreflang]')].some((link) => link.pathname === location.pathname);

  corner.wear(corner.mood);
  corner.tint();
  corner.sync(true);
  // Quien llegó desde la home y recargó aquí trae dos direcciones en la misma página: «atrás» cambia la de arriba, pero no trae la home.
  window.addEventListener('popstate', () => {
    if (isHere()) corner.sync();
    else void cover(() => location.reload());
  });
  // «Atrás» puede traer la página tal como se fue: con la hoja encima.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) corner.place('desk');
  });
  void corner.light();
}
