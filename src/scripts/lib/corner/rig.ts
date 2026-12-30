// Las cámaras de Mi rincón y dónde va cada cosa. Las medidas son las de docs/tools/bench/room_spots.py y las vistas de room.py.
import {
  add,
  cross,
  frame,
  lerp,
  mul,
  perspective,
  pose,
  rad,
  sub,
  through,
  times,
  unframe,
  unit,
  type Mat4,
  type Vec3,
} from './mat';

/** Una cámara: dónde está, cuánto voltea a la derecha y hacia abajo, y su apertura vertical. Todo en radianes. */
export interface Shot {
  at: Vec3;
  yaw: number;
  pitch: number;
  fov: number;
}

/** Dónde va cada cosa según la forma de la pantalla. Acostada: como en room.py. Parada: título al centro y carta al frente. */
export interface Layout {
  isTall: boolean;
  desk: Shot;
  top: Shot;
  letter: Mat4;
  mouse: Mat4;
  title: Mat4;
  /** Extremos del cordón y su altura en las orillas y al centro. */
  cord: { from: number; to: number; high: number; low: number };
  /** Dónde empieza la primera obra, cuánto hay entre una y otra y a qué tamaño van. */
  hang: { from: number; gap: number; scale: number };
}

const NEAR = 2;
const FAR = 700;
/** Dónde cuelga la cortina. Enfrente va el cordón con las obras y el título. */
export const CLOTH_Y = 64.5;
const TITLE_Y = CLOTH_Y - 3.2;
/** La bisagra de la laptop y cuánto se recarga la pantalla hacia atrás. */
export const HINGE: Vec3 = [0, 41, 10];
export const LEAN = -17;
export const LID = pose(HINGE, [LEAN, 0, 0]);
/** La pantalla dentro de la tapa: ancho, alto y altura de su orilla de abajo (cm). */
export const GLASS = { w: 34.4, h: 19.35, low: 2.1, front: -0.31 };
/** De qué tan ancha a qué tan parada es la pantalla para cambiar de acomodo. */
const TALL = 1.2;
/** Lo que se ve de lado a lado en acostado, lo que siempre debe caber de alto (del cordón de las fotos a la orilla de la mesa) y hasta dónde
    se abre en pantallas muy anchas. Son tangentes de la mitad del ángulo. */
const WIDE = 0.704;
const LOW = 0.44;
const WIDEST = 1.1;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Hacia dónde le quedan la derecha, arriba y el frente. */
export function axes({ yaw, pitch }: Pick<Shot, 'yaw' | 'pitch'>): readonly [right: Vec3, up: Vec3, ahead: Vec3] {
  const right: Vec3 = [Math.cos(yaw), -Math.sin(yaw), 0];
  const ahead: Vec3 = [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), -Math.sin(pitch)];
  return [right, cross(right, ahead), ahead];
}

/** De un punto del cuarto a la pantalla (−1 a 1). */
export function lens(shot: Shot, aspect: number): Mat4 {
  const [right, up, ahead] = axes(shot);
  return mul(perspective(shot.fov, aspect, NEAR, FAR), unframe(frame(right, up, times(ahead, -1), shot.at)));
}

/** Hacia dónde sale la mirada que pasa por ese punto de la pantalla (x y y de −1 a 1, y hacia arriba). */
export function rayAt(shot: Shot, aspect: number, x: number, y: number): Vec3 {
  const [right, up, ahead] = axes(shot);
  const k = Math.tan(shot.fov / 2);
  return unit(add(ahead, add(times(right, x * k * aspect), times(up, y * k))));
}

/** Corre la cámara unos centímetros a un lado y hacia arriba sin dejar de ver lo que está a `reach` de distancia. */
export function drift(shot: Shot, side: number, rise: number, reach: number): Shot {
  const [right, up] = axes(shot);
  return {
    at: add(shot.at, add(times(right, side), times(up, rise))),
    yaw: shot.yaw - side / reach,
    pitch: shot.pitch + rise / reach,
    fov: shot.fov,
  };
}

/** Cámara en `at` viendo hacia `to`. */
export function aimed(at: Vec3, to: Vec3, fov: number): Shot {
  const d = sub(to, at);
  return { at, yaw: Math.atan2(d[0], d[1]), pitch: Math.atan2(-d[2], Math.hypot(d[0], d[1])), fov };
}

const mixed = (a: number, b: number, t: number): number => a + (b - a) * t;

/** A medio camino entre dos cámaras. `arc` la jala hacia un lado a la mitad: así el camino es una curva y no una línea. */
export function between(a: Shot, b: Shot, t: number, arc: Vec3 = [0, 0, 0]): Shot {
  const bow = 4 * t * (1 - t);
  return {
    at: add(lerp(a.at, b.at, t), times(arc, bow)),
    yaw: mixed(a.yaw, b.yaw, t),
    pitch: mixed(a.pitch, b.pitch, t),
    // La apertura se mezcla como tamaño de lo que se ve, no como ángulo.
    fov: 2 * Math.atan(mixed(Math.tan(a.fov / 2), Math.tan(b.fov / 2), t)),
  };
}

/** Frente a la pantalla de la laptop, derechita: `cover` = cuánto de su alto llena la ventana. */
export function screenShot(aspect: number, cover = 1): Shot {
  const fov = rad(30);
  const tall = Math.min(GLASS.h, GLASS.w / aspect) / cover;
  const away = tall / 2 / Math.tan(fov / 2);
  const middle: Vec3 = [0, GLASS.front, GLASS.low + GLASS.h / 2];
  return { at: through(LID, sub(middle, [0, away, 0])), yaw: 0, pitch: rad(-LEAN), fov };
}

/** Frente a la pantalla, pero lo bastante lejos para que el vidrio caiga justo en esa caja de la ventana (zoom.ts). */
export function framedShot(win: { w: number; h: number }, box: { x: number; y: number; w: number; h: number }): Shot {
  const fov = rad(30);
  const perCm = box.w / GLASS.w;
  const away = win.h / perCm / 2 / Math.tan(fov / 2);
  const aside = (win.w / 2 - box.x - box.w / 2) / perCm;
  const rise = (box.y + box.h / 2 - win.h / 2) / perCm;
  const middle: Vec3 = [aside, GLASS.front - away, GLASS.low + GLASS.h / 2 + rise];
  return { at: through(LID, middle), yaw: 0, pitch: rad(-LEAN), fov };
}

/** Desde arriba, a `high` cm: la esquina de abajo a la derecha de la pantalla cae siempre en el mismo punto de la mesa (x, y). `tilt`, en
    grados, la recarga hacia atrás. Es lo que se asoma bajo la esquina doblada del footer: la carita de la carta. */
function above([x, y]: readonly [number, number], high: number, tan: number, tilt: number, aspect: number): Shot {
  const [sin, cos] = [Math.sin(rad(tilt)), Math.cos(rad(tilt))];
  const reach = high / (cos + tan * sin);
  return {
    at: [x - tan * aspect * reach, y - (sin - tan * cos) * reach, high],
    yaw: 0,
    pitch: Math.PI / 2 - rad(tilt),
    fov: 2 * Math.atan(tan),
  };
}

/** Apertura vertical. Se recorta igual que la foto de la versión quieta (styles/corner.css, .rn-still): si cambia aquí, cambia allá. */
const wideTan = (aspect: number): number => Math.min(Math.max(WIDE / aspect, LOW), WIDEST / aspect);

export function layoutFor(aspect: number): Layout {
  if (aspect >= TALL) {
    return {
      isTall: false,
      desk: { at: [0, -62, 72], yaw: 0, pitch: rad(28.5), fov: 2 * Math.atan(wideTan(aspect)) },
      top: above([47.6, 1.5], 78, 0.38, 0, aspect),
      letter: pose([43.6, 7.4, 0], [0, 0, 6]),
      mouse: pose([33, 25.5, 0.36], [0, 0, 6]),
      title: pose([-45.4, TITLE_Y, 45.4]),
      cord: { from: -26.7, to: 35.3, high: 60.5, low: 57.5 },
      hang: { from: -24.3, gap: 0.8, scale: 0.9 },
    };
  }
  return {
    isTall: true,
    desk: { at: [5, -68, 90], yaw: 0, pitch: rad(27.6), fov: 2 * Math.atan(clamp(0.32 / aspect, 0.64, 0.74)) },
    top: above([32.6, -0.2], 96, 0.5, 12, aspect),
    letter: pose([28.5, 5.5, 0], [0, 0, 8]),
    mouse: pose([33, 25.5, 0.36], [0, 0, 6]),
    title: pose([3, TITLE_Y, 77]),
    cord: { from: -26, to: 34, high: 64, low: 61 },
    hang: { from: -23.6, gap: 0.8, scale: 0.94 },
  };
}

/** Altura del cordón en ese punto: cuelga un poco al centro. */
export function sag({ from, to, high, low }: Layout['cord'], x: number): number {
  const u = (x - (from + to) / 2) / ((to - from) / 2);
  return high - (high - low) * (1 - u * u);
}
