// La lata de Mauricio. El impreso gira de verdad: se dibuja tira por tira envuelto en el cilindro y encima va la luz del render, que no
// gira. Las medidas, en cm, son las del render.
import lightUrl from '../../../assets/macb/bench/can-light.webp?url';
import printUrl from '../../../assets/macb/bench/can-print.webp?url';

const FRAME = { w: 17.2, h: 7.6 };
const RADIUS = 3.3;
const EYE = 45;
/** De dónde a dónde va la etiqueta, a lo largo de la lata. */
const LABEL = [-6.55, 5.85] as const;
const STRIPS = 132;

export interface Can {
  /** Radio en px de pantalla: lo que rueda por cada radián. */
  readonly radius: number;
  /** Cuánto le falta por girar (radianes) para quedar con la marca de frente. */
  turn(left: number): void;
  dispose(): void;
}

async function picture(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

/** Cada tira de la etiqueta: a qué parte del impreso toca y en qué rectángulo cae, ya con la perspectiva. */
function strips(scale: number, w: number, h: number) {
  const edge = Math.acos(RADIUS / EYE);
  const at = (t: number) => {
    const zoom = EYE / (EYE - RADIUS * Math.cos(t));
    return { zoom, y: h / 2 + RADIUS * Math.sin(t) * zoom * scale };
  };
  return Array.from({ length: STRIPS }, (_, i) => {
    const from = -edge + (2 * edge * i) / STRIPS;
    const to = -edge + (2 * edge * (i + 1)) / STRIPS;
    const { zoom } = at((from + to) / 2);
    const x = w / 2 + LABEL[0] * zoom * scale;
    return { from, y: at(from).y, h: at(to).y - at(from).y, x, w: (LABEL[1] - LABEL[0]) * zoom * scale };
  });
}

export async function makeCan(prop: HTMLElement): Promise<Can> {
  const [print, light] = await Promise.all([picture(printUrl), picture(lightUrl)]);
  const canvas = document.createElement('canvas');
  canvas.className = 'ml-roll';
  const w = (canvas.width = Math.round(prop.offsetWidth * Math.min(2, devicePixelRatio || 1)));
  const h = (canvas.height = Math.round((w * FRAME.h) / FRAME.w));
  const g = canvas.getContext('2d');
  if (!g) throw new Error('Sin lienzo 2D para la lata');

  // El impreso es media vuelta; dos seguidas evitan partir una tira en la unión.
  const twice = document.createElement('canvas');
  twice.width = print.width;
  twice.height = print.height * 2;
  const tg = twice.getContext('2d');
  tg?.drawImage(print, 0, 0);
  tg?.drawImage(print, 0, print.height);

  const bands = strips(w / FRAME.w, w, h);
  const step = (2 * Math.acos(RADIUS / EYE)) / STRIPS;
  const slice = (step / Math.PI) * print.height;
  let last = Number.NaN;
  const can: Can = {
    radius: (RADIUS / FRAME.w) * prop.offsetWidth,
    turn(left) {
      if (Math.abs(left - last) < 0.002) return;
      last = left;
      g.clearRect(0, 0, w, h);
      for (const band of bands) {
        const part = 0.5 + (band.from + left) / Math.PI;
        const v = (part - Math.floor(part)) * print.height;
        g.drawImage(twice, 0, v, print.width, slice, band.x, band.y, band.w, band.h + 0.7);
      }
      g.drawImage(light, 0, 0, w, h);
    },
    dispose() {
      canvas.remove();
      prop.classList.remove('is-live');
    },
  };
  can.turn(0);
  prop.append(canvas);
  prop.classList.add('is-live');
  return can;
}
