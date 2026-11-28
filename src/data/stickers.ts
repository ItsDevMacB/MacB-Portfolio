// Tipos de sticker disponibles (cada uno tiene su arte en components/macb/Sticker.astro).
export const STICKER_KINDS = ['lampara', 'foco', 'cerebro', 'estrella', 'estrellita', 'cafe', 'nubeLluvia', 'ramen', 'sushi', 'lapiz', 'goma', 'piano', 'paraguas', 'globo', 'lapices', 'nube', 'laptop', 'mano', 'garabato'] as const;

export type StickerKind = (typeof STICKER_KINDS)[number];
