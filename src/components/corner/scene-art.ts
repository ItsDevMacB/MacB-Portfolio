// Dibujos del escritorio de Mi rincón, con la técnica de los stickers (components/macb/Sticker.astro):
// cada objeto se pinta dos veces, primero `cut` (silueta gruesa = borde blanco del troquel, .sk-cut) y encima `art`
// (rellenos .f a crayón y tinta .i temblorosa, .sk-art). Estilos de .sk-cut/.sk-art en styles/stickers.css.
// Las piezas que se mueven (la solapa del sobre, el follaje, el mouse, las teclas) son grupos con clase rn-*: el
// script las anima en las dos capas a la vez. Colores: tokens del proyecto (styles/macb.css).
import type { Lang } from '../../i18n/ui';

export interface SceneArt {
  vb: string;
  cut: string;
  art: string;
}

const f = (fill: string, d: string, extra = '') => `<path fill="${fill}" d="${d}"${extra}/>`;
const ink = (d: string, style = '') => `<path d="${d}"${style ? ` style="${style}"` : ''}/>`;

/* ------------------------------------------------------------------ Laptop con barra de luz (460 × 330)
   La pantalla (58,42 → 402,270) queda oscura: encima va el fondo de pantalla como <img> (CornerScene). */
const LID = 'M44 37Q44 28 53 28H407Q416 28 416 37V282H44Z';
const DECK = 'M30 282H430L455 312Q457 318 450 318H10Q3 318 5 312Z';
const LIP = 'M10 318H450Q450 327 440 327H20Q10 327 10 318Z';
const BAR = 'M118 9Q118 2 125 2H335Q342 2 342 9V17Q342 23 336 23H124Q118 23 118 17Z';
const CLAMP = 'M213 22H247V35Q247 38 244 38H216Q213 38 213 35Z';

export const LAPTOP: SceneArt = {
  vb: '0 0 460 330',
  cut: `<g>${f('#000', LID)}${f('#000', DECK)}${f('#000', LIP)}${f('#000', BAR)}</g>`,
  art:
    `<g class="f">${f('#C9CBD3', DECK)}${f('#9D9D9F', LIP)}${f('#262120', LID)}${f('#141110', 'M58 42H402V270H58Z')}</g>` +
    `<g class="f">${f('#1F1B1A', BAR)}${f('#1F1B1A', CLAMP)}</g>` +
    `<rect class="rn-led" x="127" y="17" width="206" height="4.5" rx="2.2"/>` +
    `<g class="i">${ink(LID)}${ink(DECK)}${ink(LIP)}${ink(BAR)}${ink(CLAMP)}${ink('M44 282H416')}` +
    `${ink('M196 318Q230 325 264 318')}${ink('M70 292H390M58 302H402', 'stroke-width:1.6px;opacity:.45')}` +
    `<circle cx="230" cy="35" r="2.4" class="fill-ink"/></g>`,
};

/* ------------------------------------------------------------------ Teclado de teclas rojas (560 × 152)
   Fila por fila en unidades (1 u = 38 de paso, 34 de tecla). data-k = KeyboardEvent.code: el script hunde la tecla
   que tecleas de verdad. */
type Key = readonly [code: string, units: number, tone?: 'acc' | 'mod' | 'light'];
const ROWS: readonly (readonly Key[])[] = [
  [
    ['Escape', 1, 'acc'],
    ...'1234567890'.split('').map((d) => [`Digit${d}`, 1] as Key),
    ['Minus', 1],
    ['Backspace', 2, 'mod'],
  ],
  [
    ['Tab', 1.5, 'mod'],
    ...'QWERTYUIOP'.split('').map((c) => [`Key${c}`, 1] as Key),
    ['BracketLeft', 1],
    ['BracketRight', 1.5],
  ],
  [
    ['CapsLock', 1.75, 'mod'],
    ...'ASDFGHJKL'.split('').map((c) => [`Key${c}`, 1] as Key),
    ['Semicolon', 1],
    ['Enter', 2.25, 'acc'],
  ],
  [
    ['ShiftLeft', 2.25, 'mod'],
    ...'ZXCVBNM'.split('').map((c) => [`Key${c}`, 1] as Key),
    ['Comma', 1],
    ['Period', 1],
    ['Slash', 1],
    ['ShiftRight', 1.75, 'mod'],
  ],
  [
    ['ControlLeft', 1.5, 'mod'],
    ['MetaLeft', 1.25, 'mod'],
    ['AltLeft', 1.25, 'mod'],
    ['Space', 6.5, 'light'],
    ['AltRight', 1.25, 'mod'],
    ['ContextMenu', 1, 'mod'],
    ['ControlRight', 1.25, 'mod'],
  ],
];
const TONES = {
  base: ['#D6284A', '#E8687F'],
  acc: ['#F0C32E', '#F7DB73'],
  mod: ['#A51C39', '#C93652'],
  light: ['#F4EFE2', '#FFFDF6'],
} as const;

function keyboardKeys() {
  let fills = '';
  let inks = '';
  ROWS.forEach((row, r) => {
    let x = 16;
    const y = 15 + r * 25;
    row.forEach(([code, units, tone]) => {
      const w = units * 38 - 4;
      const [face, top] = TONES[tone ?? 'base'];
      fills +=
        `<g class="rn-key" data-k="${code}"><rect x="${x}" y="${y}" width="${w}" height="20" rx="4" fill="${face}"/>` +
        `<rect x="${x + 3}" y="${y + 2}" width="${w - 6}" height="11" rx="3" fill="${top}"/></g>`;
      inks += `<rect class="rn-key" data-k="${code}" x="${x}" y="${y}" width="${w}" height="20" rx="4"/>`;
      x += units * 38;
    });
  });
  return { fills, inks };
}
const KB_BODY = 'M4 20Q4 6 18 6H542Q556 6 556 20V132Q556 140 548 140H12Q4 140 4 132Z';
const KB_EDGE = 'M4 132Q4 140 12 140H548Q556 140 556 132V138Q556 150 544 150H16Q4 150 4 138Z';
const keys = keyboardKeys();

export const KEYBOARD: SceneArt = {
  vb: '0 0 560 152',
  cut: `<g>${f('#000', KB_BODY)}${f('#000', KB_EDGE)}</g>`,
  art:
    `<g class="f">${f('#2A2524', KB_BODY)}${f('#171312', KB_EDGE)}</g>` +
    `<g class="f">${keys.fills}</g>` +
    `<g class="i">${ink(KB_BODY)}${ink(KB_EDGE)}<g style="stroke-width:1.7px">${keys.inks}</g></g>`,
};

/* ------------------------------------------------------------------ Mouse blanco y mousepad (250 × 162) */
const PAD = 'M10 41Q10 30 21 30H229Q240 30 240 41V147Q240 158 229 158H21Q10 158 10 147Z';
const MOUSE = 'M150 52C171 52 181 71 181 93C181 119 168 136 150 136C132 136 119 119 119 93C119 71 129 52 150 52Z';

export const MOUSE_PAD: SceneArt = {
  vb: '0 0 250 162',
  cut: `<g>${f('#000', PAD)}</g>`,
  art:
    `<g class="f">${f('#2F5DA8', PAD)}</g>` +
    `<g class="i">${ink(PAD)}${ink('M22 42H228V146H22Z', 'stroke:#F4EFE2;stroke-width:1.8px;stroke-dasharray:5 6;opacity:.75')}</g>` +
    `<g class="rn-mouse"><g class="f">${f('#F7F3EA', MOUSE)}${f('#E2DCCD', 'M165 60C178 70 181 84 181 93C181 119 168 136 150 136C164 128 172 112 172 92C172 80 170 68 165 60Z')}` +
    `<rect x="146" y="62" width="8" height="15" rx="4" fill="#9D9D9F"/></g>` +
    `<g class="i">${ink(MOUSE)}${ink('M150 52V84')}<rect x="146" y="62" width="8" height="15" rx="4"/></g></g>`,
};

/* ------------------------------------------------------------------ El sobre con la carta (260 × 230)
   De espaldas: solapa cerrada con un corazón de sello. Al abrir, la solapa se voltea (.rn-flap se encoge en Y y
   aparece .rn-flap-in, el forro) y la carta (.rn-env-letter) sube. «para ti» va escrito en el sobre. */
const ENV = 'M8 86Q8 80 14 80H246Q252 80 252 86V216Q252 222 246 222H14Q8 222 8 216Z';
const FLAP = 'M8 80H252L138 162Q130 168 122 162Z';
const FLAP_IN = 'M8 80H252L138 8Q130 2 122 8Z';
const HEART =
  'M130 176C117 166 112 157 118 150C122 145 128 146 130 151C132 146 138 145 142 150C148 157 143 166 130 176Z';
const LETTER = 'M30 60H230V200H30Z';

export function envelope(forYou: string): SceneArt {
  return {
    vb: '0 0 260 230',
    // El troquel tiene las mismas piezas móviles (forro, carta, solapa): el borde blanco las sigue al abrir.
    cut:
      `<g class="rn-flap-in">${f('#000', FLAP_IN)}</g><g class="rn-env-letter">${f('#000', LETTER)}</g>` +
      `<g>${f('#000', ENV)}</g><g class="rn-flap">${f('#000', FLAP)}</g>`,
    art:
      `<g class="rn-flap-in"><g class="f">${f('#D8C59A', FLAP_IN)}</g><g class="i">${ink(FLAP_IN)}</g></g>` +
      `<g class="rn-env-letter"><g class="f">${f('#FBF7EC', LETTER)}</g>` +
      `<g class="i">${ink(LETTER)}${ink('M52 86H200M52 104H186M52 122H204', 'stroke-width:1.6px;opacity:.35;stroke:#23304F')}</g></g>` +
      `<g class="f">${f('#EFE2C2', ENV)}</g>` +
      `<g class="i">${ink(ENV)}${ink('M8 220L130 132L252 220', 'stroke-width:2.2px;opacity:.55')}</g>` +
      `<text class="rn-env-t" x="26" y="206">${forYou}</text>` +
      `<g class="rn-flap"><g class="f">${f('#E7D7B0', FLAP)}${f('#D6284A', HEART)}</g>` +
      `<g class="i">${ink(FLAP)}${ink(HEART)}</g></g>`,
  };
}

/* ------------------------------------------------------------------ La planta (200 × 300)
   El follaje (.rn-foliage) se mece desde la tierra. */
const POT = 'M47 214H153L141 291Q140 296 135 296H65Q60 296 59 291Z';
const RIM = 'M38 198Q38 194 42 194H158Q162 194 162 198V211Q162 215 158 215H42Q38 215 38 211Z';
const LEAVES: readonly (readonly [string, string, string])[] = [
  ['#3FA7A0', 'M98 196C70 172 42 142 26 96C62 110 88 146 98 196Z', 'M96 190C78 160 56 128 34 104'],
  ['#2F7A5F', 'M102 196C128 170 156 142 176 104C140 114 112 148 102 196Z', 'M104 190C124 160 148 132 168 112'],
  ['#4F9A6E', 'M99 196C84 150 70 112 62 62C90 92 102 140 99 196Z', 'M98 188C88 150 78 112 68 74'],
  ['#3FA7A0', 'M101 196C114 148 128 112 142 68C114 96 104 142 101 196Z', 'M102 188C112 150 124 114 136 80'],
  ['#2F7A5F', 'M100 196C91 148 91 88 104 36C117 88 113 148 100 196Z', 'M101 190C100 140 101 90 104 46'],
  ['#4F9A6E', 'M96 199C70 197 40 185 16 160C52 158 80 176 96 199Z', 'M92 196C68 190 44 178 26 164'],
  ['#3FA7A0', 'M104 199C132 195 160 183 186 158C150 154 120 174 104 199Z', 'M108 196C132 190 156 178 176 162'],
];

export const PLANT: SceneArt = {
  vb: '0 0 200 300',
  cut: `<g class="rn-foliage">${LEAVES.map(([, d]) => f('#000', d)).join('')}</g><g>${f('#000', RIM)}${f('#000', POT)}</g>`,
  art:
    `<g class="rn-foliage"><g class="f">${LEAVES.map(([c, d]) => f(c, d)).join('')}</g>` +
    `<g class="i">${LEAVES.map(([, d, v]) => ink(d) + ink(v, 'stroke-width:1.6px;opacity:.6')).join('')}</g></g>` +
    `<g class="f">${f('#D58A66', POT)}${f('#C46F4F', RIM)}<ellipse cx="100" cy="196" rx="57" ry="5" fill="#3B2A20"/>` +
    `${f('#F0C32E', 'M100 236L104 247L116 247L106 254L110 266L100 259L90 266L94 254L84 247L96 247Z')}</g>` +
    `<g class="i">${ink(POT)}${ink(RIM)}${ink('M100 236L104 247L116 247L106 254L110 266L100 259L90 266L94 254L84 247L96 247Z', 'stroke-width:1.8px')}</g>`,
};

/* ------------------------------------------------------------------ Organizador gris con post-its (260 × 240)
   Las notas dicen su proceso (Preguntas: planear, bocetar, pulir). */
const BOX = 'M24 122H96V140H168V104H236V228Q236 234 230 234H30Q24 234 24 228Z';
const NOTES: Record<Lang, readonly [string, string, string]> = {
  es: ['planear', 'bocetar', 'pulir'],
  en: ['plan', 'sketch', 'polish'],
};

export function organizer(lang: Lang): SceneArt {
  const [a, b, c] = NOTES[lang];
  const note = (x: number, y: number, r: number, color: string, text: string) =>
    `<g transform="rotate(${r} ${x + 30} ${y + 26})"><g class="f"><rect x="${x}" y="${y}" width="60" height="52" fill="${color}"/>` +
    `<rect x="${x}" y="${y}" width="60" height="11" fill="#000" opacity=".08"/></g>` +
    `<text class="rn-note-t" x="${x + 30}" y="${y + 35}" text-anchor="middle">${text}</text></g>`;
  return {
    vb: '0 0 260 240',
    cut:
      `<g>${f('#000', BOX)}<rect x="54" y="18" width="16" height="116" transform="rotate(-6 62 130)"/>` +
      `<rect x="94" y="22" width="13" height="116" transform="rotate(4 100 130)"/><rect x="184" y="20" width="26" height="100" transform="rotate(8 200 120)"/></g>`,
    art:
      `<g class="f"><g transform="rotate(-6 62 130)"><rect x="56" y="34" width="12" height="100" fill="#F0C32E"/>` +
      `${f('#E9D7B5', 'M56 34L62 18L68 34Z')}${f('#1B1A18', 'M60 23L62 18L64 23Z')}<rect x="56" y="120" width="12" height="14" fill="#E9A88A"/></g>` +
      `<g transform="rotate(4 100 130)"><rect x="95" y="26" width="10" height="112" rx="4" fill="#2F5DA8"/><rect x="103" y="30" width="3" height="34" fill="#C9CBD3"/></g>` +
      `<g transform="rotate(-2 122 130)"><rect x="117" y="44" width="9" height="92" rx="4" fill="#D6284A"/></g>` +
      `<g transform="rotate(8 200 120)"><rect x="186" y="22" width="22" height="98" fill="#F4EFE2"/></g></g>` +
      `<g class="i"><g transform="rotate(-6 62 130)">${ink('M56 34H68V134H56Z')}${ink('M56 34L62 18L68 34')}</g>` +
      `<g transform="rotate(4 100 130)"><rect x="95" y="26" width="10" height="112" rx="4"/></g>` +
      `<g transform="rotate(-2 122 130)"><rect x="117" y="44" width="9" height="92" rx="4"/></g>` +
      `<g transform="rotate(8 200 120)">${ink('M186 22H208V120H186Z')}${ink('M186 34H194M186 46H198M186 58H194M186 70H198M186 82H194M186 94H198', 'stroke-width:1.5px')}</g></g>` +
      `<g class="f">${f('#A9A9AC', BOX)}${f('#000', 'M24 122H96V128H24ZM96 140H168V146H96ZM168 104H236V110H168Z', ' opacity=".18"')}</g>` +
      `<g class="i">${ink(BOX)}${ink('M96 140V234M168 140V234', 'stroke-width:2px;opacity:.55')}</g>` +
      note(36, 154, -6, '#F0C32E', a) +
      note(104, 166, 4, '#E9A88A', b) +
      note(170, 152, -3, '#8EB5D6', c),
  };
}

/* ------------------------------------------------------------------ Tendedero: el hilo y las chinchetas (1000 × 80)
   Las piezas son HTML (CornerScene): cuelgan del hilo con una pinza. sag() da la altura del hilo en x. */
export const LINE_VB = { w: 1000, h: 80 } as const;
const LINE_A = { x: 12, y: 14 };
const LINE_B = { x: 988, y: 14 };
const LINE_SAG = 58;
/** Altura del hilo (en unidades del viewBox) en la posición x (curva cuadrática con el control al centro). */
export function sag(x: number) {
  const t = (x - LINE_A.x) / (LINE_B.x - LINE_A.x);
  return LINE_A.y + 2 * t * (1 - t) * LINE_SAG * 2;
}
const LINE_D = `M${LINE_A.x} ${LINE_A.y}Q500 ${LINE_A.y + LINE_SAG * 2} ${LINE_B.x} ${LINE_B.y}`;

export const LINE: SceneArt = {
  vb: `0 0 ${LINE_VB.w} ${LINE_VB.h}`,
  cut: '',
  art:
    `<g class="i">${ink(LINE_D, 'stroke-width:2.4px')}</g>` +
    `<g class="f"><circle cx="${LINE_A.x}" cy="${LINE_A.y}" r="8" fill="#D6284A"/><circle cx="${LINE_B.x}" cy="${LINE_B.y}" r="8" fill="#F0C32E"/></g>` +
    `<g class="i"><circle cx="${LINE_A.x}" cy="${LINE_A.y}" r="8"/><circle cx="${LINE_B.x}" cy="${LINE_B.y}" r="8"/></g>`,
};

/** Pinza de madera (24 × 46), se pinta encima de cada pieza. */
export const PIN_SVG =
  `<g class="f">${f('#D9B77E', 'M5 2H11V44H6Q5 44 5 43Z')}${f('#C9A15F', 'M13 2H19V43Q19 44 18 44H13Z')}</g>` +
  `<g class="i">${ink('M5 2H11V44H5Z', 'stroke-width:2px')}${ink('M13 2H19V44H13Z', 'stroke-width:2px')}${ink('M3 18H21', 'stroke:#9D9D9F;stroke-width:3px')}</g>`;
