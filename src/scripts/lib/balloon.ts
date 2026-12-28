// Inflado del globo del logo (splash).
// El cuerpo se muestrea del vector de Mac (data/logo.ts) y se deforma entre un globo
// desinflado, arrugado y caído hacia un lado (p = 0) y el globo lleno (p = 1).
// Son funciones puras: el servidor pinta con ellas el primer cuadro (desinflado) y el
// navegador las usa para animar, así el primer paint y la animación coinciden.
import { BALLOON_BODY_SEGMENTS, BALLOON_NECK } from '../../data/logo';

type Pt = [number, number];

const COUNT = 84;
const NECK = BALLOON_NECK;
/** Eje del globo: del cuello al centro del cuerpo (≈ −61°). */
const AXIS = Math.atan2(135 - NECK.y, 140 - NECK.x);
const U: Pt = [Math.cos(AXIS), Math.sin(AXIS)];
const V: Pt = [-U[1], U[0]];
const DEG = 180 / Math.PI;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function cubic(s: readonly number[], t: number): Pt {
  const m = 1 - t;
  const a = m * m * m,
    b = 3 * m * m * t,
    c = 3 * m * t * t,
    d = t * t * t;
  return [a * s[0] + b * s[2] + c * s[4] + d * s[6], a * s[1] + b * s[3] + c * s[5] + d * s[7]];
}

/** Puntos repartidos por longitud de arco sobre el contorno del cuerpo. */
function sampleBody(): Pt[] {
  const fine: Pt[] = [];
  for (const s of BALLOON_BODY_SEGMENTS) for (let k = 0; k < 48; k++) fine.push(cubic(s, k / 48));
  const len = [0];
  for (let i = 1; i <= fine.length; i++) {
    const a = fine[i - 1];
    const b = fine[i % fine.length];
    len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = len[len.length - 1];
  const out: Pt[] = [];
  let j = 0;
  for (let k = 0; k < COUNT; k++) {
    const at = (k / COUNT) * total;
    while (len[j + 1] < at) j++;
    const a = fine[j];
    const b = fine[(j + 1) % fine.length];
    const f = (at - len[j]) / (len[j + 1] - len[j] || 1);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

const BASE = sampleBody();
const CENTER: Pt = BASE.reduce<Pt>((c, p) => [c[0] + p[0] / COUNT, c[1] + p[1] / COUNT], [0, 0]);
/** Coordenadas locales: a = a lo largo del eje, b = a lo ancho. */
const LOCAL: Pt[] = BASE.map(([x, y]) => {
  const dx = x - NECK.x;
  const dy = y - NECK.y;
  return [dx * U[0] + dy * U[1], dx * V[0] + dy * V[1]];
});
/** Normales hacia fuera (para las arrugas). */
const NORMAL: Pt[] = BASE.map((p, i) => {
  const a = BASE[(i - 1 + COUNT) % COUNT];
  const b = BASE[(i + 1) % COUNT];
  const tx = b[0] - a[0];
  const ty = b[1] - a[1];
  const l = Math.hypot(tx, ty) || 1;
  const n: Pt = [ty / l, -tx / l];
  return n[0] * (p[0] - CENTER[0]) + n[1] * (p[1] - CENTER[1]) >= 0 ? n : [-n[0], -n[1]];
});

/** Largo del cuerpo sobre su eje (del cuello a la punta). */
const A_MAX = Math.max(...LOCAL.map((l) => l[0]));

/** Pliegues del hule desinflado, en coordenadas locales del globo lleno. */
const CREASES: Pt[][] = [
  [
    [40, -6],
    [120, -34],
    [205, -46],
  ],
  [
    [46, 3],
    [132, 9],
    [218, 4],
  ],
  [
    [40, 10],
    [112, 38],
    [172, 52],
  ],
];

interface Frame {
  sa: number;
  sb: number;
  /** Caída en la punta (radianes); cerca del cuello cae la mitad, así el hule se dobla. */
  droop: number;
  /** 1 = desinflado y flojo, 0 = lleno. */
  limp: number;
}

/** Escala a lo largo / a lo ancho del eje, caída y flojera para un nivel de inflado. */
function frameOf(p: number, wob: number): Frame {
  const q = clamp(p, 0, 1.12);
  const empty = Math.max(0, 1 - q);
  return {
    sa: lerp(0.36, 1, q) * (1 + 0.075 * wob),
    sb: lerp(0.16, 1, q) * (1 - 0.055 * wob),
    droop: Math.pow(empty, 1.3) * 1.05,
    limp: Math.pow(empty, 1.2),
  };
}

function place(a: number, b: number, f: Frame, ex = 0, ey = 0): Pt {
  const k = clamp(a / A_MAX, 0, 1);
  // Desinflado, la punta queda más ancha que el cuello (como un globo vacío).
  const widen = lerp(1, 0.7 + 0.6 * k, f.limp);
  const la = a * f.sa;
  const lb = b * f.sb * widen;
  const x = la * U[0] + lb * V[0] + ex;
  const y = la * U[1] + lb * V[1] + ey;
  const ang = f.droop * (0.5 + 0.5 * k);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [NECK.x + x * c - y * s, NECK.y + x * s + y * c];
}

const r1 = (v: number) => String(Math.round(v * 10) / 10);

/** Catmull-Rom cerrado convertido a curvas de Bézier. */
function closedSpline(pts: Pt[]): string {
  const n = pts.length;
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return `${d}Z`;
}

/** Contorno del cuerpo para un nivel de inflado `p` (0…≈1.1) y un estirón `wob` (−1…1.5). */
export function bodyPath(p: number, wob = 0): string {
  const f = frameOf(p, wob);
  const amp = Math.pow(Math.max(0, 1 - p), 2) * 6;
  const ph = p * 9;
  const pts = LOCAL.map(([a, b], i) => {
    const t = (i / COUNT) * Math.PI * 2;
    const w = amp * (0.6 * Math.sin(t * 6 + ph) + 0.4 * Math.sin(t * 11 - ph * 1.3));
    return place(a, b, f, NORMAL[i][0] * w, NORMAL[i][1] * w);
  });
  return closedSpline(pts);
}

/** Transformación del brillo: sigue al cuerpo (está cerca de la punta) sin arrugas. */
export function shineTransform(p: number, wob = 0): string {
  const f = frameOf(p, wob);
  const ax = AXIS * DEG;
  return `translate(${NECK.x} ${NECK.y}) rotate(${r1(f.droop * 0.95 * DEG)}) rotate(${r1(ax)}) scale(${f.sa.toFixed(3)} ${f.sb.toFixed(3)}) rotate(${r1(-ax)}) translate(${-NECK.x} ${-NECK.y})`;
}

/** Pliegues (líneas blancas dentro del hueco) que se estiran y se borran al inflarse. */
export function creasePath(p: number, wob = 0): string {
  const f = frameOf(p, wob);
  const wig = Math.max(0, 1 - p) * 3;
  return CREASES.map((line) =>
    line
      .map(([a, b], i) => {
        const [x, y] = place(a, b + Math.sin(a * 0.06 + p * 9) * wig, f);
        return `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`;
      })
      .join(''),
  ).join('');
}

/** Opacidad del brillo: aparece cuando el hule se tensa. */
export const shineOpacity = (p: number) => smooth(0.4, 0.92, p);
/** Opacidad de los pliegues: se van al empezar a inflarse. */
export const creaseOpacity = (p: number) => (1 - smooth(0.06, 0.55, p)) * 0.9;

/** Punto del cuello en coordenadas del globo (pivote del nudo). */
export const NECK_POINT = NECK;

/** Tono del hule de la luz a la sombra; el último es el rebote de luz en la orilla de abajo. */
const RUBBER = [
  [0, '#ff9aa6'],
  [0.14, '#f0566e'],
  [0.4, '#d6284a'],
  [0.7, '#ab1a38'],
  [0.9, '#7d1027'],
  [1, '#9a2740'],
] as const;

/** Degradado del globo con volumen: la luz le pega arriba a la izquierda, igual que el brillo del vector. */
export const rubber = (id: string): string =>
  `<radialGradient id="${id}" cx="0.38" cy="0.28" r="0.84" fx="0.31" fy="0.2">` +
  RUBBER.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('') +
  '</radialGradient>';
