// El lienzo del cielo (WebGL2). Cada cuadro: las nubes de atrás y las de enfrente se pintan aparte, y luego se arma la imagen de atrás
// hacia adelante: aire, astros y nubes lejanas → hombrecito y globo → nubes cercanas → la tinta de abajo (ink.ts). Las demás letras son
// texto de la página, encima de todo.
import { compileAsync, upload, type Shader } from '../gl';
import { cloudScale, type Sprite } from './clouds';
import type { Flight, View } from './flight';
import type { InkSheet } from './ink';
import { airOf, lightAt, moonGlowAt, starsAt, sunAt, SUNDOWN, type Light } from './light';
import { BALLOON_FS, CLOUD_FS, COPY_FS, FOG_FS, INK_FS, NEAR_FS, SKY_FS, SPRITE_VS } from './shaders';
import type { Maps } from './textures';
import { VEIL } from './veil';

/** Un disco en la pantalla: centro y radio, en px. */
export type Disc = readonly [number, number, number];

export interface Frame {
  flight: Flight;
  sprites: readonly Sprite[];
  /** Cuánto se abren las nubes de enfrente alrededor del globo. */
  clearing: number;
  time: number;
  /** 0 = día, 1 = noche; en medio está la tarde, o el amanecer si va de regreso (light.ts). */
  mood: number;
  isDawn: boolean;
  /** Centro y radio de la luna (measure.ts): nunca detrás de un crédito. */
  moon: Disc;
  /** Hacia dónde voltea la cara (fracción de la textura) y cuánto se mece el hombrecito (radianes). */
  yaw: readonly [number, number];
  swing: number;
  /** La tinta: segundos que lleva escribiéndose y cuánto se ve. */
  pen: readonly [number, number];
}

export interface Stage {
  resize(view: View, dpr: number, detail: number): void;
  /** Dónde están los créditos: ahí las nubes se abren (veil.ts). */
  hush(map: Uint8Array): void;
  /** Lo escrito abajo. Sin hoja, esas letras las pone la página. */
  ink(sheet: InkSheet | null): void;
  draw(frame: Frame): void;
  readonly gl: WebGL2RenderingContext;
  readonly lost: boolean;
  dispose(): void;
}

interface Target {
  frame: WebGLFramebuffer;
  map: WebGLTexture;
}

const BOX = ['box', 'view', 'spin', 'src'] as const;
const AIR = ['air', 'sun', 'heat'] as const;
const PROGRAMS = {
  cloud: [CLOUD_FS, ['map', 'look', 'life', 'shade', 'lit', 'mist', 'sun', 'heat']],
  fog: [FOG_FS, ['map', 'fog', 'clear', 'tile', 'shade', 'lit']],
  sky: [SKY_FS, [...AIR, 'back', 'front', 'moon', 'veil', 'hush', 'hour', 'disc', 'sheet', 'page', 'time', 'dpr']],
  balloon: [BALLOON_FS, ['map', 'dome', 'yaw', 'tone', 'rim', 'aim']],
  near: [NEAR_FS, ['front', 'veil', 'hush', 'face']],
  ink: [INK_FS, [...AIR, 'veil', 'hush', 'map', 'back', 'front', 'pen', 'pale', 'blue', 'dpr']],
  copy: [COPY_FS, ['map']],
} as const;
type Name = keyof typeof PROGRAMS;

/** Medidas de la pintura: el centro de la cara, su alto y el punto donde el nudo suelta el hilo. */
export const ART = { w: 1008, h: 1216, face: 1170, cx: 504, cy: 585 };
const KNOT = { x: 506, y: 1207 };
const MAN = { w: 180, h: 252, handX: 76, handY: 7 };
/** Ancho de la fibra blanca en la orilla rasgada de la hoja. */
const FIBER = 5;
/** Lo que mide un azulejo de motas en una pantalla de 1440 × 900. */
const TILE = 1024;
/** Radio del sol, en fracción del alto. */
const SUN = 0.034;
const FLAT: readonly [number, number] = [1, 0];

/** Sin niveles chicos y sin repetirse en las orillas. */
function plain(gl: WebGL2RenderingContext): void {
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

function sendVeil(gl: WebGL2RenderingContext, veil: WebGLTexture, map: Uint8Array): void {
  gl.bindTexture(gl.TEXTURE_2D, veil);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, VEIL.w, VEIL.h, 0, gl.RED, gl.UNSIGNED_BYTE, map);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  plain(gl);
}

/** Sus niveles chicos son las letras desenfocadas: de ahí sale lo que cada una tiene alrededor. */
function sendInk(gl: WebGL2RenderingContext, map: WebGLTexture, { canvas }: InkSheet): void {
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  plain(gl);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}

function target(gl: WebGL2RenderingContext): Target {
  const map = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, map);
  plain(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { frame, map };
}

async function programs(gl: WebGL2RenderingContext): Promise<Record<Name, Shader>> {
  const names = Object.keys(PROGRAMS) as Name[];
  const made = await Promise.all(
    names.map((name) => compileAsync(gl, SPRITE_VS, PROGRAMS[name][0], [...BOX, ...PROGRAMS[name][1]])),
  );
  return Object.fromEntries(names.map((name, i) => [name, made[i]])) as Record<Name, Shader>;
}

export function openContext(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  return canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  });
}

/** Compila mientras las texturas van subiendo: lo que tarda más es lo único que se espera. */
export async function createStage(gl: WebGL2RenderingContext, art: Promise<Maps>): Promise<Stage> {
  const [shaders, maps] = await Promise.all([programs(gl), art]);
  const quad = upload(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
  const [back, front] = [target(gl), target(gl)];
  const veil = gl.createTexture();
  sendVeil(gl, veil, new Uint8Array(VEIL.w * VEIL.h));
  let view: View = { w: 1, h: 1 };
  const words = gl.createTexture();
  let sheet: InkSheet | null = null;
  let [dpr, cloudW, cloudH] = [1, 1, 1];
  gl.disable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const bind = (unit: number, map: WebGLTexture, where: WebGLUniformLocation | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.uniform1i(where, unit);
  };
  /** Prende un sombreador; por omisión cubre toda la pantalla. */
  const use = (name: Name): Shader['at'] => {
    const { program, at } = shaders[name];
    gl.useProgram(program);
    gl.uniform2f(at.view, view.w, view.h);
    gl.uniform4f(at.box, 0, 0, view.w, view.h);
    gl.uniform2f(at.spin, FLAT[0], FLAT[1]);
    gl.uniform4f(at.src, 0, 0, 1, 1);
    return at;
  };
  const blit = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  /** El sol solo existe arriba de las nubes: abajo, donde está la página, no hay más luz que la del día. */
  function sunlight(at: Shader['at'], { flight, mood }: Frame, light: Light): void {
    const [x, y] = sunAt(mood);
    gl.uniform4f(at.sun, x, y, mood > 0 && mood < SUNDOWN ? SUN * view.h : 0, light.blaze * flight.up);
    gl.uniform3fv(at.heat, light.heat);
  }
  function air(at: Shader['at'], frame: Frame, light: Light): void {
    gl.uniform3fv(at.air, airOf(light, frame.mood, frame.flight.up));
    sunlight(at, frame, light);
  }

  function clouds(frame: Frame, light: Light, isFront: boolean): void {
    const at = use('cloud');
    gl.uniform3fv(at.shade, light.shade);
    gl.uniform3fv(at.lit, light.lit);
    gl.uniform3fv(at.mist, light.mist);
    sunlight(at, frame, light);
    let bound = '';
    for (const s of frame.sprites) {
      if (s.front !== isFront) continue;
      if (s.map !== bound) bind(0, maps[s.map], at.map);
      bound = s.map;
      gl.uniform4f(at.box, ...s.box);
      gl.uniform4f(at.src, ...s.src);
      gl.uniform4f(at.look, ...s.look);
      gl.uniform4f(at.life, frame.time, ...s.life);
      blit();
    }
  }

  function fog(frame: Frame, light: Light, clearing: number): void {
    const { fog: amount, tilt, climb, deep, balloon } = frame.flight;
    if (amount + Math.abs(tilt) / 2 <= 0) return;
    const at = use('fog');
    const tile = TILE * cloudScale(view);
    bind(0, maps.within, at.map);
    gl.uniform1f(at.tile, tile);
    gl.uniform4f(at.fog, amount, (climb * view.h) / tile, deep, tilt);
    gl.uniform4f(at.clear, balloon.x, balloon.y, balloon.h * 0.72, clearing);
    gl.uniform3fv(at.shade, light.shade);
    gl.uniform3fv(at.lit, light.lit);
    blit();
  }

  function layer(to: Target, frame: Frame, light: Light, isFront: boolean): void {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
    gl.viewport(0, 0, cloudW, cloudH);
    gl.clear(gl.COLOR_BUFFER_BIT);
    clouds(frame, light, isFront);
    fog(frame, light, isFront ? frame.clearing : 0);
  }

  function sky(frame: Frame, light: Light): void {
    const { sheet: page, torn, up } = frame.flight;
    const at = use('sky');
    air(at, frame, light);
    bind(0, back.map, at.back);
    bind(1, maps.moon, at.moon);
    bind(2, veil, at.veil);
    bind(3, front.map, at.front);
    gl.uniform1f(at.hush, frame.flight.ui);
    gl.uniform3f(at.hour, starsAt(frame.mood), moonGlowAt(frame.mood), up);
    gl.uniform3f(at.disc, ...frame.moon);
    gl.uniform4f(at.page, view.w, view.h, page ? Math.max(0.001, torn) : 0, FIBER);
    if (page) gl.uniformMatrix3fv(at.sheet, false, page.back);
    gl.uniform1f(at.time, frame.time);
    gl.uniform1f(at.dpr, dpr);
    gl.disable(gl.BLEND);
    blit();
    gl.enable(gl.BLEND);
  }

  /** El hombrecito cuelga del nudo; la cara va encima y tapa donde nace el hilo. */
  function balloon(frame: Frame, light: Light): void {
    const { x, y, h, turn } = frame.flight.balloon;
    const k = h / ART.face;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const spot = (ax: number, ay: number): [number, number] => {
      const [dx, dy] = [(ax - ART.cx) * k, (ay - ART.cy) * k];
      return [x + dx * c - dy * s, y + dx * s + dy * c];
    };
    const [kx, ky] = spot(KNOT.x, KNOT.y);
    const lean = turn * 0.35 + frame.swing;
    const [mc, ms] = [Math.cos(lean), Math.sin(lean)];
    const [mx, my] = [(MAN.w / 2 - MAN.handX) * k, (MAN.h / 2 - MAN.handY) * k];
    const copy = use('copy');
    bind(0, maps.man, copy.map);
    gl.uniform2f(copy.spin, mc, ms);
    gl.uniform4f(
      copy.box,
      kx + mx * mc - my * ms - (MAN.w * k) / 2,
      ky + mx * ms + my * mc - (MAN.h * k) / 2,
      MAN.w * k,
      MAN.h * k,
    );
    blit();
    const at = use('balloon');
    bind(0, maps.head, at.map);
    bind(1, maps.dome, at.dome);
    gl.uniform2f(at.yaw, ...frame.yaw);
    gl.uniform4fv(at.tone, light.tone);
    gl.uniform3fv(at.rim, light.rim);
    gl.uniform3fv(at.aim, light.aim);
    gl.uniform2f(at.spin, c, s);
    const [hx, hy] = spot(ART.w / 2, ART.h / 2);
    gl.uniform4f(at.box, hx - (ART.w * k) / 2, hy - (ART.h * k) / 2, ART.w * k, ART.h * k);
    blit();
  }

  function nearClouds({ balloon: { x, y, h }, ui }: Flight): void {
    const at = use('near');
    bind(0, front.map, at.front);
    bind(1, veil, at.veil);
    gl.uniform1f(at.hush, ui);
    gl.uniform4f(at.face, x / view.w, y / view.h, (h * 0.44) / view.w, (h * 0.52) / view.h);
    blit();
  }

  /** Va al final, encima de todo, y en los mismos pixeles de la pantalla: así las letras salen nítidas. */
  function ink(frame: Frame, light: Light): void {
    if (!sheet || frame.pen[1] <= 0) return;
    const at = use('ink');
    const top = (sheet.top / gl.canvas.height) * view.h;
    gl.uniform4f(at.box, 0, top, view.w, view.h - top);
    air(at, frame, light);
    bind(0, words, at.map);
    bind(1, back.map, at.back);
    bind(2, front.map, at.front);
    bind(3, veil, at.veil);
    gl.uniform1f(at.hush, frame.flight.ui);
    gl.uniform2f(at.pen, ...frame.pen);
    gl.uniform3fv(at.pale, light.pale);
    gl.uniform3fv(at.blue, light.blue);
    gl.uniform1f(at.dpr, dpr);
    blit();
  }

  return {
    gl,
    get lost() {
      return gl.isContextLost();
    },
    resize(to, ratio, detail) {
      view = to;
      dpr = ratio;
      const { canvas } = gl;
      canvas.width = Math.round(to.w * ratio);
      canvas.height = Math.round(to.h * ratio);
      cloudW = Math.max(2, Math.round(canvas.width * detail));
      cloudH = Math.max(2, Math.round(canvas.height * detail));
      for (const { map } of [back, front]) {
        gl.bindTexture(gl.TEXTURE_2D, map);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cloudW, cloudH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
    },
    hush(map) {
      sendVeil(gl, veil, map);
    },
    ink(written) {
      sheet = written;
      if (written) sendInk(gl, words, written);
    },
    draw(frame) {
      const light = lightAt(frame.mood, frame.isDawn);
      gl.bindVertexArray(quad);
      gl.clearColor(0, 0, 0, 0);
      gl.enable(gl.BLEND);
      layer(back, frame, light, false);
      layer(front, frame, light, true);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      sky(frame, light);
      balloon(frame, light);
      nearClouds(frame.flight);
      ink(frame, light);
    },
    dispose() {
      // Suelta la tarjeta completa: texturas, sombreadores y lienzos se van con el contexto.
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
