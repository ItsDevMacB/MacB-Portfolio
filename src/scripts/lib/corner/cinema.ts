// La función: la obra que se escogió, proyectada en grande en la pared de atrás. Pinta en el mismo lienzo que el cuarto. Aquí solo se manda
// a la tarjeta lo que ya viene decidido (Show); los tiempos están en show.ts.
import { compileAsync, upload } from '../gl';
import { CINEMA_FS, CINEMA_VS } from './cinema-shader';
import { colorMap, dataMap } from './gl-parts';
import type { Vec3 } from './mat';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Una obra ya en la tarjeta: su lado más largo en pixeles y su color promedio, en luz lineal. */
export interface Film {
  map: WebGLTexture | null;
  long: number;
  ratio: number;
  tint: Vec3;
}

/** Una obra puesta en el proyector. */
export interface Reel {
  film: Film | null;
  box: Box;
  /** Cuánto va corrida dentro de su cuadro (1 = salió por completo) y qué tan barrida se ve por ir pasando. */
  shift: number;
  smear: number;
  /** Fuera de foco, en px de CSS. */
  blur: number;
  power: number;
}

export interface Hand {
  x: number;
  y: number;
  /** Ancho de la palma, en px de CSS. */
  size: number;
  /** 0 = no hay mano en la luz. */
  dark: number;
  /** Radianes, y qué tanto abre el hocico. */
  turn: number;
  bite: number;
}

export interface Show {
  /** Ventana en px de CSS y cuántos pixeles del lienzo mide cada uno. */
  size: readonly [number, number];
  scale: number;
  reels: readonly [Reel, Reel];
  lens: readonly [number, number];
  table: Box;
  ambient: Vec3;
  flash: number;
  time: number;
  hand: Hand;
}

export interface CinemaGl {
  film(image: ImageBitmap | HTMLImageElement): Film;
  draw(show: Show): void;
}

export interface CinemaMaps {
  wall: ImageBitmap;
  front: ImageBitmap;
}

const UNITS = { filmA: 0, filmB: 1, wall: 2, front: 3 } as const;
const NAMES = [
  ...(Object.keys(UNITS) as (keyof typeof UNITS)[]),
  ...['view', 'boxes[0]', 'reels[0]', 'lods', 'table', 'lensAt', 'ambient', 'tint', 'time', 'flash', 'hand', 'wrist'],
] as const;

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** El color promedio de una imagen, en luz lineal: se dibuja de 16 × 16 y se suma. */
export function averageOf(image: CanvasImageSource): Vec3 {
  const side = 16;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) return [0.4, 0.4, 0.4];
  pen.drawImage(image, 0, 0, side, side);
  const { data } = pen.getImageData(0, 0, side, side);
  const sum: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += toLinear(data[i + k] / 255);
  return [sum[0] / (side * side), sum[1] / (side * side), sum[2] / (side * side)];
}

export async function createCinema(gl: WebGL2RenderingContext, coming: Promise<CinemaMaps>): Promise<CinemaGl> {
  const [{ program, at }, maps] = await Promise.all([compileAsync(gl, CINEMA_VS, CINEMA_FS, NAMES), coming]);
  const quad = upload(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  gl.bindVertexArray(null);
  gl.activeTexture(gl.TEXTURE0);
  const wall = dataMap(gl, maps.wall, true);
  const front = colorMap(gl, maps.front);
  gl.useProgram(program);
  for (const [name, unit] of Object.entries(UNITS)) gl.uniform1i(at[name], unit);
  const dark = colorMap(gl, new ImageData(new Uint8ClampedArray([0, 0, 0, 255]), 1, 1));

  const bind = (unit: number, map: WebGLTexture | null): void => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, map);
  };
  /** Nivel de la imagen que toca a ese tamaño (un pelo más nítido de lo justo) y el último que tiene. */
  const levels = ({ film, box }: Reel, scale: number): [number, number] => {
    if (!film) return [0, 0];
    const drawn = Math.max(box.w, box.h) * scale;
    return [Math.max(0, Math.log2(film.long / Math.max(drawn, 1)) - 0.35), Math.log2(film.long)];
  };

  return {
    film(image) {
      gl.activeTexture(gl.TEXTURE0);
      const [w, h] = 'naturalWidth' in image ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];
      return { map: colorMap(gl, image), long: Math.max(w, h), ratio: w / h, tint: averageOf(image) };
    },
    draw({ size, scale, reels, lens, table, ambient, flash, time, hand }) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(program);
      bind(UNITS.wall, wall);
      bind(UNITS.front, front);
      bind(UNITS.filmA, reels[0].film?.map ?? dark);
      bind(UNITS.filmB, reels[1].film?.map ?? dark);
      const lit = reels.map((r) => (r.film ? r.power : 0));
      const tint = [0, 1, 2].map((k) => reels.reduce((sum, r, i) => sum + (r.film?.tint[k] ?? 0) * lit[i], 0));
      gl.uniform3f(at.view, size[0], size[1], 1 / scale);
      gl.uniform4fv(
        at['boxes[0]'],
        reels.flatMap(({ box: { x, y, w, h } }) => [x, y, w, h]),
      );
      gl.uniform4fv(
        at['reels[0]'],
        reels.flatMap((r, i) => [r.shift, r.blur, lit[i], r.smear]),
      );
      gl.uniform4f(at.lods, ...levels(reels[0], scale), ...levels(reels[1], scale));
      gl.uniform4f(at.table, table.x, table.y, table.w, table.h);
      gl.uniform2f(at.lensAt, ...lens);
      gl.uniform3fv(at.ambient, ambient);
      gl.uniform3fv(at.tint, tint);
      gl.uniform1f(at.time, time);
      gl.uniform1f(at.flash, flash);
      gl.uniform4f(at.hand, hand.x, hand.y, hand.size, hand.dark);
      gl.uniform3f(at.wrist, Math.cos(hand.turn), Math.sin(hand.turn), hand.bite);
      gl.bindVertexArray(quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    },
  };
}
