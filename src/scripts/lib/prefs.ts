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
  /** Escenas en WebGL. Apagado, las mismas escenas usan su versión en CSS. */
  fx3d: boolean;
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
    fx3d: true,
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

/** El tema guardado; si no hay, el del sistema (oscuro → ALMA). Misma regla que el script en línea de Layout.astro. */
export function loadTheme(): Theme {
  const saved = load<Theme | null>('theme', null);
  if (saved === 'soul' || saved === 'mind') return saved;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'soul' : 'mind';
}

const THEME_COLOR: Record<Theme, string> = { mind: '#E9E3D3', soul: '#1A1614' };

/**
 * Lleva el tema a la raíz del documento: <html data-theme> y meta color-scheme y theme-color (barra del navegador y
 * controles nativos). Dark Reader queda fuera siempre por el darkreader-lock fijo de Layout.astro.
 */
function syncDocTheme(theme: Theme): void {
  const soul = theme === 'soul';
  document.documentElement.setAttribute('data-theme', soul ? 'dark' : 'light');
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', soul ? 'dark' : 'light');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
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
  c.toggle('no-3d', !prefs.fx3d);
  c.toggle('sb', prefs.classicSb);
}

export function applyTheme(root: HTMLElement, theme: Theme): void {
  root.classList.toggle('t-soul', theme === 'soul');
  root.classList.toggle('t-mind', theme === 'mind');
  syncDocTheme(theme);
  // El favicon sigue al tema (Layout.astro: link[data-fav]).
  document.querySelectorAll<HTMLLinkElement>('link[data-fav]').forEach((l) => {
    l.setAttribute('href', (l.getAttribute('href') ?? '').replace(/favicon-(mind|soul)/, `favicon-${theme}`));
  });
}
