// Cómo regresa la mascota a su lugar cuando la sueltan: si la dejaron arriba baja en paracaídas, si la jalaron hacia abajo sube en globito,
// si la aventaron de lado da la vuelta al cielo en avión de papel, y si está cerca llega a brinquitos. Aquí va por dónde pasa (en px desde
// su lugar) y cómo se ve en el camino; al llegar deja caer lo que traía.
import { clamp01, mix, smooth } from '../moment/ease';
import { BALLOONS, CANOPY, HEART, PLANE, type Sprite } from './art';
import { stride, type Act, type Around } from './acts';
import { drawBody, type Pose } from './body';
import type { Pen } from './pen';

export interface Point {
  x: number;
  y: number;
}

export interface Spot extends Point {
  /** Cuánto se ladea, en grados. */
  turn: number;
}

/** Lo que hay desde su lugar hasta cada orilla de la pantalla, en px. */
export interface Edges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Way {
  /** Avanza y dice dónde va; `null` = ya llegó. */
  step(dt: number): Spot | null;
  draw(pen: Pen, f: number, around: Around): void;
  /** Lo último: toca el piso y suelta lo que traía. */
  land: Act;
}

export interface Release {
  from: Point;
  /** Con cuánta fuerza la soltaron, en px por segundo. */
  speed: Point;
  edges: Edges;
  /** Ya dieron el corazón: su globito es uno. */
  isLoved: boolean;
}

const GRAVITY = 980;
/** Lo más rápido que baja con el paracaídas abierto. */
const GLIDE = 74;
const HOME: Spot = { x: 0, y: 0, turn: 0 };

const body = (pen: Pen, { beat }: Around, change: Partial<Pose>): void =>
  drawBody(pen, { hasPhones: beat !== null, ...change });

/** Los pies en el piso: se aplasta, levanta polvo y se endereza. */
function landing(leave: (pen: Pen, f: number) => void): Act {
  return {
    frames: 14,
    room: 0,
    draw(pen, f, around) {
      leave(pen, f);
      const isLow = f < 3;
      body(pen, around, {
        y: isLow ? 4 : 0,
        arms: isLow ? [4, 4] : [0, 0],
        eyes: isLow ? 'shut' : f < 11 ? 'happy' : 'open',
      });
      if (f > 6) return;
      pen.within({ fade: 1 - f / 8 }, () => {
        for (const side of [-1, 1]) {
          pen.box(17 + side * (15 + f * 2), 22 - f * 0.5, 2, 2, 'z');
          pen.box(17 + side * (11 + f * 3), 21 - f, 1, 1, 'w');
        }
      });
    },
  };
}

/** Colgada de lo que la trae, con las patas al aire. */
function drawHanging(pen: Pen, f: number, around: Around, change: Partial<Pose>): void {
  const kick = Math.floor(f / 5) % 2;
  body(pen, around, { legs: kick ? [1, 0, 1, 0] : [0, 1, 0, 1], ...change });
}

/** En la mano, pataleando. */
export function drawHeld(pen: Pen, f: number, around: Around): void {
  const isUp = Math.floor(f / 2) % 2;
  body(pen, around, { eyes: 'wide', arms: isUp ? [-7, -3] : [-3, -7], legs: stride(f), look: around.look });
}

// ---------------------------------------------------------------- Paracaídas
function drawCanopy(pen: Pen, age: number): void {
  const size = Math.min(3, age + 1);
  pen.art(CANOPY, 18 - 8 * size, -25 - 6 * size, size);
  if (size < 3) return;
  const lines = [
    [-5, 4],
    [9, 6],
    [26, 29],
    [40, 31],
  ] as const;
  lines.forEach(([top, hand]) => pen.line([top, -25], [hand, -3], 'c'));
}

/** Los pies en el piso y la tela se le viene encima, de lado. */
const dropCanopy = (pen: Pen, f: number): void => {
  if (f > 9) return;
  const rows = CANOPY.slice(0, Math.max(2, 6 - Math.floor(f / 2)));
  pen.within({ x: f * 3, y: f * 3.4, fade: 1 - f / 11 }, () => pen.art(rows, -6, -43, 3));
};

export function byChute({ from, speed, edges }: Release): Way {
  let { x, y } = from;
  let vx = Math.max(-420, Math.min(420, speed.x));
  // Desde muy cerca primero se impulsa: si no, no le da tiempo de abrirlo.
  let vy = y > -90 ? Math.min(speed.y, -Math.sqrt(2 * GRAVITY * (y + 130))) : speed.y;
  vy = Math.max(vy, -1700);
  let age = -1;
  let start: Point = from;

  return {
    step(dt) {
      if (age < 0) {
        vy += GRAVITY * dt;
        x += vx * dt;
        y += vy * dt;
        vx *= 1 - Math.min(1, dt * 1.4);
        // Si la aventaron fuera de la pantalla, se espera arriba y por ahí mismo regresa.
        const roof = -edges.top - 70;
        const isOut = y < roof;
        // Ya tocó su lugar sin alcanzar a abrirlo.
        if (vy > 0 && y >= -8) return null;
        if (vy < (isOut ? 0 : 90) || y > -8)
          return { x, y: Math.max(y, roof), turn: Math.max(-14, Math.min(14, vx * 0.03)) };
        age = 0;
        start = { x, y: Math.max(y, roof) };
        y = start.y;
      }
      age += dt;
      vy = mix(vy, GLIDE, 1 - Math.exp(-dt * 7));
      y += vy * dt;
      if (y >= 0) return null;
      const done = clamp01((y - start.y) / -start.y);
      const calm = 1 - done;
      x = start.x * (1 - smooth(done)) + Math.sin(age * 1.9) * 16 * Math.min(1, calm * 2.2) * smooth(clamp01(age));
      return { x, y, turn: Math.cos(age * 1.9) * -8 * Math.min(1, calm * 2.6) * clamp01(age * 2) };
    },
    draw(pen, f, around) {
      if (age < 0) return drawHeld(pen, f, around);
      drawCanopy(pen, Math.floor(age * 14));
      const isNear = y > -50;
      drawHanging(pen, f, around, { arms: [-8, -8], eyes: isNear ? 'happy' : 'open', look: [0, 1] });
    },
    land: landing(dropCanopy),
  };
}

// ---------------------------------------------------------------- Globito
/** Lo que tarda cada soplido, en segundos. */
const PUFF = 0.34;
/** Antes de sacarlo se espanta un ratito. */
const SCARE = 0.36;
const LOOSE = [0, 5, -4, 6, -5, 3, -2] as const;

export function byBalloon({ from, speed, edges, isLoved }: Release): Way {
  const floor = edges.bottom - 34;
  const cruise = Math.max(130, Math.min(360, 100 + from.y * 0.42));
  const full: Sprite = isLoved ? HEART : BALLOONS[2];
  let { x, y } = from;
  let [vx, vy] = [Math.max(-300, Math.min(300, speed.x)), Math.max(-300, Math.min(500, speed.y))];
  let age = 0;
  let lift: Point | null = null;
  const puffs = (): number => Math.floor((age - SCARE) / PUFF);

  return {
    step(dt) {
      age += dt;
      if (puffs() < 3) {
        // Va cayendo; con cada soplido, menos.
        vy = age < SCARE ? vy + GRAVITY * 0.7 * dt : mix(vy, 0, 1 - Math.exp(-dt * 4.5));
        vx = mix(vx, 0, 1 - Math.exp(-dt * 3));
        [x, y] = [x + vx * dt, Math.min(floor, y + vy * dt)];
        return { x, y, turn: vx * 0.02 };
      }
      lift ??= { x, y };
      const left = clamp01(y / Math.max(1, lift.y));
      // Al acercarse frena, para entrar suave en su lugar.
      const goal = -cruise * Math.max(0.24, Math.min(1, y / 70));
      vy = mix(vy, goal, 1 - Math.exp(-dt * 2.6));
      y += vy * dt;
      if (y <= 0) return null;
      const [wind, calm] = [Math.sin((age - SCARE) * 2.1), Math.min(1, left * 2.4)];
      x = lift.x * smooth(left) + wind * 13 * calm * (1 - smooth(clamp01((left - 0.86) / 0.14)));
      return { x, y, turn: Math.cos(age * 2.1) * 6 * calm };
    },
    draw(pen, f, around) {
      const stage = puffs();
      if (stage < 0) return drawHeld(pen, f, around);
      if (stage < 3) {
        // Se lo lleva a la boca y le sopla: cada soplido lo hace crecer.
        const art = BALLOONS[Math.min(1, stage)];
        const size = stage === 2 ? 4 : 3;
        const isBlowing = ((age - SCARE) % PUFF) / PUFF < 0.6;
        body(pen, around, { arms: [0, -2], legs: stride(f), eyes: isBlowing ? 'shut' : 'open', isBlushing: isBlowing });
        return pen.art(art, 29, 6 - (art.length * size) / 2, size);
      }
      pen.line([32, -16], [33, -1], 'c');
      pen.art(full, 22, -39, 3);
      drawHanging(pen, f, around, { arms: [0, -7], eyes: 'happy', look: [0, -1] });
    },
    // Lo suelta, y se le sale el aire: se va haciendo chiquito y a lo loco.
    land: landing((pen, f) => {
      const size = 3 - f * 0.34;
      if (size > 0.7) pen.art(full, 22 + (LOOSE[f % LOOSE.length] ?? 0) * 2, -39 - f * 1.5 + (3 - size) * 4, size);
    }),
  };
}

// ---------------------------------------------------------------- Avión de papel
export function byPlane({ from, speed, edges }: Release): Way {
  const way = Math.sign(speed.x) || 1;
  // Sale por una orilla y vuelve a entrar por la otra.
  const [exit, entry] = way > 0 ? [edges.right + 70, -edges.left - 70] : [-edges.left - 70, edges.right + 70];
  const approach = Math.min(170, edges.bottom * 0.3);
  let { x, y } = from;
  let vx = way * Math.max(720, Math.min(1500, Math.abs(speed.x)));
  let vy = Math.max(-320, Math.min(320, speed.y));
  let isBack = false;

  return {
    step(dt) {
      if (!isBack) {
        vy = mix(vy, -70, 1 - Math.exp(-dt * 2));
        [x, y] = [x + vx * dt, y + vy * dt];
        const turn = (Math.atan2(vy, vx * way) * 180) / Math.PI;
        if ((x - exit) * way < 0) return { x, y, turn: turn * way };
        isBack = true;
        x = entry;
      }
      const left = clamp01(x / entry);
      // De regreso planea: baja, y al final se levanta tantito para posarse.
      vx = way * Math.max(150, Math.min(760, Math.abs(entry) * 0.9) * Math.min(1, 0.2 + left * 1.8));
      x += vx * dt;
      if (x * way >= 0) return null;
      const path = (k: number): number => approach * (smooth(k) - 0.42 * Math.sin(k * Math.PI));
      const before = y;
      y = path(clamp01(x / entry));
      const turn = (Math.atan2((y - before) / Math.max(dt, 0.001), Math.abs(vx)) * 180) / Math.PI;
      return { x, y, turn: Math.max(-24, Math.min(24, turn)) * way };
    },
    draw(pen, f, around) {
      const isWaving = Math.floor(f / 3) % 2;
      pen.within({ isFlipped: way < 0 }, () => {
        body(pen, around, { isSitting: true, arms: isWaving ? [-7, 0] : [-3, 0], eyes: 'happy' });
        pen.art(PLANE, -7, 15, 2);
        pen.within({ fade: 0.6 }, () => {
          [6, 14, 24].forEach((at, i) => pen.box(-16 - ((f * 5 + i * 7) % 16), at, 7 + i * 2, 1, 'w'));
        });
      });
    },
    land: landing((pen, f) => {
      if (f < 7)
        pen.within({ x: way * f * 6, y: -f, fade: 1 - f / 8, isFlipped: way < 0 }, () => pen.art(PLANE, -7, 15, 2));
    }),
  };
}

// ---------------------------------------------------------------- Brinquitos
export function byHops({ from }: Release): Way {
  const far = Math.hypot(from.x, from.y);
  const hops = Math.max(1, Math.round(far / 26));
  const seconds = hops * 0.27;
  let age = 0;
  return {
    step(dt) {
      age += dt;
      if (age >= seconds) return null;
      const done = age / seconds;
      const up = Math.abs(Math.sin(done * hops * Math.PI)) * 13;
      return { ...HOME, x: from.x * (1 - done), y: from.y * (1 - done) - up };
    },
    draw(pen, f, around) {
      const isTurned = Math.abs(from.x) > 6;
      pen.within({ isFlipped: from.x > 0 }, () => body(pen, around, { isTurned, legs: stride(f), eyes: 'happy' }));
    },
    land: landing(() => undefined),
  };
}

/** Según dónde y cómo la soltaron. */
export function wayHome(release: Release): Way {
  const { from, speed } = release;
  const force = Math.hypot(speed.x, speed.y);
  if (Math.hypot(from.x, from.y) < 44 && force < 500) return byHops(release);
  if (Math.abs(speed.x) > 760 && Math.abs(speed.x) > Math.abs(speed.y) * 1.2) return byPlane(release);
  // Hasta dónde alcanza a subir con el vuelo que lleva.
  const peak = from.y - (speed.y < 0 ? speed.y ** 2 / (2 * GRAVITY) : 0);
  return peak < 24 ? byChute(release) : byBalloon(release);
}
