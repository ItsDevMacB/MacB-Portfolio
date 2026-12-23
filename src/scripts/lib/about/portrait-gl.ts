// Los recortes del retrato en WebGL2, sin librerías: cada pieza es una malla que se curva como papel de verdad, con luz, brillo
// de foto y una sombra que se separa y se ablanda al despegar. Las tintas (inks.ts) cambian con puntos de trama que crecen.
import { compileAsync, grid, texture, upload } from '../gl';
import { CELL, COPY, EDGE, plateOf, TILT } from './inks';
import { BITS, type Point, type Pose } from './pose';

export interface PortraitArt {
  /** Hoja con todas las piezas. */
  bits: ImageBitmap;
}

/** Lienzo en px de CSS y dónde cae el retrato dentro de él (`k`: px de CSS por px del retrato). */
export interface Stage {
  width: number;
  height: number;
  dpr: number;
  x: number;
  y: number;
  k: number;
}

export interface Frame {
  poses: readonly Pose[];
  /** Cuánta tinta tiene cada pieza: se le pasa al alisarla (0 fotocopia, 1 entintada). */
  inked: readonly number[];
  /** Tirada que se ve y la que asoma por el círculo: centro y radio en px del retrato. */
  run: number;
  next: number;
  at: Point;
  radius: number;
}

export interface PortraitView {
  resize(stage: Stage): void;
  draw(frame: Frame): void;
  dispose(): void;
}

const COLS = 40;
const ROWS = 40;
/** Altura de la cámara sobre la mesa, en px del retrato. */
const CAMERA = 3300;

const VERTEX = `#version 300 es
precision highp float;
in vec2 uv;                // columna y fila de la malla
uniform vec4 box;          // caja de la pieza en el retrato
uniform vec4 place;        // desplazamiento, giro y altura
uniform vec4 fold;         // dirección, línea de doblez y radio
uniform vec4 view;         // esquina y escala del retrato en el lienzo, y un px del lienzo en celdas de trama
uniform vec2 size;
uniform highp int mode;    // 0 papel · 1 sombra
out vec2 vUv;
out vec2 vAt;
out vec3 vN;
out float vZ;
void main() {
  vUv = vec2(uv.x / ${COLS}.0, uv.y);
  vec2 p = (vUv - 0.5) * box.zw;
  float s = max(0.0, dot(p, fold.xy) - fold.z);
  float a = s / fold.w;
  p += fold.xy * (fold.w * sin(a) - s);
  float z = place.w + fold.w * (1.0 - cos(a));
  mat2 turn = mat2(cos(place.z), sin(place.z), -sin(place.z), cos(place.z));
  vec2 at = box.xy + box.zw * 0.5 + place.xy + turn * p;
  vAt = at;
  vN = vec3(turn * (-fold.xy * sin(a)), cos(a));
  vZ = z;
  if (mode == 1) { at += (z + 6.0) * vec2(-0.56, 0.5); z = 0.0; }
  float w = 1.0 - z / ${CAMERA}.0;
  vec2 eye = (size * 0.5 - view.xy) / view.z;
  vec2 px = view.xy + (eye + (at - eye) / w) * view.z;
  gl_Position = vec4((px.x / size.x * 2.0 - 1.0) * w, (1.0 - px.y / size.y * 2.0) * w, -z / ${CAMERA}.0 * w, w);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vAt;
in vec3 vN;
in float vZ;
uniform vec4 box;
uniform vec4 at;           // lugar de la pieza en la hoja (0 a 1)
uniform vec4 view;
uniform highp int mode;
uniform vec3 inks[16];     // de cuatro en cuatro: impresa, fotocopia, tirada que se ve y la que viene
uniform vec3 axis;         // cuánta tinta tiene un color
uniform vec2 knee;
uniform vec2 same;         // 1 si esa tirada es la impresa: se deja tal cual
uniform vec4 press;        // hacia dónde se alisa la pieza, hasta dónde va la mano y qué tan ancha es la orilla
uniform vec4 wave;         // círculo por el que asoma la otra tirada y luz del tema
uniform sampler2D bits;
out vec4 color;
const vec3 LAMP = vec3(0.42, -0.5, 0.757);
const vec3 SHINE = vec3(0.224, -0.267, 0.9375);

// Sombra: la silueta de la pieza, más borrosa mientras más alto va.
float shade() {
  float blur = min(48.0, 5.0 + vZ * 0.2);
  float lod = max(0.0, log2(blur * at.z * float(textureSize(bits, 0).x) / box.z) - 1.0);
  vec2 r = blur * 0.55 / box.zw;
  float a = textureLod(bits, at.xy + at.zw * vUv, lod).a;
  a += textureLod(bits, at.xy + at.zw * clamp(vUv + r * vec2(0.9, 0.4), 0.0, 1.0), lod).a;
  a += textureLod(bits, at.xy + at.zw * clamp(vUv + r * vec2(-0.4, 0.9), 0.0, 1.0), lod).a;
  a += textureLod(bits, at.xy + at.zw * clamp(vUv + r * vec2(-0.9, -0.4), 0.0, 1.0), lod).a;
  a += textureLod(bits, at.xy + at.zw * clamp(vUv + r * vec2(0.4, -0.9), 0.0, 1.0), lod).a;
  return a * 0.2 * mix(0.5, 0.2, smoothstep(0.0, 460.0, vZ));
}

// Color que le toca a cierta cantidad de tinta: blanco del papel, papel, medio tono y tinta llena.
vec3 inkAt(int run, float s) {
  if (s < knee.x) return mix(inks[run], inks[run + 1], clamp(s / knee.x, 0.0, 1.0));
  if (s < knee.y) return mix(inks[run + 1], inks[run + 2], (s - knee.x) / (knee.y - knee.x));
  vec3 full = mix(inks[run + 2], inks[run + 3], clamp((s - knee.y) / (1.0 - knee.y), 0.0, 1.0));
  return full * (1.0 - clamp((s - 1.0) * 0.8, 0.0, 1.0));
}

// Puntos de trama que crecen hasta juntarse: con k = 0 no hay tinta nueva y con 1 tapa todo.
float dots(vec2 q, float k) {
  if (k <= 0.0) return 0.0;
  if (k >= 1.0) return 1.0;
  float d = length(fract(mat2(${TILT[0]}, -${TILT[1]}, ${TILT[1]}, ${TILT[0]}) * q / ${CELL}.0) - 0.5);
  float r = 0.76 * pow(k, 0.65);
  return (1.0 - smoothstep(r - view.w, r + view.w, d)) * smoothstep(0.0, 0.05, k);
}

vec3 printed(vec3 c) {
  float s = dot(inks[0] - c, axis);
  vec3 off = c - inkAt(0, s);
  vec3 grain = vec3(dot(off, vec3(0.299, 0.587, 0.114)));
  vec2 q = box.xy + box.zw * vUv;
  float pressed = dots(q, (press.z - dot((vUv - 0.5) * box.zw, press.xy)) / press.w);
  float waved = dots(q, (wave.z - distance(vAt, wave.xy)) / ${EDGE}.0);
  vec3 run = mix(inkAt(8, s) + mix(grain, off, same.x), inkAt(12, s) + mix(grain, off, same.y), waved);
  return clamp(mix(inkAt(4, s) + grain, run, pressed), 0.0, 1.0);
}

void main() {
  if (mode == 1) { color = vec4(0.0, 0.0, 0.0, shade()); return; }
  vec4 ink = texture(bits, at.xy + at.zw * vUv);
  if (ink.a < 0.02) discard;
  vec3 n = normalize(vN);
  vec3 rgb;
  if (n.z < 0.0) {
    n = -n;
    rgb = mix(vec3(0.965, 0.95, 0.915) * ink.a, ink.rgb, 0.08);
  } else {
    rgb = printed(ink.rgb / ink.a) * ink.a;
  }
  float d = dot(n, LAMP) / LAMP.z;
  float lit = mix(0.42, 1.0, clamp(d, 0.0, 1.0)) + 0.14 * max(0.0, d - 1.0);
  float shine = max(0.0, pow(max(0.0, dot(n, SHINE)), 46.0) - 0.06) * 0.2;
  color = vec4(min((rgb * lit + shine * ink.a) * wave.w, vec3(ink.a)), ink.a);
}`;

const UNIFORMS = [
  'box',
  'place',
  'fold',
  'view',
  'size',
  'mode',
  'at',
  'inks',
  'axis',
  'knee',
  'same',
  'press',
  'wave',
  'bits',
] as const;

/** Regresa null si el equipo no puede con WebGL2; entonces se usa la versión en 2D. `dim`: luz según el tema. */
export async function createPortraitGL(
  canvas: HTMLCanvasElement,
  art: PortraitArt,
  dim: () => number,
): Promise<PortraitView | null> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const { program, at } = await compileAsync(gl, VERTEX, FRAGMENT, UNIFORMS);
  if (gl.isContextLost()) return null;

  const mesh = grid(COLS, ROWS);
  const vao = upload(gl, mesh.points, mesh.index);
  const sheet = texture(gl, gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art.bits);
  gl.generateMipmap(gl.TEXTURE_2D);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  const plates = BITS.map(plateOf);
  let stage: Stage | null = null;
  /** Colores de cada pieza en las dos tiradas en uso; solo se rehacen cuando cambian. */
  let tables: Float32Array[] = [];
  let mixed = '';

  function inkTables(run: number, next: number): Float32Array[] {
    if (mixed === `${run}-${next}`) return tables;
    mixed = `${run}-${next}`;
    return plates.map((plate) => new Float32Array([plate.printed, ...[COPY, run, next].map(plate.run)].flat(2)));
  }

  return {
    resize(next) {
      stage = next;
      canvas.width = Math.max(1, Math.round(next.width * next.dpr));
      canvas.height = Math.max(1, Math.round(next.height * next.dpr));
    },

    draw({ poses, inked, run, next, at: center, radius }) {
      if (!stage || gl.isContextLost()) return;
      tables = inkTables(run, next);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sheet);
      gl.uniform1i(at.bits, 0);
      gl.uniform2f(at.size, stage.width, stage.height);
      gl.uniform4f(at.view, stage.x, stage.y, stage.k, 1 / (stage.k * stage.dpr * CELL));
      gl.uniform2f(at.same, Number(run === 0), Number(next === 0));
      gl.uniform4f(at.wave, center[0], center[1], radius, dim());
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      BITS.forEach((bit, i) => {
        const pose = poses[i];
        const [from, to] = bit.reach;
        const edge = Math.min(EDGE, (to - from) * 0.4);
        gl.uniform4f(at.box, ...bit.box);
        gl.uniform4f(at.at, ...bit.at);
        gl.uniform4f(at.place, pose.x, pose.y, pose.turn, pose.z);
        gl.uniform4f(at.fold, bit.dir[0], bit.dir[1], pose.fold, pose.radius);
        gl.uniform4f(at.press, bit.dir[0], bit.dir[1], from + (to - from + edge) * inked[i], edge);
        gl.uniform3fv(at.inks, tables[i]);
        gl.uniform3f(at.axis, ...plates[i].axis);
        gl.uniform2f(at.knee, ...plates[i].knee);
        gl.disable(gl.DEPTH_TEST);
        gl.uniform1i(at.mode, 1);
        gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_SHORT, 0);
        // Una pieza doblada se tapa a sí misma; entre piezas manda el orden en que se pegan.
        gl.enable(gl.DEPTH_TEST);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.uniform1i(at.mode, 0);
        gl.drawElements(gl.TRIANGLES, mesh.index.length, gl.UNSIGNED_SHORT, 0);
      });
    },

    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
