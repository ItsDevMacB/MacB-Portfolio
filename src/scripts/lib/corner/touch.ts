// Qué cosa del escritorio queda debajo del puntero. Cada una se resume en unas cuantas caras planas: se tira una línea desde la cámara y gana
// la cara más cercana.
import type { Spot } from './cards';
import { PAPER_Y } from './cards';
import type { Key } from './mesh';
import { mul, pose, through, turned, unframe, type Mat4, type Vec3 } from './mat';
import { CLOTH_Y, HINGE, LID, rayAt, type Layout, type Shot } from './rig';

/** Un punto de la pantalla, de −1 a 1 y con la y hacia arriba. */
export interface Point {
  x: number;
  y: number;
}

export type Thing = 'letter' | 'stack' | 'art' | 'key' | 'cloth';

export interface Hit {
  thing: Thing;
  /** Qué obra o qué tecla. */
  id?: string;
}

export interface Touch {
  at(shot: Shot, aspect: number, point: Point, edge: number): Hit | null;
  /** Dónde corta la mirada un plano vertical que está así de lejos (cm). */
  onWall(shot: Shot, aspect: number, point: Point, depth: number): Vec3 | null;
}

interface Face extends Hit {
  /** Del cuarto a la cara: queda acostada en z = 0. */
  into: Mat4;
  lo: readonly [number, number];
  hi: readonly [number, number];
}

/** Parada y viendo hacia quien llega: x a la derecha, y hacia arriba. */
const UPRIGHT = pose([0, 0, 0], [90, 0, 0]);
/** Qué tan ancha es la orilla de la cortina para poder agarrarla (cm). */
const GRIP = 6;
/** Las teclas quedan un poco más arriba que su base. */
const KEYTOP = pose([0, 0, 1.9]);

const face = (hit: Hit, place: Mat4, lo: Face['lo'], hi: Face['hi']): Face => ({
  ...hit,
  into: unframe(place),
  lo,
  hi,
});

/** Dónde toca la mirada una cara, y qué tan lejos. */
function cut(
  { into }: Pick<Face, 'into'>,
  from: Vec3,
  way: Vec3,
): readonly [x: number, y: number, away: number] | null {
  const [a, d] = [through(into, from), turned(into, way)];
  const away = -a[2] / d[2];
  if (!Number.isFinite(away) || away <= 0) return null;
  return [a[0] + d[0] * away, a[1] + d[1] * away, away];
}

function facesOf({ letter }: Layout, hung: readonly Spot[]): readonly Face[] {
  const box = pose([33.4, 47.2, 0], [0, 0, -3]);
  return [
    face({ thing: 'letter' }, mul(letter, pose([0, 0, 0.6])), [-10.9, -5.8], [10.9, 5.8]),
    face({ thing: 'stack' }, mul(LID, UPRIGHT), [-18.7, 0], [18.7, 23]),
    face({ thing: 'stack' }, pose(HINGE, [13, 0, 0]), [-18, -25.5], [18, -0.5]),
    face({ thing: 'art' }, mul(box, pose([0, -8.5, 0], [90, 0, 0])), [-8.5, 10.4], [8.5, 23.6]),
    face({ thing: 'art' }, mul(box, pose([0, 0, 23.6])), [-8.5, -8.5], [8.5, 8.5]),
    ...hung.map(({ id, at: [x, z], size: [w, h] }) =>
      face({ thing: 'art', id }, mul(pose([0, PAPER_Y, 0]), UPRIGHT), [x - w / 2, z - h], [x + w / 2, z + 0.8]),
    ),
  ];
}

export function createTouch(layout: Layout, hung: readonly Spot[], keys: readonly Key[], board: Mat4): Touch {
  const faces = facesOf(layout, hung);
  const top = { into: unframe(mul(board, KEYTOP)) };

  /** La tecla que quedó debajo, si es que hay alguna. */
  function keyAt(from: Vec3, way: Vec3): readonly [Hit, number] | null {
    const spot = cut(top, from, way);
    if (!spot) return null;
    const [x, y, away] = spot;
    const key = keys.find(({ from: [x0, y0], to: [x1, y1] }) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
    return key ? [{ thing: 'key', id: key.code }, away] : null;
  }

  return {
    at(shot, aspect, { x, y }, edge) {
      const way = rayAt(shot, aspect, x, y);
      let best = keyAt(shot.at, way);
      for (const one of faces) {
        const spot = cut(one, shot.at, way);
        if (!spot) continue;
        const [u, v, away] = spot;
        const isIn = u >= one.lo[0] && u <= one.hi[0] && v >= one.lo[1] && v <= one.hi[1];
        if (isIn && (!best || away < best[1])) best = [{ thing: one.thing, id: one.id }, away];
      }
      if (best) return best[0];
      const cloth = this.onWall(shot, aspect, { x, y }, CLOTH_Y);
      return cloth && Math.abs(cloth[0] - edge) < GRIP && cloth[2] > -8 ? { thing: 'cloth' } : null;
    },
    onWall(shot, aspect, { x, y }, depth) {
      const way = rayAt(shot, aspect, x, y);
      const k = (depth - shot.at[1]) / way[1];
      return k > 0 && Number.isFinite(k) ? [shot.at[0] + way[0] * k, depth, shot.at[2] + way[2] * k] : null;
    },
  };
}
