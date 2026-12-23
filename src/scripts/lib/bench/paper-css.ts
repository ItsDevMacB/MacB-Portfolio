// La misma tira que paper-gl.ts, sin WebGL: caras recortadas con clip-path y dobladas con matrices, la técnica de la
// agenda (lib/work-book.ts, renderCurl). Es el respaldo si el equipo no da WebGL2.
import type { Flap } from './cut-geometry';
import type { PaperView } from './paper-gl';

type Pt = readonly [number, number];

/** Deja del polígono solo lo que queda entre dos paralelas a la línea de doblez (distancias lo y hi sobre la normal). */
function band(poly: readonly Pt[], at: Pt, n: Pt, lo: number, hi: number): Pt[] {
  const side = (pts: readonly Pt[], keep: (d: number) => number): Pt[] =>
    pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const a = keep((p[0] - at[0]) * n[0] + (p[1] - at[1]) * n[1]);
      const b = keep((q[0] - at[0]) * n[0] + (q[1] - at[1]) * n[1]);
      const cross: Pt[] =
        a >= 0 !== b >= 0 ? [[p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]] : [];
      return a >= 0 ? [p, ...cross] : cross;
    });
  return side(
    side(poly, (d) => d - lo),
    (d) => hi - d,
  );
}

const clip = (pts: readonly Pt[]) =>
  pts.length < 3 ? 'polygon(0 0)' : `polygon(${pts.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`;

/** Lleva la distancia s a c·(π·r − s) sobre la normal: c = 1 refleja (la parte que cuelga); c = 2/π comprime el rollo. */
function fold([nx, ny]: Pt, pn: number, r: number, c: number, drop: number): string {
  const e = 1 + c;
  const t = e * pn + c * Math.PI * r;
  const m = [1 - e * nx * nx, -e * nx * ny, -e * nx * ny, 1 - e * ny * ny, t * nx, t * ny + drop];
  return `matrix(${m.map((v) => v.toFixed(5)).join(',')})`;
}

/** La cara de enfrente mientras sube: de la línea de doblez al canto del rollo, comprimida igual que él. */
function rise([nx, ny]: Pt, pn: number, drop: number): string {
  const e = 2 / Math.PI - 1;
  const m = [1 + e * nx * nx, e * nx * ny, e * nx * ny, 1 + e * ny * ny, -e * pn * nx, -e * pn * ny + drop];
  return `matrix(${m.map((v) => v.toFixed(5)).join(',')})`;
}

/** Franja de 100 px de alto acostada sobre la línea de doblez, estirada hasta cubrir de `from` a `to`. */
function strip([nx, ny]: Pt, at: Pt, from: number, to: number, drop: number): string {
  const k = (to - from) / 100;
  const dx = ny;
  const dy = -nx;
  const x = at[0] + nx * from - dx * 2000;
  const y = at[1] + ny * from - dy * 2000 + drop;
  return `matrix(${[dx, dy, nx * k, ny * k, x, y].map((v) => v.toFixed(5)).join(',')})`;
}

export function createPaperCSS(host: HTMLElement): PaperView {
  const el = (cls: string, parent: HTMLElement = host) => {
    const node = document.createElement('div');
    node.className = cls;
    parent.append(node);
    return node;
  };
  const flat = el('bn-face bn-flat');
  const cast = el('bn-strip bn-cast');
  const lifted = el('bn-face bn-rise');
  const tail = el('bn-face bn-tail');
  const roll = el('bn-face bn-roll');
  let riseShade = el('bn-strip bn-dim', lifted);
  let rollShade = el('bn-strip bn-shade', roll);
  let tailShade = el('bn-strip bn-glow', tail);
  let w = 1;
  let h = 1;

  const twin = (source: HTMLCanvasElement) => {
    const copy = document.createElement('canvas');
    copy.width = source.width;
    copy.height = source.height;
    copy.getContext('2d')?.drawImage(source, 0, 0);
    return copy;
  };

  return {
    resize(width, height) {
      w = width;
      h = height;
    },

    print(front, back) {
      const face = (box: HTMLElement, source: HTMLCanvasElement, light: string) => {
        box.replaceChildren(twin(source));
        return el(`bn-strip ${light}`, box);
      };
      flat.replaceChildren(twin(front));
      riseShade = face(lifted, front, 'bn-dim');
      rollShade = face(roll, back, 'bn-shade');
      tailShade = face(tail, back, 'bn-glow');
    },

    draw({ tip, angle, radius, fall }: Flap, sway: number) {
      const a = angle + sway * 0.05;
      const n: Pt = [-Math.sin(a), -Math.cos(a)];
      const at: Pt = [tip, 0];
      const pn = tip * n[0];
      const box: Pt[] = [
        [0, 0],
        [w, 0],
        [w, h],
        [0, h],
      ];
      const half = (Math.PI * radius) / 2;
      const far = w + h;
      flat.style.clipPath = clip(band(box, at, n, -far, 0.6));
      flat.style.transform = `translate3d(0,${fall.toFixed(1)}px,0)`;
      lifted.style.clipPath = clip(band(box, at, n, -0.6, half));
      lifted.style.transform = rise(n, pn, fall);
      riseShade.style.transform = strip(n, at, 0, half, 0);
      roll.style.clipPath = clip(band(box, at, n, half, half * 2 + 0.6));
      roll.style.transform = fold(n, pn, radius, 2 / Math.PI, fall);
      tail.style.clipPath = clip(band(box, at, n, half * 2, far));
      tail.style.transform = fold(n, pn, radius, 1, fall);
      rollShade.style.transform = strip(n, at, half, half * 2, 0);
      tailShade.style.transform = strip(n, at, half * 2, half * 2 + radius * 2.4, 0);
      // Sin nada levantado no hay sombra.
      const grown = Math.min(1, (tip * Math.sin(a)) / (half + 1));
      cast.style.opacity = grown.toFixed(3);
      cast.style.transform = strip(n, at, radius * 0.4, radius * 2.7 + 8, fall + radius * 0.5);
    },

    dispose() {
      host.replaceChildren();
    },
  };
}
