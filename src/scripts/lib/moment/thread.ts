// El hilo de la frase: puntadas que van saliendo detrás de la aguja y, al final, las llaves bordadas de «código». Cada tramo de
// hilo es su propio trazo, así que en cada cuadro solo se vuelve a pintar el pedacito por donde pasa la aguja.
import { clamp01, deg, part, px, smooth, type Point } from './ease';

/** Punto por donde pasa el hilo. Con `at`, la aguja está ahí en ese momento; con `hold`, espera hasta ese otro. */
export interface Knot extends Point {
  at?: number;
  hold?: number;
}
export interface Embroidery {
  /** Eje de la llave: descubre el bordado y guía a la aguja. */
  axis: SVGPathElement;
  svg: SVGSVGElement;
  span: readonly [from: number, to: number];
  /** Se borda del final al principio. */
  reverse: boolean;
}
interface Line {
  x: number[];
  y: number[];
  /** Largo recorrido hasta cada punto. */
  s: number[];
}
interface Chunk {
  group: SVGGElement;
  paths: SVGPathElement[];
  from: number;
  length: number;
  shown: string;
}
interface Run {
  line: Line;
  /** Momento y largo por los que pasa la aguja. */
  marks: (readonly [at: number, s: number])[];
  chunks: Chunk[];
}
export interface Thread {
  render(beat: number): void;
  dispose(): void;
}

const NS = 'http://www.w3.org/2000/svg';
/** Puntadas por pedazo de hilo y cada cuánto se toma un punto de la curva (px). */
const PER_CHUNK = 8;
const STEP = 7;
/** Vaivenes de la aguja al bordar una llave. */
const ZIGZAGS = 9;

const total = ({ s }: Line) => s[s.length - 1];

function toLine(points: Point[]): Line {
  const line: Line = { x: [], y: [], s: [] };
  let run = 0;
  points.forEach((p, i) => {
    if (i) run += Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y);
    line.x.push(p.x);
    line.y.push(p.y);
    line.s.push(run);
  });
  return line;
}

/** Curva suave que pasa por todos los nudos (Catmull-Rom). Regresa también en qué punto quedó cada nudo. */
function curve(knots: Knot[]): { points: Point[]; index: number[] } {
  const points: Point[] = [knots[0]];
  const index = [0];
  for (let i = 0; i < knots.length - 1; i++) {
    const [a, b, c, d] = [knots[i - 1] ?? knots[i], knots[i], knots[i + 1], knots[i + 2] ?? knots[i + 1]];
    const n = Math.max(2, Math.round(Math.hypot(c.x - b.x, c.y - b.y) / STEP));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const axis = (p: number, q: number, r: number, s: number) =>
        0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t ** 3);
      points.push({ x: axis(a.x, b.x, c.x, d.x), y: axis(a.y, b.y, c.y, d.y) });
    }
    index.push(points.length - 1);
  }
  return { points, index };
}

/** Punto a `at` px del inicio. */
function along({ x, y, s }: Line, at: number): Point {
  let lo = 0;
  let hi = s.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (s[mid] <= at) lo = mid;
    else hi = mid;
  }
  const t = clamp01((at - s[lo]) / (s[hi] - s[lo] || 1));
  return { x: x[lo] + (x[hi] - x[lo]) * t, y: y[lo] + (y[hi] - y[lo]) * t };
}

function angle(line: Line, at: number, reach = 16): number {
  const a = along(line, Math.max(0, at - reach));
  const b = along(line, Math.min(total(line), at + reach));
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
}

/** `seams[i]` se borda antes de la corrida i + 1. */
export function makeThread(
  svg: SVGSVGElement,
  needle: HTMLElement,
  paths: Knot[][],
  seams: (Embroidery & { place: (p: DOMPoint) => Point })[],
  stitch: readonly [dash: number, gap: number],
): Thread {
  const pitch = stitch[0] + stitch[1];
  svg.replaceChildren();

  const runs = paths.map((knots): Run => {
    const { points, index } = curve(knots);
    const line = toLine(points);
    const marks = knots.flatMap((k, i) => {
      const s = line.s[index[i]];
      return [k.at, k.hold].flatMap((at) => (at === undefined ? [] : [[at, s] as const]));
    });
    const chunks: Chunk[] = [];
    for (let from = 0; from < total(line); from += pitch * PER_CHUNK) {
      const to = Math.min(total(line), from + pitch * PER_CHUNK);
      const inner = line.s.flatMap((s, i) =>
        s > from && s < to ? [`${line.x[i].toFixed(1)} ${line.y[i].toFixed(1)}`] : [],
      );
      const ends = [along(line, from), along(line, to)].map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
      const group = document.createElementNS(NS, 'g');
      const trace = ['th-cast', 'th-base', 'th-shine'].map((cls) => {
        const path = document.createElementNS(NS, 'path');
        path.setAttribute('class', cls);
        path.setAttribute('d', `M${ends[0]}L${[...inner, ends[1]].join(' ')}`);
        group.append(path);
        return path;
      });
      group.style.visibility = 'hidden';
      svg.append(group);
      chunks.push({ group, paths: trace, from, length: to - from, shown: '' });
    }
    return { line, marks, chunks };
  });

  const braces = seams.map(({ axis, svg: box, span, reverse, place }) => {
    const long = axis.getTotalLength();
    const points = Array.from({ length: 61 }, (_, i) => place(axis.getPointAtLength((long * i) / 60)));
    const line = toLine(reverse ? points.reverse() : points);
    return { axis, span, reverse, line, width: box.clientWidth * 0.12 };
  });

  /** Puntadas visibles de un pedazo: las completas y la que va a medias. */
  const dashes = (seen: number, length: number): string => {
    if (seen <= 0) return '';
    if (seen >= length) return `${stitch[0]} ${stitch[1]}`;
    const whole = Math.floor(seen / pitch);
    const rest = Math.min(stitch[0], seen - whole * pitch);
    return `${`${stitch[0]} ${stitch[1]} `.repeat(whole)}${rest.toFixed(1)} 9999`;
  };

  const place = (at: Point, turn: number) => {
    needle.style.transform = `translate3d(${px(at.x)},${px(at.y)},0) rotate(${deg(turn)})`;
  };

  return {
    render(beat) {
      let shown = false;
      runs.forEach(({ line, marks, chunks }, i) => {
        const next = marks.findIndex(([at]) => at > beat);
        const last = next < 0 ? marks.length - 1 : next - 1;
        let seen = 0;
        if (last >= 0) {
          const [a, s] = marks[last];
          const [b, e] = marks[last + 1] ?? [a + 1, s];
          seen = s + (e - s) * smooth(part(beat, [a, b]));
        }
        for (const chunk of chunks) {
          const dash = dashes(seen - chunk.from, chunk.length);
          if (dash === chunk.shown) continue;
          chunk.shown = dash;
          chunk.group.style.visibility = dash ? 'visible' : 'hidden';
          for (const p of chunk.paths) p.style.strokeDasharray = dash;
        }
        // La aguja va en la última corrida que ya empezó.
        if (last < 0) return;
        shown = true;
        const bob = 5 * Math.sin((seen / pitch) * Math.PI);
        place(along(line, seen), angle(line, seen) + bob);
        const brace = braces[i];
        if (!brace || beat < brace.span[0]) return;
        const t = part(beat, brace.span);
        const at = along(brace.line, t * total(brace.line));
        const tilt = angle(brace.line, t * total(brace.line), 24);
        const sway = t < 1 ? Math.sin(t * ZIGZAGS * 2 * Math.PI) : 0;
        const side = ((tilt + 90) * Math.PI) / 180;
        place(
          { x: at.x + Math.cos(side) * brace.width * sway, y: at.y + Math.sin(side) * brace.width * sway },
          tilt * 0.35 + (i ? -24 : 24) + sway * 14,
        );
      });
      for (const { axis, span, reverse } of braces) {
        const left = 1 - part(beat, span);
        axis.style.strokeDashoffset = (reverse ? -left : left).toFixed(4);
      }
      needle.style.visibility = shown ? 'visible' : 'hidden';
    },
    dispose() {
      svg.replaceChildren();
      needle.removeAttribute('style');
      for (const { axis } of braces) axis.style.strokeDashoffset = '';
    },
  };
}
