// Paso de Hero a Quién soy: tu scroll corta la hoja de lado a lado. Todo sale del avance (cut-geometry.ts), así que al
// regresar se vuelve a unir igual. El papel lo dibuja WebGL y, si el equipo no puede, la versión en CSS.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp01, cutPose, exitPose, flapPose, planCut, snipsDone, type CutPlan } from './cut-geometry';
import { createPaperCSS } from './paper-css';
import { createPaperGL, type PaperView } from './paper-gl';
import { handReady, printBack, printFront, readSkin } from './paper-print';

export interface CutOptions {
  engine: 'gl' | 'css';
  /** Nota a mano impresa en la tira. */
  note: string;
  /** Las tijeras acaban de cerrarse en esta x (px desde la izquierda): lo que está cerca brinca. */
  onSnip?: (x: number) => void;
}

/** Parte del recorrido que se va en cortar; en lo que resta cae la tira y salen las tijeras. */
const CUTTING = 0.86;
const MAX_DPR = 2;
/** Tope de pixeles del lienzo: a 4K sigue a 2x; en 5K baja un poco la densidad para no perder fluidez. */
const MAX_PX = 3.2e6;
/** Vaivén de la tira: resorte que sigue la velocidad del scroll. */
const SPRING = { pull: 60, drag: 6.5, reach: 2600 } as const;

/** El papel en WebGL, o nada si la tarjeta de video no puede con él. */
function paperInGL(canvas: HTMLCanvasElement): PaperView | null {
  try {
    return createPaperGL(canvas);
  } catch (error) {
    console.error('La tira del corte sigue en CSS', error);
    return null;
  }
}

export function initCut(root: HTMLElement, { engine, note, onSnip }: CutOptions): () => void {
  const need = (sel: string) => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en el corte`);
    return el;
  };
  const track = need('.cut-track');
  const stage = need('.cut-stage');
  const under = need('.cut-under');
  const lip = need('.cut-lip');
  const core = need('.cut-core');
  const upper = need('.cut-blade[data-piece="scissors-a"]');
  const lower = need('.cut-blade[data-piece="scissors-b"]');

  const st = { p: 0 };
  let w = 0;
  let h = 0;
  let lead = 1; // px de scroll hasta que la hoja queda fija: el alto de la tira sin lo que baja de más
  let run = 1; // px de scroll de toda la escena
  let plan: CutPlan = planCut(1, 1);
  let paper: PaperView | null = null;
  let slot: HTMLElement | null = null;
  let soul = root.classList.contains('t-soul');
  let sway = 0;
  let speed = 0;
  let dirty = true;
  let alive = true;
  let bites = 0;

  function mount(kind: CutOptions['engine']) {
    slot?.remove();
    const canvas = document.createElement('canvas');
    canvas.className = 'cut-gl';
    paper = kind === 'gl' ? paperInGL(canvas) : null;
    slot = canvas;
    if (!paper) {
      slot = document.createElement('div');
      slot.className = 'cut-css';
      paper = createPaperCSS(slot);
    }
    // Si el equipo suelta la tarjeta de video (suspensión, memoria), la escena sigue con la versión en CSS.
    canvas.addEventListener('webglcontextlost', () => {
      if (!alive) return;
      mount('css');
      print();
    });
    lip.after(slot);
  }

  function print() {
    if (!paper || !w) return;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1, Math.sqrt(MAX_PX / (w * h)));
    const spec = { width: w, height: h, view: lead, dpr, note, skin: readSkin(root) };
    paper.resize(w, h, dpr);
    paper.print(printFront(spec), printBack(spec));
    dirty = true;
  }

  function measure() {
    const width = under.clientWidth;
    const height = under.clientHeight;
    run = Math.max(1, track.offsetHeight - window.innerHeight);
    plan = planCut(width, upper.offsetWidth);
    const sticks = Math.max(1, stage.offsetHeight - under.offsetTop);
    if (width === w && height === h && sticks === lead) return;
    lead = sticks;
    w = width;
    h = height;
    print();
  }

  function place() {
    const s = st.p * run;
    const enter = clamp01(s / lead);
    const q = clamp01((s - lead) / (run - lead));
    const out = clamp01((q - CUTTING) / (1 - CUTTING));
    const pose = out > 0 ? exitPose(plan, out) : cutPose(plan, q / CUTTING);
    const x = pose.pivot - (1 - enter) ** 2 * 320;
    upper.style.transform = `translate3d(${x.toFixed(2)}px,0,0) rotate(${pose.half.toFixed(5)}rad)`;
    lower.style.transform = `translate3d(${x.toFixed(2)}px,0,0) rotate(${(-pose.half).toFixed(5)}rad)`;
    lip.style.transform = core.style.transform = `scaleX(${(pose.front / w).toFixed(5)})`;
    dirty = true;
    const now = snipsDone(plan, q / CUTTING);
    if (now !== bites) onSnip?.(pose.front);
    bites = now;
  }

  function tick(_: number, ms: number) {
    const dt = Math.min(0.05, ms / 1000);
    const target = Math.max(-1, Math.min(1, trigger.getVelocity() / SPRING.reach));
    speed += ((target - sway) * SPRING.pull - speed * SPRING.drag) * dt;
    sway += speed * dt;
    const moving = Math.abs(sway) > 0.002 || Math.abs(speed) > 0.01;
    if (!moving) sway = speed = 0;
    if (!dirty && !moving) return;
    dirty = false;
    const q = clamp01((st.p * run - lead) / (run - lead));
    const out = clamp01((q - CUTTING) / (1 - CUTTING));
    paper?.draw(flapPose(cutPose(plan, q / CUTTING).front, w, h, out), sway);
    // Hasta aquí la tira era un relleno del color de la hoja: ya se puede quitar sin que asome la mesa.
    under.classList.add('is-live');
  }

  const setActive = (on: boolean) => {
    gsap.ticker.remove(tick);
    if (on) gsap.ticker.add(tick);
  };

  mount(engine);
  const tween = gsap.to(st, {
    p: 1,
    ease: 'none',
    onUpdate: place,
    scrollTrigger: {
      trigger: track,
      start: 'top top',
      end: () => `+=${run}`,
      scrub: 0.3,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: place,
    },
  });
  const trigger = tween.scrollTrigger!;
  const watch = ScrollTrigger.create({
    trigger: track,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: (self) => setActive(self.isActive),
  });
  measure();
  place();
  setActive(watch.isActive);

  const themes = new MutationObserver(() => {
    const now = root.classList.contains('t-soul');
    if (now === soul) return;
    soul = now;
    print();
  });
  themes.observe(root, { attributeFilter: ['class'] });
  void handReady().then(() => alive && print());

  return () => {
    alive = false;
    themes.disconnect();
    setActive(false);
    watch.kill();
    trigger.kill();
    tween.kill();
    paper?.dispose();
    slot?.remove();
    under.classList.remove('is-live');
    [upper, lower, lip, core].forEach((el) => (el.style.transform = ''));
  };
}
