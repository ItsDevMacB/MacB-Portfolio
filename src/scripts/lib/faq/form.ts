// La pluma llena la solicitud de empleo: cada renglón se escribe cuando llega a media pantalla y, si la persona regresa, se desescribe.
// Todo sale de un solo número, el trazo recorrido en px, así que ir y volver da lo mismo. El scroll solo manda a la pluma a terminar una
// casilla: nunca se queda una palabra a medias. Sin escena, la hoja ya está escrita y la pluma descansa abajo (job-form.css).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SIGNATURE } from '../../../data/logo';
import { back, clamp01, deg, mix, px, smooth, type Point } from '../moment/ease';

/** Un trazo: ocupa un tramo del recorrido, dice dónde anda la punta y cómo se ve la tinta a esa altura. */
interface Stroke {
  from: number;
  to: number;
  tip: (t: number) => Point;
  ink: (t: number) => void;
}

/** Trazo por segundo, y lo más y lo menos que puede tardar una casilla. */
const PACE = 980;
const QUICK = 0.2;
const SLOW = 1;
/** Una casilla se llena cuando llega a esta altura de la pantalla. */
const LINE = 0.64;
/** Recorrido sin tinta: entre palabras, entre casillas y de vuelta a descansar. */
const HOP = 12;
const JUMP = 90;
const HOME = 260;
const CROSS = 26;
const SIGN = 300;
const STAMP = 150;
/** El eje de la pluma en su render. */
const AXIS = 41;
/** Inclinación al escribir (0: acostada en el papel). La sombra se corre según lo alto que ande la pluma. */
const TILT = (50 * Math.PI) / 180;
const LIGHT: Point = { x: -0.5, y: 0.52 };
const REST_TURN = -37;
const rad = (d: number): number => (d * Math.PI) / 180;

export function initForm(form: HTMLElement): () => void {
  const need = <T extends Element = HTMLElement>(sel: string): T => {
    const el = form.querySelector<T>(sel);
    if (!el) throw new Error(`Falta ${sel} en la solicitud`);
    return el;
  };
  const pen = need('.jf-pen');
  const body = need('.jf-pen-b');
  const shade = need('.jf-pen-sh');
  const stamp = need('.jf-stamp');
  const cells = Array.from(form.querySelectorAll<HTMLElement>('.jf-cell'));

  let strokes: Stroke[] = [];
  /** Hasta dónde llega cada casilla en el recorrido, y a qué altura de la hoja está. */
  let ends: { at: number; top: number }[] = [];
  let total = 0;
  let rest: Point = { x: 0, y: 0 };
  let small = 1;

  /** Mide la hoja y arma el recorrido completo de la pluma. */
  function plan(): void {
    const at = form.getBoundingClientRect();
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - at.left, y: r.top - at.top, w: r.width, h: r.height };
    };
    rest = { x: pen.offsetLeft, y: pen.offsetTop };
    small = Number.parseFloat(getComputedStyle(pen).scale) || 1;
    strokes = [];
    ends = [];
    let s = HOME;
    const add = (long: number, tip: Stroke['tip'], ink: Stroke['ink']) => {
      strokes.push({ from: s, to: s + long, tip, ink });
      s += long;
    };
    for (const cell of cells) {
      for (const word of cell.querySelectorAll<HTMLElement>('.jf-w')) {
        const b = box(word);
        const base = b.y + b.h * 0.7;
        add(
          Math.max(18, b.w),
          // La punta sube y baja como al escribir; el largo de la palabra decide cuántas letras.
          (t) => ({ x: b.x + b.w * t, y: base - Math.abs(Math.sin(t * b.w * 0.26)) * b.h * 0.26 }),
          (t) => {
            word.style.opacity = t > 0 ? '' : '0';
            word.style.clipPath = t > 0 && t < 1 ? `inset(-20% ${((1 - t) * 100).toFixed(1)}% -30% -6%)` : '';
          },
        );
        s += HOP;
      }
      for (const mark of cell.querySelectorAll<SVGElement>('.jf-box svg')) {
        const b = box(mark);
        const u = b.w / 24;
        const lines = [
          [4, 3.5, 21, 21.5],
          [20.5, 2.5, 3, 21],
        ] as const;
        mark.querySelectorAll<SVGPathElement>('path').forEach((path, i) => {
          const [x0, y0, x1, y1] = lines[i % 2];
          path.style.strokeDasharray = '1 1';
          add(
            CROSS,
            (t) => ({ x: b.x + mix(x0, x1, t) * u, y: b.y + mix(y0, y1, t) * u }),
            (t) => {
              path.style.visibility = t > 0 ? '' : 'hidden';
              path.style.strokeDashoffset = (1 - t).toFixed(3);
            },
          );
          s += HOP;
        });
      }
      const sign = cell.querySelector<SVGSVGElement>('.jf-sign');
      if (sign) signature(sign, box(sign), add, () => (s += HOP));
      s += JUMP - HOP;
      ends.push({ at: s - JUMP, top: box(cell).y });
    }
    // Ya firmada, cae el sello y la pluma se acuesta.
    const last = ends[ends.length - 1];
    const hold = strokes[strokes.length - 1].tip(1);
    s = last.at;
    add(
      STAMP,
      () => hold,
      (t) => {
        stamp.style.opacity = clamp01(t * 3).toFixed(2);
        stamp.style.transform = `scale(${mix(1.7, 1, back(t, 1.4)).toFixed(3)})`;
      },
    );
    last.at = s + HOME;
    total = last.at;
  }

  /** La firma, trazo por trazo, a la velocidad de su largo. */
  function signature(
    sign: SVGSVGElement,
    b: { x: number; y: number; w: number; h: number },
    add: (long: number, tip: Stroke['tip'], ink: Stroke['ink']) => void,
    gap: () => void,
  ): void {
    const [, , vw, vh] = SIGNATURE.vb.split(' ').map(Number);
    const u = Math.min(b.w / vw, b.h / vh);
    const left = b.x + (b.w - vw * u) / 2;
    const top = b.y + (b.h - vh * u) / 2;
    const paths = Array.from(sign.querySelectorAll('path'));
    const longs = paths.map((p) => p.getTotalLength());
    const all = longs.reduce((a, l) => a + l, 0);
    paths.forEach((path, i) => {
      const long = longs[i];
      const flip = path.hasAttribute('data-rev');
      path.style.strokeDasharray = `${long} ${long}`;
      add(
        Math.max(10, (SIGN * long) / all),
        (t) => {
          const q = path.getPointAtLength(long * (flip ? 1 - t : t));
          return { x: left + q.x * u, y: top + q.y * u };
        },
        (t) => {
          path.style.visibility = t > 0 ? '' : 'hidden';
          path.style.strokeDashoffset = ((flip ? -1 : 1) * long * (1 - t)).toFixed(1);
        },
      );
      gap();
    });
  }

  /** La pluma con la punta en un punto de la hoja. `lay`: 1 acostada, 0 escribiendo; `up`: px sobre el papel. */
  function hold(tip: Point, lay: number, up: number, sway: number): void {
    const turn = rad(AXIS + mix(sway, REST_TURN, lay));
    const tilt = TILT * (1 - lay);
    const run = Math.cos(tilt);
    const rise = Math.sin(tilt);
    // En celular la pluma va reducida, y ese tamaño también encoge lo que se recorre.
    pen.style.transform = `translate(${px((tip.x - rest.x) / small)}, ${px((tip.y - rest.y - up) / small)})`;
    body.style.transform = `rotate(${deg((turn * 180) / Math.PI)}) scaleX(${run.toFixed(3)}) rotate(${-AXIS}deg)`;
    // La sombra del extremo de arriba se aleja; la de la punta toca la punta mientras escribe.
    const sx = Math.cos(turn) * run + LIGHT.x * rise;
    const sy = Math.sin(turn) * run + LIGHT.y * rise;
    const off = up + 6 * lay;
    shade.style.transform =
      `translate(${px((LIGHT.x * off) / small)}, ${px((up + LIGHT.y * off) / small)}) ` +
      `rotate(${deg((Math.atan2(sy, sx) * 180) / Math.PI)}) scaleX(${Math.hypot(sx, sy).toFixed(3)}) rotate(${-AXIS}deg)`;
    shade.style.opacity = mix(0.55, 0.8, lay).toFixed(2);
  }

  /** Lo que ya está dibujado: solo se tocan los trazos que cambiaron. */
  let drawn: number[] = [];
  function draw(s: number): void {
    let on = -1;
    strokes.forEach((k, i) => {
      const t = clamp01((s - k.from) / (k.to - k.from));
      if (s >= k.from) on = i;
      if (drawn[i] === t) return;
      drawn[i] = t;
      k.ink(t);
    });
    const now = strokes[on];
    const next = strokes[on + 1];
    if (now && s <= now.to) {
      const sway = Math.sin(s * 0.055) * 3;
      return hold(now.tip(clamp01((s - now.from) / (now.to - now.from))), 0, 0, sway);
    }
    // En el aire: de un trazo al siguiente, o de ida y vuelta a donde descansa.
    const from = now ? now.tip(1) : rest;
    const to = next ? next.tip(0) : rest;
    const a = now ? now.to : 0;
    const b = next ? next.from : total;
    const t = b > a ? clamp01((s - a) / (b - a)) : 1;
    const go = smooth(t);
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const lay = !now ? 1 - smooth(clamp01(t * 1.5)) : !next ? smooth(clamp01((t - 0.34) * 1.52)) : 0;
    hold(
      { x: mix(from.x, to.x, go), y: mix(from.y, to.y, go) },
      lay,
      Math.sin(t * Math.PI) * Math.min(46, 3 + far * 0.13),
      Math.sin(s * 0.055) * 3,
    );
  }

  const st = { s: 0 };
  let tween: gsap.core.Tween | null = null;
  let goal = -1;
  function aim(jump = false): void {
    const line = window.innerHeight * LINE - form.getBoundingClientRect().top;
    let to = 0;
    for (const cell of ends) if (cell.top + 24 <= line) to = cell.at;
    if (to === goal && !jump) return;
    goal = to;
    tween?.kill();
    const far = Math.abs(to - st.s);
    if (jump || !far) {
      st.s = to;
      return draw(to);
    }
    tween = gsap.to(st, {
      s: to,
      duration: gsap.utils.clamp(QUICK, SLOW, far / PACE),
      ease: 'power1.out',
      onUpdate: () => draw(st.s),
    });
  }

  form.classList.add('is-live');
  plan();
  aim(true);
  const watch = ScrollTrigger.create({
    trigger: form,
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: () => aim(),
    onToggle: () => aim(),
    onRefresh: () => {
      plan();
      drawn = [];
      aim(true);
    },
  });

  return () => {
    watch.kill();
    tween?.kill();
    form.classList.remove('is-live');
    const dressed = form.querySelectorAll<HTMLElement | SVGElement>('.jf-w, .jf-box path, .jf-sign path');
    for (const el of [pen, body, shade, stamp, ...dressed]) el.removeAttribute('style');
  };
}
