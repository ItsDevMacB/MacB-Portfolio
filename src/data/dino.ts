// La escena de Carlos («Dicen que soy…»): el dinosaurio de la página «sin conexión», echado y con gorro de dormir. Es un dibujo a
// píxeles; `trace` pasa cada color a un solo trazo por renglones, mucho más ligero que un cuadrito por píxel.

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

/** # piel · + sombra · - ojo cerrado, nariz y boca · p cachete · s espinas · c gorro · d su sombra · w dobladillo y borla */
const REX = [
  '............................ccccc.................',
  '............................cccccccc..............',
  '.............................cccccccdd............',
  '.................s........cccccccccccccd..........',
  '............s...sss....s.ccccc..ccccccccdc........',
  '...........ss.#######.ssscccc...cccccccccdc.......',
  '.s.........s############wwwww...ccccccccccdc......',
  '##......s..#############wwwww..wwwwwwwwwwwwww.....',
  '###..s..ss###############www...wwwwwwwwwwwwww#....',
  '####.ss..####################.##################..',
  '.#####..######################################-#..',
  '..##############################################..',
  '...#############++###########+#####-###-########..',
  '....###########+#############+######---#########..',
  '.....#########+##############+##################..',
  '......#######+##########+####+####pp############..',
  '.......######+##########+####+########---------...',
  '........#++++#+########+####+#################....',
  '.........#+++++#######+##++++##+++###########.....',
  '..........#++++###############.+++++++++++++......',
  '..............++++++++++++++......................',
];
/** Lo que se infla el lomo al respirar. */
const BREATH = ['...#######.....', '.###.......###.', '##...........##'];
const MOON = [
  '...#####..',
  '.####.....',
  '.###......',
  '####......',
  '####......',
  '####......',
  '#####....#',
  '.########.',
  '..#######.',
  '....###...',
];
const ZED = ['####', '..#.', '.#..', '####'];
const ZED_BIG = ['######', '....#.', '...#..', '..#...', '.#....', '######'];

/** Esquina del dinosaurio dentro de la escena (96 × 45 píxeles). */
const [X, Y] = [9, 19];
const paint = (mark: string) => trace(REX, X, Y, mark);
export const DINO = {
  skin: paint('#+p\\-'),
  shade: paint('+'),
  face: paint('\\-'),
  cheek: paint('p'),
  spikes: paint('s'),
  breath: trace(BREATH, X + 10, Y + 4),
  cap: paint('cd'),
  fold: paint('d'),
  trim: paint('w'),
  moon: trace(MOON, 80, 4),
  zeds: [trace(ZED, 65, 20), trace(ZED, 71, 13), trace(ZED_BIG, 64, 4)],
  stars: [
    [6, 6],
    [18, 12],
    [27, 4],
    [40, 9],
    [54, 5],
    [75, 9],
    [90, 21],
  ],
} as const;
