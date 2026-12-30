// Lo que se ve de lejos en las pantallas del escritorio. La de la laptop es la misma sección «Lo que uso»: se copia de la página (dónde
// quedó cada letra) a un lienzo, y de ahí va a la tarjeta. Al acercarse, la página de verdad toma su lugar y no se nota el cambio. La del
// celular es un reloj, con las nubes de «Nueva vida».
import { fontOf, runsOf } from '../runs';
import { paneOf } from './glass';
import { GLASS } from './rig';
import type { Size } from './spots';

type Pen = CanvasRenderingContext2D;

/** Cuántos pixeles mide la pantalla de la laptop y la del celular. */
const WIDE = 1280;
const TALL = Math.round((WIDE * GLASS.h) / GLASS.w);
const PHONE: Size = { w: 640, h: 290 };

function blank(w: number, h: number): { canvas: HTMLCanvasElement; pen: Pen } {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('No hay dónde pintar las pantallas del escritorio');
  return { canvas, pen };
}

/** Llena esa caja con la imagen, sin deformarla. */
function cover(pen: Pen, image: ImageBitmap, w: number, h: number): void {
  const k = Math.max(w / image.width, h / image.height);
  pen.drawImage(image, (w - image.width * k) / 2, (h - image.height * k) / 2, image.width * k, image.height * k);
}

const isSeen = (el: Element): boolean => el.getClientRects().length > 0;

/** El fondo, la orilla y las esquinas de un elemento. */
function slab(pen: Pen, el: Element | null): void {
  if (!el || !isSeen(el)) return;
  const { left, top, width, height } = el.getBoundingClientRect();
  const { backgroundColor, borderTopColor, borderTopWidth, borderBottomWidth, borderBottomColor, ...style } =
    getComputedStyle(el);
  const round = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius].map(parseFloat);
  pen.beginPath();
  pen.roundRect(left, top, width, height, [round[0], round[1], round[2], round[2]]);
  pen.fillStyle = backgroundColor;
  pen.fill();
  if (parseFloat(borderTopWidth) > 0) {
    pen.strokeStyle = borderTopColor;
    pen.lineWidth = parseFloat(borderTopWidth);
    pen.stroke();
  } else if (parseFloat(borderBottomWidth) > 0) {
    pen.fillStyle = borderBottomColor;
    pen.fillRect(left, top + height - parseFloat(borderBottomWidth), width, parseFloat(borderBottomWidth));
  }
}

function drawing(pen: Pen, svg: SVGSVGElement): void {
  if (!isSeen(svg)) return;
  const { left, top, width } = svg.getBoundingClientRect();
  const { x, y, width: across } = svg.viewBox.baseVal;
  const k = width / across;
  pen.save();
  pen.translate(left, top);
  pen.scale(k, k);
  pen.translate(-x, -y);
  svg.querySelectorAll('path').forEach((path) => {
    const { fill, stroke, strokeWidth } = getComputedStyle(path);
    const line = new Path2D(path.getAttribute('d') ?? '');
    if (fill !== 'none') {
      pen.fillStyle = fill;
      pen.fill(line);
    }
    if (stroke === 'none') return;
    [pen.strokeStyle, pen.lineWidth, pen.lineCap, pen.lineJoin] = [stroke, parseFloat(strokeWidth), 'round', 'round'];
    pen.stroke(line);
  });
  pen.restore();
}

function words(pen: Pen, el: Element): void {
  for (const { text, left, right, top, holder } of runsOf(el)) {
    const { font, color } = fontOf(holder);
    pen.font = font;
    pen.fillStyle = color;
    const { width, fontBoundingBoxAscent } = pen.measureText(text);
    pen.save();
    pen.translate(left, top + fontBoundingBoxAscent);
    pen.scale(width ? (right - left) / width : 1, 1);
    pen.fillText(text, 0, 0);
    pen.restore();
  }
}

/** Pinta dentro de ese elemento: lo que quedó fuera de su ventana (la terminal se recorre) no se ve. */
function inside(pen: Pen, el: Element | null, draw: (el: Element) => void): void {
  if (!el || !isSeen(el)) return;
  const { left, top, width, height } = el.getBoundingClientRect();
  pen.save();
  pen.beginPath();
  pen.rect(left, top, width, height);
  pen.clip();
  draw(el);
  pen.restore();
}

/** Lo que está chueco se mide derecho y se gira al pintarlo: las cajas que da el navegador nunca van inclinadas. */
function tilted(pen: Pen, el: HTMLElement | null, draw: (el: HTMLElement) => void): void {
  if (!el || !isSeen(el)) return;
  const turn = parseFloat(getComputedStyle(el).rotate) || 0;
  const before = el.style.rotate;
  el.style.rotate = 'none';
  const { left, top, width, height } = el.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  pen.save();
  pen.translate(x, y);
  pen.rotate((turn * Math.PI) / 180);
  pen.translate(-x, -y);
  draw(el);
  pen.restore();
  el.style.rotate = before;
}

/** La sección, tal como está acomodada en este momento. Solo sirve quieta y en su lugar: se mide sobre la página. */
export function paintLaptop(view: HTMLElement, wall: ImageBitmap, size: Size): HTMLCanvasElement {
  const { canvas, pen } = blank(WIDE, TALL);
  const pane = paneOf(size);
  const k = ((pane.w / size.w) * WIDE) / GLASS.w;
  // En celular la pantalla es una caja con zoom (zoom.ts): se mide sin encoger y se pinta con la misma escala y en el mismo lugar.
  const desk = view.classList.contains('is-mini') ? view.querySelector<HTMLElement>('.tm-desk') : null;
  const zoomed = desk?.style.transform ?? '';
  if (desk) desk.style.transform = 'none';
  const zoom = desk ? new DOMMatrix(zoomed || 'none') : new DOMMatrix();
  const { left, top } = view.getBoundingClientRect();
  const [x, y] = [(WIDE - size.w * k) / 2 + zoom.e * k, (TALL - size.h * k) / 2 + zoom.f * k];
  cover(pen, wall, WIDE, TALL);
  // La caja con zoom no llena la pantalla: alrededor queda su mismo fondo, apagado, para que de lejos la laptop no se vea negra.
  if (desk) {
    pen.save();
    pen.globalAlpha = 0.62;
    pen.fillStyle = getComputedStyle(view).backgroundColor;
    pen.fillRect(0, 0, WIDE, TALL);
    pen.restore();
  }
  pen.setTransform(k * zoom.a, 0, 0, k * zoom.a, x - left * k * zoom.a, y - top * k * zoom.a);
  if (desk) {
    // Todo lo del escritorio queda dentro de él, con el fondo recortado igual que en la página.
    pen.save();
    pen.beginPath();
    pen.rect(left, top, desk.offsetWidth, desk.offsetHeight);
    pen.clip();
    const fill = Math.max(desk.offsetWidth / wall.width, desk.offsetHeight / wall.height);
    const [w, h] = [wall.width * fill, wall.height * fill];
    pen.drawImage(wall, left + (desk.offsetWidth - w) / 2, top + (desk.offsetHeight - h) / 2, w, h);
  }
  tilted(pen, view.querySelector('.tm-note'), (note) => {
    slab(pen, note);
    slab(pen, note.querySelector('.tm-tape'));
    words(pen, note);
  });
  view
    .querySelectorAll('.tm-win, .tm-top, [aria-selected="true"], .tm-pill, .tm-spaces b')
    .forEach((el) => slab(pen, el));
  view.querySelectorAll<SVGSVGElement>('.tm-bar svg, .tm-pet svg').forEach((svg) => drawing(pen, svg));
  for (const el of view.querySelectorAll('.tm-bar, .tm-tabs')) words(pen, el);
  inside(pen, view.querySelector('.tm-body:not([hidden])'), (body) => {
    body.querySelectorAll('h4, .tm-full, .tm-full i, .tm-inks i, .tm-caret').forEach((el) => slab(pen, el));
    words(pen, body);
  });
  if (desk) {
    pen.restore();
    desk.style.transform = zoomed;
  }
  return canvas;
}

/** El celular en su base, con la hora de verdad. */
export function paintPhone(sky: ImageBitmap, time: string, lang: string, fontFamily: string): HTMLCanvasElement {
  const { w, h } = PHONE;
  const { canvas, pen } = blank(w, h);
  cover(pen, sky, w, h);
  pen.fillStyle = 'rgb(20 8 24 / 0.34)';
  pen.fillRect(0, 0, w, h);
  const day = new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Mexico_City',
  }).format(new Date());
  pen.fillStyle = '#fffaf0';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.font = `700 150px ${fontFamily}`;
  pen.fillText(time, w / 2, h * 0.43);
  pen.font = `600 32px ${fontFamily}`;
  pen.fillText(day, w / 2, h * 0.8);
  return canvas;
}
