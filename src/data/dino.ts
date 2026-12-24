// La pantalla de Carlos («Dicen que soy…»): el dinosaurio de la página «sin conexión», dormido con su gorro, y al lado una bomba y
// unas cajas como las del juego que quiere hacer. Son dibujos a píxeles (76 × 34); `trace` pasa cada color a un solo trazo por
// renglones, mucho más ligero que un cuadrito por píxel.

/** Cada tramo seguido de `mark` es un rectángulo de un píxel de alto. */
function trace(rows: readonly string[], left: number, top: number, mark = '#'): string {
  return rows
    .flatMap((row, y) =>
      [...row.matchAll(new RegExp(`[${mark}]+`, 'g'))].map(
        ({ index, 0: run }) => `M${left + index} ${top + y}h${run.length}v1h-${run.length}z`,
      ),
    )
    .join('');
}

/** # piel · + sombra · - ojo cerrado y boca · c gorro · d su sombra · w dobladillo y borla */
const ASLEEP = [
  '.............................ccccc..........',
  '...........................cccccccccc.......',
  '..........................ccccccccccccc.....',
  '.........................ccc.ccccccccccc....',
  '........................ccd..wwwwwwwwwwww...',
  '#......................www...wwwwwwwwwwww...',
  '#............#######...www.################.',
  '##.........###########....##################',
  '##.......##############...##################',
  '###.....################..###-###-##########',
  '####..###################.####---###########',
  '#########################.##################',
  '.########################.##################',
  '..#######################.#######-----------',
  '...######++++++#########..##############....',
  '....####++####+++#######.+++++++++++++++....',
  '.....###########..######....................',
  '......####..#####...###.....................',
];
/** Despierto y de pie: # piel · o ojo · w gorro, que se le vuela */
const AWAKE = [
  '..............cccc.......',
  '............ccccccc......',
  '...........wwwwwwwww.....',
  '.........................',
  '...........#############.',
  '..........###############',
  '..........##ooo##########',
  '..........##o-o##########',
  '..........##ooo##########',
  '..........###############',
  '..........###############',
  '..........#######--------',
  '..........###########....',
  '#........########........',
  '#......##########........',
  '##...##############......',
  '####.###########..#......',
  '################.........',
  '.###############.........',
  '..#############..........',
  '...###########...........',
  '....#####.####...........',
  '.....###...##............',
  '.....##....#.............',
  '.....###...##............',
];
/** Lo que se infla el lomo al respirar. */
const BREATH = ['..#######..', '##.......##'];
const CACTUS = [
  '...##...',
  '...##..#',
  '...##..#',
  '#..##..#',
  '#..##.##',
  '#..####.',
  '##.##...',
  '.####...',
  '...##...',
  '...##...',
  '...##...',
  '...##...',
];
/** # bomba · o brillo · = mecha */
const BOMB = [
  '.....=..',
  '....==..',
  '..####..',
  '.######.',
  '##oo####',
  '##o#####',
  '########',
  '.######.',
  '..####..',
];
/** Caja con botones arriba, como las piezas de Roblox. # frente · + sombra · o luz */
const CRATE = [
  '.oo..oo..',
  'ooooooooo',
  'o#######+',
  'o#+###+#+',
  'o##+#+##+',
  'o###+###+',
  'o##+#+##+',
  'o#######+',
  '+++++++++',
];
const MOON = ['...###..', '.###....', '.##.....', '###.....', '###.....', '####...#', '.######.', '..####..'];
const ZED = ['####', '..#.', '.#..', '####'];
const ZED_BIG = ['#####', '...#.', '..#..', '.#...', '#####'];
const GLYPHS: Record<string, readonly string[]> = {
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};
const write = (text: string, left: number, top: number) =>
  [...text].map((c, i) => (GLYPHS[c] ? trace(GLYPHS[c], left + i * 4, top) : '')).join('');

const paint = (rows: readonly string[], x: number, y: number) => (mark: string) => trace(rows, x, y, mark);
const asleep = paint(ASLEEP, 1, 12);
const awake = paint(AWAKE, 11, 5);
const bomb = paint(BOMB, 47, 21);
const boxes = [paint(CRATE, 57, 21), paint(CRATE, 57, 13)];
const crate = (mark: string) => boxes.map((box) => box(mark)).join('');

export const DINO = {
  score: write('HI 04096 00512', 3, 3),
  moon: trace(MOON, 64, 2),
  stars: [
    [7, 9],
    [18, 12],
    [44, 5],
    [60, 6],
    [74, 13],
    [34, 8],
  ],
  cactus: trace(CACTUS, 67, 18),
  asleep: {
    skin: asleep('#+\\-'),
    shade: asleep('+'),
    face: asleep('\\-'),
    cap: asleep('c'),
    fold: asleep('d'),
    trim: asleep('w'),
  },
  breath: trace(BREATH, 12, 17),
  awake: { skin: awake('#'), white: awake('o'), face: awake('\\-'), cap: awake('c'), trim: awake('w') },
  bomb: { body: bomb('#'), shine: bomb('o'), fuse: bomb('=') },
  crate: { front: crate('#'), shade: crate('+'), light: crate('o') },
  zeds: [trace(ZED, 45, 14), trace(ZED, 49, 10), trace(ZED_BIG, 51, 6)],
  /** Explosión en cruz con centro en la bomba: naranja, amarillo y blanco. */
  boom: [
    'M32 22h2v-1h34v1h2v5h-2v1h-34v-1h-2zM47 5h1v-2h6v2h1v24h-8z',
    'M36 23h30v3h-30zM49 7h4v21h-4z',
    'M40 24h22v1h-22zM50 11h2v16h-2z',
  ],
  /** El signo que le sale al despertar. */
  bang: 'M39 7h2v6h-2zM39 14h2v2h-2z',
};
