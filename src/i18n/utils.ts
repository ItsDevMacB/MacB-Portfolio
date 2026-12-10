import { ui, type Lang, type UI } from './ui';

/** Ruta de cada página en cada idioma (español sin prefijo, inglés bajo /en/). */
export const routes = {
  home: { es: '/', en: '/en/' },
  corner: { es: '/my-corner/', en: '/en/my-corner/' },
  credits: { es: '/creditos/', en: '/en/credits/' },
  privacy: { es: '/privacidad/', en: '/en/privacy/' },
} as const satisfies Record<string, Record<Lang, string>>;

export type PageKey = keyof typeof routes;

export function useTranslations(lang: Lang): UI {
  return ui[lang];
}

/** Enlaces ES/EN de una página y cuál es el actual (para aria-current). */
export function langLinks(page: PageKey, lang: Lang) {
  return {
    href: { es: routes[page].es, en: routes[page].en },
    current: { es: lang === 'es' ? 'page' : undefined, en: lang === 'en' ? 'page' : undefined },
  } as const;
}
