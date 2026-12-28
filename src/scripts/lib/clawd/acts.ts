// Las gracias de la mascota cuando está en su lugar. Cada una se dibuja a partir de su cuadro, a 12 por segundo; todas empiezan y terminan
// de pie, para poder ir una tras otra.
import { BERET, BRUSH, CHECK, CLOUD, GLYPHS, HEART, MUG, NOTES, SHADES, SPYGLASS, STAR, ZED } from './art';
import { drawBody, type Look, type Pose } from './body';
import type { Pen } from './pen';

export const FPS = 12;

/** Lo que pasa alrededor de la mascota. */
export interface Around {
  /** Hacia dónde está el puntero. */
  look: Look;
  /** En qué tiempo va la música; `null` = no hay. */
  beat: number | null;
}

export interface Act {
  /** Cuántos cuadros dura. */
  frames: number;
  /** Lugar que ocupa a su derecha, en unidades. */
  room: number;
  draw(pen: Pen, f: number, around: Around): void;
}

const body = (pen: Pen, { beat }: Around, change: Partial<Pose>): void =>
  drawBody(pen, { hasPhones: beat !== null, ...change });

const breathe = (f: number): number => Number(f % 30 >= 15);
/** Cambia entre dos valores cada tantos cuadros. */
const flicker = (f: number, every: number): number => Math.floor(f / every) % 2;
/** Pasitos: levanta las patas de dos en dos. */
export const stride = (f: number): Pose['legs'] => (flicker(f, 2) ? [3, 0, 3, 0] : [0, 3, 0, 3]);
const isIn = (f: number, from: number, to: number): boolean => f >= from && f < to;

export const stand: Act = {
  frames: Infinity,
  room: 0,
  draw(pen, f, around) {
    body(pen, around, { y: breathe(f), eyes: f % 58 < 2 ? 'shut' : 'open', look: around.look });
  },
};

const wave: Act = {
  frames: 24,
  room: 2,
  draw(pen, f, around) {
    const isWaving = isIn(f, 2, 21);
    const right = isWaving ? -6 - flicker(f, 3) * 4 : -3;
    body(pen, around, { y: flicker(f, 3), arms: [0, right], eyes: isWaving ? 'happy' : 'open' });
  },
};

/** La laptop, vista de lado: cerrada, a medio abrir o abierta con la pantalla prendida. */
function drawLaptop(pen: Pen, lid: number): void {
  pen.box(34, 22, 11, 2, 'h');
  if (lid === 0) return pen.box(34, 20, 11, 2, 'g');
  const lean = lid === 1 ? -2 : 2;
  [0, 1, 2, 3].forEach((i) => pen.box(43 + i * lean, 19 - i * 3, 4, 3, 'g'));
  if (lid === 2) [0, 1, 2, 3].forEach((i) => pen.box(42 + i * lean, 19 - i * 3, 2, 3, 's'));
}

/** Lo que va tecleando sale de la pantalla y se va para arriba. */
function drawTyped(pen: Pen, f: number): void {
  const [EVERY, LASTS] = [8, 22];
  for (let age = f % EVERY; age < Math.min(f, LASTS); age += EVERY) {
    const n = Math.floor((f - age) / EVERY);
    const at = { x: Math.round(age * 0.4), y: -age, fade: age < 14 ? 1 : 0.55 };
    pen.within(at, () => pen.art(GLYPHS[n % GLYPHS.length], 45 + (n % 3) * 4, 2, 2));
  }
}

const code: Act = {
  frames: 112,
  room: 28,
  draw(pen, f, around) {
    // Teclea, le da «Enter» con ganas y le sale la palomita.
    const [OPEN, ENTER, CLOSE] = [8, 86, 98];
    if (f < 3 || f >= CLOSE + 4) {
      const isProud = f >= CLOSE + 4;
      return body(pen, around, isProud ? { arms: [-7, -7], eyes: 'happy', y: flicker(f, 3) } : {});
    }
    const isTyping = isIn(f, OPEN + 2, ENTER);
    const lid = f < OPEN - 1 || f > CLOSE + 1 ? 0 : f < OPEN || f > CLOSE ? 1 : 2;
    const tap = flicker(f, 2) * 2;
    const enter = f === ENTER ? -5 : isIn(f, ENTER + 1, ENTER + 4) ? 4 : 1;
    pen.within({ y: Math.min(0, (f - 5) * 7) }, () => drawLaptop(pen, lid));
    if (isTyping) drawTyped(pen, f - OPEN - 2);
    body(pen, around, {
      isTurned: true,
      y: isTyping ? flicker(f, 6) : 0,
      arms: isTyping ? [3 - tap, 2 + tap] : [2, enter],
      look: [0, f > ENTER ? 0 : 1],
      eyes: f > ENTER + 1 ? 'happy' : f % 41 < 2 ? 'shut' : 'open',
    });
    if (f > ENTER + 1) pen.art(CHECK, 43, 2 - Math.min(6, f - ENTER), 2);
  },
};

/** Qué tan arriba anda la brocha en cada columna de la nube. */
const STROKES = [0, -3, -6, -8, -9, -8, -9, -8, -6, -4, -3, -1] as const;

const paint: Act = {
  frames: 92,
  room: 42,
  draw(pen, f, around) {
    // Se pone su boina, pinta una nube columna por columna y la suelta al viento.
    const [START, PACE, BACK] = [8, 4, 66];
    const column = Math.floor((f - START) / PACE);
    const done = START + STROKES.length * PACE;
    const isPainting = isIn(f, START, done);
    const walked = f < BACK ? Math.max(0, Math.min(11, column)) * 2 : Math.max(0, 22 - (f - BACK) * 2);
    const drift = Math.max(0, f - done - 6);
    const cloud = CLOUD.map((row) => row.slice(0, Math.max(0, column + 1)));
    if (drift < 24) {
      const at = { x: drift * 0.7, y: -drift, fade: drift < 14 ? 1 : 0.5 };
      pen.within(at, () => pen.art(cloud, 45, -9, 2));
    }
    const arm = isPainting ? STROKES[column] + flicker(f, 1) * 3 : f < done ? 0 : -7;
    const isWalking = isPainting || isIn(f, BACK, BACK + 11);
    pen.within({ x: walked }, () => {
      if (f >= 5 && f < BACK) pen.art(BRUSH, 34, arm - 3, 2);
      body(pen, around, {
        arms: [isIn(f, done, BACK) ? -7 : 0, f < BACK ? arm : 0],
        legs: isWalking ? stride(f) : [0, 0, 0, 0],
        eyes: isIn(f, done, BACK + 11) ? 'happy' : 'open',
        look: isPainting ? [2, -1] : [0, 0],
        isBlushing: isIn(f, done, BACK),
      });
      const hat = f < 4 ? (f - 4) * 6 : f > 87 ? (87 - f) * 5 : 0;
      pen.art(BERET, 5, -8 + hat, 3);
    });
  },
};

const coffee: Act = {
  frames: 78,
  room: 12,
  draw(pen, f, around) {
    const isSipping = isIn(f, 22, 34) || isIn(f, 50, 60);
    const isNear = isSipping || [21, 34, 49, 60].includes(f);
    const isGlad = isIn(f, 36, 48) || isIn(f, 62, 74);
    const [x, y] = isSipping
      ? [20, 5]
      : isNear
        ? [26, 2]
        : [31, Math.max(0, 4 - f) * 3 + (f > 74 ? (f - 74) * 4 : 0) - 1];
    body(pen, around, {
      y: isGlad ? flicker(f, 4) : 0,
      arms: [0, isSipping ? 2 : -1],
      eyes: isSipping ? 'shut' : isGlad ? 'happy' : 'open',
      look: [1, 1],
      isBlushing: isGlad,
    });
    pen.art(MUG, x, y, 2);
    if (isNear) return;
    const steam = (at: number): void => pen.box(x + 2 + at * 3, y - 4 - ((f + at * 3) % 9) * 0.7, 1, 2, 'w');
    pen.within({ fade: 0.7 }, () => [0, 1, 2].forEach(steam));
  },
};

/** De día: le bajan sus lentes de sol. */
const sun: Act = {
  frames: 66,
  room: 2,
  draw(pen, f, around) {
    const drop = f < 12 ? (f - 11) * 3 : 0;
    const lift = f > 58 ? (58 - f) * 3 : 0;
    const isCool = isIn(f, 14, 58);
    body(pen, around, { y: isCool ? flicker(f, 6) : 0, arms: isCool ? [3, -7] : [0, 0] });
    pen.within({ y: isCool ? flicker(f, 6) : 0 }, () => {
      pen.art(SHADES, 6, 2 + drop + lift, 3);
      // El destello cruza los dos vidrios.
      const at = (f - 16) * 2;
      if (isIn(at, 0, 22)) pen.box(7 + at, 5, 2, 2, 'w');
      else pen.box(8, 5 + drop + lift, 2, 1, 'h');
    });
  },
};

/** De noche: saca su catalejo y le toca una estrella fugaz. */
const stars: Act = {
  frames: 74,
  room: 34,
  draw(pen, f, around) {
    const [SHOT, GLAD] = [36, 48];
    if (isIn(f, 6, GLAD + 8)) pen.art(f % 10 < 6 ? STAR : ['y'], f % 10 < 6 ? 56 : 58, f % 10 < 6 ? -36 : -34, 1);
    const fall = f - SHOT;
    if (isIn(fall, 0, 11)) {
      const [x, y] = [66 - fall * 6, -46 + fall * 3];
      pen.within({ fade: 0.6 }, () => pen.line([x + 14, y - 7], [x, y], 's'));
      pen.line([x + 6, y - 3], [x, y], 'w');
      pen.box(x - 1, y - 1, 3, 3, 'y');
    }
    if (f < 3 || f >= GLAD) {
      const isGlad = f >= GLAD && f < 70;
      return body(pen, around, {
        arms: isGlad ? [-7, -7] : [0, 0],
        eyes: isGlad ? 'happy' : 'open',
        y: isGlad ? flicker(f, 3) : 0,
      });
    }
    body(pen, around, { isTurned: true, arms: [-3, -4], look: [0, -1] });
    pen.art(SPYGLASS, 28, -5 + Math.max(0, 6 - f) * 2, 2);
  },
};

const walk: Act = {
  frames: 58,
  room: 28,
  draw(pen, f, around) {
    // Va a la orilla, saluda y regresa.
    const [FAR, BACK] = [18, 38];
    const x = f < FAR ? f * 1.4 : f < BACK ? FAR * 1.4 : Math.max(0, (BACK + 18 - f) * 1.4);
    if (isIn(f, FAR, BACK)) {
      const right = isIn(f, FAR + 4, BACK - 4) ? -6 - flicker(f, 3) * 4 : 0;
      return pen.within({ x }, () => body(pen, around, { arms: [0, right], eyes: right ? 'happy' : 'open' }));
    }
    const isBack = f >= BACK;
    const isMoving = !isBack || x > 0;
    pen.within({ x: isBack ? -x : x, isFlipped: isBack }, () =>
      body(pen, around, {
        isTurned: isMoving,
        legs: isMoving ? stride(f) : [0, 0, 0, 0],
        y: isMoving ? flicker(f, 2) : 0,
      }),
    );
  },
};

const LEAP = [0, 0, 7, 12, 15, 17, 17, 15, 12, 7, 0, 0, 0, 0] as const;

function drawLeap(pen: Pen, f: number, around: Around, change: Partial<Pose>): void {
  const up = LEAP[f] ?? 0;
  const isLow = f < 2 || isIn(f, 10, 12);
  pen.within({ y: -up }, () => body(pen, around, { y: isLow ? 3 : 0, arms: up ? [-8, -8] : [0, 0], ...change }));
}

const leap: Act = {
  frames: LEAP.length,
  room: 0,
  draw: (pen, f, around) => drawLeap(pen, f, around, { eyes: f < 11 ? 'happy' : 'open' }),
};

/** Le dieron corazón al sitio: brinca, y le sale uno que late. */
export const love: Act = {
  frames: 58,
  room: 10,
  draw(pen, f, around) {
    const isLeaping = f < LEAP.length;
    const glad: Partial<Pose> = { arms: [-8, -8], eyes: 'happy', isBlushing: true };
    if (isLeaping) drawLeap(pen, f, around, glad);
    else body(pen, around, f < 52 ? { ...glad, y: flicker(f, 4) } : {});
    if (f < 4) return;
    const age = f - 4;
    const size = age < 2 ? age + 1 : age < 4 || age % 9 < 2 ? 3.4 : 3;
    const away = Math.max(0, f - 48);
    const drawHeart = (x: number, y: number, k: number): void => pen.art(HEART, x - 3.5 * k, y - 3.5 * k, k);
    pen.within({ y: -away * 1.6, fade: 1 - away / 11 }, () => drawHeart(18, -20, size));
    // Los que saltan a los lados.
    [-3, -1.6, 1.6, 3, 2.2].forEach((side, i) => {
      const old = age - 2 - i * 5;
      if (!isIn(old, 0, 20)) return;
      pen.within({ fade: old < 12 ? 1 : 0.5 }, () => drawHeart(18 + side * (6 + old * 0.35), -12 - old * 1.3, 1));
    });
  },
};

/** Con la música: se mece y sube un brazo en cada tiempo. */
export const dance: Act = {
  frames: 92,
  room: 24,
  draw(pen, f, around) {
    const beat = around.beat ?? f / 7;
    const isEven = Math.floor(beat) % 2 === 0;
    const isDown = beat % 1 < 0.4;
    for (const back of [0, 1, 2]) {
      const turn = Math.floor(beat / 2) - back;
      const age = beat - turn * 2;
      if (turn < 0 || age > 4) continue;
      const side = turn % 2 ? -16 : 40;
      pen.within({ fade: age < 3 ? 1 : 0.5, y: -age * 7, x: Math.sin(age * 3) * 2 }, () =>
        pen.art(NOTES[turn % 2], side, -2, 2),
      );
    }
    pen.within({ x: isEven ? -2 : 2 }, () =>
      body(pen, around, {
        hasPhones: true,
        y: isDown ? 2 : 0,
        arms: isEven ? [-7, 1] : [1, -7],
        legs: isEven ? [0, 0, 0, 3] : [3, 0, 0, 0],
        eyes: Math.floor(beat / 8) % 2 ? 'shut' : 'happy',
      }),
    );
  },
};

/** La tocaron demasiado: ve estrellitas. */
export const dizzy: Act = {
  frames: 40,
  room: 6,
  draw(pen, f, around) {
    const isOver = f > 34;
    pen.within({ x: isOver ? 0 : Math.round(Math.sin(f * 0.7) * 3) }, () =>
      body(pen, around, { eyes: isOver ? 'open' : 'dizzy', arms: [2, 2], y: flicker(f, 4) }),
    );
    if (isOver) return;
    [0, 1, 2].forEach((i) => {
      const turn = f * 0.42 + (i * Math.PI * 2) / 3;
      pen.art(STAR, 15.5 + Math.cos(turn) * 17, -9 + Math.sin(turn) * 4, 1);
    });
  },
};

export const sleep: Act = {
  frames: Infinity,
  room: 14,
  draw(pen, f, around) {
    body(pen, around, { isSitting: true, eyes: 'shut', arms: [3, 3], y: Number(f % 34 >= 17) });
    for (let age = f % 20; age < Math.min(f, 40); age += 20) {
      const at = { x: age * 0.3, y: -age * 0.6, fade: age < 26 ? 0.95 : 0.5 };
      pen.within(at, () => pen.art(ZED, 31, -6, age < 12 ? 1 : 2));
    }
  },
};

export type Hour = 'day' | 'night';

/** Lo que hace cuando la dejan sola, en este orden. */
export const routineAt = (hour: Hour): readonly Act[] => [
  code,
  wave,
  hour === 'day' ? sun : stars,
  paint,
  coffee,
  walk,
];
/** Lo que hace cada vez que la tocan. */
export const tricksAt = (hour: Hour): readonly Act[] => [
  leap,
  wave,
  code,
  paint,
  hour === 'day' ? sun : stars,
  coffee,
  dance,
];
