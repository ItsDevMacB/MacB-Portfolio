// Relevo entre la home y Mi rincón: la home levanta la hoja del footer y deja ver el escritorio; Mi rincón arranca
// con ese mismo cuadro. Al volver, la hoja se acuesta otra vez sobre la home.
// Diseño completo: docs/superpowers/specs/2026-12-12-mi-rincon-design.md §6.4.
// Los scripts inline (Home.astro, MyCorner.astro) leen las mismas claves directo de sessionStorage (con el prefijo
// `macb:`), porque corren antes de pintar y no pueden importar módulos.
import { session } from './storage';

/** La home levantó la hoja: el escritorio ya estaba a la vista al navegar. */
export const KEY_IN = 'corner-in';
/** La home quedó en el historial justo antes de Mi rincón (se puede volver con el historial). */
export const KEY_HOME = 'corner-home';
/** Mi rincón regresó a la home sin bfcache: la home arranca cubierta y acuesta la hoja. */
export const KEY_BACK = 'corner-back';

interface NavEntry {
  url: string | null;
  index: number;
}
interface NavApi {
  currentEntry: NavEntry | null;
  entries(): NavEntry[];
}

const pathOf = (url: string | null | undefined) => {
  try {
    return url ? new URL(url, location.href).pathname : '';
  } catch {
    return '';
  }
};

export const handoff = {
  /** Home, justo antes de navegar después del despegue. */
  markArrival(): void {
    session.set(KEY_IN, '1');
    session.set(KEY_HOME, '1');
  },
  /** Home, cuando el despegue no se pudo hacer (sin movimiento): igual se puede volver con el historial. */
  markHome(): void {
    session.set(KEY_HOME, '1');
  },
  /** Mi rincón: ¿llegó por el despegue? (lo lee una sola vez). */
  takeArrival(): boolean {
    const v = session.get(KEY_IN) === '1';
    session.remove(KEY_IN);
    return v;
  },
  /** Mi rincón, antes de navegar a la home sin historial. */
  markBack(): void {
    session.set(KEY_BACK, '1');
  },
  /** Home: ¿llegó desde Mi rincón sin bfcache? (lo lee una sola vez). */
  takeBack(): boolean {
    const v = session.get(KEY_BACK) === '1';
    session.remove(KEY_BACK);
    return v;
  },
  /**
   * Mi rincón: cuántos pasos hay que regresar en el historial para llegar a la home (0 = no se puede; hay que navegar).
   * Con la Navigation API se cuenta exacto (las vistas de Mi rincón agregan entradas con hash). Sin ella, se confía en
   * la marca de sesión + el referrer y en `localDepth` (entradas que Mi rincón agregó con pushState).
   */
  stepsBackToHome(homePath: string, localDepth: number): number {
    const nav = (window as unknown as { navigation?: NavApi }).navigation;
    const here = location.pathname;
    if (nav?.currentEntry && typeof nav.entries === 'function') {
      const list = nav.entries();
      for (let i = nav.currentEntry.index - 1; i >= 0; i--) {
        const p = pathOf(list[i]?.url);
        if (p === homePath) return nav.currentEntry.index - i;
        if (p !== here) return 0;
      }
      return 0;
    }
    if (session.get(KEY_HOME) !== '1' || pathOf(document.referrer) !== homePath) return 0;
    return 1 + localDepth;
  },
};

/**
 * View Transitions entre documentos (mejora progresiva): el fundido corto solo aplica al par home ⇄ Mi rincón (le
 * pone el tipo «corner», que peel.css anima); en los demás cambios de página se cancela y quedan como siempre.
 * `pairPath` es la otra página del par: la home pasa la ruta de Mi rincón y Mi rincón la de la home.
 */
export function guardViewTransitions(pairPath: string): void {
  const norm = (u: string | null | undefined) => {
    try {
      return u ? new URL(u, location.href).pathname.replace(/\/+$/, '') || '/' : '';
    } catch {
      return '';
    }
  };
  const corner = norm(pairPath);
  const mark = (vt: { types?: Set<string>; skipTransition(): void } | null | undefined, pair: boolean) => {
    if (!vt) return;
    if (pair) vt.types?.add('corner');
    else vt.skipTransition();
  };
  window.addEventListener('pageswap', (e) => {
    const ev = e as Event & { viewTransition?: { types?: Set<string>; skipTransition(): void }; activation?: { entry?: { url?: string } } };
    mark(ev.viewTransition, norm(ev.activation?.entry?.url) === corner);
  });
  window.addEventListener('pagereveal', (e) => {
    const ev = e as Event & { viewTransition?: { types?: Set<string>; skipTransition(): void } };
    const nav = (window as unknown as { navigation?: { activation?: { from?: { url?: string } } } }).navigation;
    mark(ev.viewTransition, norm(nav?.activation?.from?.url) === corner);
  });
}
