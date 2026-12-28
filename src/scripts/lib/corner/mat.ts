// Cuentas de la escena 3D de Mi rincón: puntos y matrices de 4 × 4 por columnas, como las pide WebGL. Medidas en centímetros:
// x va a la derecha, y hacia la pared y z hacia arriba.
export type Vec3 = readonly [number, number, number];
export type Mat4 = Float32Array;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec3): Vec3 => times(a, 1 / (len(a) || 1));
export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Sin aire: inclinación, torsión, curva y vuelta en cero. */
export const STILL_AIR: readonly [number, number, number, number] = [0, 0, 0, 0];

export const IDENTITY: Mat4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function mul(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
    }
  }
  return out;
}

/** Un lugar en el espacio: hacia dónde van sus tres ejes y dónde está. */
export const frame = (x: Vec3, y: Vec3, z: Vec3, at: Vec3): Mat4 =>
  new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]);

/** Lo contrario de `frame`: lleva del mundo a ese lugar. Solo sirve sin escala. */
export function unframe(m: Mat4): Mat4 {
  const at: Vec3 = [m[12], m[13], m[14]];
  const axes: Vec3[] = [
    [m[0], m[1], m[2]],
    [m[4], m[5], m[6]],
    [m[8], m[9], m[10]],
  ];
  const [x, y, z] = axes;
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -dot(x, at), -dot(y, at), -dot(z, at), 1,
  ]); // prettier-ignore
}

/** Mueve y gira (grados, primero en x, luego en y y al final en z), igual que `pose` en room_kit.py. */
export function pose(at: Vec3, turn: Vec3 = [0, 0, 0]): Mat4 {
  const [a, b, c] = turn.map(rad);
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  return frame(
    [cc * cb, sc * cb, -sb],
    [cc * sb * sa - sc * ca, sc * sb * sa + cc * ca, cb * sa],
    [cc * sb * ca + sc * sa, sc * sb * ca - cc * sa, cb * ca],
    at,
  );
}

/** El mismo lugar, más grande o más chico. */
export const scaled = (m: Mat4, k: number): Mat4 => m.map((v, i) => (i < 12 ? v * k : v));

/** Perspectiva con la apertura vertical en radianes. */
export function perspective(fov: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fov / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/** Sin perspectiva: la caja que ve el sol. */
export function box(lo: Vec3, hi: Vec3): Mat4 {
  const out = new Float32Array(16);
  for (let i = 0; i < 3; i++) {
    out[i * 5] = 2 / (hi[i] - lo[i]);
    out[12 + i] = -(hi[i] + lo[i]) / (hi[i] - lo[i]);
  }
  out[15] = 1;
  return out;
}

export const through = (m: Mat4, p: Vec3): Vec3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

/** Solo gira: para direcciones. */
export const turned = (m: Mat4, p: Vec3): Vec3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2],
];

/** Divisor de la perspectiva: qué tan lejos queda del ojo. */
export const depthOf = (m: Mat4, p: Vec3): number => m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
