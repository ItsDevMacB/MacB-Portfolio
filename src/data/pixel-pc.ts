// Computadora de píxeles de 3K Estudio: sale en su instantánea, en su hoja de la agenda y en la planilla de stickers.
// K tinta · O naranja · o naranja sombra · S pantalla · L lima · C crema. 24 × 19 celdas de 10 px.
const PC = [
  '..KKKKKKKKKKKKKKKKKKKK..',
  '.KOOOOOOOOOOOOOOOOOOOOK.',
  '.KOKKKKKKKKKKKKKKKKKKOK.',
  '.KOKSSSSSSSSSSSSSSSSKOK.',
  '.KOKSSLLLSLSLSSSSSSSKOK.',
  '.KOKSSSSLSLLSSSSSSSSKOK.',
  '.KOKSSLLLSLSSSSSSSSSKOK.',
  '.KOKSSSSLSLLSSSSSSSSKOK.',
  '.KOKSSLLLSLSLSLLSSSSKOK.',
  '.KOKSSSSSSSSSSSSSSSSKOK.',
  '.KOKKKKKKKKKKKKKKKKKKOK.',
  '.KOOOOOOOOOOOOOCCOLOOOK.',
  '.KooooooooooooooooooooK.',
  '..KKKKKKKKKKKKKKKKKKKK..',
  '........KooooooK........',
  '.KKKKKKKKKKKKKKKKKKKKKK.',
  '.KCKCKCKCKCKCKCKCKCKCKK.',
  '.KOOOOOOOOOOOOOOOOOOOOK.',
  '.KKKKKKKKKKKKKKKKKKKKKK.',
];
const PCOL: Record<string, string> = {
  K: '#1B1A18',
  O: '#F26B1D',
  o: '#C24E0E',
  S: '#232821',
  L: '#C7FF32',
  C: '#F4EFE2',
};
// Celdas iguales seguidas se juntan en un solo rectángulo por renglón.
export const PC_RECTS: { x: number; y: number; w: number; c: string }[] = [];
PC.forEach((row, y) => {
  let x = 0;
  while (x < row.length) {
    const ch = row[x];
    let n = 1;
    while (row[x + n] === ch) n++;
    if (ch !== '.') PC_RECTS.push({ x: x * 10, y: y * 10, w: n * 10, c: PCOL[ch] });
    x += n;
  }
});

/** Los mismos pixeles, de uno en uno, para la versión de cuentitas: la tinta sube un tono para que se distinga en cartulina negra. */
const BEAD: Record<string, string> = { ...PCOL, K: '#3B3631', S: '#26352B' };
export const PC_BEADS: readonly { x: number; y: number; c: string }[] = PC.flatMap((row, y) =>
  [...row].flatMap((ch, x) => (ch === '.' ? [] : [{ x, y, c: BEAD[ch] }])),
);
