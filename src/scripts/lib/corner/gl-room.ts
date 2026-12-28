// La tarjeta gráfica de Mi rincón: sube la malla y sus texturas, saca el mapa de sombra del sol y pinta el cuadro. No sabe de tiempos ni de
// punteros: recibe la escena ya acomodada (Scene) y la dibuja.
import { compileAsync, grid, upload, type Shader } from '../gl';
import { CLOTH_Z, edgeOf, GAP_FROM, LEFT, RIGHT, type Panel } from './cloth';
import {
  colorMap,
  dataMap,
  packed,
  samplers,
  shadowMap,
  sizeShadow,
  solid,
  type ShadowMap,
  type Solid,
} from './gl-parts';
import { box, cross, dot, frame, IDENTITY, mul, through, times, unframe, unit, type Mat4, type Vec3 } from './mat';
import { beyond, type Key, type RoomMesh } from './mesh';
import type { Light } from './mood';
import { LID } from './rig';
import {
  BLOBS,
  FULL_VS,
  HALO_FS,
  HALO_VS,
  KIND,
  MOVES,
  NEAR_FS,
  ROOM_FS,
  ROOM_VS,
  SHADOW_FS,
  SHADOW_VS,
  VIEW,
} from './shaders';

/** Una copia colgada del cordón: por dónde la agarra la pinza, su papel y cómo se mece. */
export interface Card {
  /** x y z de su orilla de arriba, en cm. */
  at: readonly [number, number];
  size: readonly [number, number];
  /** La imagen dentro del papel: esquina, ancho y alto. */
  trim: readonly [number, number, number, number];
  /** Cuánto se inclina, se tuerce, se curva y se voltea. */
  sway: readonly [number, number, number, number];
  model: Mat4;
  art: WebGLTexture | null;
}

/** La sombra de contacto de algo que se mueve: centro, mitades, giro y qué tan despegado está. */
export interface Blob {
  at: readonly [number, number];
  half: readonly [number, number];
  turn: number;
  lift: number;
  isWall: boolean;
}

export interface Scene {
  /** Del cuarto a la pantalla, y dónde está el ojo. */
  eye: Mat4;
  look: Vec3;
  light: Light;
  /** Qué tan extendido está el paño derecho de la cortina (cloth.ts). */
  spread: number;
  /** Lugar de lo que se puede mover. Lo que no venga se queda donde lo dejó Blender. */
  places: ReadonlyMap<string, Mat4>;
  /** Piezas que no se pintan (el título del otro idioma, la carta que ya se abrió…). */
  hidden: ReadonlySet<string>;
  pins: readonly Mat4[];
  cards: readonly Card[];
  blobs: readonly Blob[];
  /** Cuánto baja cada tecla, en cm. */
  press: Float32Array;
  /** Segundos, cuánto se mecen las hojas y cuánto la cortina. */
  wind: Vec3;
  /** Cuánto se corren las dos ramas de la ventana (fracción de la textura). */
  gust: readonly [number, number, number, number];
  shove: readonly [number, number];
  screen: WebGLTexture | null;
  phone: WebGLTexture | null;
  /** 1 = la pantalla se pinta tal cual, sin revelar: cuando el HTML está encima. */
  plain: number;
  /** Lo mismo con la carta: 1 = ya la tiene uno en la mano, igual a la hoja que se abre. */
  held: number;
}

export interface Detail {
  /** Lado del mapa de sombra y cuántas muestras lleva cada sombra. */
  shadow: number;
  taps: number;
}

export interface RoomGl {
  readonly gl: WebGL2RenderingContext;
  resize(w: number, h: number, detail: Detail): void;
  /** Las sombras se rehacen solo cuando algo que las hace cambió. */
  draw(scene: Scene, isShadowStale: boolean): void;
  /** Sube una imagen a color. */
  picture(image: TexImageSource): WebGLTexture | null;
  /** Cambia una imagen que ya estaba arriba, sin soltarla. */
  repaint(map: WebGLTexture, image: TexImageSource): void;
  cord(points: Float32Array, normals: Float32Array, index: Uint16Array): void;
  /** Lugar con el que salió cada pieza de Blender. */
  placeOf(name: string): Mat4;
  /** Las teclas, en el orden de `Scene.press`: cuál es cada una y dónde está. */
  readonly keys: readonly Key[];
  dispose(): void;
}

export interface RoomMaps {
  albedo: ImageBitmap;
  wood: ImageBitmap;
  cloth: ImageBitmap;
  /** Ramas de la ventana y grano del vidrio (room_air.py). */
  air: ImageBitmap;
  day: ImageBitmap;
  night: ImageBitmap;
  lights: readonly [ImageBitmap, ImageBitmap, ImageBitmap];
  /** Topes de cada textura de luz: [piezas, mesa y cortina]. */
  tops: Readonly<Record<'a' | 'b' | 'c', readonly (readonly number[])[]>>;
}

/** De dónde viene el sol: de atrás, a la derecha. */
const SUN_WAY = unit([0.35, 0.7, 0.62]);
/** Lo que recibe sombra del sol. */
const FLOOR: readonly [Vec3, Vec3] = [
  [-62, -4, 0],
  [62, 64, 34],
];
/** Cuánto más hacia el sol puede haber algo que tape. */
const REACH = 14;
/** Con menos sol que esto ya es la luna. */
const MOONLIT = 0.2;
/** La barra de luz de la laptop, de punta a punta. */
const LED: readonly [Vec3, Vec3] = [through(LID, [-22, -1.5, 23]), through(LID, [22, -1.5, 23])];
const LED_MIDDLE = through(LID, [0, -1.6, 23.2]);

const UNITS = {
  albedo: 0,
  wood: 1,
  lightA: 2,
  lightB: 3,
  lightC: 4,
  art: 5,
  sunMap: 6,
  sunNear: 7,
  air: 8,
  cloth: 9,
  dayView: 10,
  nightView: 11,
} as const;
const PLACE = [
  'eye',
  'model',
  'lo',
  'size',
  'press[0]',
  'wind',
  'shove',
  'node',
  'kind',
  'hang',
  'sway',
  'drape',
] as const;
const PAINT = [
  ...PLACE,
  ...(Object.keys(UNITS) as (keyof typeof UNITS)[]),
  ...['look', 'sunWay', 'sunTone', 'skyTone', 'clothTone', 'fillTone', 'ledTone', 'glassTone', 'keysTone', 'stripTone'],
  ...['paneTone', 'beamTone', 'ledA', 'ledB', 'sunEye', 'sunSpan', 'gust', 'drawn', 'street', 'soft', 'taps', 'isMoon'],
  ...['blobs', 'blobAt[0]', 'blobTurn[0]', 'twoSided', 'topA[0]', 'topB[0]', 'topC[0]', 'paint', 'trim', 'awake'],
  ...['plain', 'textured', 'held', 'sheer'],
] as const;
/** Quién deja sombra. Las teclas no (son más bajas que un pixel del mapa) y la cortina con su marco va aparte, con fórmula. */
const CASTERS = ['static', 'lid', 'plant', 'letter', 'mouse', 'title-es', 'title-en'];
/** De adelante hacia atrás: lo de atrás ya no se pinta donde algo lo tapa. */
const PIECES = ['letter', 'keys', 'mouse', 'lid', 'static', 'beyond', 'lens', 'plant', 'title-es', 'title-en', 'sash'];
/** Hasta dónde siguen el piso y el muro a los lados, y cada cuántos cm lleva un punto la tela de la cortina. */
const FAR_SIDE = 260;
const THREAD = 1.4;
const MOVES_OF: Readonly<Record<string, number>> = { keys: MOVES.keys, plant: MOVES.leaves };
const THIN = new Set(['plant', 'letter']);
/** Los papeles que cuelgan frente a la cortina, y cuánto de la luz de atrás los atraviesa. */
const PAPERS = new Set(['title-es', 'title-en']);
const SHEER = 0.34;

/** Dónde cae el sol: la matriz de su mapa y cuánto mide (1 / cm, 1 / cm, cm). */
function sunView(): { eye: Mat4; span: Vec3 } {
  const right = unit(cross([0, 0, 1], SUN_WAY));
  const up = cross(SUN_WAY, right);
  const axes = [right, up, times(SUN_WAY, -1)] as const;
  const lo: [number, number, number] = [Infinity, Infinity, Infinity];
  const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const p: Vec3 = [FLOOR[i & 1][0], FLOOR[(i >> 1) & 1][1], FLOOR[(i >> 2) & 1][2]];
    axes.forEach((axis, k) => {
      const v = dot(axis, p);
      lo[k] = Math.min(lo[k], v);
      hi[k] = Math.max(hi[k], v);
    });
  }
  lo[2] -= REACH;
  const view = unframe(frame(axes[0], axes[1], axes[2], [0, 0, 0]));
  // La caja mira hacia −z: por eso el fondo va con el signo cambiado.
  return {
    eye: mul(box(lo, hi), view),
    span: [1 / (hi[0] - lo[0]), 1 / (hi[1] - lo[1]), hi[2] - lo[2]],
  };
}

/** Rectángulo de papel de la calle, con el mismo formato que las piezas. */
function backdrop(gl: WebGL2RenderingContext): Solid {
  const { x, z, y } = VIEW;
  const points = new Float32Array([x[0], y, z[0], x[1], y, z[0], x[1], y, z[1], x[0], y, z[1]]);
  return packed(gl, points, new Float32Array(12), new Uint16Array([0, 1, 2, 0, 2, 3]));
}

/** Un paño sin colgar: cm desde su orilla fija y altura. Los pliegues los hace el sombreador (`draped`). */
function weave(gl: WebGL2RenderingContext, { long, back }: Panel): Solid {
  const cols = Math.ceil((long + back) / THREAD);
  const cells = grid(cols, 14);
  const [low, high] = CLOTH_Z;
  const points = new Float32Array((cells.points.length / 2) * 3);
  for (let i = 0; i < cells.points.length / 2; i++)
    points.set(
      [(cells.points[i * 2] / cols) * (long + back) - back, 0, low + cells.points[i * 2 + 1] * (high - low)],
      i * 3,
    );
  return packed(gl, points, new Float32Array(points.length), cells.index);
}

export function openRoom(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  return canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
  });
}

export async function createRoomGl(
  gl: WebGL2RenderingContext,
  coming: Promise<{ mesh: RoomMesh; maps: RoomMaps }>,
): Promise<RoomGl> {
  // Compilar es lo que más tarda: empieza mientras las imágenes todavía vienen en camino.
  const [room, shadow, near, halo, { mesh, maps }] = await Promise.all([
    compileAsync(gl, ROOM_VS, ROOM_FS, PAINT),
    compileAsync(gl, SHADOW_VS, SHADOW_FS, PLACE),
    compileAsync(gl, FULL_VS, NEAR_FS, ['art']),
    compileAsync(gl, HALO_VS, HALO_FS, ['eye', 'spot', 'side', 'rise', 'tint', 'thin']),
    coming,
  ]);
  return new Painter(gl, { room, shadow, near, halo }, mesh, maps);
}

/** Lo que se dibuja, sin saber con qué sombreador: el mismo recorrido sirve para las sombras y para el cuadro. */
class Painter implements RoomGl {
  private readonly solids: ReadonlyMap<string, Solid>;
  private readonly sun = sunView();
  private readonly sunShade: ShadowMap;
  private readonly sheet: Solid;
  private readonly street: Solid;
  private readonly quad: WebGLVertexArrayObject | null;
  private readonly maps: readonly (readonly [unit: number, map: WebGLTexture | null])[];
  readonly keys: readonly Key[];
  private rope: Solid | null = null;
  private detail: Detail = { shadow: 1024, taps: 8 };
  private size = [1, 1];

  constructor(
    readonly gl: WebGL2RenderingContext,
    private readonly shaders: { room: Shader; shadow: Shader; near: Shader; halo: Shader },
    mesh: RoomMesh,
    maps: RoomMaps,
  ) {
    const still = mesh.nodes.get('static');
    this.solids = new Map([
      ...[...mesh.nodes].map(([name, node]) => [name, solid(gl, node)] as const),
      ...(still ? ([['beyond', solid(gl, beyond(still, FAR_SIDE))]] as const) : []),
      ['cloth-l', weave(gl, LEFT)],
      ['cloth-r', weave(gl, RIGHT)],
    ]);
    this.keys = mesh.keys;
    this.sunShade = shadowMap(gl);
    const cells = grid(10, 14);
    const points = new Float32Array((cells.points.length / 2) * 3);
    for (let i = 0; i < cells.points.length / 2; i++)
      points.set([cells.points[i * 2] / 10, cells.points[i * 2 + 1], 0], i * 3);
    this.sheet = packed(gl, points, new Float32Array(points.length), cells.index);
    this.street = backdrop(gl);
    this.quad = upload(gl, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]));
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.maps = [
      [UNITS.albedo, colorMap(gl, maps.albedo)],
      [UNITS.wood, colorMap(gl, maps.wood, true)],
      [UNITS.cloth, colorMap(gl, maps.cloth, true)],
      [UNITS.dayView, colorMap(gl, maps.day)],
      [UNITS.nightView, colorMap(gl, maps.night)],
      [UNITS.lightA, dataMap(gl, maps.lights[0])],
      [UNITS.lightB, dataMap(gl, maps.lights[1])],
      [UNITS.lightC, dataMap(gl, maps.lights[2])],
      [UNITS.air, dataMap(gl, maps.air, true)],
      [UNITS.sunMap, this.sunShade.full.map],
      [UNITS.sunNear, this.sunShade.near.map],
    ];
    this.settle(maps.tops);
  }

  /** Lo que nunca cambia se manda una sola vez. */
  private settle(tops: RoomMaps['tops']): void {
    const { gl } = this;
    const { program, at } = this.shaders.room;
    gl.useProgram(program);
    for (const [name, unit] of Object.entries(UNITS)) gl.uniform1i(at[name], unit);
    gl.uniform3fv(at['topA[0]'], tops.a.flat());
    gl.uniform3fv(at['topB[0]'], tops.b.flat());
    gl.uniform3fv(at['topC[0]'], tops.c.flat());
    gl.uniform3fv(at.sunWay, SUN_WAY);
    gl.uniform3fv(at.ledA, LED[0]);
    gl.uniform3fv(at.ledB, LED[1]);
    gl.uniformMatrix4fv(at.sunEye, false, this.sun.eye);
    gl.uniform4f(at.sunSpan, ...this.sun.span, 0);
    gl.uniform1f(at.soft, 1);
    gl.uniform1f(at.textured, 1);
    gl.useProgram(this.shaders.near.program);
    gl.uniform1i(this.shaders.near.at.art, UNITS.sunNear);
    const { raw, compared } = samplers(gl);
    gl.bindSampler(UNITS.sunMap, compared);
    gl.bindSampler(UNITS.sunNear, raw);
  }

  resize(w: number, h: number, detail: Detail): void {
    this.size = [w, h];
    this.detail = detail;
    sizeShadow(this.gl, this.sunShade, detail.shadow);
  }

  picture(image: TexImageSource): WebGLTexture | null {
    this.gl.activeTexture(this.gl.TEXTURE0 + UNITS.art);
    return colorMap(this.gl, image);
  }

  repaint(map: WebGLTexture, image: TexImageSource): void {
    const { gl } = this;
    this.bind(UNITS.art, map);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  cord(points: Float32Array, normals: Float32Array, index: Uint16Array): void {
    this.rope = packed(this.gl, points, normals, index);
  }

  placeOf(name: string): Mat4 {
    return this.solids.get(name)?.at ?? IDENTITY;
  }

  private motion({ at }: Shader, scene: Scene): void {
    const { gl } = this;
    gl.uniform4fv(at['press[0]'], scene.press);
    gl.uniform4f(at.wind, ...scene.wind, 0);
    gl.uniform2f(at.shove, ...scene.shove);
  }

  private part(
    { at }: Shader,
    { array, count, lo, size }: Solid,
    model: Mat4,
    kind: number,
    node: number = MOVES.stiff,
  ): void {
    const { gl } = this;
    gl.uniform1i(at.kind, kind);
    gl.uniform1i(at.node, node);
    gl.uniform3fv(at.lo, lo);
    gl.uniform3fv(at.size, size);
    gl.uniformMatrix4fv(at.model, false, model);
    gl.bindVertexArray(array);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }

  private card({ at }: Shader, { at: [x, z], size, sway, model }: Card): void {
    const { gl } = this;
    gl.uniform1i(at.kind, KIND.hung);
    gl.uniform1i(at.node, MOVES.stiff);
    gl.uniform4f(at.hang, x, z, ...size);
    gl.uniform4f(at.sway, ...sway);
    gl.uniformMatrix4fv(at.model, false, model);
    gl.bindVertexArray(this.sheet.array);
    gl.drawElements(gl.TRIANGLES, this.sheet.count, gl.UNSIGNED_SHORT, 0);
  }

  private modelOf(name: string, { places }: Scene): Mat4 {
    return places.get(name) ?? this.placeOf(name);
  }

  /** Pinta el mapa de sombra del sol y su resumen. */
  private cast(scene: Scene): void {
    const { gl, sunShade: target } = this;
    const { shadow, near } = this.shaders;
    // La tarjeta no deja pintar en una textura que sigue puesta para leerse.
    this.bind(UNITS.sunMap, null);
    this.bind(UNITS.sunNear, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.full.frame);
    gl.viewport(0, 0, target.full.side, target.full.side);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(shadow.program);
    gl.uniformMatrix4fv(shadow.at.eye, false, this.sun.eye);
    this.motion(shadow, scene);
    // Un empujoncito en profundidad: sin él, cada superficie se hace sombra a sí misma.
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    for (const name of CASTERS) {
      const one = this.solids.get(name);
      if (one && !scene.hidden.has(name)) this.part(shadow, one, this.modelOf(name, scene), KIND.piece, MOVES_OF[name]);
    }
    const pin = this.solids.get('pin');
    if (pin) for (const model of scene.pins) this.part(shadow, pin, model, KIND.piece);
    if (this.rope) this.part(shadow, this.rope, this.rope.at, KIND.cord);
    for (const card of scene.cards) this.card(shadow, card);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    this.bind(UNITS.sunNear, target.full.map);
    gl.useProgram(near.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.near.frame);
    gl.viewport(0, 0, target.near.side, target.near.side);
    gl.depthFunc(gl.ALWAYS);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.depthFunc(gl.LEQUAL);
  }

  private bind(unit: number, map: WebGLTexture | null): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, map);
  }

  private lit(scene: Scene): void {
    const { gl } = this;
    const { at } = this.shaders.room;
    const { light, blobs } = scene;
    gl.uniformMatrix4fv(at.eye, false, scene.eye);
    gl.uniform3fv(at.look, scene.look);
    const tones: readonly (readonly [string, Vec3])[] = [
      ['sunTone', light.sun],
      ['skyTone', light.sky],
      ['clothTone', light.cloth],
      ['fillTone', light.fill],
      ['paneTone', light.pane],
      ['ledTone', light.led],
      ['glassTone', light.glass],
      ['keysTone', light.keys],
      ['stripTone', light.strip],
      ['beamTone', light.beam],
    ];
    for (const [name, tone] of tones) gl.uniform3fv(at[name], tone);
    gl.uniform4f(at.street, ...light.street);
    gl.uniform2f(at.drawn, GAP_FROM, edgeOf(RIGHT, scene.spread));
    gl.uniform4f(at.gust, ...scene.gust);
    gl.uniform1i(at.taps, this.detail.taps);
    gl.uniform1i(at.isMoon, light.sun[0] < MOONLIT ? 1 : 0);
    gl.uniform1f(at.awake, light.awake);
    gl.uniform1f(at.plain, scene.plain);
    const spots = new Float32Array(BLOBS * 4);
    const turns = new Float32Array(BLOBS * 4);
    const some = blobs.slice(0, BLOBS);
    some.forEach((b, i) => {
      spots.set([...b.at, ...b.half], i * 4);
      turns.set([Math.cos(b.turn), Math.sin(b.turn), b.lift, b.isWall ? 1 : 0], i * 4);
    });
    gl.uniform1i(at.blobs, some.length);
    gl.uniform4fv(at['blobAt[0]'], spots);
    gl.uniform4fv(at['blobTurn[0]'], turns);
    this.motion(this.shaders.room, scene);
    for (const [unit, map] of this.maps) this.bind(unit, map);
  }

  draw(scene: Scene, isShadowStale: boolean): void {
    const { gl } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    if (isShadowStale && scene.light.sun[2] > 0) this.cast(scene);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.size[0], this.size[1]);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shaders.room.program);
    this.lit(scene);
    this.pieces(scene);
    this.hung(scene);
    this.glass('screen', scene.screen);
    this.glass('phone', scene.phone);
    this.backs(scene);
    this.halos(scene);
  }

  private pieces(scene: Scene): void {
    const { gl } = this;
    const { room } = this.shaders;
    for (const name of PIECES) {
      const one = this.solids.get(name);
      if (!one || scene.hidden.has(name)) continue;
      gl.uniform1i(room.at.twoSided, THIN.has(name) ? 1 : 0);
      gl.uniform1f(room.at.held, name === 'letter' ? scene.held : 0);
      gl.uniform1f(room.at.sheer, PAPERS.has(name) ? SHEER : 0);
      this.part(room, one, this.modelOf(name, scene), KIND.piece, MOVES_OF[name]);
    }
    gl.uniform1i(room.at.twoSided, 0);
    gl.uniform1f(room.at.sheer, 0);
    const pin = this.solids.get('pin');
    if (pin) for (const model of scene.pins) this.part(room, pin, model, KIND.piece);
  }

  private hung(scene: Scene): void {
    const { gl } = this;
    const { room } = this.shaders;
    if (this.rope) {
      gl.uniform3f(room.at.paint, 0.584, 0.456, 0.27);
      this.part(room, this.rope, this.rope.at, KIND.cord);
    }
    gl.uniform1i(room.at.twoSided, 1);
    gl.uniform1f(room.at.sheer, SHEER);
    for (const card of scene.cards) {
      gl.uniform4f(room.at.trim, ...card.trim);
      this.bind(UNITS.art, card.art);
      this.card(room, card);
    }
    gl.uniform1i(room.at.twoSided, 0);
    gl.uniform1f(room.at.sheer, 0);
  }

  private glass(name: 'screen' | 'phone', map: WebGLTexture | null): void {
    const one = this.solids.get(name);
    if (!one || !map) return;
    this.bind(UNITS.art, map);
    this.part(this.shaders.room, one, one.at, KIND.screen);
  }

  /** Lo de hasta atrás: la mesa, los dos paños y, si algo se ve por la abertura, la calle. */
  private backs(scene: Scene): void {
    const { gl } = this;
    const { room } = this.shaders;
    const planes = this.solids.get('planes');
    if (planes) this.part(room, planes, planes.at, KIND.plane);
    gl.uniform1i(room.at.twoSided, 1);
    const panel = (name: string, { from, way, seed }: Panel, spread: number): void => {
      const one = this.solids.get(name);
      if (!one) return;
      gl.uniform4f(room.at.drape, from, way, spread, seed);
      this.part(room, one, one.at, KIND.cloth);
    };
    panel('cloth-l', LEFT, LEFT.spread);
    panel('cloth-r', RIGHT, scene.spread);
    gl.uniform1i(room.at.twoSided, 0);
    if (edgeOf(RIGHT, scene.spread) > GAP_FROM) this.part(room, this.street, this.street.at, KIND.view);
  }

  /** El resplandor alrededor de lo que está prendido. */
  private halos({ eye, look, light }: Scene): void {
    if (light.led[0] <= 0 && light.beam[0] <= 0) return;
    const { gl } = this;
    const { program, at } = this.shaders.halo;
    gl.useProgram(program);
    gl.uniformMatrix4fv(at.eye, false, eye);
    gl.bindVertexArray(this.quad);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    const glow = (spot: Vec3, wide: number, tall: number, tint: Vec3, thin: number): void => {
      const toEye = unit([look[0] - spot[0], look[1] - spot[1], look[2] - spot[2]]);
      const side = unit(cross([0, 0, 1], toEye));
      gl.uniform3fv(at.spot, spot);
      gl.uniform3fv(at.side, times(side, wide));
      gl.uniform3fv(at.rise, times(cross(toEye, side), tall));
      gl.uniform3fv(at.tint, tint);
      gl.uniform1f(at.thin, thin);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    if (light.led[0] > 0) glow(LED_MIDDLE, 40, 11, times([0.36, 0.27, 0.16], light.led[0]), 0.2);
    const [x, y, z] = [this.placeOf('lens')[12], this.placeOf('lens')[13], this.placeOf('lens')[14]];
    if (light.beam[0] > 0)
      glow([x, y - 0.6, z], 16 + 60 * light.beam[0], 16 + 60 * light.beam[0], times(light.beam, 0.9), 0.35);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
