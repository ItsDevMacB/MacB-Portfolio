// Las tres vistas de Mi rincón (la carta, lo que uso y mi arte): cuál está abierta, su dirección y el foco. Cada una es una entrada del
// historial: «atrás» la cierra y regresa al escritorio. Cómo se abren y se cierran lo decide quien las monta (mount.ts).
import type { CornerWords, ViewKey } from '../../../components/corner/view';

/** Lo que se guarda en cada entrada del historial. */
interface Step {
  corner?: true;
  view?: ViewKey;
  /** La abrimos nosotros: cerrarla es «atrás». */
  isPushed?: true;
}

export interface ViewsHost {
  words(): CornerWords;
  /** Abre esa vista (o regresa al escritorio) y avisa cuando ya llegó. `isInstant` = sin camino: así se llegó a la página. */
  show(view: ViewKey | null, isInstant: boolean): Promise<boolean>;
}

export interface Views {
  readonly now: ViewKey | null;
  open(view: ViewKey): void;
  close(): void;
  /** Se pone como diga la dirección. */
  sync(isInstant?: boolean): void;
  /** Cambió el idioma: la dirección de la vista también. */
  reread(): void;
  /** Cuántas entradas del historial hay que regresar para salir de Mi rincón. */
  readonly depth: number;
}

const stepNow = (): Step => (history.state as Step | null) ?? {};

export function createViews(root: HTMLElement, host: ViewsHost): Views {
  const sections = new Map(
    [...root.querySelectorAll<HTMLElement>('.rn-view')].map((el) => [el.dataset.view as ViewKey, el] as const),
  );
  const [back, said] = [root.querySelector('[data-back]'), root.querySelector('.rn-said')];
  let now: ViewKey | null = null;

  /** Qué vista dice la dirección. Vale en los dos idiomas: el enlace pudo llegar en el otro. */
  function asked(): ViewKey | null {
    const { view } = stepNow();
    if (view) return view;
    const id = location.hash.slice(1);
    for (const [key, el] of sections) if (id && el.id === id) return key;
    return null;
  }

  function label(): void {
    const { back: home, toDesk } = host.words();
    if (back) back.textContent = now ? toDesk : home;
  }

  async function swap(to: ViewKey | null, isInstant: boolean): Promise<void> {
    if (to === now) return;
    const from = now;
    now = to;
    label();
    root.classList.toggle('is-viewing', to !== null);
    if (said) said.textContent = to ? '' : host.words().atDesk;
    if (!(await host.show(to, isInstant)) || now !== to) return;
    // El foco va con la persona: a lo que se abrió o, de regreso, a la etiqueta por la que entró.
    const next = to ? sections.get(to) : root.querySelector<HTMLElement>(`.rn-spot[data-open="${from}"]`);
    if (!isInstant) next?.focus({ preventScroll: true });
  }

  return {
    get now() {
      return now;
    },
    get depth() {
      const { view, isPushed } = stepNow();
      return view && isPushed ? 2 : 1;
    },
    open(view) {
      if (view === now) return;
      const step: Step = { ...stepNow(), corner: true, view, isPushed: true };
      const url = `#${host.words().ids[view]}`;
      // De una vista a otra no se encadenan entradas: «atrás» siempre lleva al escritorio.
      if (now) history.replaceState({ ...step, isPushed: stepNow().isPushed }, '', url);
      else history.pushState(step, '', url);
      void swap(view, false);
    },
    close() {
      if (!now) return;
      if (stepNow().isPushed) return history.back();
      history.replaceState({ ...stepNow(), view: undefined }, '', location.pathname);
      void swap(null, false);
    },
    sync(isInstant = false) {
      void swap(asked(), isInstant);
    },
    reread() {
      label();
      if (now) history.replaceState(history.state, '', `#${host.words().ids[now]}`);
    },
  };
}
