// La hoja que se despega: la página de la home (o la que uno venía leyendo) se enrolla desde la esquina y debajo aparece el escritorio. No
// lleva malla: para cada pixel se calcula qué parte del papel enrollado queda encima. La página sigue siendo la de verdad: el lienzo solo se
// vuelve transparente donde la hoja sigue plana.
import { compileAsync, upload } from '../gl';
import { mix, smooth } from '../moment/ease';
import { dataMap } from './gl-parts';
import type { Vec3 } from './mat';
import { FULL_VS } from './shaders';

export interface Leaf {
  /** Hacia dónde se despega, en radianes: 0 = de izquierda a derecha, π/2 = hacia abajo. */
  turn: number;
  /** Dónde va el doblez: 0 = en la esquina, todavía sin levantar; 1 = la hoja ya salió por completo. */
  at: number;
  /** Radio del rollo, en px de CSS. */
  roll: number;
  /** El color del reverso. */
  tone: Vec3;
}

/** La esquina doblada de la que sale la hoja, tal como se ve en la página (foot.css). */
export interface Fold {
  /** Lo que mide, en px. */
  size: number;
  /** Lo que trae escrito en el reverso, y con qué letra. */
  text: string;
  font: string;
  /** El puntero la está tocando: va subrayada con crayón. */
  isMarked: boolean;
}

/** Una hoja sin esquina doblada: la que cae en blanco cuando la página de abajo va a ser otra. */
export const FLAT: Fold = { size: 0, text: '', font: '', isMarked: false };

export interface LeafGl {
  /** Le escribe al reverso lo que dice la esquina. */
  write(fold: Fold): void;
  /** Se pinta encima de lo que ya tenga el lienzo. */
  draw(size: readonly [number, number], scale: number, leaf: Leaf): void;
}

const LEAF_FS = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 view;
uniform vec2 way;
uniform float edge;
uniform float roll;
uniform vec3 tone;
uniform float tip;
uniform vec4 word;
uniform int isHole;
uniform sampler2D paper;
uniform sampler2D label;
out vec4 ink;
const float PI = 3.14159265;

/** Cuánto entra ese punto en la hoja: solo tiene orilla a la derecha y abajo, cortada a mano; lo demás sigue fuera de la ventana. */
float within(vec2 q, float soft) {
  vec2 wave = sin(q.yx * vec2(0.117, 0.102) + vec2(0.0, 0.6)) + sin(q.yx * vec2(0.043, 0.037) + vec2(1.7, 0.0));
  vec2 over = q - view.xy - (1.4 + 0.7 * wave) * tip + 7.0 * tip;
  float gap = length(max(over, 0.0)) + min(max(over.x, over.y), 0.0) - 7.0 * tip;
  return 1.0 - smoothstep(-soft, soft, gap);
}

/** Lo que trae escrito el reverso. Va en el papel, en diagonal a la esquina: se enrolla con él. */
vec4 written(vec2 q) {
  vec2 o = (q - view.xy) * 0.70710678;
  vec2 at = vec2(o.x - o.y, -o.x - o.y - word.z) / max(word.xy, 1.0) + 0.5;
  if (word.x == 0.0 || any(greaterThan(abs(at - 0.5), vec2(0.5)))) return vec4(0.0);
  return textureLod(label, at, word.w);
}

float speck(vec2 q) {
  return fract(sin(dot(floor(q * 1.4), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, view.y / view.z - gl_FragCoord.y) * view.z;
  float x = dot(p, way) - edge;
  float px = view.z * 0.75;
  // Lo de arriba: el rollo ya dio la vuelta y se le ve el reverso; después sigue plano, encima de la página.
  float half_ = asin(clamp(x / roll, 0.0, 1.0));
  float turn = PI - half_;
  float along = x > 0.0 ? roll * turn : PI * roll - x;
  vec2 q = p + way * (along - x);
  float rim = 1.0 - smoothstep(roll - px, roll + px, x);
  float back = within(q, px) * rim;
  // Lo de abajo: la página, plana o empezando a subir.
  vec2 low = p + way * (roll * half_ - max(x, 0.0));
  float page = within(low, px) * rim;

  if (isHole == 1) {
    ink = vec4(0.0, 0.0, 0.0, page * (1.0 - back));
    return;
  }
  // La luz viene de arriba a la derecha: el rollo brilla poco antes de acostarse, y su orilla deja pasar algo de luz.
  float lit = max(0.0, 0.36 * sin(turn) - 0.93 * cos(turn));
  // Todavía doblada, la orilla es una marca oscura en el papel; ya enrollada, deja pasar la luz.
  float round_ = smoothstep(6.0, 44.0, roll);
  float glow = pow(sin(turn), 6.0) * 0.16 * round_;
  float grain = (texture(paper, q / 384.0).r - 0.5) * 0.9 + (texture(paper, q.yx / 1010.0).r - 0.5) * 0.8;
  grain += speck(q) * 0.07 * (1.0 - 0.5 * round_);
  float fold = 1.0 - (x < 0.0 ? mix(0.3, 0.1, round_) * exp(x / (roll * 0.6 + 4.0)) : 0.3 * (1.0 - round_));
  vec4 mark = written(q);
  vec3 c = tone * (0.3 + 0.74 * lit + grain) * fold;
  c = c * (1.0 - mark.a) + mark.rgb * (0.3 + 0.74 * lit) + tone * vec3(1.0, 0.86, 0.68) * glow;

  // La sombra del reverso sobre la página: más suave mientras más lejos queda la orilla.
  float gap = max(max(q.x - view.x, q.y - view.y), 0.0);
  float dark = x < roll ? 0.42 * exp(-gap / (roll * 0.8 + 6.0)) : 0.0;
  dark = max(dark, smoothstep(0.0, roll, x) * 0.5 * rim);
  // Y la del rollo sobre el escritorio.
  float under = 0.62 * exp(-max(x - roll, 0.0) / (roll * 1.5 + 8.0));
  float shade = mix(under, dark, page);
  ink = vec4(c * back, back + shade * (1.0 - back));
}`;

/**
 * Dónde queda el doblez, en px: de la esquina de abajo a la derecha a la de arriba a la izquierda, y un rollo más allá. El papel gasta media
 * vuelta en rodear el rollo: se descuenta para que la punta caiga donde la dejó la esquina doblada.
 */
export function edgeAt([w, h]: readonly [number, number], { turn, at, roll }: Leaf): number {
  const from = w * Math.cos(turn) + h * Math.sin(turn);
  return from - (from + roll * 1.4) * at - (Math.PI / 2) * roll * Math.min(1, at * 30);
}

/** A qué tanto de la punta de la esquina va el centro del letrero (macb.css, .corner-link span), y con cuántos pixeles se escribe. */
const WORD = { at: 0.36, dense: 3, ink: '#1b1a18', wax: 'rgb(214 40 74 / 0.85)' } as const;

/** Escribe el letrero en un lienzo aparte, igual que en la página. */
function letter({ text, font, isMarked }: Fold): { image: HTMLCanvasElement; w: number; h: number } | null {
  const image = document.createElement('canvas');
  const pen = image.getContext('2d');
  if (!pen || !text) return null;
  pen.font = font;
  const [w, h] = [Math.ceil(pen.measureText(text).width) + 12, 48];
  [image.width, image.height] = [w * WORD.dense, h * WORD.dense];
  pen.scale(WORD.dense, WORD.dense);
  Object.assign(pen, { font, fillStyle: WORD.ink, textAlign: 'center', textBaseline: 'alphabetic' });
  // Centrada en su renglón, como la acomoda el navegador.
  const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText(text);
  const line = h / 2 + (up - down) / 2;
  pen.fillText(text, w / 2, line);
  if (isMarked) {
    pen.beginPath();
    for (let x = 6; x <= w - 6; x++) pen.lineTo(x, line + 9.5 + 1.8 * Math.sin((x * Math.PI) / 4.5));
    Object.assign(pen, { strokeStyle: WORD.wax, lineWidth: 2 });
    pen.stroke();
  }
  return { image, w, h };
}

export async function createLeaf(gl: WebGL2RenderingContext, coming: Promise<ImageBitmap>): Promise<LeafGl> {
  const names = ['view', 'way', 'edge', 'roll', 'tone', 'tip', 'word', 'isHole', 'paper', 'label'] as const;
  const [{ program, at }, image] = await Promise.all([compileAsync(gl, FULL_VS, LEAF_FS, names), coming]);
  gl.activeTexture(gl.TEXTURE0);
  const paper = dataMap(gl, image, true);
  const label = gl.createTexture();
  let word: Vec3 = [0, 0, 0];
  const quad = upload(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  gl.bindVertexArray(null);
  gl.useProgram(program);
  gl.uniform1i(at.paper, 0);
  gl.uniform1i(at.label, 1);
  return {
    write(fold) {
      const made = letter(fold);
      word = made ? [made.w, made.h, WORD.at * Math.SQRT2 * fold.size] : [0, 0, 0];
      if (!made) return;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, label);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, made.image);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
    draw(size, scale, leaf) {
      const roll = Math.max(leaf.roll, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, label);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, paper);
      gl.uniform3f(at.view, size[0], size[1], 1 / scale);
      gl.uniform2f(at.way, Math.cos(leaf.turn), Math.sin(leaf.turn));
      gl.uniform1f(at.edge, edgeAt(size, { ...leaf, roll }));
      gl.uniform1f(at.roll, roll);
      gl.uniform3fv(at.tone, leaf.tone);
      // Plana llega justo a las orillas de la ventana; al levantarse se le nota la punta gastada y el corte a mano.
      gl.uniform1f(at.tip, Math.min(1, leaf.at * 12));
      gl.uniform4f(at.word, ...word, Math.max(0, Math.log2(WORD.dense / scale)));
      gl.bindVertexArray(quad);
      // Primero se borra el escritorio de donde la página sigue plana; luego van el papel y las sombras.
      gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(at.isHole, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1i(at.isHole, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    },
  };
}

/** El reverso de la página de la home, crema en los dos temas, y el de la hoja en blanco de ALMA. */
const [CREAM, DUSK]: readonly Vec3[] = [
  [0.89, 0.866, 0.817],
  [0.21, 0.19, 0.16],
];
/** Cuánta luz le toca de noche: la de la página, en la esquina, y la del cuarto, ya en el aire. */
const NIGHT = { page: 0.88, room: 0.46 } as const;

/**
 * Cómo va la hoja en cada momento del viaje (0 a 1). Empieza como la esquina doblada del footer, con el rollo delgado; a la mitad el rollo
 * es más gordo y va girando, como cuando se jala una hoja con la mano, y al final sale por arriba a la izquierda.
 */
export function leafAt(t: number, [w, h]: readonly [number, number], fold: number, isNight: boolean): Leaf {
  const long = Math.hypot(w, h);
  const lean = Math.atan2(h, w);
  // Lo que ya venía doblado en el footer.
  const from = fold / (w + h);
  const light = isNight ? mix(NIGHT.page, NIGHT.room, smooth(Math.min(1, t * 3))) : 1;
  const [r, g, b] = isNight && !fold ? DUSK : CREAM.map((c) => c * light);
  return {
    turn: Math.PI / 4 + (lean * 0.8 - Math.PI / 4) * smooth(Math.min(1, t * 1.6)),
    at: from + (1 - from) * t,
    roll: 5 + long * 0.062 * smooth(Math.min(1, t * 3.2)) * (1 - 0.25 * t),
    tone: [r, g, b],
  };
}
