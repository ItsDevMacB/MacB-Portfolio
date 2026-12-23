// Los recortes del retrato sin WebGL («Efectos 3D» apagados, equipos que no pueden o movimiento reducido): misma coreografía en
// un lienzo 2D. La pieza no se curva; se acorta hacia la orilla que se levanta y su sombra se separa.
import { CELL, COPY, dotSize, EDGE, plateOf, reprint, TILT } from './inks';
import type { Frame, PortraitArt, PortraitView, Stage } from './portrait-gl';
import { BITS, HEIGHT, WIDTH, type Bit, type Pose } from './pose';

const CAMERA = 3300;

/** Cuánto se acorta la pieza en la dirección en que se dobla y qué tan alto queda, en promedio. */
function bent({ reach: [from, to] }: Bit, { fold, radius, z }: Pose): { shrink: number; rise: number } {
  const a = Math.max(0, to - fold) / radius;
  const kept = Math.min(fold, to) - from + radius * Math.sin(Math.min(a, 2.4));
  return { shrink: Math.max(0.2, kept / (to - from)), rise: z + radius * (1 - Math.cos(a)) * 0.5 };
}

function pad(): { sheet: HTMLCanvasElement; pen: CanvasRenderingContext2D } {
  const sheet = document.createElement('canvas');
  const pen = sheet.getContext('2d');
  if (!pen) throw new Error('El navegador no dio un lienzo 2D');
  return { sheet, pen };
}

/** El círculo por el que asoma la otra tirada: lleno al centro y con puntos de trama que se achican hacia la orilla. */
function screen(pen: CanvasRenderingContext2D, [x, y]: Frame['at'], radius: number): void {
  const [c, s] = TILT;
  const u = (x * c + y * s) / CELL;
  const v = (y * c - x * s) / CELL;
  const reach = Math.ceil(radius / CELL) + 1;
  pen.beginPath();
  if (radius > EDGE) pen.arc(x, y, radius - EDGE, 0, Math.PI * 2);
  for (let i = Math.floor(u) - reach; i <= u + reach; i++) {
    for (let j = Math.floor(v) - reach; j <= v + reach; j++) {
      const [a, b] = [(i + 0.5) * CELL, (j + 0.5) * CELL];
      const px = a * c - b * s;
      const py = a * s + b * c;
      const k = (radius - Math.hypot(px - x, py - y)) / EDGE;
      if (k <= 0 || k >= 1.1 || px < -CELL || py < -CELL || px > WIDTH + CELL || py > HEIGHT + CELL) continue;
      const r = dotSize(Math.min(1, k)) * CELL;
      pen.moveTo(px + r, py);
      pen.arc(px, py, r, 0, Math.PI * 2);
    }
  }
  pen.fill();
}

export function createPortrait2D(canvas: HTMLCanvasElement, { bits }: PortraitArt): PortraitView {
  const ctx = canvas.getContext('2d');
  const layer = pad();
  const mask = pad();
  const plates = BITS.map(plateOf);
  /** Hojas ya reimpresas: la fotocopia y las tiradas en uso. */
  const sheets = new Map<number, ImageBitmap | HTMLCanvasElement>([[0, bits]]);
  let stage: Stage | null = null;

  function sheetOf(run: number) {
    const ready = sheets.get(run);
    if (ready) return ready;
    const { sheet, pen } = pad();
    sheet.width = bits.width;
    sheet.height = bits.height;
    pen.drawImage(bits, 0, 0);
    BITS.forEach(({ at: [u, v, w, h] }, i) => {
      const spot = [u * bits.width, v * bits.height, w * bits.width, h * bits.height].map(Math.round) as [
        number,
        number,
        number,
        number,
      ];
      const area = pen.getImageData(...spot);
      reprint(area.data, plates[i], run);
      pen.putImageData(area, spot[0], spot[1]);
    });
    sheets.set(run, sheet);
    return sheet;
  }

  /** El pedazo de la hoja que le toca a la pieza. */
  const cut = ({ at: [u, v, w, h] }: Bit) =>
    [u * bits.width, v * bits.height, w * bits.width, h * bits.height] as const;

  function drawBit(bit: Bit, pose: Pose, inked: number, { run, next, radius }: Frame, scale: number) {
    if (!ctx) return;
    const { shrink, rise } = bent(bit, pose);
    const [x, y, w, h] = bit.box;
    const [dx, dy] = bit.dir;
    const grow = 1 / (1 - rise / CAMERA);
    const near = bit.reach[0];
    const f = shrink - 1;
    ctx.save();
    ctx.translate(bit.center[0] + pose.x, bit.center[1] + pose.y);
    ctx.rotate(pose.turn);
    ctx.scale(grow, grow);
    ctx.translate(dx * near, dy * near);
    ctx.transform(1 + f * dx * dx, f * dx * dy, f * dx * dy, 1 + f * dy * dy, 0, 0);
    ctx.translate(-dx * near - w / 2, -dy * near - h / 2);
    ctx.shadowColor = `rgba(0, 0, 0, ${(0.42 - Math.min(0.2, rise / 2200)).toFixed(3)})`;
    ctx.shadowBlur = (8 + rise * 0.3) * scale;
    ctx.shadowOffsetX = -(6 + rise) * 0.56 * scale;
    ctx.shadowOffsetY = (6 + rise) * 0.5 * scale;
    ctx.drawImage(sheetOf(inked < 1 ? COPY : run), ...cut(bit), 0, 0, w, h);
    ctx.shadowColor = 'transparent';
    ctx.globalAlpha = inked;
    if (inked > 0 && inked < 1) ctx.drawImage(sheetOf(run), ...cut(bit), 0, 0, w, h);
    if (inked > 0 && radius > 0) {
      const { sheet, pen } = layer;
      pen.globalCompositeOperation = 'copy';
      pen.drawImage(sheetOf(next), ...cut(bit), 0, 0, w * scale, h * scale);
      pen.globalCompositeOperation = 'destination-in';
      pen.drawImage(mask.sheet, -x * scale, -y * scale);
      ctx.drawImage(sheet, 0, 0, w * scale, h * scale, 0, 0, w, h);
    }
    ctx.restore();
  }

  return {
    resize(next) {
      stage = next;
      const scale = next.k * next.dpr;
      const most = (side: 2 | 3) => Math.max(1, Math.ceil(Math.max(...BITS.map(({ box }) => box[side])) * scale));
      canvas.width = Math.max(1, Math.round(next.width * next.dpr));
      canvas.height = Math.max(1, Math.round(next.height * next.dpr));
      layer.sheet.width = most(2);
      layer.sheet.height = most(3);
      mask.sheet.width = Math.max(1, Math.ceil(WIDTH * scale));
      mask.sheet.height = Math.max(1, Math.ceil(HEIGHT * scale));
    },

    draw(frame) {
      if (!ctx || !stage) return;
      const scale = stage.k * stage.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, stage.x * stage.dpr, stage.y * stage.dpr);
      if (frame.radius > 0) {
        mask.pen.setTransform(1, 0, 0, 1, 0, 0);
        mask.pen.clearRect(0, 0, mask.sheet.width, mask.sheet.height);
        mask.pen.setTransform(scale, 0, 0, scale, 0, 0);
        screen(mask.pen, frame.at, frame.radius);
      }
      BITS.forEach((bit, i) => drawBit(bit, frame.poses[i], frame.inked[i], frame, scale));
    },

    dispose() {
      const used = [canvas, layer.sheet, mask.sheet, ...sheets.values()];
      for (const sheet of used) if (sheet instanceof HTMLCanvasElement) sheet.width = sheet.height = 0;
    },
  };
}
