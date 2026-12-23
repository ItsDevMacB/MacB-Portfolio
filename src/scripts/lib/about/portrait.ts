// «El retrato se arma»: tu scroll pega los papeles y el saco alrededor de la cara. Los recortes llegan como fotocopias y les sale
// la tinta conforme se alisan. Al tocarlo se vuelve a imprimir con otras tintas (ink-wave.ts). La postura y la tinta de cada
// pieza salen del avance (pose.ts); aquí se juntan con el puntero y el motor que dibuja.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import bitsUrl from '../../../assets/macb/portrait/bits.webp?url';
import bitsDense from '../../../assets/macb/portrait/bits@2x.webp?url';
import { createInkWave } from './ink-wave';
import { createPortrait2D } from './portrait-2d';
import { createPortraitGL, type PortraitArt, type PortraitView } from './portrait-gl';
import { BITS, bitUnder, HEIGHT, inkedAt, peel, poseAt, stepOf, WIDTH, type Point } from './pose';

export interface PortraitOptions {
  engine: 'gl' | '2d';
  /** Descripción del retrato para lectores de pantalla. */
  alt: string;
  /** Sin movimiento: ya está armado y la tinta cambia de golpe. */
  still?: boolean;
}

export interface Portrait {
  /** Otras tintas, desde donde tocaste (px de la ventana) o, sin punto, desde la cara. */
  reprint(x?: number, y?: number): void;
  dispose(): void;
}

const MAX_DPR = 2;
const MAX_PX = 3.2e6;
/** Desde este ancho en px reales conviene la hoja al doble. */
const DENSE_FROM = 780;
/** El retrato queda armado antes de que termine el recorrido: sobra un tramo para verlo completo. */
const ASSEMBLED = 0.9;
/** Cuánto brincan las orillas cuando pasa la onda, contra lo que se levantan con el puntero. */
const GUSTED = 0.5;
/** La tira cuadriculada lleva una nota a mano, que viaja con ella. */
const STRIP = BITS.findIndex(({ id }) => id === 'tira');
const FACE: Point = [WIDTH * 0.62, HEIGHT * 0.34];

const density = () => Math.min(MAX_DPR, window.devicePixelRatio || 1);

async function loadArt(dense: boolean): Promise<PortraitArt> {
  const url = dense ? bitsDense : bitsUrl;
  const file = await fetch(url);
  if (!file.ok) throw new Error(`No cargó ${url}`);
  return { bits: await createImageBitmap(await file.blob(), { premultiplyAlpha: 'premultiply' }) };
}

/** El retrato en WebGL, o nada si la tarjeta de video no puede con él. */
async function portraitInGL(...args: Parameters<typeof createPortraitGL>): Promise<PortraitView | null> {
  try {
    return await createPortraitGL(...args);
  } catch (error) {
    console.error('El retrato sigue en 2D', error);
    return null;
  }
}

export async function initPortrait(
  fig: HTMLElement,
  { engine, alt, still = false }: PortraitOptions,
): Promise<Portrait> {
  const need = (sel: string) => {
    const el = fig.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en el retrato`);
    return el;
  };
  const stage = need('.pt-stage');
  const box = need('.pt-box');
  const button = need('.pt-btn');
  const note = need('.pt-note');
  const root = fig.closest<HTMLElement>('.macb') ?? fig;
  const art = await loadArt(density() * box.clientWidth > DENSE_FROM);

  const st = { p: still ? ASSEMBLED : 0 };
  const lifts = BITS.map(() => 0);
  let poses = BITS.map((bit) => poseAt(bit, 0, 1));
  let inked = BITS.map((bit) => inkedAt(bit, 0));
  let view: PortraitView | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let sized = '';
  let scale = 1;
  let squeeze = 1;
  let under = -1;
  let dirty = true;
  let alive = true;
  const wave = createInkWave(place, still);

  // ---------------------------------------------------------------- Lienzo
  function newCanvas() {
    const el = document.createElement('canvas');
    el.className = 'pt-gl';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', alt);
    return el;
  }

  async function mount(kind: PortraitOptions['engine']) {
    let next = newCanvas();
    const light = () => (root.classList.contains('t-soul') ? 0.9 : 1);
    let made = kind === 'gl' ? await portraitInGL(next, art, light) : null;
    if (!alive) {
      made?.dispose();
      return;
    }
    if (!made) {
      // Un lienzo que ya pidió WebGL no puede dar 2D.
      next = newCanvas();
      next.classList.add('is-2d');
      made = createPortrait2D(next, art);
    }
    canvas?.remove();
    canvas = next;
    view = made;
    sized = '';
    box.after(next);
    // Si el equipo suelta la tarjeta de video (suspensión, memoria), sigue la versión en 2D.
    next.addEventListener('webglcontextlost', () => {
      if (alive) void mount('2d').then(measure);
    });
  }

  function measure() {
    if (!view || !canvas) return;
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    if (!width || !height) return;
    const k = box.clientWidth / WIDTH;
    const x = box.offsetLeft - canvas.offsetLeft;
    const y = box.offsetTop - canvas.offsetTop;
    const dpr = Math.min(density(), Math.sqrt(MAX_PX / (width * height)));
    const now = [width, height, x, y, k, dpr].join();
    if (now === sized) return;
    sized = now;
    scale = k;
    // En pantallas angostas las piezas esperan más cerca para no salirse.
    squeeze = Math.min(1, (x / k + 150) / 330);
    view.resize({ width, height, dpr, x, y, k });
    place();
    // Cambiar el tamaño borra el lienzo: se vuelve a dibujar antes de que el navegador pinte.
    render();
  }

  // ---------------------------------------------------------------- Cuadro
  const stepAt = (i: number) => stepOf(i, Math.min(1, st.p / ASSEMBLED));

  function place() {
    poses = BITS.map((bit, i) =>
      peel(bit, poseAt(bit, stepAt(i), squeeze), Math.max(lifts[i], GUSTED * wave.gust(bit))),
    );
    inked = BITS.map((bit, i) => inkedAt(bit, stepAt(i)));
    const { x, y, turn } = poses[STRIP];
    note.style.transform = `translate(${x * scale}px, ${y * scale}px) rotate(${turn}rad)`;
    note.style.setProperty('--inked', String(inked[STRIP]));
    dirty = true;
    if (still) render();
  }

  function render() {
    if (!view) return;
    dirty = false;
    view.draw({ poses, inked, run: wave.run, next: wave.next, at: wave.at, radius: wave.radius });
    fig.classList.add('is-live');
  }

  // ---------------------------------------------------------------- Puntero
  const toSheet = (x: number, y: number): Point => {
    const r = box.getBoundingClientRect();
    return [((x - r.left) / r.width) * WIDTH, ((y - r.top) / r.height) * HEIGHT];
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const at = toSheet(e.clientX, e.clientY);
    under = bitUnder(at, poses);
    wave.look(at);
  };
  const onLeave = () => {
    under = -1;
    wave.look(null);
  };
  if (!still) {
    button.addEventListener('pointermove', onMove, { passive: true });
    button.addEventListener('pointerleave', onLeave);
  }

  /** Levanta con suavidad la orilla de la pieza que está bajo el puntero y acuesta las demás. */
  function easeLifts(dt: number) {
    let moving = false;
    lifts.forEach((lift, i) => {
      const t = stepAt(i);
      const want = i === under && (t === 0 || t === 1) ? 1 : 0;
      if (lift === want) return;
      const next = lift + (want - lift) * (1 - Math.exp(-dt * (want ? 9 : 13)));
      lifts[i] = Math.abs(want - next) < 0.002 ? want : next;
      moving = true;
    });
    if (moving) place();
  }

  function tick(_: number, ms: number) {
    const dt = Math.min(0.05, ms / 1000);
    easeLifts(dt);
    wave.step(dt);
    if (dirty) render();
  }
  const setActive = (on: boolean) => {
    gsap.ticker.remove(tick);
    if (on) gsap.ticker.add(tick);
  };

  // ---------------------------------------------------------------- Escena
  /** Lo que ata el retrato al scroll. */
  function followScroll(): () => void {
    const pinned = () => getComputedStyle(stage).position === 'sticky';
    const tween = gsap.to(st, {
      p: 1,
      ease: 'none',
      onUpdate: place,
      scrollTrigger: {
        trigger: fig,
        start: () => (pinned() ? 'top 30%' : 'top 82%'),
        end: () => (pinned() ? 'bottom bottom' : 'center 44%'),
        scrub: 0.4,
        invalidateOnRefresh: true,
        onRefresh: measure,
      },
    });
    const watch = ScrollTrigger.create({
      trigger: fig,
      start: 'top bottom',
      end: 'bottom top',
      onToggle: ({ isActive }) => setActive(isActive),
    });
    setActive(watch.isActive);
    return () => {
      setActive(false);
      watch.kill();
      tween.scrollTrigger?.kill();
      tween.kill();
    };
  }

  await mount(engine);
  const unfollow = still || !alive ? null : followScroll();
  const size = new ResizeObserver(measure);
  size.observe(stage);
  const themes = new MutationObserver(place);
  themes.observe(root, { attributeFilter: ['class'] });
  measure();

  return {
    reprint: (x, y) => wave.spread(x === undefined || y === undefined ? FACE : toSheet(x, y)),

    dispose() {
      alive = false;
      size.disconnect();
      themes.disconnect();
      unfollow?.();
      wave.dispose();
      view?.dispose();
      canvas?.remove();
      art.bits.close();
      button.removeEventListener('pointermove', onMove);
      button.removeEventListener('pointerleave', onLeave);
      note.removeAttribute('style');
      fig.classList.remove('is-live');
    },
  };
}
