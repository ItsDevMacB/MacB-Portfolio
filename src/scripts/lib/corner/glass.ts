// El vidrio de la laptop y la página que se abre en él. La sección «Lo que uso» llena la ventana; en el cuarto ocupa el pedazo del vidrio que
// la cámara va a ver cuando llegue enfrente (rig.ts, screenShot). Aquí se saca dónde cae cada pixel: con eso la sección va pegada al vidrio
// durante todo el camino y, al llegar, queda justo en su lugar.
import { depthOf, frame, mul, through, type Mat4 } from './mat';
import { GLASS, LID, lens, type Shot } from './rig';
import type { Size } from './spots';

/** El pedazo del vidrio que termina llenando la ventana, en cm: todo el alto o todo el ancho, lo que se acabe primero. */
export function paneOf({ w, h }: Size): Size {
  const aspect = w / h;
  return aspect < GLASS.w / GLASS.h ? { w: GLASS.h * aspect, h: GLASS.h } : { w: GLASS.w, h: GLASS.w / aspect };
}

/** De un pixel de la ventana a su punto en el vidrio (cm, en el cuarto). */
function onGlass(size: Size): Mat4 {
  const pane = paneOf(size);
  const middle = GLASS.low + GLASS.h / 2;
  return mul(
    LID,
    frame(
      [pane.w / size.w, 0, 0],
      [0, 0, -pane.h / size.h],
      [0, 0, 0],
      [-pane.w / 2, GLASS.front, middle + pane.h / 2],
    ),
  );
}

/** El `transform` que pega una caja al vidrio, visto desde esa cámara. Sin `box`, la caja es la ventana entera. */
export function pinned(shot: Shot, size: Size, box: Size = size): string {
  const m = mul(lens(shot, size.w / size.h), onGlass(box));
  const [halfW, halfH] = [size.w / 2, size.h / 2];
  const out: number[] = [];
  for (let c = 0; c < 4; c++) {
    const [x, y, w] = [m[c * 4], m[c * 4 + 1], m[c * 4 + 3]];
    out.push(...(c === 2 ? [0, 0, 1, 0] : [halfW * (x + w), halfH * (w - y), 0, w]));
  }
  // Entre la profundidad del origen: los números quedan cerca de uno.
  const k = depthOf(m, [0, 0, 0]);
  return `matrix3d(${out.map((v, i) => (i >= 8 && i < 12 ? v : Number((v / k).toPrecision(9)))).join(',')})`;
}

/** Dónde queda un punto del vidrio al frente de la cámara: sirve para comprobar que la sección termina en su lugar. */
export const glassPoint = (size: Size, x: number, y: number): readonly [number, number, number] =>
  through(onGlass(size), [x, y, 0]);
