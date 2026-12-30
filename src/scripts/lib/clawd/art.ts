// Los colores de la mascota y su utilería, dibujada con letras: cada letra es un color y el punto es un hueco.

export const INKS = {
  /** El naranja de Claude Code, su costado en sombra y sus ojos. */
  o: '#d97757',
  a: '#be684d',
  k: '#20110a',
  /** Rojos del corazón: sombra, látex, luz y brillo. */
  q: '#8c1d31',
  r: '#c2384a',
  e: '#d9636a',
  p: '#f4b3a6',
  /** Papel: luz y sombra. */
  c: '#fbf4e2',
  d: '#cdbf9c',
  /** Blanco, azules del cielo y de la nube. */
  w: '#ffffff',
  s: '#a9dcff',
  z: '#c4d5f2',
  b: '#274a86',
  /** Grises de la laptop. */
  g: '#b4b8c2',
  h: '#7d828e',
  /** Latón, madera y la palomita de «quedó». */
  y: '#f5cd55',
  n: '#7a4f34',
  v: '#9be3a8',
} as const;

export type Ink = keyof typeof INKS;
export type Sprite = readonly string[];

export const HEART: Sprite = ['.rr.ee.', 'rrrreep', 'rrrrrre', 'qrrrrrr', '.qrrrr.', '..qrr..', '...q...'];

export const CANOPY: Sprite = [
  '.....qdrrce.....',
  '...qqddrrccee...',
  '..qqddrrrrccee..',
  '.qqqddrrrrcceee.',
  'qqqdddrrrrccceee',
  'q.qd.dr..rc.ce.e',
];

/** El globo, de como lo saca a como la levanta. */
export const BALLOONS: readonly Sprite[] = [
  ['re', 'qr'],
  ['.re.', 'rrpe', 'qrrr', '.qr.'],
  ['..rre..', '.rrrpe.', 'rrrrppe', 'rrrrrre', 'qrrrrrr', 'qqrrrr.', '.qqrr..', '...q...'],
];

/** Avión de papel, visto de lado. */
export const PLANE: Sprite = [
  'cc.....................',
  'cccccc.................',
  '.cccccccccc............',
  '..cccccccccccccc.......',
  '...dddddcccccccccccc...',
  '....dddddddddddccccccc.',
  '......bbbddddddddd.....',
  '........bbbddd.........',
  '..........bd...........',
];

export const MUG: Sprite = ['wwwww..', 'wwwwwww', 'wrwrw.w', 'wrrrwww', 'wwrww..', '.www...'];
export const BERET: Sprite = ['....q...', '.rrrrre.', 'qrrrrrre'];
/** Su gorra, con la visera a la derecha: la trae en la laptop de Mi rincón. */
export const CAP: Sprite = ['...rrrr......', '.rrreerrr....', 'rrrrrrrrrr...', 'qrrrrrrrrr...', 'qqqqqqqqqqqqq'];
export const CLOUD: Sprite = [
  '....www.....',
  '..wwwwwwww..',
  '.wwwwwwwwww.',
  'wwwwwwwwwwww',
  'zwwwzzwwwwwz',
  '.zz...zzzz..',
];
export const BRUSH: Sprite = ['....ww', '...nww', '..nn..', '.nn...', 'nn....'];
export const SHADES: Sprite = ['kkkkkkkk', 'kkk.kkkk', 'kkk..kkk'];
export const SPYGLASS: Sprite = ['......nnn', '....yynnn', '..nnyynn.', 'yynnyy...', 'yynn.....', 'y........'];

export const NOTES: readonly Sprite[] = [
  ['..ww', '..w.', '..w.', 'www.', 'www.'],
  ['.wwwww', '.w...w', '.w...w', 'ww..ww', 'ww..ww'],
];
export const ZED: Sprite = ['wwww', '..w.', '.w..', 'wwww'];
export const CHECK: Sprite = ['.....v', '....vv', 'v..vv.', 'vvvv..', '.vv...'];
export const STAR: Sprite = ['..y..', '..y..', 'yywyy', '..y..', '..y..'];

/** Lo que teclea. */
export const GLYPHS: readonly Sprite[] = [
  ['..s', '.s.', 's..', '.s.', '..s'],
  ['..w', '..w', '.w.', 'w..', 'w..'],
  ['s..', '.s.', '..s', '.s.', 's..'],
  ['.yy', '.y.', 'y..', '.y.', '.yy'],
  ['yy.', '.y.', '..y', '.y.', 'yy.'],
  ['...', 'www', '...', 'www', '...'],
];
