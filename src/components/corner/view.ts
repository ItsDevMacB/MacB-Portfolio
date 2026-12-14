// Valores con los que se renderiza Mi rincón en el servidor (estado inicial) y textos que necesita el script.
import { CORNER_STICKERS } from '../../data/stickers';
import type { Lang } from '../../i18n/ui';
import { langLinks, routes, useTranslations } from '../../i18n/utils';
import { stickerViews } from '../../lib/sticker-view';

/** Hash de cada vista, en el idioma de la página (#carta / #letter…). */
export const VIEW_IDS = {
  es: { letter: 'carta', stack: 'lo-que-uso', art: 'arte' },
  en: { letter: 'letter', stack: 'what-i-use', art: 'art' },
} as const satisfies Record<Lang, Record<'letter' | 'stack' | 'art', string>>;

export type ViewKey = 'desk' | keyof (typeof VIEW_IDS)['es'];

export function buildCornerView(lang: Lang) {
  const ui = useTranslations(lang);
  const t = ui.corner;
  const links = langLinks('corner', lang);
  return {
    lang,
    t,
    ...links,
    stk: stickerViews(ui, CORNER_STICKERS),
    href: { ...links.href, home: routes.home[lang] },
    ids: VIEW_IDS[lang],
    client: {
      lang,
      home: routes.home[lang],
      ids: VIEW_IDS[lang],
      other: { es: VIEW_IDS.es, en: VIEW_IDS.en },
      back: t.back,
      toDesk: t.toDesk,
      lampOn: t.lampOn,
      lampOff: t.lampOff,
      closed: t.closed,
      forYou: t.forYou,
    },
  };
}

export type CornerView = ReturnType<typeof buildCornerView>;
export type CornerStrings = CornerView['client'];
