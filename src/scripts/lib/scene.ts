// Geometría de la escena del splash (data/logo.ts → SCENE): cuánto sube el globo mientras se infla y por
// dónde pasa el hilo entre el nudo y la mano del hombrecito. Funciones puras: el servidor pinta con ellas
// el primer cuadro (globo vacío, hilo flojo) y el navegador las usa para animar, así ambos coinciden.
import { SCENE } from '../../data/logo';

type Pt = { x: number; y: number };

/** Cuánto baja el globo (unidades de la escena) cuando está vacío: queda justo arriba de la mano. */
export const LIFT0 = 62;
/** Largo del hilo en reposo: un poco más que la distancia con el globo lleno, para que nunca quede rígido. */
const REST = SCENE.stringLen + 3;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r1 = (v: number) => String(Math.round(v * 10) / 10);

/** Desplazamiento vertical del globo para un nivel de inflado `p` (0 = vacío, 1 = lleno). */
export const liftAt = (p: number) => LIFT0 * Math.pow(1 - clamp(p, 0, 1), 1.35);

/** Transformación del grupo .sc-lift. */
export const liftTransform = (p: number, dx = 0) => `translate(${r1(dx)} ${r1(liftAt(p))})`;

/** Nudo del globo en la escena (con el globo subido según `p`). */
export const tieAt = (p: number, dx = 0): Pt => ({ x: SCENE.tie.x + dx, y: SCENE.tie.y + liftAt(p) });

/** Mano del hombrecito en la escena (`up` = cuánto se despegó del suelo). */
export const handAt = (up = 0): Pt => ({ x: SCENE.hand.x, y: SCENE.hand.y - up });

/**
 * Hilo del nudo a la mano: recto si va tenso; con la holgura se arquea hacia la derecha (curva
 * cuadrática). `wave` lo ondula un poco (−1…1) mientras el globo se mece.
 */
export function stringPath(tie: Pt, hand: Pt, wave = 0): string {
  const dx = hand.x - tie.x;
  const dy = hand.y - tie.y;
  const dist = Math.hypot(dx, dy) || 1;
  const slack = Math.max(0, REST - dist);
  const sag = Math.min(46, Math.sqrt(slack * REST) * 0.5) + wave * 6;
  // Perpendicular a la cuerda, hacia la derecha.
  const nx = -dy / dist;
  const ny = dx / dist;
  const side = nx < 0 ? -1 : 1;
  const cx = (tie.x + hand.x) / 2 + nx * sag * side;
  const cy = (tie.y + hand.y) / 2 + ny * sag * side;
  return `M${r1(tie.x)} ${r1(tie.y)}Q${r1(cx)} ${r1(cy)} ${r1(hand.x)} ${r1(hand.y)}`;
}

/** Hilo con el globo lleno y el hombrecito de pie (versión quieta). */
export const tautString = () => stringPath(tieAt(1), handAt(0));
