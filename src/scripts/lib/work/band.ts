// La liga de la tapa (components/home/Work.astro, .pad-band). Es un resorte tejido y plano: su eje es una curva suave, sin vértices, y se
// pinta en un lienzo con rebanadas que siguen esa curva.
// Se engancha de en medio y se despega (su sombra se aleja), se jala en arco hasta pasar la orilla, se suelta por atrás de la libreta y
// sus puntas resbalan hasta las esquinas. Sale entera del avance: al subir, regresa y se acomoda.
import gsap from 'gsap';
import { clamp01, type Prop } from './shared';

/** Alto de cada rebanada del tejido y de la sombra, en px: van inclinadas con la curva, así que no hacen escalones. */
const SLICE = 6;
/** Pasos de luz entre la liga pegada a la tapa y la despegada. */
const LIGHTS = 9;
/** Aire del lienzo: a la izquierda cae la sombra; a la derecha el arco sale de la tapa. */
const AIR = { left: 64, right: 72 };
/** La liga da la vuelta por abajo: también cruza el canto de las hojas y la contratapa. */
const WRAP = 15;
/** Cuánto pasa el arco de la orilla de la tapa en el jalón más largo, en px. */
const PAST = 34;
const MAX_DPR = 2;
/** El tejido se guarda al doble y se encoge al pintar: así no pierde detalle al girar. */
const FINE = 2;

/** Medidas de la tapa y de la liga en reposo. `x0` es su eje; `gap`, de ahí a la orilla derecha; `ox`, dónde empieza el lienzo. */
interface Frame {
  W: number;
  H: number;
  w: number;
  x0: number;
  gap: number;
  ox: number;
  dpr: number;
}

/** La liga en un instante. */
interface Pose {
  /** Qué tan lejos de su lugar está el eje a la altura `y`, en px. */
  x: (y: number) => number;
  /** Cuánto se despega de la tapa a esa altura (0 a 1). */
  up: (y: number) => number;
  /** Se adelgaza al estirarse. */
  thin: number;
  /** Lo que pasó la orilla se va por atrás de la libreta (0 a 1). */
  drop: number;
}

interface Shade {
  row: HTMLCanvasElement;
  span: number;
}

const part = (u: number, from: number, to: number): number => clamp01((u - from) / (to - from));
const ease = {
  out: gsap.parseEase('power2.out'),
  in: gsap.parseEase('power2.in'),
  both: gsap.parseEase('sine.inOut'),
};

/** Un tramo del tejido con su luz: dos vueltas del dibujo, para que ninguna rebanada se quede corta. */
function weave(img: HTMLImageElement, w: number, tile: number, shine: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.round(w * FINE);
  c.height = tile * 2;
  const g = c.getContext('2d');
  if (!g) return c;
  [0, tile].forEach((y) => g.drawImage(img, 0, y, c.width, tile));
  const light = g.createLinearGradient(0, 0, c.width, 0);
  light.addColorStop(0, 'rgba(0, 0, 0, 0.5)');
  light.addColorStop(0.26, 'rgba(0, 0, 0, 0)');
  light.addColorStop(0.44, 'rgba(255, 255, 255, 0)');
  light.addColorStop(0.68, `rgba(255, 255, 255, ${0.12 + shine})`);
  light.addColorStop(0.86, 'rgba(0, 0, 0, 0.04)');
  light.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
  g.fillStyle = light;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** La sombra de la liga: un renglón de un pixel de alto, desenfocado `blur` px, que se repite siguiendo la curva. */
function shade(w: number, blur: number): Shade {
  const row = document.createElement('canvas');
  const span = w + blur * 4;
  row.width = Math.ceil(span * FINE);
  row.height = 1;
  const g = row.getContext('2d');
  if (!g) return { row, span };
  const px = g.createImageData(row.width, 1);
  const rise = (v: number): number => 1 / (1 + Math.exp((-3.4 * v) / blur));
  for (let i = 0; i < row.width; i++) {
    const x = (i + 0.5) / FINE - span / 2;
    px.data.set([20, 8, 2, Math.round(255 * (rise(x + w / 2) - rise(x - w / 2)))], i * 4);
  }
  g.putImageData(px, 0, 0);
  return { row, span };
}

function poseAt(u: number, { gap, w, H }: Frame): Pose {
  const hook = ease.out(part(u, 0, 0.2));
  const pull = ease.both(part(u, 0.05, 0.6));
  const loose = part(u, 0.6, 1);
  // Las puntas se quedan pegadas por la fricción y luego resbalan. La de arriba se zafa primero.
  const top = ease.in(part(u, 0.36, 0.93));
  const low = ease.in(part(u, 0.42, 1));
  const reach = (gap + PAST) * (0.07 * hook + 0.93 * pull) * (1 - 0.4 * loose);
  // Al engancharse solo se levanta el centro; con el jalón, el arco se abre a todo lo largo.
  const tight = 1 + 1.4 * (1 - ease.both(part(u, 0, 0.42)));
  const bow = (y: number): number => Math.sin(Math.PI * clamp01(y / H)) ** tight;
  const lift = hook * (1 - 0.55 * ease.both(part(u, 0.56, 0.9)));
  return {
    x: (y) => {
      const f = clamp01(y / H);
      return (gap + w) * (top + (low - top) * f * f * (3 - 2 * f)) + reach * bow(y);
    },
    up: (y) => lift * Math.sqrt(bow(y)),
    thin: 1 - 0.13 * pull * (1 - loose),
    drop: ease.both(part(u, 0.57, 0.72)),
  };
}

/** La sombra, en rebanadas: pegada y cortita donde la liga toca la tapa; lejos y difusa donde va despegada. */
function castShade(ctx: CanvasRenderingContext2D, f: Frame, pose: Pose, shades: Shade[]): void {
  const [touch, near, far] = shades;
  // Rebanadas de pixeles completos: con medios pixeles se notarían las juntas.
  const tall = Math.round(SLICE * f.dpr) / f.dpr;
  ctx.save();
  ctx.beginPath();
  ctx.rect(f.ox, 0, f.W - f.ox, f.H + WRAP);
  ctx.clip();
  for (let y = 0; y < f.H + WRAP; y += tall) {
    const up = pose.up(y + tall / 2);
    const layers = [
      { of: touch, dx: -2, dy: 1, alpha: 0.6 * (1 - up) },
      { of: near, dx: -7, dy: 5, alpha: 0.44 * (1 - up * 0.8) },
      { of: far, dx: -10 - 22 * up, dy: 8 + 20 * up, alpha: 0.46 * up },
    ];
    for (const { of, dx, dy, alpha } of layers) {
      if (alpha < 0.01) continue;
      const x = pose.x(y - dy);
      const slope = (pose.x(y - dy + tall) - x) / tall;
      ctx.globalAlpha = alpha;
      ctx.setTransform(f.dpr, 0, f.dpr * slope, f.dpr, f.dpr * (f.x0 + x + dx - f.ox), f.dpr * y);
      ctx.drawImage(of.row, -of.span / 2, 0, of.span, tall);
    }
  }
  ctx.restore();
}

/** Rebanadas del tejido a lo largo del eje. `behind`: solo lo que asoma de la orilla para afuera mientras se recoge por atrás. */
function lay(ctx: CanvasRenderingContext2D, f: Frame, pose: Pose, cloth: HTMLCanvasElement[], behind: boolean): void {
  const period = cloth[0].height / 2;
  const axis = (y: number): number => {
    const x = pose.x(y);
    const out = x - f.gap;
    if (!behind || out <= 0) return x;
    // Justo en la orilla no se mueve: ahí se une con el tramo que sigue sobre la tapa.
    const free = clamp01(out / f.w);
    return f.gap + out * (1 - pose.drop) - f.w * 1.5 * pose.drop * free * free * (3 - 2 * free);
  };
  ctx.save();
  ctx.beginPath();
  if (behind) ctx.rect(f.W, 0, (PAST + f.w) * (1 - pose.drop), f.H + WRAP);
  else ctx.rect(f.ox, 0, f.W - f.ox + (pose.drop > 0 ? 0 : AIR.right), f.H + WRAP);
  ctx.clip();
  // Por atrás la curva es muy cerrada: rebanadas más finas.
  const step = behind ? SLICE / 3 : SLICE;
  let last = NaN;
  for (let y = 0; y < f.H + WRAP; y += step) {
    const a = axis(y);
    if (behind && a < f.gap - f.w) continue;
    const turn = Math.atan2(axis(y + step) - a, step);
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const up = pose.up(y);
    const wide = f.w * pose.thin * (1 + 0.05 * up);
    // Donde dobla, las rebanadas se abrirían por fuera como un abanico: cada una crece lo que falta.
    const tall = step / cos + 0.8 + wide * Math.abs(turn - (last || turn));
    last = turn;
    const x = f.x0 + a + (step * sin) / cos / 2 - f.ox;
    ctx.setTransform(f.dpr * cos, -f.dpr * sin, f.dpr * sin, f.dpr * cos, f.dpr * x, f.dpr * (y + step / 2));
    // Despegada recibe más luz.
    const piece = cloth[Math.round(up * (LIGHTS - 1))];
    ctx.drawImage(piece, 0, (y * FINE) % period, piece.width, step * FINE, -wide / 2, -tall / 2, wide, tall);
  }
  ctx.restore();
}

/** Lo que da la vuelta por un canto recibe menos luz: abajo siempre, y en la orilla derecha cuando ya se va por atrás. */
function dimEdges(ctx: CanvasRenderingContext2D, f: Frame, pose: Pose): void {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const foot = ctx.createLinearGradient(0, f.H - 3, 0, f.H + WRAP);
  foot.addColorStop(0, 'rgba(8, 4, 2, 0)');
  foot.addColorStop(0.3, 'rgba(8, 4, 2, 0.34)');
  foot.addColorStop(1, 'rgba(8, 4, 2, 0.74)');
  ctx.fillStyle = foot;
  ctx.fillRect(f.ox, f.H - 3, f.W - f.ox + AIR.right, WRAP + 3);
  if (pose.drop > 0) {
    const side = ctx.createLinearGradient(f.W - 12, 0, f.W, 0);
    side.addColorStop(0, 'rgba(8, 4, 2, 0)');
    side.addColorStop(1, `rgba(8, 4, 2, ${(0.55 * pose.drop).toFixed(3)})`);
    ctx.fillStyle = side;
    ctx.fillRect(f.W - 12, 0, 12, f.H);
  }
  ctx.restore();
}

/** Mientras no carga el tejido se ve la liga quieta de siempre (`.cv-band`), que además da las medidas. */
export function makeBand(cover: HTMLElement, canvas: HTMLCanvasElement | null, from: number, to: number): Prop | null {
  const band = cover.querySelector<HTMLElement>('.cv-band');
  const ctx = canvas?.getContext('2d');
  if (!band || !canvas || !ctx) return null;
  const img = new Image();
  let alive = true;
  let frame: Frame | null = null;
  let cloth: HTMLCanvasElement[] = [];
  let shades: Shade[] = [];
  let shown = NaN;
  let now = 0;

  const draw = (f: Frame, u: number): void => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Se dibuja con las medidas de la tapa: el origen es su esquina, no la del lienzo.
    ctx.setTransform(f.dpr, 0, 0, f.dpr, -f.dpr * f.ox, 0);
    const pose = poseAt(u, f);
    castShade(ctx, f, pose, shades);
    lay(ctx, f, pose, cloth, false);
    if (pose.drop > 0 && pose.drop < 1) lay(ctx, f, pose, cloth, true);
    dimEdges(ctx, f, pose);
  };

  const measure = (): void => {
    const w = band.offsetWidth;
    if (!img.naturalWidth || !w) return;
    const [W, H] = [cover.offsetWidth, cover.offsetHeight];
    const x0 = band.offsetLeft + w / 2;
    const ox = Math.floor(x0 - w / 2 - AIR.left);
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    frame = { W, H, w, x0, gap: W - x0, ox, dpr };
    const [wide, tall] = [W + AIR.right - ox, H + WRAP];
    canvas.width = Math.ceil(wide * dpr);
    canvas.height = Math.ceil(tall * dpr);
    Object.assign(canvas.style, { left: `${ox}px`, width: `${wide}px`, height: `${tall}px` });
    const tile = Math.round((img.naturalHeight / img.naturalWidth) * w * FINE);
    cloth = Array.from({ length: LIGHTS }, (_, i) => weave(img, w, tile, (0.16 * i) / (LIGHTS - 1)));
    shades = [shade(w, 1.5), shade(w, 7), shade(w, 17)];
    shown = NaN;
  };

  const render = (t: number): void => {
    now = t;
    const u = part(t, from, to);
    band.style.visibility = frame || u >= 1 ? 'hidden' : '';
    if (!frame || u === shown) return;
    shown = u;
    canvas.style.visibility = u >= 1 ? 'hidden' : '';
    if (u < 1) draw(frame, u);
  };

  img.src = canvas.dataset.weave ?? '';
  img
    .decode()
    .then(() => {
      if (!alive) return;
      measure();
      render(now);
    })
    // Sin tejido queda la liga quieta y desaparece al abrir la tapa.
    .catch((error: unknown) => console.error('El tejido de la liga no cargó', error));

  return {
    measure,
    render,
    reset: () => {
      alive = false;
      band.style.visibility = '';
      canvas.removeAttribute('style');
    },
  };
}
