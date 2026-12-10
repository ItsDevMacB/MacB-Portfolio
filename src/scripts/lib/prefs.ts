// Preferencias del panel de accesibilidad y tema, compartidas por las tres páginas.
import { load, save } from './storage';

export type Theme = 'mind' | 'soul';
export type Motion = 'full' | 'reduced' | 'paused';
export type TextScale = 100 | 125 | 150;

export interface Prefs {
  motion: Motion;
  hc: boolean;
  scale: TextScale;
  cursorFx: boolean;
  textures: boolean;
  legible: boolean;
  classicSb: boolean;
  sound: boolean;
}

const media = (query: string) => {
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
};

export const systemMotion = (): Motion => (media('(prefers-reduced-motion: reduce)') ? 'reduced' : 'full');

export function defaultPrefs(): Prefs {
  return {
    motion: systemMotion(),
    hc: media('(prefers-contrast: more)'),
    scale: 100,
    cursorFx: true,
    textures: true,
    legible: false,
    classicSb: false,
    sound: true,
  };
}

export function loadPrefs(): Prefs {
  const saved = load<Partial<Prefs> | null>('prefs', null);
  return { ...defaultPrefs(), ...(saved && typeof saved === 'object' ? saved : {}) };
}

export const savePrefs = (prefs: Prefs) => save('prefs', prefs);

export function loadTheme(): Theme {
  return load<Theme | null>('theme', null) === 'soul' ? 'soul' : 'mind';
}

export const saveTheme = (theme: Theme) => save('theme', theme);

/** ¿Hay que mover cosas? Con «Pausado» o «Reducido» el sitio se queda quieto. */
export const moves = (prefs: Prefs) => prefs.motion === 'full';

/**
 * Clases de la raíz que dependen de las preferencias. Con «Pausado» también se
 * aplica m-reduced, para que las secciones con scroll se vean completas y quietas.
 */
export function applyPrefClasses(root: HTMLElement, prefs: Prefs): void {
  const c = root.classList;
  c.remove('m-full', 'm-reduced', 'm-paused', 'k125', 'k150');
  c.add(`m-${prefs.motion}`);
  if (prefs.motion === 'paused') c.add('m-reduced');
  c.toggle('hc', prefs.hc);
  if (prefs.scale !== 100) c.add(`k${prefs.scale}`);
  c.toggle('no-tex', !prefs.textures);
  c.toggle('sb', prefs.classicSb);
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.classList.toggle('t-soul', theme === 'soul');
  root.classList.toggle('t-mind', theme === 'mind');
  // El favicon sigue al tema (Layout.astro: link[data-fav]).
  document.querySelectorAll<HTMLLinkElement>('link[data-fav]').forEach((l) => {
    l.setAttribute('href', (l.getAttribute('href') ?? '').replace(/favicon-(mind|soul)/, `favicon-${theme}`));
  });
}
