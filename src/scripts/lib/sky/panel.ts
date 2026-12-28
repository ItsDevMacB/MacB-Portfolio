// La barra de Créditos y de Mi rincón, que funciona igual en su versión viva y en la quieta: tema, menú de accesibilidad, pausar el
// movimiento y cambiar de idioma en el mismo lugar, sin recargar.
import { isPlainClick } from '../plain-click';
import { applyTheme, loadPrefs, savePrefs, saveTheme, type Theme } from '../prefs';

/** Lo que la persona puede cambiar aquí y también en la home. */
export interface Mood {
  theme: Theme;
  /** «Pausar movimiento» (o el sistema pide menos movimiento). */
  isCalm: boolean;
}

export interface Panel {
  readonly mood: Mood;
  /** Se pone como diga la home, sin guardar nada. */
  wear(mood: Mood): void;
}

export interface PanelHost {
  onTheme: (theme: Theme) => void;
  onCalm: (isCalm: boolean) => void;
  /** Los textos ya están en el otro idioma. */
  onWords: () => void;
  /** Botones de la escena: volver, la mascota, el corazón… */
  onAct: (act: string, e: MouseEvent) => void;
}

/** Color de la barra del navegador en cada tema. */
export type Tint = Readonly<Record<Theme, string>>;

const SKY: Tint = { mind: '#2E5CA1', soul: '#06091D' };
/** Lo que cambia de un idioma a otro, además del texto. */
const WORDS = [
  ...['aria-label', 'href', 'aria-current', 'alt', 'title', 'id', 'aria-controls', 'aria-labelledby'],
  ...['data-from-mind', 'data-from-soul', 'data-t'],
] as const;

/** La barra del navegador se pinta como lo que hay hasta arriba de la página. */
export function tintBrowser(theme: Theme, tint = SKY): void {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tint[theme]);
}

/** Las dos versiones salen de la misma plantilla, así que se recorren a la par y solo se cambian las palabras. */
function translate(from: Node, to: Node): void {
  if (from instanceof Text && to instanceof Text) {
    if (from.data !== to.data) to.data = from.data;
    return;
  }
  if (!(from instanceof Element) || !(to instanceof Element)) return;
  if (from.childNodes.length !== to.childNodes.length) throw new Error('Las dos versiones de la página no coinciden');
  for (const name of WORDS) {
    const value = from.getAttribute(name);
    if (value === null) to.removeAttribute(name);
    else to.setAttribute(name, value);
  }
  from.childNodes.forEach((child, i) => translate(child, to.childNodes[i]));
}

/** Trae otra página del sitio sin abrirla. */
export async function bring(href: string): Promise<Document> {
  const file = await fetch(href);
  if (!file.ok) throw new Error(`No se pudo traer ${href}: ${file.status}`);
  return new DOMParser().parseFromString(await file.text(), 'text/html');
}

async function speak(page: HTMLElement, sel: string, link: HTMLAnchorElement): Promise<void> {
  const other = await bring(link.href);
  const next = other.querySelector(sel);
  if (!next) throw new Error(`La otra versión no trae ${sel}`);
  const { href, hreflang } = link;
  translate(document.importNode(next, true), page);
  document.documentElement.lang = hreflang;
  document.title = other.title;
  history.replaceState(history.state, '', href);
}

/** `sel` = lo que se traduce al cambiar de idioma. */
export function bindPanel(root: HTMLElement, start: Mood, host: PanelHost, sel = '.sky-page'): Panel {
  const $ = <E extends Element = HTMLElement>(sel: string) => root.querySelector<E>(sel);
  const page = $(sel);
  const pop = $('.pg-pop');
  const popBtn = $('[data-act="pop"]');
  const card = $<HTMLDetailsElement>('.sky-card');
  const icon = $('[data-act="theme"]');
  let { theme, isCalm } = start;

  const sync = (): void => {
    $('[data-act="mind"]')?.setAttribute('aria-pressed', String(theme === 'mind'));
    $('[data-act="soul"]')?.setAttribute('aria-pressed', String(theme === 'soul'));
    icon?.setAttribute('aria-label', (theme === 'mind' ? icon.dataset.fromMind : icon.dataset.fromSoul) ?? '');
    $('[data-act="calm"]')?.setAttribute('aria-checked', String(isCalm));
    root.classList.toggle('is-calm', isCalm);
  };
  const setPop = (isOpen: boolean): void => {
    if (!pop || pop.hidden === !isOpen) return;
    pop.hidden = !isOpen;
    popBtn?.setAttribute('aria-expanded', String(isOpen));
  };

  function switchTheme(to: Theme): void {
    if (to === theme) return;
    theme = to;
    applyTheme(root, theme);
    saveTheme(theme);
    sync();
    host.onTheme(theme);
  }

  function switchCalm(): void {
    isCalm = !isCalm;
    savePrefs({ ...loadPrefs(), motion: isCalm ? 'paused' : 'full' });
    sync();
    host.onCalm(isCalm);
  }

  function switchLang(e: MouseEvent, link: HTMLAnchorElement): void {
    if (!page || !isPlainClick(e)) return;
    e.preventDefault();
    if (link.hasAttribute('aria-current')) return;
    speak(page, sel, link).then(
      () => {
        sync();
        host.onWords();
      },
      () => location.assign(link.href),
    );
  }

  const opposite = (): Theme => (theme === 'soul' ? 'mind' : 'soul');

  /** Cierra lo que esté abierto y regresa el foco a quien lo abrió. */
  function closeOpen(): boolean {
    if (pop && !pop.hidden) {
      setPop(false);
      popBtn?.focus();
      return true;
    }
    if (!card?.open) return false;
    card.open = false;
    card.querySelector('summary')?.focus();
    return true;
  }

  root.addEventListener('click', (e) => {
    const target = e.target as Element;
    if (!target.closest('.pg-pop, [data-act="pop"]')) setPop(false);
    if (card?.open && !target.closest('.sky-card')) card.open = false;
    const lang = target.closest<HTMLAnchorElement>('a[hreflang]');
    if (lang) return switchLang(e, lang);
    const act = target.closest<HTMLElement>('[data-act]')?.dataset.act;
    if (act === 'mind' || act === 'soul') switchTheme(act);
    else if (act === 'theme') switchTheme(opposite());
    else if (act === 'calm') switchCalm();
    else if (act === 'pop') setPop(Boolean(pop?.hidden));
    else if (act) host.onAct(act, e);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && closeOpen()) e.stopPropagation();
  });
  sync();

  return {
    get mood() {
      return { theme, isCalm };
    },
    wear(mood) {
      ({ theme, isCalm } = mood);
      root.classList.toggle('t-soul', theme === 'soul');
      root.classList.toggle('t-mind', theme === 'mind');
      setPop(false);
      if (card) card.open = false;
      sync();
    },
  };
}
