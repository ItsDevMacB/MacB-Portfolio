// La tira de papel que se corta, en WebGL2 y sin librerías: una malla que se enrolla sobre un cilindro, con luz, sombra
// suave y perspectiva. Dibuja solo cuando se le pide.
import { compile, grid, texture, upload } from '../gl';
import type { Flap } from './cut-geometry';

export interface PaperView {
  /** Tamaño de la tira en px de CSS. */
  resize(width: number, height: number, dpr: number): void;
  print(front: HTMLCanvasElement, back: HTMLCanvasElement): void;
  /** `sway` (−1 a 1): vaivén de la tira al scrollear. */
  draw(flap: Flap, sway: number): void;
  dispose(): void;
}

/**
 * Malla de lo levantado. Sus columnas corren paralelas al doblez: la orilla del rollo es una sola línea recta, sin dientes.
 * Se reparten en tramos que empiezan y acaban donde la superficie quiebra (fin del cilindro y esquina de la hoja).
 */
const SPAN = 40;
const SPANS = 3;
const ROWS = 20;
/** Cuánto abraza el papel al cilindro antes de colgar, en radianes. */
const TURN = 3;
/** Distancia de la cámara al papel. Mira a la línea de corte: por eso nada rebasa la línea por más que se levante. */
const CAM = 1500;
/** La sombra se calcula chica (1 px por cada SHADE) y luego se difumina. */
const SHADE = 6;

/** Malla doblada: hasta la línea de doblez es plana; después sigue un cilindro y al final cuelga casi derecha. */
const BEND = `
uniform vec2 size;
uniform vec4 flap;   // punta, ángulo, radio, caída
uniform float sway;
const float TURN = ${TURN}.0;
vec3 bend(vec2 p) {
  vec2 n = vec2(-sin(flap.y), -cos(flap.y));
  float s = dot(p - vec2(flap.x, 0.0), n);
  vec3 q = vec3(p, 0.0);
  if (s > 0.0) {
    float r = flap.z;
    float a = min(s / r, TURN);
    float rest = max(0.0, s - r * TURN);
    float loose = smoothstep(0.0, 320.0, rest);
    float along = dot(p - vec2(flap.x, 0.0), vec2(n.y, -n.x));
    float wave = sin(rest * 0.0125 + along * 0.004 + sway * 2.6) * (9.0 + abs(sway) * 26.0) * loose;
    q.xy = p - n * s + n * (r * sin(a) + rest * cos(TURN));
    q.xy += vec2(n.y, -n.x) * sway * rest * rest * 0.00022;
    q.z = r * (1.0 - cos(a)) + rest * sin(TURN) * 0.45 + wave;
  }
  q.y += flap.w;
  return q;
}`;

const PAPER_VS = `#version 300 es
precision highp float;
in vec2 uv;                // plano: esquina de la hoja (0–1) · levantado: columna y fila de la malla
uniform vec2 view;
uniform vec4 rule;         // distancias al doblez donde empieza y acaba cada tramo
uniform highp int mode;    // 0 plano · 1 levantado · 2 sombra
out vec2 vUv;
out vec3 vN;
out float vS;
${BEND}
// Punto de la hoja en la columna y fila pedidas: a distancia s del doblez, de orilla a orilla de la hoja.
vec2 ruled(vec2 g) {
  float k = g.x / ${SPAN}.0;
  float i = min(${SPANS - 1}.0, floor(k + 1e-4));
  float s = mix(rule[int(i)], rule[int(i) + 1], k - i);
  float sa = sin(flap.y);
  float ca = cos(flap.y);
  float x = flap.x - sa * s;
  float from = max((x - size.x) / ca, ca * s / sa);
  float to = max(from, min(x / ca, (size.y + ca * s) / sa));
  return vec2(x, -ca * s) + vec2(-ca, sa) * mix(from, to, g.y);
}
void main() {
  bool lifted = mode != 0;
  vec2 p = lifted ? ruled(uv) : uv * size;
  vec3 q = lifted ? bend(p) : vec3(p.x, p.y + flap.w, 0.0);
  vUv = p / size;
  vS = dot(p - vec2(flap.x, 0.0), vec2(-sin(flap.y), -cos(flap.y)));
  float e = 1.5;
  vN = lifted ? cross(bend(p + vec2(e, 0.0)) - q, bend(p + vec2(0.0, e)) - q) : vec3(0.0, 0.0, 1.0);
  if (mode == 2) q = vec3(q.xy + q.z * vec2(-0.56, 0.5), 0.0);
  float w = 1.0 - q.z / ${CAM}.0;
  vec2 c = vec2(view.x * 0.5, 0.0);
  vec2 s = c + (q.xy - c) / w;
  gl_Position = vec4((s.x / view.x * 2.0 - 1.0) * w, (1.0 - s.y / view.y * 2.0) * w, -q.z / ${CAM}.0 * w, w);
}`;

/** La luz está arriba a la derecha (la lámpara). Papel plano = 1: así la tira tiene el color exacto de la página. */
const PAPER_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vN;
in float vS;
uniform vec2 size;
uniform highp int mode;
uniform sampler2D front;
uniform sampler2D back;
out vec4 color;
const vec3 L = vec3(0.42, -0.5, 0.757);
void main() {
  if (mode == 0 && vS > 0.75) discard;
  if (mode == 2) { color = vec4(1.0); return; }
  vec3 n = normalize(vN);
  bool rear = n.z < 0.0;
  if (rear) n = -n;
  vec3 ink = rear ? texture(back, vUv).rgb : texture(front, vUv).rgb;
  float d = dot(n, L) / L.z;
  float lit = mix(0.5, 1.0, clamp(d, 0.0, 1.0)) + 0.16 * max(0.0, d - 1.0);
  lit *= mix(0.72, 1.0, smoothstep(0.02, 0.42, n.z));
  if (mode == 1) {
    // Canto: el alma del papel se ve más clara en las orillas recién cortadas.
    vec2 px = vUv * size;
    float rim = min(px.y, min(px.x, size.x - px.x));
    ink = mix(ink, vec3(1.0, 0.985, 0.95), 0.75 * (1.0 - smoothstep(0.6, 1.7, rim)));
  }
  color = vec4(ink * lit, 1.0);
}`;

const FLAT_VS = `#version 300 es
in vec2 uv;
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D map;
uniform vec2 dir;
uniform float ink;   // 0: solo difumina · > 0: pinta la sombra
out vec4 color;
void main() {
  if (ink > 0.0) { color = vec4(0.0, 0.0, 0.0, texture(map, vUv).r * ink); return; }
  float a = texture(map, vUv).r * 0.227;
  a += (texture(map, vUv + dir * 1.385).r + texture(map, vUv - dir * 1.385).r) * 0.316;
  a += (texture(map, vUv + dir * 3.231).r + texture(map, vUv - dir * 3.231).r) * 0.0703;
  color = vec4(a);
}`;

/** Distancias al doblez donde la hoja levantada quiebra: arranque, fin del cilindro, esquina de abajo y punta. */
function creases({ tip, angle, radius }: Flap, height: number): [number, number, number, number] {
  const far = Math.max(0.01, tip * Math.sin(angle));
  const mid = [radius * TURN, far - height * Math.cos(angle)].map((s) => Math.min(far, Math.max(0, s)));
  return [0, Math.min(...mid), Math.max(...mid), far];
}

/** Devuelve null si el equipo no puede con WebGL2: en ese caso se usa la versión CSS. */
export function createPaperGL(canvas: HTMLCanvasElement): PaperView | null {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const paper = compile(gl, PAPER_VS, PAPER_FS, ['size', 'flap', 'sway', 'view', 'rule', 'mode', 'front', 'back']);
  const soft = compile(gl, FLAT_VS, BLUR_FS, ['map', 'dir', 'ink']);

  const mesh = grid(SPAN * SPANS, ROWS);
  const meshVao = upload(gl, mesh.points, mesh.index);
  const sheetVao = upload(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  const quadVao = upload(gl, new Float32Array([0, 0, 2, 0, 0, 2]));

  const faces = [texture(gl, gl.LINEAR_MIPMAP_LINEAR), texture(gl, gl.LINEAR_MIPMAP_LINEAR)];
  const masks = [0, 1].map(() => ({ map: texture(gl, gl.LINEAR), fbo: gl.createFramebuffer() }));
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  let w = 1;
  let h = 1;
  let ready = false;
  const small = () => [Math.max(1, Math.round(w / SHADE)), Math.max(1, Math.round(h / SHADE))] as const;

  function drawMesh(mode: 0 | 1 | 2) {
    gl!.uniform1i(paper.at.mode, mode);
    gl!.bindVertexArray(mode === 0 ? sheetVao : meshVao);
    if (mode === 0) gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    else gl!.drawElements(gl!.TRIANGLES, mesh.index.length, gl!.UNSIGNED_SHORT, 0);
  }

  function drawSoft(map: WebGLTexture | null, dx: number, dy: number, ink: number) {
    gl!.useProgram(soft.program);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, map);
    gl!.uniform1i(soft.at.map, 0);
    gl!.uniform2f(soft.at.dir, dx, dy);
    gl!.uniform1f(soft.at.ink, ink);
    gl!.bindVertexArray(quadVao);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  return {
    resize(width, height, dpr) {
      w = width;
      h = height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      const [sw, sh] = small();
      masks.forEach(({ map, fbo }) => {
        gl.bindTexture(gl.TEXTURE_2D, map);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, sw, sh, 0, gl.RED, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
      });
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },

    print(front, back) {
      [front, back].forEach((face, i) => {
        gl.bindTexture(gl.TEXTURE_2D, faces[i]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
        gl.generateMipmap(gl.TEXTURE_2D);
        if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      });
      ready = true;
    },

    draw(flap, sway) {
      if (!ready || gl.isContextLost()) return;
      const [sw, sh] = small();
      gl.useProgram(paper.program);
      gl.uniform2f(paper.at.size, w, h);
      gl.uniform2f(paper.at.view, w, h);
      gl.uniform4f(paper.at.flap, flap.tip, flap.angle, flap.radius, flap.fall);
      gl.uniform4f(paper.at.rule, ...creases(flap, h));
      gl.uniform1f(paper.at.sway, sway);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);

      // 1. Silueta de lo levantado, proyectada hacia donde cae la sombra, y dos pasadas de difuminado.
      gl.viewport(0, 0, sw, sh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, masks[0].fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      drawMesh(2);
      gl.bindFramebuffer(gl.FRAMEBUFFER, masks[1].fbo);
      drawSoft(masks[0].map, 1 / sw, 0, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, masks[0].fbo);
      drawSoft(masks[1].map, 0, 1 / sh, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      // 2. Papel plano, sombra encima y, al final, lo que se levanta.
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(paper.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, faces[0]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, faces[1]);
      gl.uniform1i(paper.at.front, 0);
      gl.uniform1i(paper.at.back, 1);
      drawMesh(0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      drawSoft(masks[0].map, 0, 0, 0.56);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(paper.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, faces[0]);
      drawMesh(1);
    },

    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
