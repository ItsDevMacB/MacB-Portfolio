// La tinta: la frase, los avisos y la firma se dibujan en una hoja aparte y el lienzo las pinta encima del cielo (shaders.ts, INK_FS). Así
// cada letra sabe qué nube tiene detrás y cambia de color con ella. El texto de la página sigue en su lugar, transparente: es el que se
// lee en voz alta, se selecciona y se toca. Lo que lleva tinta se marca con data-ink="cuándo empieza y cuánto tarda", en segundos.
import { SIGNATURE } from '../../../data/logo';
import { WRITING } from './shaders';

export interface InkSheet {
  canvas: HTMLCanvasElement;
  /** Renglón del lienzo en el que empieza, en pixeles de la pantalla. */
  top: number;
}

/** Un pedazo de texto que cabe en un renglón, tal como lo acomodó la página. */
interface Run {
  text: string;
  left: number;
  right: number;
  top: number;
  holder: Element;
}

type Pen = CanvasRenderingContext2D;
type Span = readonly [start: number, seconds: number];

/** Lo que se deja libre arriba de la primera letra: ahí cabe su halo. */
const MARGIN = 18;
/** Desde este tamaño basta con 3:1 de contraste; más chica, 4.5:1. */
const BIG = 24;
/** La firma: en cuántos tramos se parte cada trazo, cuánto espera al anterior y cuánto tarda. */
const STEPS = 26;
const STROKE = { gap: 0.24, seconds: 0.55, width: 2.5 };
/** El subrayado de «Saber más», en px (sky.css, .sky-card u). */
const LINE = { below: 3, thick: 1.5 };

/** En la hoja no van colores: verde = a qué hora se escribe, azul = si es letra chica (así lo lee el sombreador). */
const tone = (seconds: number, isFine: boolean): string =>
  `rgb(255 ${Math.round((Math.min(seconds, WRITING) / WRITING) * 255)} ${isFine ? 255 : 0})`;

function spanOf(el: Element): Span {
  const [start = 0, seconds = 1] = (el.getAttribute('data-ink') ?? '').split(' ').map(Number);
  return [start, seconds];
}

/** Recorre las letras y las junta por renglón. Los espacios que la página no pinta no miden nada y se saltan. */
function runsOf(el: Element): Run[] {
  const runs: Run[] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode as Text;
    const holder = node.parentElement ?? el;
    let line: Run | null = null;
    for (let i = 0; i < node.length; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getClientRects()[0];
      if (!box?.width) continue;
      if (!line || Math.abs(line.top - box.top) > 2) {
        line = { text: '', left: box.left, right: box.right, top: box.top, holder };
        runs.push(line);
      }
      line.text += /\s/.test(node.data[i]) ? ' ' : node.data[i];
      line.right = box.right;
    }
  }
  return runs;
}

function write(pen: Pen, el: Element, runs: readonly Run[], dpr: number): void {
  const [start, seconds] = spanOf(el);
  const total = runs.reduce((sum, run) => sum + run.right - run.left, 0);
  let done = 0;
  for (const { text, left, right, top, holder } of runs) {
    const { fontStyle, fontWeight, fontSize, fontFamily } = getComputedStyle(holder);
    const isFine = parseFloat(fontSize) < BIG;
    const width = right - left;
    const ink = pen.createLinearGradient(0, 0, width, 0);
    ink.addColorStop(0, tone(start + (seconds * done) / total, isFine));
    done += width;
    ink.addColorStop(1, tone(start + (seconds * done) / total, isFine));
    pen.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    pen.fillStyle = ink;
    const { width: drawn, fontBoundingBoxAscent } = pen.measureText(text);
    const base = top + Math.round(fontBoundingBoxAscent);
    pen.save();
    pen.translate(left, base);
    // La página redondea el paso de cada letra y el lienzo no siempre: se estira lo que falte.
    pen.scale(drawn ? width / drawn : 1, 1);
    pen.fillText(text, 0, 0);
    pen.restore();
    if (!holder.closest('u')) continue;
    const thick = Math.max(1, Math.round(LINE.thick * dpr)) / dpr;
    pen.save();
    pen.translate(left, Math.round((base + LINE.below) * dpr) / dpr);
    pen.fillRect(0, 0, width, thick);
    pen.restore();
  }
}

/** La firma va por tramos, cada uno con su hora. La rúbrica está guardada al revés y empieza por la otra punta. */
function sign(pen: Pen, svg: SVGSVGElement, box: DOMRect): void {
  const [start] = spanOf(svg);
  const scale = box.width / svg.viewBox.baseVal.width;
  pen.save();
  pen.translate(box.left, box.top);
  pen.scale(scale, scale);
  pen.lineWidth = STROKE.width;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  svg.querySelectorAll('path').forEach((path, n) => {
    const line = new Path2D(SIGNATURE.d[n]);
    const long = path.getTotalLength();
    const step = long / STEPS;
    const isBackwards = SIGNATURE.reverse.includes(n);
    const from = start + n * STROKE.gap;
    pen.setLineDash([step, long * 2]);
    // Del último tramo al primero: la punta redonda de cada uno queda debajo del anterior.
    for (let i = STEPS - 1; i >= 0; i -= 1) {
      const at = isBackwards ? STEPS - 1 - i : i;
      pen.lineDashOffset = -at * step;
      pen.strokeStyle = tone(from + (STROKE.seconds * i) / STEPS, true);
      pen.stroke(line);
    }
  });
  pen.restore();
}

const isShown = (el: Element): boolean => el.getClientRects().length > 0;

/** Pasa a la hoja todo lo que lleve data-ink. `size` es lo que mide el lienzo en pixeles de la pantalla. */
export function writeInk(root: HTMLElement, size: { w: number; h: number }, dpr: number): InkSheet | null {
  const all = [...root.querySelectorAll('[data-ink]')].filter(isShown);
  const marks = all.map((el) => ({
    el,
    box: el.getBoundingClientRect(),
    runs: el instanceof SVGSVGElement ? [] : runsOf(el),
  }));
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen || !marks.length) return null;
  const { left, top: roof } = root.getBoundingClientRect();
  const first = Math.min(...marks.map(({ box }) => box.top)) - roof - MARGIN;
  const top = Math.max(0, Math.floor(first * dpr));
  canvas.width = size.w;
  canvas.height = Math.max(1, size.h - top);
  pen.setTransform(dpr, 0, 0, dpr, -left * dpr, -roof * dpr - top);
  for (const { el, box, runs } of marks) {
    if (el instanceof SVGSVGElement) sign(pen, el, box);
    else write(pen, el, runs, dpr);
  }
  return { canvas, top };
}
