// Los papelitos de la frase: brincan de la palabra larga, viajan con el aire de una parte a otra y terminan tachados, pegados o
// volteados del lado de su letra. Cada uno es una función del momento de la escena: hacia atrás se desanda igual.
import { clamp01, deg, mix, out3, part, px, smooth, spot, type Point, type Span } from './ease';

/** Dónde se posa: centro (px del tablero) y giro (grados). */
export interface Perch extends Point {
  r: number;
}
export interface Plan {
  /** Letras que se inflan (centro, en el tablero) y cuándo lo hace cada una. */
  letters: (Point & { at: number })[];
  /** Alrededor de la palabra larga: todos. Después, mientras otras se tachan y se pegan: solo las buenas. */
  first: Perch[];
  second: Perch[];
  /** Ancho de un papelito mientras viaja (px) y alto de la pantalla. */
  size: number;
  tall: number;
  /** Cuándo brincan las letras ya formadas. */
  hop: number;
}

interface Stop extends Perch {
  /** Tamaño contra el que tiene en su lugar final. */
  k: number;
}
interface Leg {
  span: Span;
  /** Cuánto se levanta del tablero a medio camino (px). */
  lift: number;
}
interface Paper {
  leaf: HTMLElement;
  cast: HTMLElement;
  stops: Stop[];
  legs: Leg[];
  /** Trae letra: viaja con el garabato a la vista y se voltea al llegar. */
  code: boolean;
  /** Cuándo da su brinquito final. */
  hop: Span | null;
  /** Las que se pegan quedan levantadas hasta que les cae la cinta. */
  taped: number;
  phase: number;
  shown: string;
}
export interface Flock {
  render(beat: number): void;
  dispose(): void;
}

/** Cuándo empieza y cuánto dura cada tramo, y cuánto espera cada papel al anterior (en momentos). */
const BORN = { after: 0.06, long: 0.34 } as const;
const TO_SECOND = { from: 1, long: 0.74, step: 0.04 } as const;
const TO_CODE = { from: 4, long: 0.86, step: 0.085 } as const;
/** Cuándo cae la cinta de los que se pegan. */
export const TAPED = [3.42, 3.68] as const;
const LOOSE = 0.42;
const TAU = Math.PI * 2;

export function makeFlock(ideas: HTMLElement[], world: HTMLElement, plan: Plan): Flock {
  const count = { code: 0, stick: 0 };
  const papers = [...ideas]
    .sort((a, b) => Number(a.dataset.n) - Number(b.dataset.n))
    .map((el, n): Paper => {
      const leaf = el.querySelector<HTMLElement>('.mo-leaf');
      const cast = el.querySelector<HTMLElement>('.mo-cast');
      if (!leaf || !cast) throw new Error('A un papelito le falta una parte');
      const { fate } = el.dataset;
      const code = fate === 'code';
      const corner = spot(el, world);
      const home: Stop = {
        x: corner.x + el.offsetWidth / 2,
        y: corner.y + el.offsetHeight / 2,
        r: Number.parseFloat(getComputedStyle(el).getPropertyValue('--r')) || 0,
        k: 1,
      };
      const k = plan.size / el.offsetWidth;
      const from =
        plan.letters[Math.min(plan.letters.length - 1, Math.floor((n * plan.letters.length) / ideas.length))];
      const start = from.at + BORN.after;
      const stops: Stop[] = [
        { x: from.x, y: from.y, r: n % 2 ? 40 : -40, k: k * 0.3 },
        { ...plan.first[n % plan.first.length], k },
      ];
      const away = TO_SECOND.from + n * TO_SECOND.step;
      const legs: Leg[] = [
        { span: [start, start + BORN.long], lift: plan.tall * 0.3 },
        { span: [away, away + TO_SECOND.long], lift: plan.tall * (n % 2 ? 0.2 : -0.1) },
      ];
      let taped = 0;
      let hop: Span | null = null;
      if (code) {
        const i = count.code++;
        const go = TO_CODE.from + i * TO_CODE.step;
        stops.push({ ...plan.second[i % plan.second.length], k }, home);
        legs.push({ span: [go, go + TO_CODE.long], lift: plan.tall * (i % 2 ? 0.16 : 0.3) });
        hop = [plan.hop + i * 0.04, plan.hop + i * 0.04 + 0.24];
      } else {
        stops.push(home);
        if (fate === 'stick') taped = TAPED[count.stick++] ?? TAPED[0];
      }
      return { leaf, cast, stops, legs, code, hop, taped, phase: n * 0.37, shown: '' };
    });

  const put = (p: Paper, at: Stop, height: number, tip: Point, turned: number) => {
    const home = p.stops[p.stops.length - 1];
    const [dx, dy] = [at.x - home.x, at.y - home.y];
    const lean = turned + tip.y;
    const k = at.k * (1 + 0.16 * height);
    p.leaf.style.transform =
      `translate3d(${px(dx)},${px(dy)},0) perspective(900px) rotate(${deg(at.r)}) ` +
      `rotateX(${deg(tip.x)}) rotateY(${deg(lean)}) scale(${k.toFixed(3)})`;
    // La sombra se queda en el tablero: se aparta y se aclara conforme el papel sube.
    const wide = Math.max(0.2, Math.abs(Math.cos((lean * Math.PI) / 180)));
    p.cast.style.transform =
      `translate3d(${px(dx - 34 * height)},${px(dy + 52 * height)},0) rotate(${deg(at.r)}) ` +
      `scale(${(k * wide).toFixed(3)},${k.toFixed(3)})`;
    p.cast.style.opacity = (1 - 0.6 * height).toFixed(2);
  };

  return {
    render(beat) {
      for (const p of papers) {
        const i = p.legs.findIndex(({ span }) => beat < span[1]);
        const leg = i < 0 ? null : p.legs[i];
        const flying = leg !== null && beat > leg.span[0];
        const settled = `${i < 0 ? p.legs.length : i}`;
        const hangs = p.taped && beat < p.taped;
        const hops = p.hop !== null && beat > p.hop[0] && beat < p.hop[1];
        // Los que ya se posaron no se vuelven a tocar.
        if (!flying && !(hangs && i < 0) && !hops && p.shown === settled) continue;
        p.shown = flying || hangs || hops ? '' : settled;
        const born = beat > p.legs[0].span[0];
        p.leaf.style.visibility = p.cast.style.visibility = born ? 'visible' : 'hidden';
        if (!born) continue;
        const back = p.code ? 180 : 0;
        if (hops && p.hop) {
          const up = Math.sin(Math.PI * part(beat, p.hop));
          const home = p.stops[p.stops.length - 1];
          put(
            p,
            { ...home, y: home.y - up * 0.2 * p.leaf.offsetHeight, r: up * 5 * (p.phase % 2 < 1 ? 1 : -1) },
            up * 0.4,
            { x: up * 16, y: 0 },
            0,
          );
          continue;
        }
        if (!flying) {
          const at = p.stops[i < 0 ? p.stops.length - 1 : i];
          const last = i < 0;
          const loose = last && hangs ? LOOSE * (1 - part(beat, [p.taped - 0.1, p.taped]) ** 2) : 0;
          const sway = loose * Math.sin(beat * 6 + p.phase * TAU);
          put(p, { ...at, r: at.r + sway * 14 }, loose, { x: sway * 22, y: sway * 26 }, last ? 0 : back);
          continue;
        }
        const t = part(beat, leg.span);
        const [a, b] = [p.stops[i], p.stops[i + 1]];
        const air = Math.sin(Math.PI * t);
        const e = i ? smooth(t) : t;
        const wave = (f: number) => Math.sin(TAU * (t * f + p.phase)) * air;
        const at: Stop = {
          x: mix(a.x, b.x, e),
          y: mix(a.y, b.y, i ? e : t * t) - leg.lift * air,
          r: mix(a.r, b.r, e) + 15 * wave(1.1),
          k: mix(a.k, b.k, i ? e : out3(clamp01(t * 1.7))),
        };
        const home = p.code && i === p.legs.length - 1;
        const flip = home ? 180 * (1 - smooth(clamp01((t - 0.4) / 0.55))) : back;
        put(p, at, air * (i ? 1 : 0.8), { x: 30 * wave(0.9), y: 38 * wave(1.3) }, flip);
      }
    },
    dispose() {
      for (const { leaf, cast } of papers) {
        leaf.removeAttribute('style');
        cast.removeAttribute('style');
      }
    },
  };
}
