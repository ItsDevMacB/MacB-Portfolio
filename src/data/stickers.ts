// Tipos de sticker disponibles. Todos son dibujos SVG: los de siempre tienen su arte en
// components/macb/Sticker.astro; los inspirados en Mac Miller (portadas y objetos), en components/macb/sticker-mac.ts.
export const BASE_KINDS = [
  'lampara',
  'foco',
  'cerebro',
  'estrella',
  'estrellita',
  'cafe',
  'nubeLluvia',
  'ramen',
  'sushi',
  'lapiz',
  'goma',
  'piano',
  'paraguas',
  'globo',
  'lapices',
  'nube',
  'laptop',
  'mano',
  'garabato',
] as const;
export const MAC_KINDS = [
  'swimming',
  'circles',
  'divine',
  'dedos',
  'reloj',
  'gorra',
  'vinil',
  'cabeza',
  'labios',
] as const;
export const STICKER_KINDS = [...BASE_KINDS, ...MAC_KINDS] as const;

export type StickerKind = (typeof STICKER_KINDS)[number];
export type BaseKind = (typeof BASE_KINDS)[number];
export type MacKind = (typeof MAC_KINDS)[number];

/** Stickers de My Corner: [id, tipo, giro en grados]. Posiciones en styles/paginas.css. */
export const CORNER_STICKERS: readonly (readonly [string, StickerKind, number])[] = [
  ['mc-swimming', 'swimming', -5],
  ['mc-circles', 'circles', 6],
  ['mc-divine', 'divine', -7],
  ['mc-cabeza', 'cabeza', 5],
  ['mc-vinil', 'vinil', -4],
  ['mc-cafe', 'cafe', -8],
  ['mc-estrellita', 'estrellita', 10],
];

/** Stickers de Privacidad: [id, tipo, giro en grados]. Posiciones en styles/paginas.css. */
export const PRIVACY_STICKERS: readonly (readonly [string, StickerKind, number])[] = [
  ['pv-dedos', 'dedos', -6],
  ['pv-reloj', 'reloj', -4],
  ['pv-labios', 'labios', 5],
  ['pv-gorra', 'gorra', 7],
  ['pv-estrella', 'estrella', -12],
  ['pv-garabato', 'garabato', -6],
];
