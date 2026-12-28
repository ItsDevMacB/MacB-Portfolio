// Mi arte en la versión viva. La obra que se toca se descuelga y se mete por la lente del proyector; la cámara va detrás, se apaga el cuarto
// y, con el destello, uno ya está frente a la pared: la obra en grande, que se enfoca. Lo que se proyecta lo pinta cinema.ts justo donde la
// página tiene su <img>; la mano (shadow-hand.ts) se mete en la luz.
import { clamp01, mix, part, smooth, type Span } from '../moment/ease';
import type { Act } from './act';
import { PAPER_Y, type Loose, type Spot, type Swinging } from './cards';
import type { Box, CinemaGl, Film, Reel } from './cinema';
import { add, pose, rad, scaled, type Vec3 } from './mat';
import type { ReelBox } from './reel';
import { aimed } from './rig';
import { createHand } from './shadow-hand';
import type { Size } from './spots';
import { glide, near } from './way';

export interface ShowAct extends Act {
  /** Ya se ve la pared, y no el cuarto. */
  isOn(at: number): boolean;
  /** Qué tan a oscuras va el cuarto y qué tan prendida la lente. */
  dimAt(at: number): number;
  beamAt(at: number): number;
  /** Pinta la función. `scale` = pixeles del lienzo por px de CSS. */
  paint(at: number, dt: number, time: number, scale: number): void;
  /** Cambió la ventana o el largo de los textos: hay que volver a medir dónde va cada obra. */
  refit(): void;
  /** Algo se mueve rápido: 30 cuadros no bastan. */
  readonly isBusy: boolean;
}

export interface ShowHost {
  cinema(): Promise<CinemaGl>;
  size(): Size;
  hung(): readonly Spot[];
  cards(): Swinging;
}

const SECONDS = { come: 1.25, open: 0.8, shut: 0.42, back: 1.1 };
/** La lente del proyector, y la cámara cuando ya casi se mete en ella. */
const LENS: Vec3 = [28.06, 38.97, 20];
const NOSE = aimed([27.6, 27.2, 21], LENS, rad(33));
/** En qué parte del camino pasa cada cosa: vuela la foto, se apaga el cuarto y prende la lente. */
const FLY: Span = [0.02, 0.56];
const DUSK: Span = [0.2, 0.7];
const LIT: Span = [0.5, 1];
/** Ya en la pared: se va el destello, se enfoca y entra la historia. */
const FLASH: Span = [0, 0.55];
const FOCUS: Span = [0.1, 1];
const WORDS: Span = [0.45, 0.95];
const BLUR = 34;
/** Lo que tarda en pasar de una obra a otra y de una versión a la otra. */
const TURN = 0.75;
const SWAP = 0.5;
/** Las obras oscuras se proyectan con más luz: a qué luminancia se llevan y cuánto más, a lo mucho. */
const BRIGHT = 0.2;
const BOOST = 1.5;
/** La pared sin nada proyectado: de noche, casi negra; de día se cuela algo de sol por la tela. */
const AMBIENT = { soul: [0.0052, 0.006, 0.0098], mind: [0.0125, 0.0102, 0.0072] } as const;
/** Si la obra tarda en bajar, se entra de todos modos y aparece cuando llegue. */
const LATE = 700;

const powerOf = ({ tint: [r, g, b] }: Film): number =>
  Math.min(BOOST, Math.max(1, BRIGHT / (0.2126 * r + 0.7152 * g + 0.0722 * b)));

/** El camino de la foto: se desprende, se acerca a uno, y la lente se la traga dando una vuelta. */
function flightOf({ at: [x, z] }: Spot, at: number): Loose {
  const t = part(at, FLY);
  const u = mix(t, smooth(t), 0.6);
  const from: Vec3 = [x, PAPER_Y, z];
  const [a, b] = [add(from, [1.5, -17, 3]), add(LENS, [1, -20, 9])];
  const v = 1 - u;
  const bend = (k: 0 | 1 | 2): number =>
    v ** 3 * from[k] + 3 * v * v * u * a[k] + 3 * v * u * u * b[k] + u ** 3 * LENS[k];
  const small = 1 - 0.99 * smooth(part(u, [0.46, 1]));
  return {
    model: scaled(pose([bend(0), bend(1), bend(2)]), at >= FLY[1] ? 1e-4 : small),
    sway: [
      -0.55 * Math.sin(u * Math.PI),
      0.8 * smooth(u),
      0.6 * Math.sin(u * Math.PI),
      Math.PI * 2 * smooth(part(u, [0.12, 0.96])),
    ],
  };
}

/** La obra que se va, mientras entra la otra. */
interface Leaving {
  kind: 'turn' | 'swap';
  piece: number;
  side: number;
  way: 1 | -1;
  at: number;
}

export function createShow(root: HTMLElement, reel: ReelBox, host: ShowHost): ShowAct {
  const view = root.querySelector<HTMLElement>('.rn-show');
  if (!view) throw new Error('Falta la función de Mi rincón');
  const hand = createHand(view);
  const films = new Map<HTMLImageElement, Film>();
  const asked = new Map<HTMLImageElement, Promise<void>>();
  let boxes: readonly Box[] = [];
  let cinema: CinemaGl | null = null;
  let shown = { piece: 0, side: 0 };
  let leaving: Leaving | null = null;
  /** Qué tan prendida va la obra puesta: entra poco a poco si llegó tarde. */
  let glow = 0;
  let ambient: Vec3 = AMBIENT.mind;
  let gone: string | null = null;

  const imageOf = (piece: number, side: number): HTMLImageElement => reel.pieces[piece].images[side];

  /** Sube la obra a la tarjeta. Sus <img> son de carga perezosa: aquí ya se necesitan. */
  function bring(piece: number, side = reel.sideOf(piece)): Promise<void> {
    const image = imageOf(piece, side);
    const known = asked.get(image);
    if (known) return known;
    const coming = load(image);
    asked.set(image, coming);
    coming.catch(() => {
      // Se pide otra vez cuando vuelva a tocar. Una imagen que falló se queda rota hasta que se le da de nuevo su dirección.
      asked.delete(image);
      image.setAttribute('src', image.src);
    });
    return coming;
  }

  async function load(image: HTMLImageElement): Promise<void> {
    image.loading = 'eager';
    const [screen] = await Promise.all([host.cinema(), image.decode()]);
    cinema = screen;
    films.set(image, screen.film(image));
  }

  const bringSoon = (piece: number, side?: number): void =>
    void bring((piece + reel.pieces.length) % reel.pieces.length, side).catch((error: unknown) =>
      console.error('Una obra no se pudo proyectar', error),
    );

  function measure(): void {
    boxes = reel.pieces.map(({ frame }) => {
      const { left, top, width, height } = frame.getBoundingClientRect();
      return { x: left, y: top, w: width, h: height };
    });
  }

  reel.watch((change) => {
    const next = { piece: reel.at, side: reel.sideOf(reel.at) };
    if (change.kind === 'open') [leaving, glow] = [null, 0];
    else {
      leaving = { ...shown, kind: change.kind, way: change.kind === 'turn' ? change.way : 1, at: 0 };
      if (!films.has(imageOf(next.piece, next.side))) glow = 0;
    }
    shown = next;
    bringSoon(next.piece, next.side);
    if (change.kind === 'turn') bringSoon(next.piece + change.way);
  });

  /** Lo que se proyecta: la que está puesta y la que se va. */
  function reels(focus: number): readonly [Reel, Reel] {
    const film = films.get(imageOf(shown.piece, shown.side)) ?? null;
    const blur = BLUR * (1 - focus);
    const base = { blur, box: boxes[shown.piece], shift: 0, smear: 0 };
    const now: Reel = { ...base, film, power: film ? powerOf(film) * glow : 0 };
    if (!leaving) return [now, { ...base, film: null, power: 0 }];
    const old = films.get(imageOf(leaving.piece, leaving.side)) ?? null;
    const last: Reel = { ...base, film: old, box: boxes[leaving.piece], power: old ? powerOf(old) : 0 };
    const t = glide(leaving.at);
    if (leaving.kind === 'swap')
      return [
        { ...now, power: now.power * t },
        { ...last, power: last.power * (1 - t) },
      ];
    // Pasan como en un carrusel de diapositivas: una empuja a la otra y las dos se ven barridas.
    const smear = 0.34 * Math.sin(leaving.at * Math.PI) ** 2;
    return [
      { ...now, shift: -leaving.way * (1 - t), smear },
      { ...last, shift: leaving.way * t, smear },
    ];
  }

  function step(dt: number): void {
    const isHere = films.has(imageOf(shown.piece, shown.side));
    glow = near(glow, isHere ? 1 : 0, dt, 7);
    if (leaving) {
      leaving.at = clamp01(leaving.at + dt / (leaving.kind === 'turn' ? TURN : SWAP));
      if (leaving.at === 1) leaving = null;
    }
    const goal = AMBIENT[root.classList.contains('t-soul') ? 'soul' : 'mind'];
    ambient = [0, 1, 2].map((k) => near(ambient[k], goal[k], dt, 2)) as unknown as Vec3;
  }

  /** La foto que está en el proyector no está colgada. */
  function carry(at: number): void {
    const { id } = reel.pieces[reel.at];
    const cards = host.cards();
    if (gone && gone !== id) cards.carry(gone, null);
    gone = id;
    const spot = host.hung().find((one) => one.id === id);
    if (spot) cards.carry(id, flightOf(spot, at));
  }

  return {
    last: 2,
    arc: [-3, -9, 5],
    seconds: (at, isBack) => (at >= 1 ? (isBack ? SECONDS.shut : SECONDS.open) : isBack ? SECONDS.back : SECONDS.come),
    shot: () => NOSE,
    begin() {
      view.classList.add('is-open');
      view.style.opacity = '0';
      view.style.pointerEvents = 'none';
      measure();
      bringSoon(reel.at);
    },
    async ready() {
      const late = new Promise<void>((done) => setTimeout(done, LATE));
      await Promise.race([bring(reel.at).catch(() => undefined), late]);
    },
    lay(at) {
      view.style.opacity = smooth(part(at - 1, WORDS)).toFixed(3);
      carry(at);
    },
    settle() {
      view.style.pointerEvents = '';
      hand.wake();
      bringSoon(reel.at + 1);
      bringSoon(reel.at - 1);
      const { images } = reel.pieces[reel.at];
      if (images.length > 1) bringSoon(reel.at, 1 - reel.sideOf(reel.at));
    },
    leave() {
      view.style.pointerEvents = 'none';
      hand.rest();
      return Promise.resolve();
    },
    end() {
      const spot = host.hung().find((one) => one.id === gone);
      if (gone) host.cards().carry(gone, null);
      // Regresó a su pinza de un brinco: se queda meciéndose.
      if (spot) host.cards().blow(spot.at[0], 1.9, 0.9);
      gone = null;
      hand.rest();
      view.classList.remove('is-open');
      [view.style.opacity, view.style.pointerEvents] = ['', ''];
    },
    isOn: (at) => at >= 1 && cinema !== null,
    dimAt: (at) => smooth(part(at, DUSK)),
    beamAt: (at) => smooth(part(at, LIT)),
    refit: measure,
    get isBusy() {
      return leaving !== null || glow < 1 || hand.isBusy;
    },
    paint(at, dt, time, scale) {
      if (!cinema) return;
      step(dt);
      const { w, h } = host.size();
      const wide = Math.max(w, h * 0.78);
      const tall = (wide * 500) / 2400;
      const table = { x: (w - wide) * 0.42, y: h - tall, w: wide, h: tall };
      const u = at - 1;
      cinema.draw({
        size: [w, h],
        scale,
        reels: reels(smooth(part(u, FOCUS))),
        lens: [table.x + table.w * 0.125, table.y + table.h * 0.42],
        table,
        ambient,
        flash: 1 - smooth(part(u, FLASH)),
        time,
        hand: hand.step(dt, host.size()),
      });
    },
  };
}
