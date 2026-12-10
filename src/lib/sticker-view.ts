// Datos de cada botón de sticker (StickerGroup.astro) a partir de una lista [id, tipo, giro].
// Lo usan la home (lib/home-view.ts), My Corner y Privacy: la etiqueta accesible sale siempre
// de t.stkLabel con el nombre del sticker en t.stk.
import type { StickerKind } from '../data/stickers';
import type { useTranslations } from '../i18n/utils';

export type StickerEntry = readonly [id: string, kind: StickerKind, rotation: number];

export function stickerViews(t: ReturnType<typeof useTranslations>, list: readonly StickerEntry[]) {
  return list.map(([id, kind, rot]) => {
    const isLamp = id === 'lampara';
    return {
      id,
      kind,
      isLamp,
      on: false,
      cls: '',
      rot: `${rot}deg`,
      tr: '0px 0px',
      label: t.stkLabel.replace('{n}', t.stk[kind as keyof typeof t.stk]),
      pressed: isLamp ? false : undefined,
      click: 'stk',
    };
  });
}

export type StickerView = ReturnType<typeof stickerViews>[number];
