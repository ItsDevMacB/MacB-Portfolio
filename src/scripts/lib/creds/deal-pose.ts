// El reparto de los boletos: posiciones como funciones puras del scroll. Sin DOM: por eso al regresar todo se deshace igual.
//
// `u` son px de scroll contados desde la mordida (u = 0). Antes, el mazo entra por la izquierda y la perforadora se acerca;
// después se retira y los boletos se reparten ya picados.
// Cada boleto se ubica por el centro de su hueco: es el punto que los cinco comparten cuando la perforadora los atraviesa.

/** Medidas del render de la perforadora, de 0 a 1 dentro de su cuadro (docs/tools/bench/bench.py). */
export const PUNCH = {
  /** Alto entre ancho del cuadro. */
  ratio: 7.6 / 16.2,
  /** Centro del dado: ahí queda el hueco. */
  die: { x: 0.107, y: 0.519 },
  pivot: { x: 0.355, y: 0.51 },
  /** Punta de la quijada, garganta donde topa el papel y fin de los mangos. */
  tip: 0.036,
  throat: 0.27,
  end: 0.99,
  /** Grados que cierra la quijada de arriba. */
  bite: 5.4,
} as const;

export interface Spot {
  x: number;
  y: number;
}
export interface Home extends Spot {
  /** Giro en su lugar, en grados. */
  r: number;
}

/** Lo que se mide de la página (px dentro de .creds). */
export interface Stage {
  /** Centro del hueco de cada boleto, ya en su lugar. El primero es el grande. */
  homes: Home[];
  /** Dónde muerde la perforadora. */
  bite: Spot;
  /** El dado de la perforadora cuando descansa. */
  rest: Home;
  /** Dónde queda cada confeti. */
  chads: Spot[];
  /** Una sola columna: el mazo baja y va dejando los boletos. Si no, los avienta desde arriba. */
  column: boolean;
  /** El gafete está a un lado: la perforadora va y viene por debajo de él. Si no, entra y sale por la orilla derecha. */
  beside: boolean;
  /** Cuánto hay que correr el mazo a la izquierda, y la perforadora a la derecha, para que no se vean. */
  hideLeft: number;
  hideRight: number;
  /** Alto de la pantalla. */
  view: number;
}

type Span = readonly [from: number, to: number];

export interface Plan extends Stage {
  from: number;
  to: number;
  /** Escala de los tiempos antes y después de la mordida. */
  pre: number;
  post: number;
  /** El mazo se acomoda sobre el lugar del grande. */
  slide: Span;
  /** Cuándo sale y cuándo cae cada boleto. */
  flights: Span[];
  /** La perforadora vuelve a su lugar. */
  back: Span;
}

export interface TicketPose extends Home {
  /** Altura sobre la mesa: 0 apoyado, 1 en lo más alto. */
  lift: number;
  /** Cuánto se marca su sombra lejana (0–1): en el mazo solo la proyecta el de abajo. */
  cast: number;
  /** Grados que se dobla el talón. */
  fold: number;
  /** Ya está en su lugar. */
  down: boolean;
}
export interface PunchPose extends Home {
  lift: number;
  /** 0 abierta, 1 cerrada. */
  squeeze: number;
}
export interface ChadPose extends Home {
  size: number;
}

/** Altura de la pantalla a la que va el mazo cuando la perforadora muerde (de 0 arriba a 1 abajo). */
export const BITE_AT = 0.78;
/** Pantalla con la que están pensados los tiempos de abajo. */
const VIEW = 900;

// ------------------------------------------------------------------ Tiempos (px de scroll)
const DECK_IN: Span = [-205, -62];
/** Los boletos del mazo llegan uno tras otro y se emparejan al topar. */
const DECK_LAG = 9;
const REACH_X: Span = [-150, -18];
const REACH_Y: Span = [-215, -84];
const CLOSE: Span = [-15, 0];
const OPEN: Span = [7, 24];
const PULL_X: Span = [18, 196];
const PULL_Y: Span = [70, 250];
const PULL_OUT: Span = [18, 128];
const SLIDE: Span = [66, 176];
const TOSS = 92;
const TOSS_STEP = 50;
const TOSS_TIME = 152;
/** Todo está en su lugar (en pantallas de VIEW px). */
const DONE = TOSS + 3 * TOSS_STEP + TOSS_TIME;
/** En una columna: px antes de llegar en los que el boleto se suelta del mazo. */
const DROP = 58;

// ------------------------------------------------------------------ Gestos
const DECK_TILT = [-1.4, -2.3, 1.7, -0.9, 2.6];
const SPIN = [0, -11, 8, -7, 12];
const ARC = 46;
const FOLD = 30;
/** Altura del mazo mientras lo tiene la quijada y mientras baja repartiendo. */
const HELD = 0.24;
const HOVER = 0.5;
/** Ángulo de la perforadora al morder y lo que giran los mangos al apretar. */
const BITE_TILT = -3;
const GRIP = 2;
/** Al picarle en la mesa: cuánto brinca un confeti pegado a la quijada (px) y a qué distancia brinca la mitad. */
const HOP = { height: 17, half: 90 } as const;

const clamp = (lo: number, hi: number, v: number): number => Math.min(hi, Math.max(lo, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const at = (u: number, [from, to]: Span): number => clamp(0, 1, (u - from) / (to - from));
const times = ([from, to]: Span, k: number): Span => [from * k, to * k];
const out3 = (t: number): number => 1 - (1 - t) ** 3;
const in2 = (t: number): number => t * t;
const inOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
/** Sube y baja: 0 en las orillas, 1 a la mitad. */
const hump = (t: number): number => Math.sin(Math.PI * t);

/** Ordena los tiempos según la pantalla: al terminar, el título de la sección apenas va llegando arriba. */
export function planDeal(stage: Stage): Plan {
  const { homes, bite, rest, view, column, beside } = stage;
  const pre = clamp(0.72, 1.1, view / VIEW);
  const settle = Math.min(bite.y + 100, view * 0.36);
  const post = clamp(0.5, 1.12, (view * BITE_AT - settle) / DONE);
  const slide = times(SLIDE, post);
  const flights = homes.map((home, i): Span => {
    if (i === 0) return slide;
    if (column) {
      const land = slide[1] + home.y - homes[0].y;
      return [land - DROP, land];
    }
    const go = (TOSS + (i - 1) * TOSS_STEP) * post;
    return [go, go + TOSS_TIME * post];
  });
  // Donde el gafete no estorba, la perforadora sale por la derecha y vuelve a entrar cuando su lugar asoma abajo.
  const seen = Math.max(PULL_OUT[1] * post + 1, rest.y - bite.y - view * (0.98 - BITE_AT));
  const back: Span = beside ? times([PULL_X[0], PULL_Y[1]], post) : [seen, seen + 150 * pre];
  const to = Math.max(back[1], ...flights.map(([, land]) => land), DONE * post);
  return { ...stage, pre, post, slide, flights, back, from: REACH_Y[0] * pre, to };
}

export function ticketPose(plan: Plan, i: number, u: number): TicketPose {
  const { homes, bite, column, slide, flights, pre } = plan;
  const home = homes[i];
  const flight = flights[i];
  if (u >= flight[1]) return { ...home, lift: 0, cast: 0, fold: 0, down: true };

  const lag = DECK_LAG * i * pre;
  const come = out3(at(u, [DECK_IN[0] * pre + lag, DECK_IN[1] * pre + lag * 0.5]));
  const placed = inOut(at(u, slide));
  const tilt = DECK_TILT[i % DECK_TILT.length];
  const f = at(u, flight);
  const deck: Spot = {
    x: mix(bite.x, homes[0].x, placed) - plan.hideLeft * (1 - come),
    // El golpe de la mordida lo empuja un poco hacia la mesa.
    y: homes[0].y + 3 * hump(at(u, [-8, 18])),
  };

  if (column) {
    const low = homes[0].y + Math.max(0, u - slide[1]);
    const first = i === 0;
    const above = first ? HELD : mix(HELD, HOVER, placed);
    const lowest = first ? 1 : at(u, [flights[i - 1][1] - 24, flights[i - 1][1]]);
    return {
      x: deck.x + (home.x - homes[0].x) * placed,
      y: first ? deck.y : Math.min(home.y, Math.max(deck.y, low)),
      r: mix(tilt - 3 * (1 - come), home.r, first ? placed : inOut(f)),
      lift: above * (1 - in2(first ? placed : f)),
      cast: lowest * (1 - in2(first ? placed : f)),
      fold: first ? 0 : -FOLD * 0.7 * hump(f),
      down: false,
    };
  }

  if (i === 0)
    return {
      ...deck,
      r: mix(tilt - 3 * (1 - come), home.r, placed),
      lift: HELD * (1 - in2(placed)),
      cast: 1 - in2(placed),
      fold: 0,
      down: false,
    };

  const e = 1 - (1 - f) ** 2.3;
  const high = hump(f ** 0.82);
  return {
    x: mix(deck.x, home.x, e),
    y: mix(deck.y, home.y, e) - ARC * hump(f),
    r: mix(tilt - 3 * (1 - come), home.r, e) + SPIN[i % SPIN.length] * hump(f),
    lift: Math.max(HELD * (1 - f), high),
    cast: Math.min(1, f * 7),
    fold: -FOLD * hump(f) ** 1.3,
    down: false,
  };
}

export function punchPose(plan: Plan, u: number): PunchPose {
  const { bite, rest, beside, pre, post, back } = plan;
  if (u >= back[1]) return { ...rest, lift: 0, squeeze: 0 };
  const near = out3(at(u, times(REACH_X, pre)));
  const squeeze = in2(at(u, times(CLOSE, pre))) * (1 - out3(at(u, times(OPEN, post))));
  const grip = GRIP * squeeze;

  if (!beside) {
    if (u >= back[0]) {
      const home = out3(at(u, back));
      return { x: rest.x + plan.hideRight * (1 - home), y: rest.y, r: rest.r, lift: 1 - home, squeeze: 0 };
    }
    const gone = in2(at(u, times(PULL_OUT, post)));
    return {
      x: bite.x + plan.hideRight * (1 - near + gone),
      y: bite.y + 26 * (1 - near) + 30 * gone,
      r: BITE_TILT + grip + 5 * (1 - near) + 7 * gone,
      lift: 1 - near + gone,
      squeeze,
    };
  }

  if (u < 0) {
    // Sube desde su lugar: primero toma la altura del mazo y luego se mete de lado, con la orilla del papel entre las quijadas.
    const risen = inOut(at(u, times(REACH_Y, pre)));
    return {
      x: mix(rest.x, bite.x, near),
      y: mix(rest.y, bite.y, risen),
      r: mix(rest.r, BITE_TILT, near) + grip,
      lift: hump(at(u, times([REACH_Y[0], REACH_X[1]], pre))),
      squeeze,
    };
  }
  const away = 1 - (1 - at(u, times(PULL_X, post))) ** 2;
  return {
    x: mix(bite.x, rest.x, away),
    y: mix(bite.y, rest.y, inOut(at(u, times(PULL_Y, post)))),
    r: mix(BITE_TILT, rest.r, away) + grip,
    lift: hump(at(u, back)),
    squeeze,
  };
}

/** Los confetis saltan de la quijada y caen hasta donde descansa la perforadora. */
export function chadPose(plan: Plan, i: number, u: number): ChadPose {
  const { bite, chads, post } = plan;
  const spot = chads[i];
  const f = at(u, times([1 + i * 4, 178 + i * 19], post));
  return {
    x: mix(bite.x, spot.x, 1 - (1 - f) ** 1.8),
    y: mix(bite.y, spot.y, f ** 1.75) - 34 * hump(Math.min(1, f * 1.7)),
    r: (i % 2 ? -1 : 1) * (260 + i * 70) * (1 - f),
    size: 1 + 0.55 * hump(f),
  };
}

/** Cuánto sube el confeti con el golpe de la perforadora al picarle (px, hacia arriba). `t` va de 0 a 1: un brinco y un rebote. */
export function chadHop(plan: Plan, i: number, t: number): number {
  const { chads, rest } = plan;
  const near = 1 / (1 + Math.hypot(chads[i].x - rest.x, chads[i].y - rest.y) / HOP.half);
  return HOP.height * near * (hump(at(t, [0, 0.64])) + 0.28 * hump(at(t, [0.64, 1])));
}

export interface PunchDraw {
  /** Corrimiento del pivote respecto a su lugar en la página. */
  x: number;
  y: number;
  /** Giro de cada mitad, en grados. */
  lower: number;
  upper: number;
}

/** De «el dado va aquí» a los giros de las dos mitades, que comparten pivote. `width` es el ancho del cuadro. */
export function punchDraw(pose: PunchPose, rest: Home, width: number): PunchDraw {
  const here = arm(pose.r, width);
  const home = arm(rest.r, width);
  return {
    x: pose.x + here.x - (rest.x + home.x),
    y: pose.y + here.y - (rest.y + home.y),
    lower: pose.r,
    upper: pose.r - PUNCH.bite * pose.squeeze,
  };
}

/** Del dado al pivote, con la perforadora girada. */
export function arm(r: number, width: number): Spot {
  const a = (r * Math.PI) / 180;
  const dx = (PUNCH.pivot.x - PUNCH.die.x) * width;
  const dy = (PUNCH.pivot.y - PUNCH.die.y) * width * PUNCH.ratio;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}
