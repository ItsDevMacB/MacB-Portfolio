// La malla del escritorio, tal como la dejó docs/tools/bench/room_bake.py: cada número va como diferencia con el anterior y todo el
// archivo comprimido (zlib). Aquí se vuelve a armar, lista para la tarjeta.
import type { Mat4, Vec3 } from './mat';

/** Bytes por vértice: lugar (3 × u16 + relleno), normal (2 × i16), textura (2 × u16), material (4 × u8) y señas (4 × u8). */
export const STRIDE = 24;

export interface NodeMesh {
  name: string;
  /** Esquina y medidas de su caja: el lugar de cada vértice va de 0 a 1 adentro de ella. */
  lo: Vec3;
  size: Vec3;
  /** Dónde está y hacia dónde mira cuando nadie lo ha movido. */
  at: Mat4;
  verts: Uint8Array;
  index: Uint16Array;
}

/** Una tecla del teclado rojo: cuál es (KeyboardEvent.code) y qué ocupa, en cm, vista desde arriba. */
export interface Key {
  code: string;
  from: readonly [number, number];
  to: readonly [number, number];
}

export interface RoomMesh {
  nodes: ReadonlyMap<string, NodeMesh>;
  keys: readonly Key[];
}

interface Head {
  nodes: {
    name: string;
    verts: number;
    index: number;
    bytes: number;
    lo: [number, number, number];
    size: [number, number, number];
    at: number[];
  }[];
  /** Por material: rugosidad, metal, brillo, luz propia y grano. */
  skins: [number, number, number, number, number][];
  keys: string[];
}

const unzip = async (file: Response): Promise<ArrayBuffer> => {
  if (!file.ok || !file.body) throw new Error(`No se pudo traer la malla: ${file.status}`);
  return new Response(file.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
};

/** 0, 1, 2, 3… → 0, −1, 1, −2… */
const signed = (n: number): number => (n >>> 1) ^ -(n & 1);

function readNode(
  raw: Uint8Array,
  from: number,
  info: Head['nodes'][number],
  skins: Head['skins'],
): [NodeMesh, number] {
  const n = info.verts;
  const verts = new Uint8Array(n * STRIDE);
  const wide = new Uint16Array(verts.buffer);
  let at = from;
  /** Columnas de 16 bits: primero todos los bytes bajos y luego los altos. */
  const columns = (slots: readonly number[]): void => {
    const total = n * slots.length;
    slots.forEach((slot, c) => {
      let value = 0;
      for (let i = 0; i < n; i++) {
        const k = at + c * n + i;
        value = (value + signed(raw[k] | (raw[k + total] << 8))) & 0xffff;
        wide[(i * STRIDE) / 2 + slot] = value;
      }
    });
    at += total * 2;
  };
  columns([0, 1, 2]);
  columns([4, 5]);
  columns([6, 7]);
  const tags = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) tags[c] = (tags[c] + signed(raw[at + c * n + i])) & 0xff;
    const [skin, part, sway] = tags;
    const [rough, metal, shine, glow, grain] = skins[skin];
    verts.set([rough * 255, metal * 255, shine * 255, sway, part, glow, grain, 0], i * STRIDE + 16);
  }
  at += n * 3;
  const index = new Uint16Array(info.index);
  // Cada índice dice cuántos lugares antes del siguiente vértice nuevo está.
  let top = 0;
  for (let i = 0; i < index.length; i++) {
    let [back, shift] = [0, 0];
    let byte: number;
    do {
      byte = raw[at++];
      back |= (byte & 0x7f) << shift;
      shift += 7;
    } while (byte & 0x80);
    index[i] = top - back;
    if (back === 0) top += 1;
  }
  const { name, lo, size } = info;
  return [{ name, lo, size, at: new Float32Array(info.at), verts, index }, at];
}

/** El piso y el muro siguen a los lados, hasta `far` cm: en ventanas muy anchas se ve más allá de donde acaba la malla. Son los vértices de
    sus orillas (los únicos que tocan los extremos de la caja) repetidos más lejos, con la misma luz y el mismo color. */
export function beyond({ verts, lo, size, at }: NodeMesh, far: number): NodeMesh {
  const wide = new Uint16Array(verts.buffer);
  const rims = new Map<string, number[]>();
  for (let i = 0; i < verts.length / STRIDE; i++) {
    const [x, , , , u, v] = wide.subarray((i * STRIDE) / 2);
    if (x !== 0 && x !== 65535) continue;
    const rim = `${x} ${u} ${v}`;
    rims.set(rim, [...(rims.get(rim) ?? []), i]);
  }
  const pairs = [...rims.values()].filter((rim) => rim.length === 2);
  const out = new Uint8Array(pairs.length * 4 * STRIDE);
  const across = new Uint16Array(out.buffer);
  pairs.flat().forEach((from, k) => {
    // Se enciman un milímetro con la malla: así no queda una rendija.
    const x = lo[0] + (wide[(from * STRIDE) / 2] / 65535) * size[0];
    [x - Math.sign(x) * 0.1, Math.sign(x) * far].forEach((to, side) => {
      const slot = k * 2 + side;
      out.set(verts.subarray(from * STRIDE, (from + 1) * STRIDE), slot * STRIDE);
      across[(slot * STRIDE) / 2] = Math.round(((to + far) / (2 * far)) * 65535);
    });
  });
  const index = new Uint16Array(pairs.flatMap((_, k) => [0, 1, 2, 2, 1, 3].map((i) => k * 4 + i)));
  return { name: 'beyond', lo: [-far, lo[1], lo[2]], size: [2 * far, size[1], size[2]], at, verts: out, index };
}

/** Qué ocupa cada tecla: cada vértice del teclado dice de cuál es. */
function keysOf({ verts, lo, size }: NodeMesh, codes: readonly string[]): readonly Key[] {
  const spans = codes.map(() => ({ from: [Infinity, Infinity], to: [-Infinity, -Infinity] }));
  const wide = new Uint16Array(verts.buffer);
  for (let i = 0; i < verts.length / STRIDE; i++) {
    const span = spans[verts[i * STRIDE + 20]];
    if (!span) continue;
    for (let c = 0; c < 2; c++) {
      const v = lo[c] + (wide[(i * STRIDE) / 2 + c] / 65535) * size[c];
      span.from[c] = Math.min(span.from[c], v);
      span.to[c] = Math.max(span.to[c], v);
    }
  }
  return spans.map(({ from, to }, i) => ({ code: codes[i], from: [from[0], from[1]], to: [to[0], to[1]] }));
}

export async function loadMesh(url: string): Promise<RoomMesh> {
  const data = await unzip(await fetch(url));
  const raw = new Uint8Array(data);
  const long = new DataView(data).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + long))) as Head;
  const nodes = new Map<string, NodeMesh>();
  let at = 4 + long;
  for (const info of head.nodes) {
    const [node, next] = readNode(raw, at, info, head.skins);
    nodes.set(info.name, node);
    at = next;
  }
  const board = nodes.get('keys');
  if (!board) throw new Error('A la malla le falta el teclado');
  return { nodes, keys: keysOf(board, head.keys) };
}
