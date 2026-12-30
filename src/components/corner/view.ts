// Lo que necesita Mi rincón para armarse en el servidor: los textos de su idioma, a dónde lleva cada enlace y cómo se llama cada vista.
import type { Lang } from '../../i18n/ui';
import { langLinks, routes, useTranslations } from '../../i18n/utils';
import { navWords } from '../credits/view';

export type ViewKey = 'letter' | 'stack' | 'art';

/** Con qué nombre se abre cada vista desde la dirección (#carta, #letter…). */
export const VIEW_IDS = {
  es: { letter: 'carta', stack: 'lo-que-uso', art: 'arte' },
  en: { letter: 'letter', stack: 'what-i-use', art: 'art' },
} as const satisfies Record<Lang, Record<ViewKey, string>>;

export function buildCornerView(lang: Lang) {
  const words = useTranslations(lang);
  const links = langLinks('corner', lang);
  const { back, toDesk, atDesk, sheet, of } = words.corner;
  const ids = VIEW_IDS[lang];
  return {
    lang,
    ids,
    t: words.corner,
    signAlt: words.f.signAlt,
    /** El corazón, el mismo del footer y de Créditos: antes y después de darlo. */
    heart: {
      ask: words.corner.like,
      given: words.corner.liked,
      label: words.credits.heart,
      said: words.f.lovedSaid,
      one: words.f.one,
      many: words.f.many,
    },
    nav: navWords(words),
    ...links,
    href: { ...links.href, home: routes.home[lang] },
    /** Lo que el script dice o busca; cambia con el idioma. */
    client: { lang, ids, back, toDesk, atDesk, sheet, of },
  };
}

export type CornerView = ReturnType<typeof buildCornerView>;
export type CornerWords = CornerView['client'];
