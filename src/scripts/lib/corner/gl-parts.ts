// Piezas sueltas de la tarjeta gráfica que usan el cuarto, la proyección y la hoja que se despega: subir mallas, mapas de sombra y texturas.
import type { Mat4, Vec3 } from './mat';
import { STRIDE, type NodeMesh } from './mesh';
import { NEAR_BLOCK } from './shaders';

export interface Solid {
  array: WebGLVertexArrayObject | null;
  count: number;
  lo: Vec3;
  size: Vec3;
  at: Mat4;
}

function send(gl: WebGL2RenderingContext, verts: Uint8Array, index: Uint16Array): WebGLVertexArrayObject | null {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, STRIDE, 0);
  gl.vertexAttribPointer(1, 2, gl.SHORT, false, STRIDE, 8);
  gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, STRIDE, 12);
  gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, STRIDE, 16);
  gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, false, STRIDE, 20);
  for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return array;
}

export const solid = (gl: WebGL2RenderingContext, { verts, index, lo, size, at }: NodeMesh): Solid => ({
  array: send(gl, verts, index),
  count: index.length,
  lo,
  size,
  at,
});

/** Aplana una normal en dos números, como las trae la malla. */
function fold([x, y, z]: Vec3): readonly [number, number] {
  const k = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
  const [u, v] = [x * k, y * k];
  if (z >= 0) return [u, v];
  return [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
}

/** Una pieza hecha aquí y no en Blender (el cordón), con el mismo formato que las demás. */
export function packed(
  gl: WebGL2RenderingContext,
  points: Float32Array,
  normals: Float32Array,
  index: Uint16Array,
): Solid {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  points.forEach((v, i) => {
    lo[i % 3] = Math.min(lo[i % 3], v);
    hi[i % 3] = Math.max(hi[i % 3], v);
  });
  const size = hi.map((v, i) => Math.max(v - lo[i], 1e-4)) as [number, number, number];
  const n = points.length / 3;
  const verts = new Uint8Array(n * STRIDE);
  const view = new DataView(verts.buffer);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++)
      view.setUint16(i * STRIDE + c * 2, ((points[i * 3 + c] - lo[c]) / size[c]) * 65535, true);
    const [u, v] = fold([normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]]);
    view.setInt16(i * STRIDE + 8, u * 1000, true);
    view.setInt16(i * STRIDE + 10, v * 1000, true);
  }
  const at = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return { array: send(gl, verts, index), count: index.length, lo, size, at };
}

interface DepthMap {
  frame: WebGLFramebuffer;
  map: WebGLTexture;
  side: number;
}

/** El mapa de sombra y su resumen: lo más cercano a la luz en cada cuadro de 8 × 8. */
export interface ShadowMap {
  full: DepthMap;
  near: DepthMap;
}

const depthMap = (gl: WebGL2RenderingContext): DepthMap => ({
  frame: gl.createFramebuffer(),
  map: gl.createTexture(),
  side: 0,
});
export const shadowMap = (gl: WebGL2RenderingContext): ShadowMap => ({ full: depthMap(gl), near: depthMap(gl) });

function sizeDepth(gl: WebGL2RenderingContext, target: DepthMap, side: number): void {
  if (target.side === side) return;
  target.side = side;
  gl.bindTexture(gl.TEXTURE_2D, target.map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, side, side, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, target.map, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

export function sizeShadow(gl: WebGL2RenderingContext, { full, near }: ShadowMap, side: number): void {
  sizeDepth(gl, full, side);
  sizeDepth(gl, near, side / NEAR_BLOCK);
}

/** El mismo mapa se lee de dos modos: crudo (qué tan lejos está lo que tapa) y comparado (tapa o no, ya suavizado). */
export function samplers(gl: WebGL2RenderingContext): { raw: WebGLSampler; compared: WebGLSampler } {
  const make = (filter: number, mode: number): WebGLSampler => {
    const s = gl.createSampler();
    gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, filter);
    gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, filter);
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.samplerParameteri(s, gl.TEXTURE_COMPARE_MODE, mode);
    gl.samplerParameteri(s, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    return s;
  };
  return { raw: make(gl.NEAREST, gl.NONE), compared: make(gl.LINEAR, gl.COMPARE_REF_TO_TEXTURE) };
}

/** Una imagen que ya va en color (sRGB): la tarjeta la pasa sola a luz lineal. Con sus tamaños chicos, para que de lejos no hormiguee. */
export function colorMap(gl: WebGL2RenderingContext, image: TexImageSource, isTiled = false): WebGLTexture | null {
  const map = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const wrap = isTiled ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  const fine = gl.getExtension('EXT_texture_filter_anisotropic');
  if (fine) {
    const most = gl.getParameter(fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
    gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, most));
  }
  return map;
}

/** Números, no color: la luz horneada, y las ramas con la pintura, que además se repiten y se leen borrosas. */
export function dataMap(gl: WebGL2RenderingContext, image: ImageBitmap, isTiled = false): WebGLTexture | null {
  const map = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
  if (isTiled) gl.generateMipmap(gl.TEXTURE_2D);
  const wrap = isTiled ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, isTiled ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return map;
}
