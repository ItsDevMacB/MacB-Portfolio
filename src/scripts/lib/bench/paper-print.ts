// Lo que va impreso en la tira que se corta: por delante, las marcas de imprenta (línea de corte, registro y barra de
// color con la paleta del sitio), un motivo a crayón y la nota a mano; por detrás, papel de scrapbook a rayas.
// Se dibuja una sola vez en canvas 2D y lo usan igual la versión WebGL y la de CSS.

export interface PaperSkin {
  paper: string;
  ink: string;
  note: string;
  /** Aros a crayón. */
  motif: readonly string[];
  /** Rayas del reverso. */
  back: readonly [string, string];
  /** Raya delgada del reverso. */
  thread: string;
  swatches: readonly string[];
}

export interface PrintSpec {
  width: number;
  height: number;
  /** Alto contra el que se acomoda lo impreso: en celular el papel sigue más abajo, donde casi nunca se ve. */
  view: number;
  dpr: number;
  skin: PaperSkin;
  note: string;
}

const HAND = '"Shantell Sans"';
/** La nota se escribe con la letra del sitio: hay que esperar a que cargue antes de imprimir. */
export const handReady = (): Promise<unknown> => document.fonts.load(`500 26px ${HAND}`);

/** Los colores salen de los tokens del tema activo. */
export function readSkin(root: HTMLElement): PaperSkin {
  const css = getComputedStyle(root);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const soul = root.classList.contains('t-soul');
  return {
    paper: v('--bg'),
    ink: v('--text'),
    note: soul ? v('--cobN') : v('--cob'),
    motif: soul ? [v('--stone'), v('--cobN')] : [v('--cob'), v('--ter')],
    back: soul ? [v('--musN'), v('--cream')] : [v('--mus'), v('--sheet')],
    thread: v('--car'),
    swatches: ['--text', '--cob', '--pas', '--turq', '--mus', '--ter', '--car'].map(v),
  };
}

function sheet({ width, height, dpr }: PrintSpec): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no da un canvas 2D');
  ctx.scale(canvas.width / width, canvas.height / height);
  return ctx;
}

/** Azar con semilla: la impresión sale igual cada vez que se vuelve a dibujar. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mosaico de huecos: lo que el crayón no alcanza a pintar por el grano del papel. Vetas verticales, como #crayon. */
function crayonGaps(): HTMLCanvasElement {
  const size = 256;
  const rnd = seeded(7);
  const small = document.createElement('canvas');
  small.width = size;
  small.height = 40;
  const sctx = small.getContext('2d')!;
  const px = sctx.createImageData(small.width, small.height);
  for (let i = 0; i < px.data.length; i += 4) {
    const n = (rnd() + rnd() + rnd()) / 3;
    px.data[i + 3] = Math.max(0, Math.min(255, (n - 0.5) * 1500));
  }
  sctx.putImageData(px, 0, 0);
  const tile = document.createElement('canvas');
  tile.width = tile.height = size;
  tile.getContext('2d')!.drawImage(small, 0, 0, size, size);
  return tile;
}

/** Pinta `draw` como crayón: dibuja aparte y le borra las vetas. */
function crayon(
  ctx: CanvasRenderingContext2D,
  spec: PrintSpec,
  alpha: number,
  draw: (c: CanvasRenderingContext2D) => void,
) {
  const layer = sheet(spec);
  draw(layer);
  const gaps = layer.createPattern(crayonGaps(), 'repeat');
  if (gaps) {
    layer.globalCompositeOperation = 'destination-out';
    layer.fillStyle = gaps;
    layer.fillRect(0, 0, spec.width, spec.height);
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(layer.canvas, 0, 0, spec.width, spec.height);
  ctx.restore();
}

const line = (ctx: CanvasRenderingContext2D, ...p: readonly number[]) => {
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
  ctx.stroke();
};

/** Cruz de registro: con ella se alinean las tintas en imprenta. */
function register(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  line(ctx, x - r * 1.7, y, x + r * 1.7, y);
  line(ctx, x, y - r * 1.7, x, y + r * 1.7);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

/** Guiones de la línea de corte. El hero lleva la otra mitad del grosor (bench.css usa la misma medida). */
export const DASH = { on: 14, off: 10, thick: 1.5 } as const;

export function printFront(spec: PrintSpec): HTMLCanvasElement {
  const { width: w, view: h, skin, note } = spec;
  const ctx = sheet(spec);
  const small = w < 700;
  const u = small ? 0.8 : Math.min(1.35, Math.max(0.85, w / 1440));
  ctx.fillStyle = skin.paper;
  ctx.fillRect(0, 0, w, spec.height);

  crayon(ctx, spec, 0.34, (c) => {
    c.lineWidth = 20 * u;
    const cx = w * (small ? 0.84 : 0.79);
    const cy = h * 0.98;
    [0.72, 0.56, 0.4, 0.24, 0.09].forEach((k, i) => {
      c.strokeStyle = skin.motif[i % skin.motif.length];
      c.beginPath();
      c.arc(cx, cy, h * k, 0, Math.PI * 2);
      c.stroke();
    });
  });

  ctx.strokeStyle = ctx.fillStyle = skin.ink;
  ctx.globalAlpha = 0.85;
  for (let x = 0; x < w; x += DASH.on + DASH.off) ctx.fillRect(x, 0, DASH.on, DASH.thick);
  // Marcas de corte en las dos orillas y cruces de registro.
  ctx.lineWidth = 1.4;
  const m = small ? 14 : 26 * u;
  line(ctx, m, 16, m, 16 + 34 * u);
  line(ctx, w - m, 16, w - m, 16 + 34 * u);
  const barX = small ? 52 : w * 0.19;
  const barY = h * (small ? 0.58 : 0.5);
  register(ctx, barX - 30 * u, barY + 27 * u, 8 * u);
  register(ctx, small ? w - 40 : w * 0.6, small ? h * 0.3 : barY + 27 * u, 8 * u);
  ctx.globalAlpha = 1;

  // Barra de color: tinta plena arriba y su media tinta abajo.
  const side = 27 * u;
  skin.swatches.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(barX + i * side, barY, side + 0.4, side);
    ctx.globalAlpha = 0.45;
    ctx.fillRect(barX + i * side, barY + side, side + 0.4, side);
    ctx.globalAlpha = 1;
  });

  // Nota a mano, con su flecha hacia la línea.
  const nx = small ? w * 0.36 : w * 0.5 + 54 * u;
  const ny = small ? 58 : 82 * u;
  ctx.save();
  ctx.translate(nx, ny);
  ctx.rotate(-0.045);
  ctx.fillStyle = ctx.strokeStyle = skin.note;
  ctx.font = `500 ${Math.round(small ? 22 : 27 * u)}px ${HAND}, cursive`;
  ctx.fillText(note, 0, 0);
  ctx.lineWidth = 2.4;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, -8);
  ctx.bezierCurveTo(-34 * u, -10 * u, -46 * u, -28 * u, -45 * u, -58 * u);
  ctx.moveTo(-54 * u, -46 * u);
  ctx.lineTo(-45 * u, -60 * u);
  ctx.lineTo(-33 * u, -48 * u);
  ctx.stroke();
  ctx.restore();
  return ctx.canvas;
}

export function printBack(spec: PrintSpec): HTMLCanvasElement {
  const { width: w, height: h, skin } = spec;
  const ctx = sheet(spec);
  const band = w < 700 ? 24 : Math.min(44, Math.max(28, w / 40));
  ctx.fillStyle = skin.back[1];
  ctx.fillRect(0, 0, w, h);
  for (let x = 0, i = 0; x < w; x += band, i++) {
    if (i % 2) {
      ctx.fillStyle = skin.thread;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x + band / 2 - 1, 0, 2, h);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = skin.back[0];
      ctx.fillRect(x, 0, band, h);
    }
  }
  return ctx.canvas;
}
