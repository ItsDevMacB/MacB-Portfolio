import gsap from 'gsap';
import { PENCIL } from '../../../data/work-desk';
import { clamp01, offsetIn, type Prop } from './shared';

/** El render son tres tramos (work-desk.css): punta, cuerpo y casquillo con goma. Lo que ocupa el cuerpo, en partes del largo. */
const BODY = 0.65;
/** Cuadros del giro: el lápiz da un sexto de vuelta en ellos. */
const FRAMES = 6;

export interface PencilSheet {
  flip: readonly [number, number];
  t0: number;
  strokes: SVGPathElement[];
  each: number;
  canvas: HTMLElement | null;
}
interface Pose {
  x: number;
  y: number;
  r: number;
  lift: number;
}

/**
 * El lápiz (Work.astro, .wd-pencil; va encima de la agenda). Su estado es una función del avance del recorrido, así
 * que al subir se deshace solo. Por cada hoja:
 * 1. Mientras la hoja se voltea, se saca punta: entra al sacapuntas, gira sobre su eje (las caras del hexágono se
 *    recorren) y sale más corto. Las virutas las suelta buildDesk.
 * 2. Se levanta (su sombra se separa) y va al primer trazo del boceto.
 * 3. Traza el boceto: la punta sigue cada trazo en el mismo cuadro en que se dibuja; entre trazos se levanta poquito.
 * 4. Regresa junto al sacapuntas.
 * Todo con transform; las medidas (dónde queda cada hoja en la mesa) se toman al montar y en cada refresh.
 */
export function makePencil(work: HTMLElement, pad: HTMLElement, padR: number, sheets: PencilSheet[]): Prop | null {
  const box = work.querySelector<HTMLElement>('.wd-pencil');
  const sticky = work.querySelector<HTMLElement>('.work-sticky');
  const sharp = work.querySelector<HTMLElement>('.wd-sharp');
  const pc = box?.querySelector<HTMLElement>('.wd-pc');
  const sh = box?.querySelector<HTMLElement>('.wd-pc-sh');
  const tip = box?.querySelector<HTMLElement>('.pc-tip');
  const body = box?.querySelector<HTMLElement>('.pc-body');
  const back = box?.querySelector<HTMLElement>('.pc-back');
  if (!box || !sticky || !sharp || !pc || !sh || !tip || !body || !back) return null;
  // Giro del lápiz acostado y al dibujar (la punta hacia abajo a la izquierda, como en una mano derecha). IN es lo
  // que recorre al meterlo al sacapuntas; PAST, lo que entra la punta.
  const REST_R = -6;
  const DRAW_R = -34;
  const IN = 26;
  const PAST = 9;
  const io = gsap.parseEase('power2.inOut');
  const dr = gsap.parseEase('power1.inOut');
  let L = 1;
  let hole = { x: 0, y: 0 };
  let maps: (DOMMatrix | null)[] = [];
  let pts: Float32Array[][] = [];
  let last = '';
  const dir = (r: number) => ({ x: Math.cos((r * Math.PI) / 180), y: Math.sin((r * Math.PI) / 180) });
  const rest = (): Pose => {
    const a = dir(REST_R);
    return { x: hole.x + a.x * (IN - PAST), y: hole.y + a.y * (IN - PAST), r: REST_R, lift: 0 };
  };
  /** Dónde va la punta a la fracción f del trazo j de la hoja k (interpolando las muestras de measure). */
  const at = (k: number, j: number, f: number, wob = 0): Pose => {
    const a = pts[k][j];
    const n = a.length / 2 - 1;
    const t = clamp01(f) * n;
    const i = Math.min(n - 1, Math.floor(t));
    const e = t - i;
    const x = a[i * 2] + (a[i * 2 + 2] - a[i * 2]) * e;
    const y = a[i * 2 + 1] + (a[i * 2 + 3] - a[i * 2 + 1]) * e;
    const m = (maps[k] as DOMMatrix).transformPoint(new DOMPoint(x, y));
    return { x: m.x, y: m.y, r: DRAW_R + wob, lift: 0 };
  };
  const mix = (A: Pose, B: Pose, f: number, hop: number): Pose => {
    const e = io(clamp01(f));
    return {
      x: A.x + (B.x - A.x) * e,
      y: A.y + (B.y - A.y) * e,
      r: A.r + (B.r - A.r) * e,
      lift: Math.sin(Math.PI * clamp01(f)) * hop,
    };
  };

  const measure = (): void => {
    L = pc.offsetWidth || 1;
    const o = offsetIn(sharp, sticky);
    hole = { x: o.x + sharp.offsetWidth * 0.95, y: o.y + sharp.offsetHeight * 0.53 };
    const po = offsetIn(pad, sticky);
    const w = pad.offsetWidth;
    const h = pad.offsetHeight;
    // La agenda gira un poco sobre su centro (padR): el boceto se lleva a la mesa con ese mismo giro.
    const m = new DOMMatrix()
      .translateSelf(po.x + w / 2, po.y + h / 2)
      .rotateSelf(padR)
      .translateSelf(-w / 2, -h / 2);
    maps = sheets.map((s) => {
      const c = s.canvas;
      if (!c || !s.strokes.length || (parseFloat(getComputedStyle(c).zoom) || 1) !== 1) return null;
      const co = offsetIn(c, pad);
      return m.translate(co.x, co.y).scale(c.offsetWidth / 640, c.offsetHeight / 560);
    });
    // Cada trazo, muestreado cada ~3 px. Preguntarle al SVG a media animación (getPointAtLength) obliga a
    // recalcular estilos en cada cuadro; así la punta solo interpola.
    pts = sheets.map((s) =>
      s.strokes.map((path) => {
        const len = path.getTotalLength();
        const n = Math.max(8, Math.ceil(len / 3));
        const a = new Float32Array((n + 1) * 2);
        for (let i = 0; i <= n; i++) {
          const q = path.getPointAtLength((len * i) / n);
          a[i * 2] = q.x;
          a[i * 2 + 1] = q.y;
        }
        return a;
      }),
    );
    last = '';
  };

  const apply = (q: Pose, len: number, spin: number, inside: number): void => {
    const s = 1 + q.lift * 0.06;
    pc.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) rotate(${q.r.toFixed(2)}deg) scale(${s.toFixed(3)})`;
    // La sombra mide lo que mide el lápiz y, cuando se levanta, se separa hacia abajo a la izquierda y se abre.
    const frac = 1 - BODY * (1 - len);
    sh.style.transform = `translate(${(q.x - 2 - q.lift * 18).toFixed(1)}px,${(q.y + 4 + q.lift * 26).toFixed(1)}px) rotate(${q.r.toFixed(2)}deg) scale(${(frac * s).toFixed(3)},${(1 + q.lift * 0.6).toFixed(3)})`;
    sh.style.opacity = (0.85 - q.lift * 0.5).toFixed(3);
    const key = `${len.toFixed(4)}|${spin.toFixed(3)}|${inside.toFixed(1)}`;
    if (key === last) return;
    last = key;
    // Más corto: la parte de atrás (casquillo y goma) se recorre y el cuerpo se encoge desde el corte de la madera.
    body.style.transform = `scaleX(${len.toFixed(4)})`;
    back.style.transform = `translateX(${(-BODY * L * (1 - len)).toFixed(2)}px)`;
    // Gira sobre su eje: seis cuadros por cara, y un hexágono se ve igual cada sexto de vuelta.
    const row = `${(Math.floor(((spin * 6) % 1) * FRAMES) / (FRAMES - 1)) * 100}%`;
    tip.style.backgroundPositionY = row;
    body.style.backgroundPositionY = row;
    // Dentro del sacapuntas no se ve la punta.
    pc.style.clipPath = inside > 0.05 ? `inset(-40% -10% -40% ${inside.toFixed(1)}px)` : '';
  };

  const render = (p: number): void => {
    let k = -1;
    sheets.forEach((s, i) => {
      if (p >= s.flip[0] + (s.flip[1] - s.flip[0]) * 0.1) k = i;
    });
    let len: number = k < 0 ? PENCIL[0] : PENCIL[k + 1];
    let spin = 0;
    let inside = 0;
    let pose = rest();
    if (k >= 0) {
      const s = sheets[k];
      const [a, b] = s.flip;
      const d = b - a;
      const s0 = a + d * 0.1;
      const s1 = a + d * 0.55;
      const n = s.strokes.length;
      const tEnd = s.t0 + n * s.each;
      if (p < s1) {
        // 1 · Sacar punta: entra, gira tres vueltas (y se acorta) y sale.
        const f = (p - s0) / (s1 - s0);
        const push = f < 0.16 ? io(f / 0.16) : f > 0.84 ? io((1 - f) / 0.16) : 1;
        const g = clamp01((f - 0.16) / 0.68);
        const ax = dir(REST_R);
        pose = { ...pose, x: pose.x - ax.x * IN * push, y: pose.y - ax.y * IN * push };
        inside = Math.max(0, IN * push - (IN - PAST));
        spin = g * 3;
        len = PENCIL[k] + (PENCIL[k + 1] - PENCIL[k]) * g;
      } else if (maps[k] && n) {
        if (p < s.t0) {
          // 2 · Se levanta y va al primer trazo.
          pose = mix(rest(), at(k, 0, 0), (p - s1) / (s.t0 - s1), 1);
        } else if (p < tEnd) {
          // 3 · Traza: la punta va donde va el trazo (misma curva que drawSVG en buildSheet).
          const j = Math.min(n - 1, Math.floor((p - s.t0) / s.each));
          const f = (p - s.t0 - j * s.each) / s.each;
          if (f < 0.8 || j === n - 1) {
            const g = dr(clamp01(f / 0.8));
            pose = at(k, j, g, Math.sin(g * Math.PI) * 4);
          } else {
            pose = mix(at(k, j, 1), at(k, j + 1, 0), (f - 0.8) / 0.2, 0.45);
          }
        } else if (p < tEnd + 0.03) {
          // 4 · Regresa a la mesa.
          pose = mix(at(k, n - 1, 1), rest(), (p - tEnd) / 0.03, 1);
        }
      }
    }
    apply(pose, len, spin, inside);
    box.classList.add('is-on');
  };

  const reset = (): void => {
    box.classList.remove('is-on');
    [pc, sh, tip, body, back].forEach((el) => el.removeAttribute('style'));
  };
  return { measure, render, reset };
}
