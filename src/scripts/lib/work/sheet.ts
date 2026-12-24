// Cómo se arma una hoja de la agenda: boceto → recortes → botones e hilo → stickers y sello → notas a mano y marcas.
import { all, T, tilts } from './shared';

export interface SheetTimes {
  sketch: number;
  paper: number;
  dots: number;
  stk: number;
  notes: number;
  strokes: SVGPathElement[];
  each: number;
}

/**
 * Arma una hoja en capas dentro de `tl`, desde `t0`. `k` estira todas las duraciones (la agenda usa 1; las hojas sueltas, que tienen un
 * timeline propio, más). Devuelve cuándo empieza cada capa y los trazos del boceto (el lápiz los sigue).
 */
export function buildSheet(tl: gsap.core.Timeline, scope: Element, t0: number, k = 1): SheetTimes {
  // Solo los trazos que se ven: algunos se ocultan cuando su pieza cambia de lugar (work.css, data-k).
  const sketch = all<SVGPathElement>(scope, '.pg-sketch path').filter((p) => p.getClientRects().length > 0);
  const paper = all(scope, '[data-l="2"]');
  const dots = all(scope, '[data-dot]');
  const threads = all<SVGGElement>(scope, '.so-ink g');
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

  // No todas las hojas tienen todas las capas (NoteTify no lleva botones ni sello): sin piezas, no hay tween.
  const put = (targets: Element[], from: gsap.TweenVars, to: gsap.TweenVars, at: number): void => {
    if (targets.length) tl.fromTo(targets, from, to, at);
  };
  /** Lo que cae se ve entero desde que asoma: nada va a medio transparentar. */
  const drop = (targets: Element[], from: gsap.TweenVars, to: gsap.TweenVars, at: number, gap: number): void => {
    put(targets, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.0015 * k, stagger: gap * k }, at);
    put(targets, from, { ...to, stagger: gap * k }, at);
  };

  // 1 · El boceto se traza un trazo a la vez, como a lápiz (en la agenda, el lápiz lo va siguiendo).
  put(sketch, { drawSVG: '0%' }, { drawSVG: '100%', duration: each * 0.8, stagger: each, ease: 'power1.inOut' }, t0);
  // 2 · Los recortes caen: vienen de más cerca de la cámara, girados, y se asientan.
  drop(
    paper,
    {
      scale: 1.42,
      rotation: (i: number) => paperR[i] + (i % 2 ? 10 : -9),
      x: (i: number) => (i % 2 ? 26 : -22),
      y: -46,
    },
    {
      scale: 1,
      rotation: (i: number) => paperR[i],
      x: 0,
      y: 0,
      duration: T.paper * k,
      ease: 'power3.out',
    },
    tPaper,
    T.paperGap,
  );
  // Los botones del sociograma caen girando, uno por uno, y rebotan tantito.
  drop(
    dots,
    { scale: 2.1, rotation: (i: number) => (i % 2 ? 130 : -110), y: -30 },
    { scale: 1, rotation: 0, y: 0, duration: 0.02 * k, ease: 'back.out(1.5)' },
    tDots,
    0.0035,
  );
  // El hilo sale de un botón y llega al otro: sus tres trazos (sombra, hilo y brillo) van juntos.
  threads.forEach((g, i) =>
    put(
      all<SVGPathElement>(g, 'path'),
      { drawSVG: '0%' },
      { drawSVG: '100%', duration: T.ink * 0.6 * k, ease: 'power1.inOut' },
      tDots + (0.02 + (T.ink * 0.72 * i) / threads.length) * k,
    ),
  );
  // 3 · Stickers y pines: más brinco (vienen de más arriba). Pegados, ya no se mueven.
  drop(
    stickers,
    { scale: 1.7, rotation: (i: number) => stkR[i] + (i % 2 ? 26 : -30), y: -26 },
    { scale: 1, rotation: (i: number) => stkR[i], y: 0, duration: T.stk * k, ease: 'back.out(1.5)' },
    tStk,
    T.stkGap,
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
    { clipPath: 'inset(-90% 102% -90% -4%)' },
    { clipPath: 'inset(-90% -4% -90% -4%)', duration: T.note * k, stagger: T.noteGap * k, ease: 'power1.inOut' },
    tNotes,
  );
  put(
    marks,
    { drawSVG: '0%' },
    { drawSVG: '100%', duration: 0.022 * k, stagger: 0.008 * k, ease: 'power2.out' },
    tNotes + 0.004 * k,
  );

  return { sketch: t0, paper: tPaper, dots: tDots, stk: tStk, notes: tNotes, strokes: sketch, each };
}
