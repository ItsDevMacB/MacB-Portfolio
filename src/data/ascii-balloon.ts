// El globo de la marca hecho con letras, para la terminal de Mi rincón (como el dibujo que imprime fastfetch). Sale de rasterizar
// BALLOON_BODY y BALLOON_KNOT (data/logo.ts) en 30 × 17 celdas. De claro a oscuro: . # % @; * y + son la orilla; - es el listón.
const LINES = [
  '           ++******++',
  '       +*#.......#####*+',
  '    +*####.##############*',
  '   *#######################+',
  '  *%########################',
  ' *%%%%######################*',
  ' %%%%%%%#####################',
  '+%%%%%%%%%###################',
  ' @%%%%%%%%%%################*',
  ' @@@%%%%%%%%%%##############+',
  ' +@@@@%%%%%%%%%%###########*',
  '  *@@@@@%%%%%%%%%%########+',
  '   +@@@@@@%%%%%%%%%%####*',
  '     *@@@@@@%%%%%%%%**+',
  '   +--@@@@+******++',
  '    +*---@+',
  '         |',
  '          \\',
  '          |',
  '         /',
] as const;

const TONES: Readonly<Record<string, string>> = {
  '.': 'shine',
  '#': 'light',
  '%': 'mid',
  '@': 'dark',
  '*': 'edge',
  '+': 'edge',
  '-': 'band',
  '|': 'string',
  '\\': 'string',
  '/': 'string',
};

export interface Dab {
  tone: string;
  text: string;
}

/** Cada renglón, en pedazos del mismo color. */
export const ASCII_BALLOON: readonly (readonly Dab[])[] = LINES.map((line) =>
  [...line].reduce<Dab[]>((dabs, sign) => {
    const last = dabs.at(-1);
    const tone = TONES[sign] ?? last?.tone ?? 'light';
    if (last?.tone === tone) return [...dabs.slice(0, -1), { tone, text: last.text + sign }];
    return [...dabs, { tone, text: sign }];
  }, []),
);
