// La página de Créditos cuando se abre por su cuenta. La barra sirve siempre; si se puede, detrás de las letras corre el cielo vivo
// (lib/sky): se llega desde adentro de una nube, y al volver se entra en otra que se abre en la home. Quien pidió menos movimiento se
// queda con la versión quieta, que tiene el mismo acomodo. Desde el footer no se pasa por aquí: se sube con lib/sky/trip.ts.
import { isPlainClick } from './lib/plain-click';
import { loadPrefs, loadTheme, moves } from './lib/prefs';
import { INSIDE } from './lib/sky/flight';
import { tintBrowser } from './lib/sky/panel';
import { mountSky, throughCloud } from './lib/sky/sky';

const root = document.querySelector<HTMLElement>('.sky');
if (root) start(root);

function start(root: HTMLElement): void {
  const theme = loadTheme();
  const sky = mountSky(root, { theme, isCalm: !moves(loadPrefs()) }, { onBack });

  /** Se mete en la nube y del otro lado abre la página que sigue. */
  async function dive(open: () => void): Promise<void> {
    if (!sky.isLive || sky.mood.isCalm) return open();
    if (await sky.fly(INSIDE)) throughCloud(open);
  }

  function onBack(e: MouseEvent): void {
    const link = (e.target as Element).closest<HTMLAnchorElement>('.sky-back');
    if (!link || !isPlainClick(e)) return;
    e.preventDefault();
    void dive(() => location.assign(link.href));
  }

  async function arrive(): Promise<void> {
    if ((await sky.light(INSIDE)) && (await sky.fly(1))) root.classList.remove('is-boot');
  }

  /** La dirección sigue siendo la de Créditos, en español o en inglés. */
  const isHere = (): boolean =>
    [...root.querySelectorAll<HTMLAnchorElement>('a[hreflang]')].some((link) => link.pathname === location.pathname);

  tintBrowser(theme);
  // Quien subió desde la home y recargó aquí trae dos direcciones en la misma página: «atrás» cambia la de arriba, pero no trae la home.
  window.addEventListener('popstate', () => {
    if (!isHere()) void dive(() => location.reload());
  });
  // «Atrás» puede traer la página tal como se fue: metida en la nube.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) void sky.fly(1);
  });
  if (root.classList.contains('is-boot')) void arrive();
}
