// Lo que necesita Créditos para armarse en el servidor: los textos de su idioma y a dónde lleva cada enlace.
import type { Lang, UI } from '../../i18n/ui';
import { langLinks, routes, useTranslations } from '../../i18n/utils';

/** Los nombres de los botones de la barra: los mismos que en la home. */
export const navWords = ({ langGroup, themeGroup, mind, soul, mindLabel, soulLabel, toMind, toSoul, a11y }: UI) => ({
  langGroup,
  themeGroup,
  mind,
  soul,
  mindLabel,
  soulLabel,
  toMind,
  toSoul,
  a11y,
});

export function buildCreditsView(lang: Lang) {
  const links = langLinks('credits', lang);
  const t = useTranslations(lang);
  const { loved: on, lovedSaid: said, one, many } = t.f;
  return {
    t: t.credits,
    /** Lo que dice el corazón antes y después de darlo. Da las gracias con las mismas palabras que el del footer: es el mismo. */
    heart: { ask: t.credits.ask, off: t.credits.heart, on, said, one, many },
    nav: navWords(t),
    ...links,
    href: { ...links.href, home: routes.home[lang] },
  };
}

export type CreditsView = ReturnType<typeof buildCreditsView>;
