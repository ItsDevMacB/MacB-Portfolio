// La terminal de la laptop: sus tres pestañas (con teclado, como manda ARIA), lo que se «teclea» al cambiar de una a otra y el reloj de la
// barra, que da la hora de Puebla. Estilos: styles/corner-screen.css.
export interface Term {
  /** Con movimiento en pausa, cambiar de pestaña no teclea nada. */
  hold(isHeld: boolean): void;
  /** Avisa cuando lo que se ve en la pantalla cambió: otra pestaña u otro minuto. */
  watch(onChange: () => void): void;
  /** Qué hora es en Puebla, ya escrita. */
  readonly time: string;
  /** Los textos cambiaron de idioma: el reloj volvió a «--:--». */
  reread(): void;
  /** Algo más de la pantalla cambió (movieron la ventana). */
  poke(): void;
}

/** Cuánto tarda cada letra y cuánto espera cada renglón, en ms (corner-screen.css, tm-type). */
const LETTER = 22;
const LINE = 38;
const AFTER = 120;
const ZONE = 'America/Mexico_City';

/** El día en la barra, como «lun 28 dic»: en inglés va igual, primero el número. */
const DAY_LANG: Readonly<Record<string, string>> = { es: 'es-MX', en: 'en-GB' };

const clock = new Intl.DateTimeFormat('es-MX', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONE });

export function createTerm(root: HTMLElement): Term {
  const view = root.querySelector<HTMLElement>('.rn-stack');
  const face = root.querySelector<HTMLElement>('[data-clock]');
  const date = root.querySelector<HTMLElement>('[data-day]');
  if (!view || !face || !date) throw new Error('Falta la terminal de Mi rincón');
  const tabs = [...view.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const panels = [...view.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
  let isHeld = false;
  let tell = (): void => undefined;

  /** El comando se teclea y lo que contesta va saliendo por renglones. */
  function type(panel: HTMLElement): void {
    const cmd = panel.querySelector<HTMLElement>('.tm-cmd');
    const long = cmd?.textContent?.length ?? 0;
    cmd?.style.setProperty('--n', String(long));
    const lines = panel.querySelectorAll<HTMLElement>('.tm-globe, h3, h4, dl > div, .tm-inks, .tm-idle');
    let at = long * LETTER + AFTER;
    for (const line of lines) {
      line.style.setProperty('--at', String(at));
      if (!line.matches('.tm-globe')) at += LINE;
    }
    panel.classList.remove('is-typing');
    // Que el navegador lo vea sin la clase: si no, la segunda vez no se teclea.
    void panel.offsetWidth;
    panel.classList.add('is-typing');
  }

  function pick(n: number, isTyped: boolean): void {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === n));
      tab.tabIndex = i === n ? 0 : -1;
    });
    panels.forEach((panel, i) => {
      panel.hidden = i !== n;
      if (i !== n) panel.classList.remove('is-typing');
    });
    if (isTyped && !isHeld) type(panels[n]);
    tell();
  }

  view.addEventListener('click', (e) => {
    const n = tabs.findIndex((tab) => tab === (e.target as Element).closest('[role="tab"]'));
    if (n >= 0 && panels[n].hidden) pick(n, true);
  });
  view.querySelector('[role="tablist"]')?.addEventListener('keydown', (e) => {
    const { key } = e as KeyboardEvent;
    const now = tabs.findIndex((tab) => tab === document.activeElement);
    const to = { ArrowRight: now + 1, ArrowLeft: now - 1, Home: 0, End: tabs.length - 1 }[key];
    if (now < 0 || to === undefined) return;
    e.preventDefault();
    const n = (to + tabs.length) % tabs.length;
    pick(n, true);
    tabs[n].focus();
  });

  function today(): string {
    const lang = document.documentElement.lang.slice(0, 2);
    const parts = { weekday: 'short', day: 'numeric', month: 'short', timeZone: ZONE } as const;
    return new Intl.DateTimeFormat(DAY_LANG[lang] ?? lang, parts).format(new Date()).replace(/[,.]| de(?= )/g, '');
  }

  function tick(): void {
    const now = clock.format(new Date());
    if (face && date && face.textContent !== now) {
      face.textContent = now;
      date.textContent = today();
      tell();
    }
  }
  tick();
  window.setInterval(tick, 5000);
  pick(0, false);

  return {
    hold(held) {
      isHeld = held;
    },
    watch(onChange) {
      tell = onChange;
    },
    get time() {
      return face.textContent ?? '';
    },
    poke() {
      tell();
    },
    reread() {
      tick();
      panels.forEach((panel) => panel.classList.remove('is-typing'));
      tell();
    },
  };
}
