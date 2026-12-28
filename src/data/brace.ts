// La llave bordada de «código», en un lienzo de 100 × 240: su eje y las puntadas de satín que la cubren, en tres tonos de hilo.

type Point = readonly [x: number, y: number];
type Curve = readonly [Point, Point, Point, Point];

const CURVES: Curve[] = [
  [
    [82, 17],
    [57, 16],
    [47, 28],
    [47, 54],
  ],
  [
    [47, 54],
    [47, 64],
    [47, 76],
    [47, 86],
  ],
  [
    [47, 86],
    [47, 106],
    [38, 117],
    [17, 120],
  ],
  [
    [17, 120],
    [38, 123],
    [47, 134],
    [47, 154],
  ],
  [
    [47, 154],
    [47, 164],
    [47, 176],
    [47, 186],
  ],
  [
    [47, 186],
    [47, 212],
    [57, 224],
    [82, 223],
  ],
];
/** Ancho del bordado, distancia entre puntadas y cuánto se inclinan. */
const WIDTH = 25;
const GAP = 1.75;
const SLANT = 3.4;

const at = ([a, b, c, d]: Curve, t: number): Point => {
  const u = 1 - t;
  const axis = (i: 0 | 1) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i];
  return [axis(0), axis(1)];
};
const f = (n: number) => n.toFixed(1);

export const BRACE_AXIS = CURVES.map(
  ([a, b, c, d], i) => `${i ? '' : `M${a.join(' ')}`}C${b.join(' ')} ${c.join(' ')} ${d.join(' ')}`,
).join('');

function stitches(): [string, string, string] {
  const line = CURVES.flatMap((c) => Array.from({ length: 48 }, (_, i) => at(c, i / 48)));
  const tones: [string, string, string] = ['', '', ''];
  let run = 0;
  let next = 0;
  let n = 0;
  const total = line.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);
  for (let i = 1; i < line.length; i++) {
    const [dx, dy] = [line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]];
    const step = Math.hypot(dx, dy);
    run += step;
    if (run < next || !step) continue;
    next += GAP;
    n += 1;
    // Las puntas se redondean y cada puntada varía un poco: es hilo, no una regla.
    const round = Math.sqrt(Math.min(1, (Math.min(run, total - run) + 1.5) / 12));
    const half = (WIDTH / 2) * round + ((n * 7) % 5) * 0.28 - 0.5;
    const [tx, ty] = [dx / step, dy / step];
    const [x, y] = line[i];
    tones[(n * 5) % 7 < 3 ? 0 : (n * 5) % 7 < 5 ? 1 : 2] +=
      `M${f(x - ty * half - tx * SLANT)} ${f(y + tx * half - ty * SLANT)}` +
      `L${f(x + ty * half + tx * SLANT)} ${f(y - tx * half + ty * SLANT)}`;
  }
  return tones;
}
export const BRACE_THREADS = stitches();
