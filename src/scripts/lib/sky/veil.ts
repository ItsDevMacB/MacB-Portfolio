// Donde hay letras las nubes se adelgazan: mucho en los créditos y apenas abajo, donde la tinta cambia de color con ellas (ink.ts). Con el
// lugar de cada renglón se arma un mapa chiquito y borroso: 1 = aquí se lee, 0 = la nube pasa entera.
import { clamp01, smooth } from '../moment/ease';
import type { View } from './flight';

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Cuánto se abre ahí la nube, de 0 a 1. */
  open: number;
}

/** El mapa mide siempre lo mismo; la tarjeta lo estira y con eso queda suave. */
export const VEIL = { w: 128, h: 96 } as const;

/** Dónde empieza a cerrarse el claro, de su centro (0) a su orilla (1). */
const CORE = 0.6;

/** Cuánto se abre el cielo en un punto por un renglón: un óvalo de lados llenos, sin esquinas. A lo largo sobra más, para que la primera y
 * la última palabra de un renglón largo no queden en la orilla. */
function openAt(x: number, y: number, box: Box, soft: number): number {
  const [halfW, halfH] = [(box.right - box.left) / 2, (box.bottom - box.top) / 2];
  const far = Math.hypot(
    ((x - box.left - halfW) / (halfW * 1.25 + soft)) ** 2,
    ((y - box.top - halfH) / (halfH + soft * 0.86)) ** 2,
  );
  return 1 - smooth(clamp01((Math.sqrt(far) - CORE) / (1 - CORE)));
}

export function veilOf(boxes: readonly Box[], view: View): Uint8Array {
  const soft = 20 + Math.min(view.w, view.h) * 0.07;
  const map = new Uint8Array(VEIL.w * VEIL.h);
  return map.map((_, i) => {
    const x = (((i % VEIL.w) + 0.5) / VEIL.w) * view.w;
    const y = ((Math.floor(i / VEIL.w) + 0.5) / VEIL.h) * view.h;
    // Dos claros vecinos se funden en uno: lo que queda de nube se multiplica.
    return Math.round(255 * (1 - boxes.reduce((left, box) => left * (1 - box.open * openAt(x, y, box, soft)), 1)));
  });
}
