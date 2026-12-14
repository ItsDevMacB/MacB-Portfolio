// Despegue de la hoja (home ⇄ Mi rincón). La esquina doblada del footer se levanta por completo: lo levantado se
// enrolla en un cilindro, del otro lado queda el reverso del papel acostado sobre la home y debajo aparece el
// escritorio ya armado (CornerScene decor). Al terminar se navega; Mi rincón arranca con ese mismo cuadro.
// Diseño y geometría: docs/superpowers/specs/2026-12-12-mi-rincon-design.md §6.
//
// Cómo se mueve sin tocar el layout: todo son dos «ventanas» (semiplanos con overflow:hidden) cuyo tamaño NO cambia;
// cada cuadro solo se les escribe `transform`. La de abajo deja ver el escritorio (con la transformación inversa en su
// hijo, que así queda fijo a la pantalla), la de arriba recorta el reverso, que es la pantalla reflejada sobre el
// doblez. Nada de clip-path animado ni de leer geometría por cuadro: se mide una vez antes de empezar.
import gsap from 'gsap';
import { smooth } from './smooth';

type M = [number, number, number, number, number, number];

const PI = Math.PI;
/** Cuánto crece la solapa al «pellizcarla» (anticipación). Igual en macb.css/peel.css (`.is-pinch`). */
const PINCH = 1.16;
const ANTICIPATE = 0.17;
const DURATION = 1.05;
const DURATION_BACK = 0.95;
/** Fracción del recorrido a la que el reverso ya salió del cuadro (el resto es cola de la curva). */
const REACH = 0.92;
const CAST = 160;

/** cubic-bezier como en CSS (Newton con respaldo de bisección). */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = (t: number) => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
  const cy = (t: number) => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  const dx = (t: number) => 3 * x1 * (1 - t) * (1 - t) + 6 * (x2 - x1) * (1 - t) * t + 3 * (1 - x2) * t * t;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const err = cx(t) - x;
      if (Math.abs(err) < 1e-6) return cy(t);
      const d = dx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= err / d;
    }
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 24; i++) {
      if (cx(t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return cy(t);
  };
}
// El barrido del proyecto (.65,0,.35,1), un poco más suelto al final: la cola de la curva no se queda arrastrando.
const sweep = bezier(0.62, 0, 0.3, 1);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth01 = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};

// Matrices 2D como en CSS: [a, b, c, d, e, f]; x' = a·x + c·y + e, y' = b·x + d·y + f.
const mul = (A: M, B: M): M => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5],
];
const inv = (A: M): M => {
  const det = A[0] * A[3] - A[1] * A[2];
  return [
    A[3] / det,
    -A[1] / det,
    -A[2] / det,
    A[0] / det,
    (A[2] * A[5] - A[3] * A[4]) / det,
    (A[1] * A[4] - A[0] * A[5]) / det,
  ];
};
/** Se redondea ANTES de invertir: así la ventana y su hijo se anulan exactamente y la escena no tiembla. */
const round = (A: M): M => [
  +A[0].toFixed(6),
  +A[1].toFixed(6),
  +A[2].toFixed(6),
  +A[3].toFixed(6),
  +A[4].toFixed(3),
  +A[5].toFixed(3),
];
const css = (A: M) => `matrix(${A[0]}, ${A[1]}, ${A[2]}, ${A[3]}, ${A[4]}, ${A[5]})`;

interface Geo {
  W: number;
  H: number;
  th0: number;
  th1: number;
  x0s: number;
  x0e: number;
  rMax: number;
  depth: number;
  lat: number;
}

export interface Peel {
  /** Prepara la capa (se rinde oculta para que cargue y decodifique) y precarga la ruta. Una sola vez. */
  warm(): void;
  /** Levanta la esquina; al terminar llama a `onDone` (ahí se navega). */
  lift(onDone: () => void): void;
  /** Despegue al revés: la hoja se acuesta y la solapa queda en su lugar. */
  lay(): Promise<void>;
  /** La capa está cubriendo la pantalla (por ejemplo, la home restaurada del bfcache). */
  readonly covering: boolean;
  /** Depuración: congela el despegue en el progreso p (0–1). La home lo usa con `?pkseek=0.5`. */
  seek(p: number): void;
  destroy(): void;
}

export function createPeel(root: HTMLElement, link: HTMLAnchorElement): Peel | null {
  const q = <E extends HTMLElement>(sel: string) => root.querySelector<E>(sel);
  const pk = q('.pk');
  const underWin = q('.pk-under-win');
  const under = q('.pk-under');
  const cast = q('.pk-cast');
  const roll = q('.pk-roll');
  const flapWin = q('.pk-flap-win');
  const flap = q('.pk-flap');
  const shade = q('.pk-flap-shade');
  if (!pk || !underWin || !under || !cast || !roll || !flapWin || !flap || !shade) return null;

  let G: Geo | null = null;
  let busy = false;
  let warmed = false;
  let tl: gsap.core.Timeline | null = null;
  const prog = { v: 0 };

  /** Se mide una vez: pantalla, tamaño de la solapa pellizcada y las dimensiones fijas de las ventanas. */
  function measure(): Geo {
    const W = pk!.clientWidth || window.innerWidth;
    const H = pk!.clientHeight || window.innerHeight;
    const cl = parseFloat(getComputedStyle(link).getPropertyValue('--cl')) || 150;
    const s = cl * PINCH;
    const th0 = Math.atan2(-1, -1);
    const th1 = Math.atan2(-H, -W);
    const diag = Math.hypot(W, H);
    const rMax = Math.min(60, Math.max(16, Math.min(W, H) * 0.065));
    const x0s = s / Math.SQRT2;
    const x0e = x0s + (diag + rMax + 8 - x0s) / REACH;
    // Ancho (lateral) de las ventanas: lo más lejos que queda un vértice de la pantalla de la recta que sale de C.
    let far = 0;
    for (let i = 0; i <= 8; i++) {
      const th = th0 + ((th1 - th0) * i) / 8;
      const nx = -Math.sin(th);
      const ny = Math.cos(th);
      for (const v of [
        [-W, 0],
        [0, -H],
        [-W, -H],
      ])
        far = Math.max(far, Math.abs(nx * v[0] + ny * v[1]));
    }
    return { W, H, th0, th1, x0s, x0e, rMax, depth: Math.ceil(x0e) + 90, lat: Math.ceil(far * 2) + 80 };
  }

  /** Ventana: semiplano con su orilla en u = edge (u = distancia a la esquina C, medida sobre d). sign +1 = lado plano. */
  function win(g: Geo, dx: number, dy: number, edge: number, sign: 1 | -1): M {
    const ex = sign * dx;
    const ey = sign * dy;
    const nx = -ey;
    const ny = ex;
    return [ex, ey, nx, ny, g.W + edge * dx - (g.lat / 2) * nx, g.H + edge * dy - (g.lat / 2) * ny];
  }

  function size(g: Geo) {
    const px = (n: number) => `${n}px`;
    for (const el of [underWin!, flapWin!]) {
      el.style.width = px(g.depth);
      el.style.height = px(g.lat);
    }
    under!.style.width = px(g.W);
    under!.style.height = px(g.H);
    flap!.style.width = px(g.W);
    flap!.style.height = px(g.H);
    roll!.style.height = px(g.lat);
    shade!.style.height = px(g.lat);
  }

  /** Un cuadro: p = 0 es la solapa en reposo (pellizcada), p = 1 el escritorio a pantalla completa. Solo `transform`. */
  function render(p: number) {
    const g = G!;
    const e = sweep(p);
    const th = g.th0 + (g.th1 - g.th0) * e;
    const dx = Math.cos(th);
    const dy = Math.sin(th);
    const x0 = g.x0s + (g.x0e - g.x0s) * e;
    // El rollo crece al empezar a enrollar y se estabiliza; nunca es más grueso de lo que alcanza a enrollar.
    const R = Math.min(g.rMax * smooth01(e / 0.4), (0.8 * x0) / PI);

    // Lo destapado: ventana con su orilla en u = x0 − R, y su hijo con la inversa (queda fijo a la pantalla).
    const wu = round(win(g, dx, dy, x0 - R, -1));
    underWin!.style.transform = css(wu);
    under!.style.transform = css(round(inv(wu)));
    // Sombra del rollo sobre el escritorio, pegada a la orilla de la ventana.
    cast!.style.transform = `scaleX(${((R * 2.4 + 16) / CAST).toFixed(4)})`;
    cast!.style.opacity = clamp01(R / 7).toFixed(3);

    // El rollo: franja de ancho R a lo largo del doblez (oscura al canto, clara hacia el doblez).
    roll!.style.transform = css([
      (dx * R) / 100,
      (dy * R) / 100,
      -dy,
      dx,
      +(g.W + (x0 - R) * dx + (g.lat / 2) * dy).toFixed(3),
      +(g.H + (x0 - R) * dy - (g.lat / 2) * dx).toFixed(3),
    ]);
    roll!.style.opacity = R > 0.35 ? '1' : '0';

    // El reverso: la pantalla reflejada sobre la recta u = x0 − πR/2, visible solo del lado plano (u > x0).
    const m = x0 - (PI * R) / 2;
    const tt = 2 * (g.W * dx + g.H * dy + m);
    const refl: M = [1 - 2 * dx * dx, -2 * dx * dy, -2 * dx * dy, 1 - 2 * dy * dy, tt * dx, tt * dy];
    const wf = round(win(g, dx, dy, x0, 1));
    flapWin!.style.transform = css(wf);
    flap!.style.transform = css(round(mul(inv(wf), refl)));
    // Penumbra del reverso junto al rollo: en el marco de la pantalla, paralela al doblez, empieza donde sale del rollo.
    shade!.style.transform = css(round(win(g, dx, dy, x0 - PI * R, -1)));
    shade!.style.opacity = clamp01(R / 5).toFixed(3);
  }

  /** Antes de la anticipación: la capa se pinta casi invisible para que la escena ya esté rasterizada al empezar. */
  function prime() {
    G = measure();
    size(G);
    render(0);
    pk!.classList.add('is-warm', 'is-run', 'is-on', 'is-prime');
  }

  function docMax() {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function finish() {
    pk!.classList.remove('is-on', 'is-run', 'is-prime');
    root.classList.remove('is-uncorner');
    link.classList.remove('is-lifted');
    // La solapa recupera su tamaño de reposo con su transición normal.
    requestAnimationFrame(() => link.classList.remove('is-pinch'));
    busy = false;
    smooth.start();
  }

  return {
    get covering() {
      return !busy && pk.classList.contains('is-on');
    },
    warm() {
      if (warmed) return;
      warmed = true;
      pk.classList.add('is-warm');
      if (!document.querySelector('link[data-pk-prefetch]')) {
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = link.href;
        l.setAttribute('data-pk-prefetch', '');
        document.head.appendChild(l);
      }
      // Imágenes de la escena ya cargadas y decodificadas antes del clic.
      pk.querySelectorAll('img').forEach((img) => void img.decode?.().catch(() => undefined));
    },
    lift(onDone) {
      if (busy) return;
      busy = true;
      smooth.stop();
      link.classList.add('is-pinch');
      prime();
      const y = { v: window.scrollY };
      const to = docMax();
      tl = gsap.timeline({
        onComplete: () => {
          tl = null;
          busy = false;
          onDone();
        },
      });
      // Anticipación: si la página no está al fondo, la esquina de la hoja se lleva a la esquina de la pantalla.
      if (to - y.v > 0.5)
        tl.to(y, { v: to, duration: ANTICIPATE, ease: 'power2.out', onUpdate: () => window.scrollTo(0, y.v) }, 0);
      tl.call(
        () => {
          pk.classList.remove('is-prime');
          pk.classList.add('is-blocking');
          link.classList.add('is-lifted');
          prog.v = 0;
        },
        [],
        ANTICIPATE,
      );
      tl.to(
        prog,
        { v: 1, duration: DURATION, ease: 'none', onUpdate: () => render(prog.v) },
        ANTICIPATE,
      );
    },
    lay() {
      return new Promise<void>((resolve) => {
        if (busy) return resolve();
        busy = true;
        smooth.stop();
        link.classList.add('is-pinch', 'is-lifted');
        G = measure();
        size(G);
        prog.v = 1;
        render(1);
        pk.classList.add('is-warm', 'is-run', 'is-on', 'is-blocking');
        pk.classList.remove('is-prime');
        tl = gsap.timeline({
          onComplete: () => {
            tl = null;
            pk.classList.remove('is-blocking');
            finish();
            resolve();
          },
        });
        tl.to(prog, { v: 0, duration: DURATION_BACK, ease: 'none', onUpdate: () => render(prog.v) }, 0);
      });
    },
    seek(p) {
      link.classList.add('is-pinch', 'is-lifted');
      G = measure();
      size(G);
      pk.classList.add('is-warm', 'is-on');
      render(clamp01(p));
    },
    destroy() {
      tl?.kill();
      tl = null;
      pk.classList.remove('is-on', 'is-run', 'is-prime', 'is-blocking');
    },
  };
}
