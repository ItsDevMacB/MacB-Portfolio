// Trabajos: la agenda (components/home/Work.astro, styles/work.css).
//
// La agenda llega sola: cae sobre la mesa, se desliza frenando por la fricción y queda centrada (una vez, con su
// propio tiempo: no depende del scroll). Las piezas del escritorio brincan cuando cae.
// Después, un solo timeline atado al recorrido fijo (#work-track) cuenta lo demás:
//   se abre la tapa → la hoja se arma en capas → la hoja se voltea → la siguiente se arma…
// Cada hoja se arma como se diseña: el lápiz se saca punta, va a la hoja y traza el boceto (la punta sigue cada trazo);
// luego los recortes de papel (se pegan a saltos, en stop-motion), los stickers y al final las notas a mano.
// La tapa (piel o tela sobre cartón) gira rígida sobre el lomo y tiene canto: mientras sube se ve su grosor. Las hojas
// se voltean como papel: la esquina de abajo se levanta y el doblez, curvo, sube por la hoja; lo doblado enseña el
// reverso y le hace sombra a la hoja de abajo. Ya volteadas, la tapa y las hojas se quedan arriba del lomo.
// Solo se animan transform, opacidad, clip-path y el trazo de los bocetos; nada lee el layout en cada cuadro (las
// medidas se toman al montar y en cada refresh de ScrollTrigger). Nunca se cambia la opacidad de una hoja entera.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PENCIL } from '../../data/work-desk';
import { smooth } from './smooth';

/** La agenda cerrada y quieta al inicio del recorrido (mientras termina de llegar). */
const HOLD = 0.06;
/** Vueltas de hoja en el recorrido (0…1): tapa, Sociograma y NoteTify. La última hoja (3K) no se voltea. */
const FLIPS = [
  [HOLD, 0.15],
  [0.355, 0.45],
  [0.665, 0.76],
] as const;
/** Dónde se queda quieta cada hoja ya armada: 0 la tapa, 1 a 3 los proyectos. Pestañas y foco llevan aquí. */
export const REST = [0.02, 0.305, 0.625, 0.93] as const;

/** Duraciones dentro del recorrido (fracción del total). Ver ui-motion-choreography: boceto, papel, stickers, notas. */
const T = {
  sketch: 0.045,
  paper: 0.032,
  paperGap: 0.011,
  ink: 0.034,
  stk: 0.026,
  stkGap: 0.01,
  note: 0.03,
  noteGap: 0.012,
};

const all = <E extends Element = HTMLElement>(scope: ParentNode, sel: string) => [...scope.querySelectorAll<E>(sel)];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/**
 * Inclinación propia de cada pieza (su `rotate` de CSS). GSAP la absorbe en su transform al tocar la rotación:
 * si el tween terminara en 0 todas quedarían derechas. Se lee antes de crear los tweens.
 */
const tilts = (els: Element[]) => els.map((el) => parseFloat(getComputedStyle(el).rotate) || 0);
/** Posición de `el` dentro de `root` (layout, sin transforms): suma la cadena de offsetParent. */
const offsetIn = (el: HTMLElement, root: HTMLElement) => {
  let x = 0;
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== root; n = n.offsetParent as HTMLElement | null) {
    x += n.offsetLeft;
    y += n.offsetTop;
  }
  return { x, y };
};

/**
 * Arma una hoja en capas dentro de `tl`, desde `t0`: boceto → recortes → puntos y tinta → stickers y sello → notas a
 * mano y marcas. `k` estira todas las duraciones (la agenda usa 1; las hojas sueltas, que tienen un timeline propio,
 * más). Devuelve cuándo empieza cada capa y los trazos del boceto (el lápiz los sigue).
 */
function buildSheet(tl: gsap.core.Timeline, scope: Element, t0: number, k = 1) {
  // Solo los trazos que se ven: algunos se ocultan cuando su pieza cambia de lugar (work.css, data-k).
  const sketch = all<SVGPathElement>(scope, '.pg-sketch path').filter((p) => p.getClientRects().length > 0);
  const paper = all(scope, '[data-l="2"]');
  const dots = all(scope, '[data-dot]');
  const ink = all<SVGPathElement>(scope, '.so-ink path');
  const stickers = all(scope, '[data-l="3"]');
  const stamps = all(scope, '[data-stamp]');
  const notes = all(scope, '[data-l="4"]');
  const marks = all<SVGPathElement>(
    scope,
    '.tick path, .nt-check .v, .nt-strike path, .nt-circle path, .kk-map .route',
  );
  const [paperR, stkR] = [tilts(paper), tilts(stickers)];
  const each = sketch.length ? (T.sketch * k) / sketch.length : 0;
  const tPaper = t0 + T.sketch * 0.8 * k;
  const tPaperEnd = tPaper + (T.paper + T.paperGap * Math.max(0, paper.length - 1)) * k;
  const tStk = tPaperEnd - 0.006 * k;
  const tNotes = tStk + T.stk * 0.6 * k;
  const tDots = tPaper + T.paper * 0.7 * k;

  // No todas las hojas tienen todas las capas (NoteTify no lleva nodos ni sello): sin piezas, no hay tween.
  const put = (targets: Element[], from: gsap.TweenVars, to: gsap.TweenVars, at: number) => {
    if (targets.length) tl.fromTo(targets, from, to, at);
  };

  // 1 · El boceto se traza un trazo a la vez, como a lápiz (en la agenda, el lápiz lo va siguiendo).
  put(sketch, { drawSVG: '0%' }, { drawSVG: '100%', duration: each * 0.8, stagger: each, ease: 'power1.inOut' }, t0);
  // 2 · Los recortes se pegan a saltos: llegan grandes y girados, y se asientan en tres cuadros.
  put(
    paper,
    { autoAlpha: 0, scale: 1.16, rotation: (i: number) => paperR[i] + (i % 2 ? 7 : -6), y: -12 },
    {
      autoAlpha: 1,
      scale: 1,
      rotation: (i: number) => paperR[i],
      y: 0,
      duration: T.paper * k,
      ease: 'steps(3)',
      stagger: T.paperGap * k,
    },
    tPaper,
  );
  // Los puntos del sociograma se pegan uno a uno sobre la hoja menta y luego la tinta los une.
  put(
    dots,
    { autoAlpha: 0, scale: 1.7 },
    { autoAlpha: 1, scale: 1, duration: 0.012 * k, ease: 'steps(2)', stagger: 0.0035 * k },
    tDots,
  );
  put(
    ink,
    { drawSVG: '0%' },
    { drawSVG: '100%', duration: T.ink * k, stagger: { amount: T.ink * 0.5 * k }, ease: 'power1.inOut' },
    tDots + 0.019 * k,
  );
  // 3 · Stickers: más brinco (vienen de más arriba). Pegados, ya no se mueven.
  put(
    stickers,
    { autoAlpha: 0, scale: 1.5, rotation: (i: number) => stkR[i] + (i % 2 ? 18 : -22) },
    {
      autoAlpha: 1,
      scale: 1,
      rotation: (i: number) => stkR[i],
      duration: T.stk * k,
      ease: 'steps(3)',
      stagger: T.stkGap * k,
    },
    tStk,
  );
  // El sello cae de golpe.
  put(
    stamps,
    { autoAlpha: 0, scale: 1.8 },
    { autoAlpha: 1, scale: 1, duration: 0.014 * k, ease: 'power4.in' },
    tStk + T.stk * 0.5 * k,
  );
  // 4 · Las notas a mano se escriben de izquierda a derecha.
  put(
    notes,
    { clipPath: 'inset(-30% 102% -30% -4%)' },
    { clipPath: 'inset(-30% -4% -30% -4%)', duration: T.note * k, stagger: T.noteGap * k, ease: 'power1.inOut' },
    tNotes,
  );
  put(
    marks,
    { drawSVG: '0%' },
    { drawSVG: '100%', duration: 0.022 * k, stagger: 0.008 * k, ease: 'power2.out' },
    tNotes + 0.004 * k,
  );

  return { sketch: t0, paper: tPaper, dots: tDots, stk: tStk, strokes: sketch, each };
}

/** Cuándo arranca cada capa de una hoja (lo usa el escritorio para moverse junto con ella). */
type SheetTimes = ReturnType<typeof buildSheet>;

/** ¿Se ve el escritorio alrededor de la agenda? (Solo en pantallas anchas; en tableta se oculta.) */
export function deskShown(work: HTMLElement): boolean {
  const desk = work.querySelector<HTMLElement>('.wk-desk');
  return Boolean(desk && desk.getClientRects().length);
}

/**
 * El escritorio cuenta lo que la hoja no dice. Sus piezas están quietas sobre la mesa y solo cambian durante una
 * vuelta de hoja o junto a su capa:
 * - el pegamento llega tapado; al abrir la agenda salta la tapa y la barra sube a clics;
 * - el block de post-its: en cada vuelta se arranca el de arriba y en el de abajo se dibuja la marca del proyecto;
 * - el abanico aparta la muestra del proyecto que se va (gira sobre su remache) antes del cambio de pestaña;
 * - el sacapuntas suelta virutas mientras el lápiz se saca punta (el lápiz mismo va en makePencil);
 * - las tijeras dan dos tijeretazos y caen los recortes que sobran, con la receta de los recortes de la hoja;
 * - la planilla suelta cada sticker en el mismo cuadro en que se pega en la hoja.
 * Todo va en el timeline de la agenda (scrub): al subir se deshace.
 */
function buildDesk(tl: gsap.core.Timeline, work: HTMLElement, at: SheetTimes[]) {
  const q = <E extends Element = HTMLElement>(sel: string) => all<E>(work, `.wk-desk ${sel}`);
  const chips = q('.wd-chip');
  const blades = q<SVGGElement>('.wd-blade');
  const notes = q('.wd-pn');
  const cap = q<SVGGElement>('.wd-glue-cap');
  const glue = q<SVGGElement>('.wd-glue-tip');
  // En la vuelta i se aparta la muestra que estaba arriba (en el DOM, de abajo arriba: 3K, NoteTify, Sociograma, tapa).
  const FANOUT = [
    [3, 36],
    [2, 24],
    [1, 12],
  ] as const;
  if (blades.length) gsap.set(blades, { svgOrigin: '64 30' });
  // Cada post-it está pegado por su orilla de arriba: se arranca levantando la de abajo.
  if (notes.length) gsap.set(notes, { transformOrigin: '50% 0%', transformPerspective: 520 });

  // El pegamento se destapa mientras se abre la tapa: la tapa salta, cae acostada al lado (con un rebote) y la
  // barra sube en tres clics, como cuando la giras.
  const [a0, b0] = FLIPS[0];
  const d0 = b0 - a0;
  if (cap.length) {
    gsap.set(cap, { svgOrigin: '29 23' });
    tl.fromTo(
      cap,
      { x: 0, y: 0, rotation: 0 },
      { x: 8, y: -22, rotation: -26, duration: d0 * 0.28, ease: 'power2.out' },
      a0 + d0 * 0.12,
    )
      .to(cap, { x: 43, y: 70, rotation: 104, duration: d0 * 0.36, ease: 'power2.in' }, a0 + d0 * 0.4)
      .to(cap, { y: 65, rotation: 100, duration: d0 * 0.07, ease: 'power1.out' }, a0 + d0 * 0.76)
      .to(cap, { y: 70, rotation: 104, duration: d0 * 0.07, ease: 'power1.in' }, a0 + d0 * 0.83);
  }
  if (glue.length) tl.fromTo(glue, { y: 13 }, { y: 0, duration: d0 * 0.3, ease: 'steps(3)' }, a0 + d0 * 0.78);

  FLIPS.forEach(([a, b], i) => {
    const d = b - a;
    const [c, deg] = FANOUT[i];
    // Primero el abanico (mientras la hoja sube), luego cambia la pestaña y al final el post-it.
    if (chips[c])
      tl.fromTo(chips[c], { rotation: 0 }, { rotation: deg, duration: d * 0.42, ease: 'back.out(1.4)' }, a + d * 0.08);
    // Virutas: salen del sacapuntas mientras el lápiz gira dentro (makePencil, del 10 al 55 % de la vuelta).
    const shav = q(`.wd-shav[data-sheet="${i + 1}"]`);
    if (shav.length)
      tl.fromTo(
        shav,
        { autoAlpha: 0, scale: 0.3, rotation: -50 },
        { autoAlpha: 1, scale: 1, rotation: 0, duration: d * 0.1, ease: 'back.out(2.4)', stagger: d * 0.09 },
        a + d * 0.22,
      );
    const top = notes[i];
    const under = notes[i + 1];
    if (!top || !under) return;
    // Se arranca: la orilla de abajo se levanta (el pegamento de arriba aguanta), se desprende y sale volando.
    tl.fromTo(
      top,
      { rotationX: 0, rotation: 0, xPercent: 0, yPercent: 0, autoAlpha: 1 },
      { rotationX: 42, rotation: -5, duration: d * 0.2, ease: 'power1.in' },
      a + d * 0.1,
    ).to(
      top,
      {
        rotationX: 18,
        rotation: -32,
        xPercent: 70,
        yPercent: -95,
        autoAlpha: 0,
        duration: d * 0.28,
        ease: 'power2.in',
      },
      a + d * 0.3,
    );
    // En el de abajo se dibuja la marca del proyecto: tinta, luego el relleno de marcador y los nodos que se pegan.
    const ink = all<SVGPathElement>(under, '.wd-ink');
    const fill = all(under, '.wd-fill');
    const nodes = all(under, '.wd-node');
    tl.fromTo(
      ink,
      { drawSVG: '0%' },
      { drawSVG: '100%', duration: d * 0.3, stagger: { amount: d * 0.16 }, ease: 'power1.inOut' },
      a + d * 0.5,
    );
    if (fill.length)
      tl.fromTo(
        fill,
        { autoAlpha: 0 },
        { autoAlpha: 0.88, duration: d * 0.08, ease: 'steps(2)', stagger: d * 0.03 },
        a + d * 0.86,
      );
    if (nodes.length)
      tl.fromTo(
        nodes,
        { autoAlpha: 0, scale: 1.7, transformOrigin: '50% 50%' },
        { autoAlpha: 1, scale: 1, duration: d * 0.08, ease: 'steps(2)', stagger: d * 0.03 },
        a + d * 0.84,
      );
  });

  at.forEach((t, k) => {
    const first = k === 0;
    const sheet = `[data-sheet="${k + 1}"]`;
    // Dos tijeretazos y caen los sobrantes, igual que se pegan los recortes en la hoja.
    if (blades.length)
      tl.fromTo(
        blades,
        { rotation: 0 },
        {
          rotation: (i: number) => (i ? -9 : 9),
          duration: 0.006,
          ease: 'steps(1)',
          repeat: 3,
          yoyo: true,
          immediateRender: first,
        },
        t.paper - 0.008,
      );
    const scraps = q(`.wd-scrap${sheet}`);
    if (scraps.length) {
      const r = tilts(scraps);
      tl.fromTo(
        scraps,
        { autoAlpha: 0, scale: 1.16, rotation: (i: number) => r[i] + (i % 2 ? 7 : -6), y: -12 },
        {
          autoAlpha: 1,
          scale: 1,
          rotation: (i: number) => r[i],
          y: 0,
          duration: T.paper,
          ease: 'steps(3)',
          stagger: T.paperGap,
        },
        t.paper,
      );
    }
  });

  // La planilla: cada sticker sale hacia la cámara (crece y se va) en el cuadro en que en la hoja llega desde ella.
  const peel = (k: number, t0: number, dur: number, gap: number, n: number, s: number) => {
    const els = q(`.wd-peel[data-peel="${k}"]`);
    if (els.length)
      tl.fromTo(
        els,
        { autoAlpha: 1, scale: 1, rotation: 0, y: 0 },
        {
          autoAlpha: 0,
          scale: s,
          rotation: (i: number) => (i % 2 ? 18 : -22),
          y: -10,
          duration: dur,
          ease: `steps(${n})`,
          stagger: gap,
        },
        t0,
      );
  };
  if (at[0]) peel(1, at[0].dots, 0.012, 0.01, 2, 1.7); // puntos adhesivos (como los nodos de la hoja)
  if (at[1]) peel(2, at[1].stk, T.stk, T.stkGap, 3, 1.5); // el + y el rayo (mismo orden que .nt-fab y .nt-bolt)
  if (at[2]) peel(3, at[2].stk, T.stk, T.stkGap, 3, 1.5); // la computadora y la estrellita (como .kk-pc y .kk-star)
}

// ==================================================================== Lápiz
interface PencilSheet {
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
function makePencil(work: HTMLElement, pad: HTMLElement, padR: number, sheets: PencilSheet[]) {
  const box = work.querySelector<HTMLElement>('.wd-pencil');
  const sticky = work.querySelector<HTMLElement>('.work-sticky');
  const sharp = work.querySelector<HTMLElement>('.wd-sharp');
  const pc = box?.querySelector<HTMLElement>('.wd-pc');
  const sh = box?.querySelector<HTMLElement>('.wd-pc-sh');
  const back = box?.querySelector<SVGGElement>('.pc-back');
  const body = box?.querySelector<SVGGElement>('.pc-body');
  const facets = box?.querySelector<SVGGElement>('.pc-facets');
  const print = box?.querySelector<SVGElement>('.pc-print');
  const cut = box?.querySelector<SVGRectElement>('.pc-cut');
  if (!box || !sticky || !sharp || !pc || !sh || !back || !body || !facets || !cut) return null;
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

  const measure = () => {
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

  const apply = (q: Pose, len: number, spin: number, inside: number) => {
    const s = 1 + q.lift * 0.06;
    pc.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) rotate(${q.r.toFixed(2)}deg) scale(${s.toFixed(3)})`;
    // La sombra mide lo que mide el lápiz y se separa (y se abre) cuando se levanta.
    const frac = (93 + 199 * len) / 292;
    sh.style.transform = `translate(${(q.x + 3 + q.lift * 18).toFixed(1)}px,${(q.y + 5 + q.lift * 26).toFixed(1)}px) rotate(${q.r.toFixed(2)}deg) scale(${(frac * s).toFixed(3)},${(1 + q.lift * 0.6).toFixed(3)})`;
    sh.style.opacity = (0.85 - q.lift * 0.5).toFixed(3);
    const key = `${len.toFixed(4)}|${spin.toFixed(3)}|${inside.toFixed(1)}`;
    if (key === last) return;
    last = key;
    // Más corto: la parte de atrás (casquillo y goma) se recorre y el cuerpo se encoge desde el corte de la madera.
    body.setAttribute('transform', `matrix(${len.toFixed(4)} 0 0 1 ${(50 * (1 - len)).toFixed(2)} 0)`);
    back.setAttribute('transform', `translate(${(-199 * (1 - len)).toFixed(2)} 0)`);
    // Gira sobre su eje: las caras pasan de arriba abajo (un hexágono enseña tres a la vez).
    const o = (spin * 44) % 22;
    facets.setAttribute('transform', `translate(0 ${(-o).toFixed(2)})`);
    if (print) print.style.opacity = Math.max(0, Math.cos((o / 22) * Math.PI * 2)).toFixed(2);
    // Dentro del sacapuntas no se ve la punta.
    cut.setAttribute('x', ((inside * 292) / L).toFixed(2));
  };

  const render = (p: number) => {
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

  const reset = () => {
    box.classList.remove('is-on');
    pc.style.transform = '';
    sh.style.transform = '';
    sh.style.opacity = '';
    [body, back, facets].forEach((g) => g.removeAttribute('transform'));
    cut.setAttribute('x', '0');
    if (print) print.style.opacity = '';
  };
  return { measure, render, reset };
}

// ==================================================================== Hojas que se doblan
interface Pt {
  x: number;
  y: number;
  f?: number;
}
interface Curl {
  pg: HTMLElement;
  front: HTMLElement;
  back: HTMLElement;
  roll: HTMLElement | null;
  lift: HTMLElement | null;
  curl: HTMLElement | null;
  cast: HTMLElement | null;
  a: number;
  b: number;
  z: number;
  u: number;
}

/**
 * Corta el polígono `poly` con la recta que pasa por `P` (normal n): se queda con el lado `sign` (Sutherland–
 * Hodgman). Los puntos nuevos, sobre la recta, llevan la marca `f = tag`; los demás conservan la suya.
 */
function half(poly: Pt[], P: Pt, nx: number, ny: number, sign: 1 | -1, tag = 1): Pt[] {
  const out: Pt[] = [];
  const side = (v: Pt) => ((v.x - P.x) * nx + (v.y - P.y) * ny) * sign;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, f: tag });
    }
  }
  return out;
}

/** El polígono como clip-path; el tramo sobre la recta `tag` va curvo (control a (cx, cy) de su punto medio). */
function curvedPath(poly: Pt[], cx: number, cy: number, tag = 1): string {
  const n = poly.length;
  const r = (v: number) => v.toFixed(1);
  let d = `M${r(poly[0].x)} ${r(poly[0].y)}`;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a.f === tag && b.f === tag && (cx || cy))
      d += `Q${r((a.x + b.x) / 2 + cx)} ${r((a.y + b.y) / 2 + cy)} ${r(b.x)} ${r(b.y)}`;
    else if (i < n - 1) d += `L${r(b.x)} ${r(b.y)}`;
  }
  return `path('${d}Z')`;
}

/**
 * La hoja (sin voltear) en pantalla: la recta d = πr (d, distancia al doblez L) cae sobre L y la normal se escala por
 * −c. c = 1 es el reflejo de un doblez acostado; c < 1, papel visto de lado (el rollo o lo que va de pie).
 */
function foldMatrix(nx: number, ny: number, pn: number, r: number, c: number): string {
  const e = 1 + c;
  const t = e * pn + c * Math.PI * r;
  return `matrix(${(1 - e * nx * nx).toFixed(5)}, ${(-e * nx * ny).toFixed(5)}, ${(-e * nx * ny).toFixed(5)}, ${(1 - e * ny * ny).toFixed(5)}, ${(t * nx).toFixed(2)}, ${(t * ny).toFixed(2)})`;
}

/** Ángulo del doblez al empezar (la esquina se levanta en diagonal); llega a 0 cuando la hoja queda acostada arriba. */
const BETA = 0.7;
/** Radio del rollo a media vuelta, como fracción del lado corto de la hoja. */
const ROLL = 0.08;
/** Cuánto se para la hoja a media vuelta (1 − su escorzo visto desde arriba). */
const LIFT = 0.5;
/** El medio cilindro de arriba (πr/2 de papel) cabe en r de pantalla. */
const ROLL_C = 2 / Math.PI;
const sineIO = gsap.parseEase('sine.inOut');

/**
 * Vuelta de una hoja en 2D, vista desde arriba. Lo levantado se enrolla en un cilindro de radio r que rueda hacia el
 * lomo; r crece a media vuelta y vuelve a 0 cuando la hoja se acuesta arriba.
 * - El doblez L es donde el papel deja de estar plano: pasa por la orilla derecha a la altura yR y baja hacia la
 *   izquierda con ángulo β. La cara se recorta a su lado plano.
 * - El rollo (.pg-roll) es la mitad de arriba del cilindro: el reverso, de L a L + r, con el papel apretado hacia la
 *   orilla. Es más gordo a la mitad, donde hay más papel levantado: su orilla va curva.
 * - Lo que pasa de media vuelta (d > πr) es el resto de la hoja (.pg-rev): reflejado sobre L, de pie a media vuelta
 *   (escorzado y en sombra, .pg-lift) y acostándose hasta quedar plano arriba del lomo.
 * - .pg-curl sombrea el rollo (más oscuro hacia la orilla, donde el papel ya va de canto) y .pg-cast es la sombra del
 *   rollo y de la hoja parada sobre la hoja de abajo. Las dos se estiran con r.
 * La esquina nunca jala el lomo: con yR ≥ 0 y β ≥ 0 ningún punto del lomo (y = 0) queda del lado levantado.
 */
function renderCurl(c: Curl, p: number, W: number, H: number) {
  const u = sineIO(clamp01((p - c.a) / (c.b - c.a)));
  if (u === c.u) return;
  c.u = u;
  c.pg.classList.toggle('is-turning', u > 0.0005 && u < 0.9995);
  c.pg.style.zIndex = u > 0 ? String(10 + c.z) : '';
  const fx = (op: number) => {
    if (c.curl) c.curl.style.opacity = op.toFixed(3);
    if (c.cast) c.cast.style.opacity = op.toFixed(3);
    if (c.lift) c.lift.style.opacity = (op ? Math.pow(Math.sin(Math.PI * u), 1.1) : 0).toFixed(3);
  };
  const roll = (on: boolean) => {
    if (c.roll) c.roll.style.visibility = on ? 'visible' : '';
  };
  if (u <= 0.0005) {
    c.front.style.clipPath = '';
    c.back.style.visibility = '';
    roll(false);
    fx(0);
    return;
  }
  c.back.style.visibility = 'visible';
  if (u >= 0.9995) {
    // Volteada: acostada arriba del lomo, enseñando el reverso. La cara (sus enlaces siguen en el orden del teclado:
    // el foco regresa la agenda a esa hoja) no se ve.
    c.front.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
    c.back.style.clipPath = '';
    c.back.style.transform = 'matrix(1, 0, 0, -1, 0, 0)';
    roll(false);
    fx(0);
    return;
  }
  const P = { x: W, y: H * (1 - u) };
  const beta = BETA * Math.pow(1 - u, 4);
  const nx = Math.sin(beta);
  const ny = Math.cos(beta);
  const pn = P.x * nx + P.y * ny;
  const rect = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H },
    { x: 0, y: H },
  ];
  const flat = half(rect, P, nx, ny, -1);
  const ends = flat.filter((v) => v.f);
  // Lo más hondo de lo levantado: el rollo nunca es más grueso de lo que alcanza a enrollar.
  const dMax = Math.max(...rect.map((v) => v.x * nx + v.y * ny - pn));
  if (ends.length < 2 || dMax <= 0) return;
  const wave = Math.sin(Math.PI * u);
  const r = Math.min(ROLL * Math.min(W, H) * Math.pow(wave, 0.6), (dMax * 0.8) / Math.PI);
  const stand = 1 - LIFT * Math.pow(wave, 1.1);
  const fat = r * 0.3;
  const at = (d: number): Pt => ({ x: P.x + nx * d, y: P.y + ny * d });
  const top = Math.PI * r;
  const crest = top / 2;
  const rest = half(rect, at(top), nx, ny, 1);
  // El rollo: de su orilla (d = πr/2, marca 1, curva) a su cresta (d = πr, marca 2), 1.5 px encima de lo demás.
  const band = half(half(rect, at(crest), nx, ny, 1, 1), at(top + 1.5 / ROLL_C), nx, ny, -1, 2);
  if (rest.length < 3) return;
  c.front.style.clipPath = curvedPath(flat, 0, 0);
  c.back.style.clipPath = curvedPath(rest, 0, 0);
  c.back.style.transform = foldMatrix(nx, ny, pn, r, stand);
  if (c.roll && band.length >= 3) {
    const b = (2 * fat) / ROLL_C;
    c.roll.style.clipPath = curvedPath(band, -nx * b, -ny * b, 1);
    c.roll.style.transform = foldMatrix(nx, ny, pn, r, ROLL_C);
    roll(true);
  } else roll(false);
  // Las tiras van a lo largo del doblez (eje x = el doblez, eje y = la normal, de `off` a `off + w`; miden 100 px de
  // alto en el CSS).
  const mx = (ends[0].x + ends[1].x) / 2;
  const my = (ends[0].y + ends[1].y) / 2;
  const dx = -ny;
  const dy = nx;
  const strip = (off: number, w: number) =>
    `matrix(${dx.toFixed(5)}, ${dy.toFixed(5)}, ${((nx * w) / 100).toFixed(5)}, ${((ny * w) / 100).toFixed(5)}, ${(mx - dx * 1000 + nx * off).toFixed(2)}, ${(my - dy * 1000 + ny * off).toFixed(2)})`;
  // El sombreado del rollo vive en el rollo (coordenadas de la hoja sin voltear): de su orilla a su cresta.
  if (c.curl) c.curl.style.transform = strip(crest - fat / ROLL_C, crest + fat / ROLL_C);
  if (c.cast) c.cast.style.transform = strip(r * 0.45, r * 2.4 + 14 + (1 - stand) * 90);
  fx(Math.min(1, wave * 1.8));
}

// ==================================================================== Hojas sueltas
/**
 * Hojas sueltas (celular, texto grande): sin escena fija. Cada hoja se arma en capas mientras su dibujo cruza la
 * pantalla. Lo pegado no flota: va sobre el papel. El texto no se mueve.
 */
export function initWorkSheets(work: HTMLElement): () => void {
  all(work, '.pg:not(.pg-cover)').forEach((pg) => {
    const canvas = pg.querySelector<HTMLElement>('.pg-canvas');
    if (!canvas) return;
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: canvas, start: 'top 90%', end: 'bottom 62%', scrub: 0.6 },
    });
    buildSheet(tl, pg, 0, 5);
    tl.set({}, {}, 1);
  });
  return () => undefined;
}

/**
 * ¿La hoja cabe en la pantalla con la escena fija? Se mide con el CSS de la escena (sin .is-flow): la ficha no
 * debe salirse de su hoja y el collage no debe quedar diminuto. (No se usa el scrollHeight de la hoja: las notas
 * y sellos salen a propósito unos píxeles del lienzo.) Si no cabe (celulares), Trabajos usa las hojas sueltas.
 */
export function bookFits(work: HTMLElement): boolean {
  work.classList.remove('is-flow');
  return all(work, '.pg-in').every((inner) => {
    const txt = inner.querySelector<HTMLElement>('.pg-txt');
    const canvas = inner.querySelector<HTMLElement>('.pg-canvas');
    return (!txt || txt.offsetHeight <= inner.clientHeight + 1) && (!canvas || canvas.offsetWidth >= 470);
  });
}

// ==================================================================== La agenda
/** Monta la agenda. Debe llamarse dentro de un gsap.context (setupMotion): al revertirlo se deshace todo. */
export function initWorkBook(work: HTMLElement): () => void {
  const track = work.querySelector<HTMLElement>('.wk-track');
  const pad = work.querySelector<HTMLElement>('.pad');
  if (!track || !pad) return () => undefined;
  const pages = all(pad, '.pg');
  const tabs = all(pad, '.w-tabs button');
  const face = (el: Element) => el.querySelector(':scope > .pg-front') ?? el;
  // La inclinación de la agenda en la mesa (antes de que GSAP la absorba).
  const [padR] = tilts([pad]);
  const desk = deskShown(work);
  // Las hojas que se doblan: Sociograma y NoteTify (la tapa es rígida y 3K no se voltea).
  const curls: Curl[] = [];
  pages.slice(1, FLIPS.length).forEach((pg, i) => {
    const front = pg.querySelector<HTMLElement>(':scope > .pg-front');
    const back = pg.querySelector<HTMLElement>(':scope > .pg-rev');
    const [a, b] = FLIPS[i + 1];
    const roll = pg.querySelector<HTMLElement>(':scope > .pg-roll');
    if (front && back)
      curls.push({
        pg,
        front,
        back,
        roll,
        lift: back.querySelector('.pg-lift'),
        curl: roll?.querySelector('.pg-curl') ?? null,
        cast: pg.querySelector('.pg-cast'),
        a,
        b,
        z: i + 1,
        u: -1,
      });
  });
  let pencil: ReturnType<typeof makePencil> = null;
  let ready = false;
  let W = 0;
  let H = 0;

  // ---------------------------------------------------------------- Llegada (con su propio tiempo)
  // Alguien la avienta a la mesa: cae (aún grande, un poco en el aire), y se desliza girando hasta quedar centrada.
  // La fricción frena parejo (power2.out es desaceleración constante); el giro termina un poco después, como cuando
  // la esquina que arrastra pivota. Al caer, lo que está en el escritorio brinca.
  const intro = gsap.timeline({ paused: true });
  intro
    .fromTo(pad, { xPercent: -78, yPercent: 72 }, { xPercent: 0, yPercent: 0, duration: 1.35, ease: 'power2.out' }, 0)
    .fromTo(pad, { rotation: padR - 30 }, { rotation: padR, duration: 1.6, ease: 'power2.out' }, 0)
    .fromTo(pad, { scale: 1.045 }, { scale: 1, duration: 0.24, ease: 'power2.in' }, 0);
  if (desk) {
    const items = all(
      work,
      '.wk-desk > :is(.wd-sheet, .wd-glue, .wd-scissors, .wd-note, .wd-fan, .wd-tools), .wd-pencil',
    ).filter((el) => el.getClientRects().length);
    if (items.length)
      intro.to(
        items,
        {
          y: -3,
          rotation: '+=0.9',
          duration: 0.07,
          ease: 'power2.out',
          yoyo: true,
          repeat: 1,
          stagger: { each: 0.03, from: 'random' },
        },
        0.24,
      );
  }
  if (track.getBoundingClientRect().top < window.innerHeight * 0.7) intro.progress(1);
  else ScrollTrigger.create({ trigger: track, start: 'top 70%', once: true, onEnter: () => void intro.play() });

  // ---------------------------------------------------------------- Pestañas
  let current = -1;
  const pageAt = (p: number) =>
    p < FLIPS[0][0] + 0.05 ? 0 : p < FLIPS[1][0] + 0.05 ? 1 : p < FLIPS[2][0] + 0.05 ? 2 : 3;
  const syncTabs = (p: number) => {
    const i = pageAt(p);
    if (i === current) return;
    current = i;
    tabs.forEach((b, k) => (k + 1 === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  };

  // ---------------------------------------------------------------- Lo que se dibuja cuadro a cuadro
  const measure = () => {
    if (!ready) return;
    W = pad.offsetWidth;
    H = pad.offsetHeight;
    curls.forEach((c) => (c.u = -1));
    pencil?.measure();
  };
  const render = (p: number) => {
    if (!ready) return;
    curls.forEach((c) => renderCurl(c, p, W, H));
    // La tapa abierta queda abajo de las hojas que se voltean después.
    pages[0].style.zIndex = p > FLIPS[0][0] ? '10' : '';
    pencil?.render(p);
    // Si bajas antes de que termine de llegar, llega más rápido (nunca se abre en el aire).
    if (intro.progress() < 1 && p > HOLD * 0.4) intro.timeScale(3.5).play();
  };

  // El ScrollTrigger se crea al final, con el timeline ya armado (sus callbacks lo usan).
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: () => render(tl.progress()) });

  // ---------------------------------------------------------------- La tapa
  // Rígida, gira sobre el lomo y se queda acostada arriba (enseña el forro). Mientras sube se oscurece (la luz viene de
  // frente) y su sombra barre la primera hoja. El lomo se marca (sombra del pliegue) en cuanto la agenda queda abierta.
  // Con cada vuelta el canto del bloque se adelgaza (pasa una hoja al otro lado): un salto de 1 px; moverlo poco a poco
  // repintaría la agenda entera en cada cuadro.
  const block = pad.querySelector<HTMLElement>('.pad-block');
  const gutter = pad.querySelector<HTMLElement>('.pad-gutter');
  FLIPS.forEach(([a, b], i) => {
    const d = b - a;
    if (block)
      tl.fromTo(
        block,
        { y: -i },
        { y: -(i + 1), duration: d * 0.25, ease: 'steps(1)', immediateRender: i === 0 },
        a + d * 0.55,
      );
    if (i > 0) return;
    const [cover, next] = pages;
    tl.fromTo(cover, { rotationX: 0 }, { rotationX: 180, duration: d, ease: 'power3.inOut' }, a)
      .fromTo(
        all(cover, ':scope > .pg-front > .pg-dim'),
        { opacity: 0 },
        { opacity: 1, duration: d * 0.5, ease: 'power1.in' },
        a,
      )
      .fromTo(
        all(next, ':scope > .pg-front > .pg-shade'),
        { opacity: 1 },
        { opacity: 0, duration: d * 0.8, ease: 'power1.in' },
        a,
      );
    if (gutter) tl.fromTo(gutter, { autoAlpha: 0 }, { autoAlpha: 1, duration: d * 0.3 }, a + d * 0.45);
  });

  // ---------------------------------------------------------------- Cada hoja se arma en capas
  const times = pages.slice(1).map((pg, k) => buildSheet(tl, face(pg), FLIPS[k][1] - 0.022));
  // El escritorio (y el lápiz) solo se arman si se ven (en tableta están ocultos: ni tweens ni dibujos).
  if (desk) {
    buildDesk(tl, work, times);
    pencil = makePencil(
      work,
      pad,
      padR,
      times.map((t, k) => ({
        flip: FLIPS[k],
        t0: t.sketch,
        strokes: t.strokes,
        each: t.each,
        canvas: pages[k + 1].querySelector<HTMLElement>('.pg-canvas'),
      })),
    );
  }
  tl.set({}, {}, 1);
  ready = true;
  const st = ScrollTrigger.create({
    // Sin invalidateOnRefresh: ningún tween depende del layout, y al invalidar, los tweens escalonados solo
    // regresaban a su estado inicial la primera pieza de cada grupo (las demás se veían antes de tiempo).
    animation: tl,
    trigger: track,
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.65,
    onUpdate: (self) => syncTabs(self.progress),
    onRefresh: (self) => {
      syncTabs(self.progress);
      measure();
      render(tl.progress());
    },
  });
  measure();
  render(tl.progress());

  // ---------------------------------------------------------------- Nunca a media vuelta
  // Si el scroll se detiene con una hoja a medio girar, termina el giro. Espera un respiro (un trackpad lento hace
  // pausas cortas) y sigue la intención: bajando basta con haber levantado un 30 % de la hoja para pasarla;
  // subiendo, con haberla regresado un 30 %.
  let settleT = 0;
  const cancelSettle = () => window.clearTimeout(settleT);
  const settle = () => {
    cancelSettle();
    settleT = window.setTimeout(() => {
      if (!st.isActive) return;
      const p = st.progress;
      for (const [a, b] of FLIPS) {
        if (p > a + 0.004 && p < b - 0.004) {
          const f = (p - a) / (b - a);
          const forward = st.direction > 0 ? f > 0.3 : f > 0.7;
          smooth.scrollTo(st.start + (st.end - st.start) * (forward ? b : a));
          return;
        }
      }
    }, 380);
  };
  ScrollTrigger.addEventListener('scrollEnd', settle);
  ScrollTrigger.addEventListener('scrollStart', cancelSettle);

  // ---------------------------------------------------------------- Teclado
  // Si el foco llega a un enlace de otra hoja (Tab o Shift+Tab), la agenda va a esa hoja.
  const onFocus = (e: FocusEvent) => {
    const pg = (e.target as Element).closest<HTMLElement>('.pg');
    const i = Number(pg?.dataset.pg ?? 0);
    if (i > 0 && i !== current) smooth.scrollTo(st.start + (st.end - st.start) * REST[i], true);
  };
  pad.addEventListener('focusin', onFocus);

  return () => {
    cancelSettle();
    ScrollTrigger.removeEventListener('scrollEnd', settle);
    ScrollTrigger.removeEventListener('scrollStart', cancelSettle);
    pad.removeEventListener('focusin', onFocus);
    tabs.forEach((b) => b.removeAttribute('aria-current'));
    curls.forEach((c) => {
      c.pg.classList.remove('is-turning');
      c.pg.style.zIndex = '';
      c.front.style.clipPath = '';
      c.back.style.cssText = '';
      if (c.roll) c.roll.style.cssText = '';
      if (c.lift) c.lift.style.cssText = '';
      if (c.curl) c.curl.style.cssText = '';
      if (c.cast) c.cast.style.cssText = '';
    });
    pages[0].style.zIndex = '';
    pencil?.reset();
  };
}
