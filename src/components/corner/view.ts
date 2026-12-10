// Valores con los que se renderiza My corner en el servidor (estado inicial).
import closedImg from '../../assets/macb/desk-closed.webp';
import openImg from '../../assets/macb/desk-open.webp';
import polaroidImg from '../../assets/macb/corner-polaroid.webp';
import { CORNER_STICKERS } from '../../data/stickers';
import type { Lang } from '../../i18n/ui';
import { langLinks, routes, useTranslations } from '../../i18n/utils';
import { stickerViews } from '../../lib/sticker-view';

export function buildCornerView(lang: Lang) {
  const ui = useTranslations(lang);
  const t = ui.corner;
  const links = langLinks('corner', lang);
  return {
    t,
    ...links,
    stk: stickerViews(ui, CORNER_STICKERS),
    href: { ...links.href, home: routes.home[lang] },
    ids: { desk: 'desk', closed: 'desk-closed', open: 'desk-open', title: 'corner-title' },
    img: { deskClosed: closedImg.src, deskOpen: openImg.src, polaroid: polaroidImg.src },
    soulP: false,
    optP: false,
    legClass: '',
    psExp: false,
    psLabel: t.lift,
    lampP: false,
    live: '',
    togTheme: 'theme',
    togPop: 'pop',
    togOpt: 'legible',
    togPs: 'postit',
    togLamp: 'lamp',
    client: { lift: t.lift, lifted: t.lifted, lampOn: t.lampOn, lampOff: t.lampOff },
  };
}

export type CornerView = ReturnType<typeof buildCornerView>;
export type CornerStrings = CornerView['client'];
