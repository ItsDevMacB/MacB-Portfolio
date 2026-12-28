// La vuelta de las hojas de la agenda (Sociograma y NoteTify): papel que se enrolla sobre un cilindro, visto desde arriba.
import gsap from 'gsap';
import { clamp01 } from './shared';

interface Pt {
  x: number;
  y: number;
  f?: number;
}
export interface Curl {
  pg: HTMLElement;
  front: HTMLElement;
  back: HTMLElement;
  roll: HTMLElement | null;
  lift: HTMLElement | null;
  curl: HTMLElement | null;
  cast: HTMLElement | null;
  a: number;
  b: number;
  z: number;
  u: number;
}

/**
 * Corta el polígono `poly` con la recta que pasa por `P` (normal n): se queda con el lado `sign` (Sutherland–
 * Hodgman). Los puntos nuevos, sobre la recta, llevan la marca `f = tag`; los demás conservan la suya.
 */
function half(poly: Pt[], P: Pt, nx: number, ny: number, sign: 1 | -1, tag = 1): Pt[] {
  const out: Pt[] = [];
  const side = (v: Pt) => ((v.x - P.x) * nx + (v.y - P.y) * ny) * sign;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const sa = side(a);
    const sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, f: tag });
    }
  }
  return out;
}

/** El polígono como clip-path; el tramo sobre la recta `tag` va curvo (control a (cx, cy) de su punto medio). */
function curvedPath(poly: Pt[], cx: number, cy: number, tag = 1): string {
  const n = poly.length;
  const r = (v: number) => v.toFixed(1);
  let d = `M${r(poly[0].x)} ${r(poly[0].y)}`;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a.f === tag && b.f === tag && (cx || cy))
      d += `Q${r((a.x + b.x) / 2 + cx)} ${r((a.y + b.y) / 2 + cy)} ${r(b.x)} ${r(b.y)}`;
    else if (i < n - 1) d += `L${r(b.x)} ${r(b.y)}`;
  }
  return `path('${d}Z')`;
}

/**
 * La hoja (sin voltear) en pantalla: la recta d = πr (d, distancia al doblez L) cae sobre L y la normal se escala por
 * −c. c = 1 es el reflejo de un doblez acostado; c < 1, papel visto de lado (el rollo o lo que va de pie).
 */
function foldMatrix(nx: number, ny: number, pn: number, r: number, c: number): string {
  const e = 1 + c;
  const t = e * pn + c * Math.PI * r;
  return `matrix(${(1 - e * nx * nx).toFixed(5)}, ${(-e * nx * ny).toFixed(5)}, ${(-e * nx * ny).toFixed(5)}, ${(1 - e * ny * ny).toFixed(5)}, ${(t * nx).toFixed(2)}, ${(t * ny).toFixed(2)})`;
}

/** Ángulo del doblez al empezar (la esquina se levanta en diagonal); llega a 0 cuando la hoja queda acostada arriba. */
const BETA = 0.7;
/** Radio del rollo a media vuelta, como fracción del lado corto de la hoja. */
const ROLL = 0.08;
/** Cuánto se para la hoja a media vuelta (1 − su escorzo visto desde arriba). */
const LIFT = 0.5;
/** El medio cilindro de arriba (πr/2 de papel) cabe en r de pantalla. */
const ROLL_C = 2 / Math.PI;
const sineIO = gsap.parseEase('sine.inOut');

/**
 * Vuelta de una hoja en 2D, vista desde arriba. Lo levantado se enrolla en un cilindro de radio r que rueda hacia el
 * lomo; r crece a media vuelta y vuelve a 0 cuando la hoja se acuesta arriba.
 * - El doblez L es donde el papel deja de estar plano: pasa por la orilla derecha a la altura yR y baja hacia la
 *   izquierda con ángulo β. La cara se recorta a su lado plano.
 * - El rollo (.pg-roll) es la mitad de arriba del cilindro: el reverso, de L a L + r, con el papel apretado hacia la
 *   orilla. Es más gordo a la mitad, donde hay más papel levantado: su orilla va curva.
 * - Lo que pasa de media vuelta (d > πr) es el resto de la hoja (.pg-rev): reflejado sobre L, de pie a media vuelta
 *   (escorzado y en sombra, .pg-lift) y acostándose hasta quedar plano arriba del lomo.
 * - .pg-curl sombrea el rollo (más oscuro hacia la orilla, donde el papel ya va de canto) y .pg-cast es la sombra del
 *   rollo y de la hoja parada sobre la hoja de abajo. Las dos se estiran con r.
 * La esquina nunca jala el lomo: con yR ≥ 0 y β ≥ 0 ningún punto del lomo (y = 0) queda del lado levantado.
 */
export function renderCurl(c: Curl, p: number, W: number, H: number): void {
  const u = sineIO(clamp01((p - c.a) / (c.b - c.a)));
  if (u === c.u) return;
  c.u = u;
  c.pg.classList.toggle('is-turning', u > 0.0005 && u < 0.9995);
  c.pg.style.zIndex = u > 0 ? String(10 + c.z) : '';
  const fx = (op: number) => {
    if (c.curl) c.curl.style.opacity = op.toFixed(3);
    if (c.cast) c.cast.style.opacity = op.toFixed(3);
    if (c.lift) c.lift.style.opacity = (op ? Math.pow(Math.sin(Math.PI * u), 1.1) : 0).toFixed(3);
  };
  const roll = (on: boolean) => {
    if (c.roll) c.roll.style.visibility = on ? 'visible' : '';
  };
  if (u <= 0.0005) {
    c.front.style.clipPath = '';
    c.back.style.visibility = '';
    roll(false);
    fx(0);
    return;
  }
  c.back.style.visibility = 'visible';
  if (u >= 0.9995) {
    // Volteada: acostada arriba del lomo, enseñando el reverso. La cara (sus enlaces siguen en el orden del teclado:
    // el foco regresa la agenda a esa hoja) no se ve.
    c.front.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
    c.back.style.clipPath = '';
    c.back.style.transform = 'matrix(1, 0, 0, -1, 0, 0)';
    roll(false);
    fx(0);
    return;
  }
  const P = { x: W, y: H * (1 - u) };
  const beta = BETA * Math.pow(1 - u, 4);
  const nx = Math.sin(beta);
  const ny = Math.cos(beta);
  const pn = P.x * nx + P.y * ny;
  const rect = [
    { x: 0, y: 0 },
    { x: W, y: 0 },
    { x: W, y: H },
    { x: 0, y: H },
  ];
  const flat = half(rect, P, nx, ny, -1);
  const ends = flat.filter((v) => v.f);
  // Lo más hondo de lo levantado: el rollo nunca es más grueso de lo que alcanza a enrollar.
  const dMax = Math.max(...rect.map((v) => v.x * nx + v.y * ny - pn));
  if (ends.length < 2 || dMax <= 0) return;
  const wave = Math.sin(Math.PI * u);
  const r = Math.min(ROLL * Math.min(W, H) * Math.pow(wave, 0.6), (dMax * 0.8) / Math.PI);
  const stand = 1 - LIFT * Math.pow(wave, 1.1);
  const fat = r * 0.3;
  const at = (d: number): Pt => ({ x: P.x + nx * d, y: P.y + ny * d });
  const top = Math.PI * r;
  const crest = top / 2;
  const rest = half(rect, at(top), nx, ny, 1);
  // El rollo: de su orilla (d = πr/2, marca 1, curva) a su cresta (d = πr, marca 2), 1.5 px encima de lo demás.
  const band = half(half(rect, at(crest), nx, ny, 1, 1), at(top + 1.5 / ROLL_C), nx, ny, -1, 2);
  if (rest.length < 3) return;
  c.front.style.clipPath = curvedPath(flat, 0, 0);
  c.back.style.clipPath = curvedPath(rest, 0, 0);
  c.back.style.transform = foldMatrix(nx, ny, pn, r, stand);
  if (c.roll && band.length >= 3) {
    const b = (2 * fat) / ROLL_C;
    c.roll.style.clipPath = curvedPath(band, -nx * b, -ny * b, 1);
    c.roll.style.transform = foldMatrix(nx, ny, pn, r, ROLL_C);
    roll(true);
  } else roll(false);
  // Las tiras van a lo largo del doblez (eje x = el doblez, eje y = la normal, de `off` a `off + w`; miden 100 px de
  // alto en el CSS).
  const mx = (ends[0].x + ends[1].x) / 2;
  const my = (ends[0].y + ends[1].y) / 2;
  const dx = -ny;
  const dy = nx;
  const strip = (off: number, w: number) =>
    `matrix(${dx.toFixed(5)}, ${dy.toFixed(5)}, ${((nx * w) / 100).toFixed(5)}, ${((ny * w) / 100).toFixed(5)}, ${(mx - dx * 1000 + nx * off).toFixed(2)}, ${(my - dy * 1000 + ny * off).toFixed(2)})`;
  // El sombreado del rollo vive en el rollo (coordenadas de la hoja sin voltear): de su orilla a su cresta.
  if (c.curl) c.curl.style.transform = strip(crest - fat / ROLL_C, crest + fat / ROLL_C);
  if (c.cast) c.cast.style.transform = strip(r * 0.45, r * 2.4 + 14 + (1 - stand) * 90);
  fx(Math.min(1, wave * 1.8));
}
