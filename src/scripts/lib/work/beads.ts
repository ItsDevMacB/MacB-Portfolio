// La computadora de 3K hecha con cuentitas de plástico: cada pixel es una cuenta que cae en su lugar conforme avanza el scroll. Se pinta
// en un lienzo (son más de trescientas); mientras no carga, se ve el dibujo de pixeles de siempre.
import { PC_BEADS } from '../../../data/pixel-pc';
import { clamp01, type Prop } from './shared';

const COLS = 24;
const ROWS = 19;
/** Aire alrededor del dibujo, en cuentas: ahí caen las sombras y las cuentas que vienen de arriba. */
const AIR = 1;
/** Cuántas cuentas van cayendo a la vez. */
const FALLING = 26;

/** Un color por copia: la cuenta gris se multiplica por él y conserva su brillo. */
function dye(bead: HTMLImageElement, color: string, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(bead, 0, 0, size, size);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  // El plástico también refleja: la misma cuenta, encima y muy tenue, devuelve el brillo que se come la mezcla.
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.13;
  ctx.drawImage(bead, 0, 0, size, size);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(bead, 0, 0, size, size);
  return c;
}

/** Caen de abajo hacia arriba, como se apilan, pero no en fila: cada una se adelanta o se atrasa un poco. */
const ORDER = PC_BEADS.map((b, i) => ({ ...b, when: ROWS - b.y + ((i * 7919) % 97) / 26 })).sort(
  (a, b) => a.when - b.when,
);

export async function makeBeads(scope: Element, from: number, to: number): Promise<Prop | null> {
  const box = scope.querySelector<HTMLElement>('.kk-pc');
  const canvas = box?.querySelector<HTMLCanvasElement>('canvas');
  const ctx = canvas?.getContext('2d');
  if (!box || !canvas || !ctx) return null;
  const bead = new Image();
  bead.src = canvas.dataset.bead ?? '';
  await bead.decode();

  let cell = 0;
  let inks = new Map<string, HTMLCanvasElement>();
  let shown = NaN;
  const total = ORDER.length;

  function draw(n: number): void {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const solid = Math.max(0, Math.floor(n));
    // Las sombras primero, todas juntas: ninguna cae encima de otra cuenta.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    for (let i = 0; i < solid; i++) {
      const b = ORDER[i];
      ctx.beginPath();
      ctx.arc((b.x + AIR + 0.4) * cell, (b.y + AIR + 0.64) * cell, cell * 0.47, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < Math.min(total, Math.ceil(n) + FALLING); i++) {
      const b = ORDER[i];
      const ink = inks.get(b.c);
      if (!ink) continue;
      // Las que ya cayeron, en su lugar; las siguientes vienen de cerca, más grandes y desde arriba a la derecha.
      const high = i < solid ? 0 : clamp01((i - n + 1) / FALLING);
      if (high > 0.92) continue;
      const grow = 1 + high * 1.1;
      const size = cell * grow;
      const x = (b.x + AIR + 0.5) * cell + high * high * cell * 5 - size / 2;
      const y = (b.y + AIR + 0.5) * cell - high * high * cell * 9 - size / 2;
      ctx.drawImage(ink, x, y, size, size);
    }
  }

  return {
    measure: () => {
      const w = box.offsetWidth;
      if (!w) return;
      const dense = Math.min(2, window.devicePixelRatio || 1);
      const next = (w * dense) / COLS;
      if (Math.abs(next - cell) < 0.01) return;
      cell = next;
      canvas.width = Math.round(cell * (COLS + AIR * 2));
      canvas.height = Math.round(cell * (ROWS + AIR * 2));
      const size = Math.ceil(cell * 2);
      inks = new Map([...new Set(ORDER.map((b) => b.c))].map((c) => [c, dye(bead, c, size)]));
      shown = NaN;
    },
    render: (t) => {
      if (!cell) return;
      // Empieza en negativo: así la primera cuenta también viene desde arriba.
      const n = Math.round(clamp01((t - from) / (to - from)) * (total + FALLING) * 2) / 2 - FALLING;
      box.classList.add('has-beads');
      if (n === shown) return;
      shown = n;
      draw(n);
    },
    reset: () => box.classList.remove('has-beads'),
  };
}
