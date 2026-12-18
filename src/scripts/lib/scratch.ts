// Rasca y borra (Preguntas, Faq.astro): una nota cubierta de grafito que solo borra la goma. Se borra por donde pasa
// la punta, poco a poco y de forma dispareja, como una goma real (hacen falta varias pasadas y deja vetas); suelta
// migajas de grafito y no se rellena: lo borrado se queda así hasta recargar la página.
// El grafito se pinta una sola vez en un <canvas>; cada roce «muerde» con destination-out un sello con ruido del
// tamaño de la punta de la goma, girado como la goma. El texto de la nota vive en el HTML (accesible siempre).

export interface Scratch {
  /** Mide la tarjeta (al empezar a tallar y al hacer scroll). */
  cache: () => void;
  /** Talla con la goma centrada en (x, y) de pantalla. Devuelve si tocó grafito. */
  rubAt: (x: number, y: number) => boolean;
  /** Terminó la pasada (soltó la goma): el siguiente roce no se une con el último punto. */
  endRub: () => void;
  /** Recorrido en zigzag sobre la tarjeta, en px de pantalla (la pasada del botón, para teclado). */
  path: () => [number, number][];
  /** Destapa de golpe con un fundido (movimiento reducido o pausado). */
  reveal: () => void;
}

interface Options {
  card: HTMLElement;
  /** Ancho de la punta de la goma (px). */
  tip: () => number;
  /** Cayó grafito en (x, y) de pantalla (para la migaja). */
  onCrumb?: (x: number, y: number) => void;
  /** Se destapó casi toda la nota (una sola vez). */
  onClear?: () => void;
}

/** Cuánto grafito quita cada sello con una punta de REF_TIP px (0…1): una pasada deja ~½, tres casi destapan. */
const BITE = 0.042;
/** La punta de la goma de escritorio (136 px × 0.6). Con una punta menor se enciman menos sellos por pasada, así que
 * cada sello muerde más: cuesta lo mismo en celular que en escritorio. */
const REF_TIP = 82;
/** Distancia entre sellos a lo largo del trazo (px). */
const STEP = 2.5;
/** Tope de sellos por roce: con el puntero muy rápido un solo evento recorre cientos de px y, a 2.5 px por sello, trababa
 * el hilo (cada sello es un drawImage girado sobre un canvas por software). Al toparse, se separan los sellos y cada uno
 * muerde más, para que el borrado por distancia sea el mismo. */
const MAX_STAMPS = 8;
/** Lo máximo que puede crecer el mordisco de un sello al compensar la separación. */
const MAX_BITE_ALPHA = 0.55;
/** Grado de la goma dibujada (la punta muerde inclinada). */
const TIP_ANGLE = (-14 * Math.PI) / 180;
const CRUMB_EVERY = 16;
/** Desde qué fracción destapada se da por descubierta. */
const CLEAR_AT = 0.82;
const MEASURE_EVERY = 450;
/** Lado de la copia reducida con que se mide cuánto se destapó. */
const PROBE = 48;

/** Aleatorio con semilla: el grafito sale igual en cada visita. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Grafito de lápiz: base tupida con borde irregular, tres capas de rayado cruzado con brillo y polvo. */
function paintCoat(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const r = rng(7);
  const inset = 5;
  const edge: [number, number][] = [];
  const jag = (n: number) => (r() - 0.5) * n;
  for (let x = inset; x <= w - inset; x += 14) edge.push([x, inset + jag(6)]);
  for (let y = inset; y <= h - inset; y += 14) edge.push([w - inset + jag(6), y]);
  for (let x = w - inset; x >= inset; x -= 14) edge.push([x, h - inset + jag(6)]);
  for (let y = h - inset; y >= inset; y -= 14) edge.push([inset + jag(6), y]);
  ctx.beginPath();
  edge.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = 'rgba(52, 52, 58, 0.97)';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const hatch = (angle: number, gap: number, color: string, width: number) => {
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(angle);
    const span = Math.hypot(w, h) / 2 + 10;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    // Zigzag continuo, como un garabato que va y viene sin levantar el lápiz.
    for (let y = -span, dir = 1; y < span; y += gap, dir = -dir) {
      const x0 = -span * dir;
      ctx.moveTo(x0, y + jag(3));
      for (let k = 1; k <= 6; k++) ctx.lineTo(x0 + (2 * span * dir * k) / 6, y + gap * 0.5 + jag(4));
    }
    ctx.stroke();
    ctx.restore();
  };
  hatch(0.6, 6, 'rgba(28, 28, 32, 0.55)', 2.6);
  hatch(-0.5, 7, 'rgba(36, 36, 40, 0.5)', 2.2);
  hatch(1.15, 9, 'rgba(110, 110, 120, 0.28)', 1.6);
  // Polvo: brillos del grafito y motas oscuras.
  for (let i = 0; i < (w * h) / 40; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(255, 255, 255, 0.07)' : 'rgba(10, 10, 12, 0.2)';
    ctx.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
  }
  ctx.restore();
}

/** Sello de la punta de la goma: rectángulo redondeado de bordes suaves con ruido (deja vetas). */
function makeBite(wPx: number, hPx: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(wPx));
  c.height = Math.max(2, Math.round(hPx));
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(c.width, c.height);
  const r = rng(23);
  // Ruido por vetas: cambia poco a lo largo (x) y mucho a lo ancho (y), como el desgaste de una goma.
  const rows = Array.from({ length: c.height }, () => 0.35 + 0.65 * r());
  const rad = Math.min(c.width, c.height) * 0.45;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const dx = Math.max(rad - x, 0, x - (c.width - 1 - rad));
      const dy = Math.max(rad - y, 0, y - (c.height - 1 - rad));
      const d = Math.hypot(dx, dy) / rad;
      const soft = Math.max(0, 1 - d * d);
      const a = soft * rows[y] * (0.75 + 0.25 * r());
      const i = (y * c.width + x) * 4;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function createScratch({ card, tip, onCrumb, onClear }: Options): Scratch | null {
  const canvas = card.querySelector<HTMLCanvasElement>('.rb-coat');
  const ctx = canvas?.getContext('2d', { willReadFrequently: true });
  const w0 = card.offsetWidth;
  const h0 = card.offsetHeight;
  if (!canvas || !ctx || !w0 || !h0) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w0 * dpr);
  canvas.height = Math.round(h0 * dpr);
  ctx.scale(dpr, dpr);
  paintCoat(ctx, w0, h0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Hasta aquí el canvas tapaba con un gris liso de CSS (para que la nota no se asome antes de pintar).
  card.classList.add('is-painted');

  // Geometría de la tarjeta en pantalla: centro, giro (CSS rotate) y escala del canvas (si cambió de tamaño).
  let cx = 0;
  let cy = 0;
  /** Scroll al medir: el centro se corrige con el scroll actual (drag.ts mueve la goma en el mismo scroll). */
  let sx0 = 0;
  let sy0 = 0;
  let cos = 1;
  let sin = 0;
  let sx = dpr;
  let sy = dpr;
  let bite: HTMLCanvasElement | null = null;
  let biteFor = 0;
  let prev: [number, number] | null = null;
  let travel = 0;
  let lastMeasure = 0;
  let clear = false;

  const cache = () => {
    const r = card.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    sx0 = window.scrollX;
    sy0 = window.scrollY;
    const deg = parseFloat(getComputedStyle(card).rotate) || 0;
    cos = Math.cos((-deg * Math.PI) / 180);
    sin = Math.sin((-deg * Math.PI) / 180);
    sx = canvas.width / card.offsetWidth;
    sy = canvas.height / card.offsetHeight;
    const t = tip();
    if (!bite || Math.abs(t - biteFor) > 2) {
      biteFor = t;
      bite = makeBite(t * sx, t * 0.55 * sy);
    }
  };

  /** Punto de pantalla → px del canvas (deshace el giro de la tarjeta). */
  /** Centro de la tarjeta en pantalla ahora (el medido, corrido por el scroll desde entonces). */
  const center = (): [number, number] => [cx + sx0 - window.scrollX, cy + sy0 - window.scrollY];

  const toCanvas = (x: number, y: number): [number, number] => {
    const [ox, oy] = center();
    const dx = x - ox;
    const dy = y - oy;
    const lx = dx * cos - dy * sin + card.offsetWidth / 2;
    const ly = dx * sin + dy * cos + card.offsetHeight / 2;
    return [lx * sx, ly * sy];
  };

  const alphaAt = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return 0;
    return ctx.getImageData(px | 0, py | 0, 1, 1).data[3];
  };

  const stamp = (px: number, py: number, gain = 1) => {
    if (!bite) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha =
      Math.min(MAX_BITE_ALPHA, Math.min(0.2, (BITE * REF_TIP) / Math.max(biteFor, 20)) * gain) * (0.7 + Math.random() * 0.6);
    ctx.translate(px + (Math.random() - 0.5) * 2 * sx, py + (Math.random() - 0.5) * 2 * sy);
    ctx.rotate(TIP_ANGLE);
    ctx.drawImage(bite, -bite.width / 2, -bite.height / 2);
    ctx.restore();
  };

  const finish = () => {
    clear = true;
    card.classList.add('is-clear');
    onClear?.();
  };

  // Cuánto se destapó, sobre una copia reducida (leer el canvas entero son ~4 MB con dpr 2).
  const probe = document.createElement('canvas');
  probe.width = PROBE;
  probe.height = PROBE;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  const measure = () => {
    lastMeasure = performance.now();
    if (clear || !pctx) return;
    pctx.clearRect(0, 0, PROBE, PROBE);
    pctx.drawImage(canvas, 0, 0, PROBE, PROBE);
    const { data } = pctx.getImageData(0, 0, PROBE, PROBE);
    let gone = 0;
    let n = 0;
    for (let i = 3; i < data.length; i += 4) {
      n++;
      if (data[i] < 40) gone++;
    }
    if (gone / n >= CLEAR_AT) finish();
  };

  const rubAt = (x: number, y: number) => {
    const [px, py] = toCanvas(x, y);
    const reach = (bite?.width ?? 0) / 2;
    const inside = px > -reach && py > -reach && px < canvas.width + reach && py < canvas.height + reach;
    if (!inside) {
      prev = null;
      return false;
    }
    const covered = alphaAt(px, py) > 40;
    if (prev) {
      const dist = Math.hypot(px - prev[0], py - prev[1]);
      const wanted = Math.max(1, Math.ceil(dist / (STEP * sx)));
      const steps = Math.min(wanted, MAX_STAMPS);
      const gain = wanted / steps;
      for (let i = 1; i <= steps; i++)
        stamp(prev[0] + ((px - prev[0]) * i) / steps, prev[1] + ((py - prev[1]) * i) / steps, gain);
      if (covered) {
        travel += dist / sx;
        while (travel > CRUMB_EVERY) {
          travel -= CRUMB_EVERY;
          onCrumb?.(x, y + biteFor * 0.25);
        }
      }
    } else {
      stamp(px, py);
    }
    prev = [px, py];
    if (performance.now() - lastMeasure > MEASURE_EVERY) measure();
    return covered;
  };

  const endRub = () => {
    prev = null;
    travel = 0;
    measure();
  };

  const path = () => {
    cache();
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const pts: [number, number][] = [];
    // Tantas filas como hagan falta para que la punta (alto ≈ 0.55 × ancho) cubra la nota en una pasada.
    const rows = Math.min(8, Math.max(4, Math.round(h / (biteFor * 0.55 * 1.6))));
    for (let i = 0; i <= rows; i++) {
      const ly = h * (0.12 + (0.76 * i) / rows) - h / 2;
      const lx = (i % 2 ? 0.42 : -0.42) * w;
      // De vuelta a pantalla: giro inverso al de toCanvas.
      const [ox, oy] = center();
      pts.push([ox + lx * cos + ly * sin, oy - lx * sin + ly * cos]);
    }
    return pts;
  };

  const reveal = () => {
    card.classList.add('is-revealed');
    if (!clear) finish();
  };

  cache();
  return { cache, rubAt, endRub, path, reveal };
}
