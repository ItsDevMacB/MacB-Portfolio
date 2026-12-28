// El cuarto vivo: el reloj, la cámara y quién hace qué. Todo sale de dos avances: el viaje (0 = la página sigue encima, 1 = frente al
// escritorio) y la vista (0 = el escritorio, 1 = la cámara ya está con la cosa, 2 = ya abierta). Lo prende mount.ts.
import type { ViewKey } from '../../../components/corner/view';
import { part, smooth } from '../moment/ease';
import type { Theme } from '../prefs';
import type { Act } from './act';
import { ARRIVED, peeled, TRIP, tripShot } from './camera';
import { hangUp, swinging, type Line, type Swinging } from './cards';
import { openness } from './cloth';
import { paintLaptop, paintPhone } from './desk-screen';
import type { Blob, Scene } from './gl-room';
import { bindHands } from './hands';
import { createHour } from './hour';
import type { Kit } from './kit';
import { createLaptop } from './laptop';
import { FLAT, leafAt, type Fold } from './leaf';
import { createLetter } from './letter';
import { rad, type Vec3 } from './mat';
import { createPace } from './pace';
import type { ReelBox } from './reel';
import { between, drift, layoutFor, lens, type Layout, type Shot } from './rig';
import type { Sheets } from './sheets';
import { createShow } from './show';
import { printsOf, type Size, type Spots } from './spots';
import type { Term } from './term';
import { createThings } from './things';
import { createTouch, type Touch } from './touch';
import { createWay, glide } from './way';

export { prepareRoom, type Kit } from './kit';

export type Place = 'leaf' | 'desk';

export interface RoomHost {
  theme: Theme;
  start: Place;
  sheets: Sheets;
  term: Term;
  reel: ReelBox;
  spots: Spots;
  /** Tocaron una cosa del cuarto. */
  open(view: ViewKey, piece?: string): void;
  onLamp(isOn: boolean): void;
  /** La esquina doblada de la que sale la hoja. */
  fold(): Fold;
  /** La hoja ya destapó todo el cuarto, o vuelve a taparlo. */
  onCover?(isCovered: boolean): void;
  /** Se perdió la tarjeta: queda la foto. */
  onFail(): void;
}

export interface Room {
  /** Va a esa vista, o al escritorio con `null`. `false` = otra cosa lo interrumpió. */
  show(view: ViewKey | null, isInstant: boolean): Promise<boolean>;
  fly(to: Place): Promise<boolean>;
  place(at: Place): void;
  setTheme(theme: Theme, isInstant?: boolean): void;
  /** Todo vuelve a su lugar y se queda quieto; `stir` lo suelta otra vez. */
  rest(): Promise<void>;
  stir(): void;
  flipLamp(): void;
  /** Los textos cambiaron de idioma o de letra. */
  reread(): void;
  /** Suelta la tarjeta. El viaje que estuviera a medias contesta que no llegó. */
  dispose(): void;
}

/** Cuánto se recarga la cámara hacia el puntero (cm), y a qué distancia queda lo que no se mueve. */
const LEAN = { side: 3.2, rise: 1.8, reach: 128 } as const;
/** En reposo bastan unos 30 cuadros por segundo. */
const REST_BEAT = 1 / 45;
/** Lo que sigue pintando de corrido después de que algo se movió. */
const LINGER = 0.6;
const LONGEST = 0.05;
/** Una pausa así de larga no es que la tarjeta vaya lenta: la pestaña estuvo escondida. */
const GONE = 0.25;
/** Lo que espera el título para caer cuando el cuarto apenas aparece. */
const CUE = 0.22;
/** Lo que la pantalla de la laptop le echa al cuarto: el rojo de «Latido». */
const SCREEN_TINT: Vec3 = [0.3, 0.045, 0.045];
/** Lo que baja la luz del cuarto mientras se lee la carta. */
const READING = 0.42;
/** Ya que la hoja de la página tomó su lugar, la del cuarto no se pinta. */
const SWAPPED = 1.06;
const CALM_DOWN = 750;

export function openRoom(root: HTMLElement, kit: Kit, host: RoomHost): Room {
  const { canvas, room, leaf } = kit;
  const off = new AbortController();
  const { signal } = off;
  const start = host.start === 'desk' ? 1 : 0;
  const [trip, dive] = [createWay(start), createWay(0)];
  const hour = createHour(host.theme === 'soul');
  const things = createThings(room.keys);
  const pace = createPace(kit.beat, kit.speed);
  const terminal = root.querySelector<HTMLElement>('.rn-stack');
  if (!terminal) throw new Error('Falta la terminal de Mi rincón');

  let { theme } = host;
  let size: Size = { w: 0, h: 0 };
  let scale = 1;
  let layout: Layout = layoutFor(1.6);
  let line: Line = hangUp([], layout);
  let cards: Swinging = swinging([], true);
  let touch: Touch = createTouch(layout, [], [], room.placeOf('keys'));
  let shot: Shot = layout.desk;
  let screen: WebGLTexture | null = null;
  let phone: WebGLTexture | null = null;

  const letter = createLetter(root, host.sheets, { layout: () => layout, size: () => size, eye: () => shot });
  const laptop = createLaptop(root, () => size);
  const show = createShow(root, host.reel, {
    cinema: kit.cinema,
    size: () => size,
    hung: () => line.spots,
    cards: () => cards,
  });
  const acts: Readonly<Record<ViewKey, Act>> = { letter, stack: laptop, art: show };
  const hands = bindHands(
    root,
    canvas,
    {
      touch: () => touch,
      cards: () => cards,
      shot: () => shot,
      size: () => size,
      things,
      hour,
      open: host.open,
      wake,
    },
    signal,
  );

  let act: Act | null = null;
  /** Cada ida a una vista tiene su número: la que se quedó a medias ya no acomoda nada. */
  let visit = 0;
  let time = 0;
  let last = 0;
  let frame = 0;
  /** Hasta cuándo se pinta de corrido. */
  let busyTill = 0;
  let cue = 0;
  let fold = FLAT;
  let isCalm = false;
  /** Al principio nadie sabe: el primer paso lo pone como va. */
  let isIn: boolean | null = null;
  let isCovering = true;
  let isLampOn: boolean | null = null;
  let isShadowStale = true;
  let isInkStale = true;

  function wake(): void {
    busyTill = Math.max(busyTill, time + LINGER);
    if (frame) return;
    last = 0;
    frame = requestAnimationFrame(tick);
  }

  /** Cuelga las obras y mide qué queda dónde. Solo cambia entre pantallas acostadas y paradas. */
  function hang(): void {
    line = hangUp(printsOf(root), layout);
    room.cord(line.rope.points, line.rope.normals, line.rope.index);
    cards = swinging(line.spots, false);
    for (const [id, art] of kit.arts) cards.dress(id, art);
    touch = createTouch(layout, line.spots, room.keys, room.placeOf('keys'));
  }

  function fit(): void {
    const next = { w: root.clientWidth, h: root.clientHeight };
    if (!next.w || !next.h) return;
    const { dpr, detail } = pace.sizeFor(next);
    [canvas.width, canvas.height] = [Math.round(next.w * dpr), Math.round(next.h * dpr)];
    room.resize(canvas.width, canvas.height, detail);
    const isOther = next.w !== size.w || next.h !== size.h;
    [size, scale, isShadowStale] = [next, dpr, true];
    if (!isOther) return;
    const was = layout;
    layout = layoutFor(size.w / size.h);
    if (was.isTall !== layout.isTall || !line.spots.length) hang();
    if (act === show) show.refit();
    isInkStale = true;
  }

  /** Toma la esquina de la página tal como está ahorita. */
  function dogEar(): void {
    fold = host.fold();
    leaf.write(fold);
  }

  /** Copia a las pantallas lo que dicen: la terminal, tal como quedó, y la hora. */
  function ink(): void {
    if (!terminal) return;
    isInkStale = false;
    const [desk, clock] = [
      paintLaptop(terminal, kit.wall, size),
      paintPhone(kit.sky, host.term.time, document.documentElement.lang, getComputedStyle(terminal).fontFamily),
    ];
    if (screen) room.repaint(screen, desk);
    else screen = room.picture(desk);
    if (phone) room.repaint(phone, clock);
    else phone = room.picture(clock);
  }

  /** El aire del cuarto: con la cortina abierta entra más. */
  function breeze(): { leaves: number; cloth: number; paper: number } {
    if (isCalm) return { leaves: 0, cloth: 0, paper: 0 };
    const open = Math.min(1, openness(hour.spread));
    return {
      leaves: 0.3 + 0.35 * open,
      cloth: 0.16 + 0.3 * open + Math.min(1.1, hour.rush * 1.6),
      paper: 0.4 + 0.6 * open,
    };
  }

  function stepCamera(): void {
    const free = Math.max(0, 1 - dive.at) * part(trip.at, [0.6, 1]);
    const base = drift(
      tripShot(trip.at, layout),
      hands.lean[0] * LEAN.side * free,
      hands.lean[1] * LEAN.rise * free,
      LEAN.reach,
    );
    shot = act ? between(base, act.shot(), glide(Math.min(1, dive.at)), act.arc) : base;
  }

  /** Lo que ya se ve (o ya no) según por dónde va la hoja. */
  function stepSigns(dt: number): void {
    const arrives = trip.at >= ARRIVED;
    if (arrives !== isIn) {
      isIn = arrives;
      root.classList.toggle('is-in', isIn);
      if (isIn && trip.goal === 1) cue = CUE;
    }
    // Arriba de la vista, para que al llegar vuelva a caer.
    if (trip.at < 0.3) things.lift();
    if (cue > 0) {
      cue -= dt;
      if (cue <= 0) things.drop();
    }
    root.classList.toggle('is-lifting', trip.at < 1);
    const covers = peeled(trip.at) < 1;
    if (covers !== isCovering) {
      isCovering = covers;
      host.onCover?.(covers);
    }
    if (hour.isLampOn !== isLampOn) {
      isLampOn = hour.isLampOn;
      host.onLamp(isLampOn);
    }
  }

  /** Mueve todo. Regresa si algo va rápido. */
  function step(dt: number): boolean {
    time += dt;
    const isTripping = trip.step(dt, trip.goal > trip.at ? TRIP.up : TRIP.down);
    const isDiving = act !== null && dive.step(dt, act.seconds(dive.at, dive.goal < dive.at));
    hands.hold(act !== null || trip.at < 1 || trip.goal < 1);
    const isLeaning = hands.step(dt, time);
    const [dim, beam] = act === show ? [show.dimAt(dive.at), show.beamAt(dive.at)] : [0, 0];
    const reading = act === letter ? READING * smooth(Math.min(1, dive.at)) : 0;
    const isTurning = hour.step(dt, Math.max(dim, reading), beam, SCREEN_TINT);
    const air = breeze();
    const isHanging = cards.step(dt, time, air.paper);
    const { isMoving, isShadowy } = things.step(dt);
    isShadowStale ||= isTripping || isDiving || isHanging || isShadowy || air.leaves > 0;
    stepSigns(dt);
    stepCamera();
    act?.lay(dive.at, shot);
    if (!act && trip.at > 0.7) host.spots.lay(shot, layout, size);
    const isShowBusy = act === show && show.isOn(dive.at) && show.isBusy;
    return isTripping || isDiving || isLeaning || isTurning || isMoving || cue > 0 || isShowBusy;
  }

  function scene(): Scene {
    const isLetter = act === letter;
    const at = isLetter ? letter.placeAt(dive.at) : layout.letter;
    const air = breeze();
    const isEnglish = document.documentElement.lang === 'en';
    const shade: Blob = {
      at: [at[12], at[13]],
      half: [10.4, 6.6],
      turn: rad(layout.isTall ? 8 : 6),
      lift: 0.4 + Math.max(0, at[14]),
      isWall: false,
    };
    return {
      eye: lens(shot, size.w / size.h),
      look: shot.at,
      light: hour.light,
      spread: hour.spread,
      places: new Map([['letter', at], ...things.places(layout)]),
      hidden: new Set([isEnglish ? 'title-es' : 'title-en', ...(isLetter && dive.at > SWAPPED ? ['letter'] : [])]),
      pins: line.pins,
      cards: cards.cards,
      blobs: [...(at[14] < 26 ? [shade] : []), ...things.blobs(layout)],
      press: things.press,
      wind: [time, air.leaves, air.cloth],
      gust: gusts(time, isCalm ? 0 : 1),
      shove: things.shove,
      screen,
      phone,
      plain: act === laptop ? laptop.plainAt(dive.at) : 0,
      held: isLetter ? letter.heldAt(dive.at) : 0,
    };
  }

  /** El cuarto y la hoja van en la misma tarea: el lienzo se borra entre un cuadro y otro. */
  function paint(dt: number): void {
    if (act === show && show.isOn(dive.at)) show.paint(dive.at, dt, time, scale);
    else {
      room.draw(scene(), isShadowStale);
      isShadowStale = false;
    }
    const off = peeled(trip.at);
    if (off < 1) leaf.draw([size.w, size.h], scale, leafAt(off, [size.w, size.h], fold.size, theme === 'soul'));
  }

  /** Nada que pintar: la hoja está puesta, o la terminal tapa todo. */
  const isAsleep = (): boolean =>
    (trip.at === 0 && trip.goal === 0) || (act === laptop && dive.at === 1 && dive.goal === 1 && trip.at === 1);

  function tick(ms: number): void {
    frame = requestAnimationFrame(tick);
    const gap = last ? (ms - last) / 1000 : 1 / 60;
    const isResting = time > busyTill;
    if (isResting && gap < REST_BEAT) return;
    last = ms;
    if (step(Math.min(gap, LONGEST))) busyTill = time + LINGER;
    if (isInkStale && act !== laptop && trip.at === trip.goal) ink();
    paint(Math.min(gap, LONGEST));
    if (!isResting && gap < GONE && pace.watch(gap)) fit();
    if (!isAsleep()) return;
    cancelAnimationFrame(frame);
    frame = 0;
  }

  /** Se acabó la vista: todo vuelve a ser del escritorio. */
  function finish(): void {
    act?.end();
    act = null;
    root.classList.remove('is-fading');
  }

  async function open(next: Act, mine: number): Promise<boolean> {
    act = next;
    next.begin();
    wake();
    if (!(await dive.go(1)) || mine !== visit) return false;
    await next.ready();
    if (mine !== visit || (next.last === 2 && !(await dive.go(2))) || mine !== visit) return false;
    next.settle();
    return true;
  }

  async function close(mine: number): Promise<boolean> {
    if (!act) return true;
    if (dive.at >= 1) await act.leave();
    if (mine !== visit) return false;
    if (act === laptop && isInkStale) ink();
    wake();
    if (!(await dive.go(0)) || mine !== visit) return false;
    finish();
    return true;
  }

  function jump(next: Act | null): void {
    finish();
    act = next;
    dive.place(next?.last ?? 0);
    next?.begin();
    if (next) stepCamera();
    next?.lay(dive.at, shot);
    next?.settle();
    wake();
  }

  host.term.watch(() => (isInkStale = true));
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      host.onFail();
    },
    { signal },
  );
  window.addEventListener(
    'resize',
    () => {
      fit();
      wake();
    },
    { signal },
  );

  things.lift();
  fit();
  ink();
  step(0);
  paint(0);
  wake();
  // Para las capturas: docs/tools/shots/corner.mjs detiene el cuarto en cualquier punto.
  if (import.meta.env.DEV)
    Object.assign(window, {
      __corner: { trip, dive, hour, kit, wake, size: () => [canvas.width, scale], isCalm: () => isCalm },
    });
  // La función se alista cuando ya no estorba.
  window.setTimeout(() => void (signal.aborted || kit.cinema().catch(() => undefined)), 2600);

  return {
    async show(view, isInstant) {
      visit += 1;
      const mine = visit;
      const next = view ? acts[view] : null;
      if (isInstant) {
        jump(next);
        return true;
      }
      if (act !== next && !(await close(mine))) return false;
      return next ? open(next, mine) : true;
    },
    async fly(to) {
      dogEar();
      fit();
      wake();
      if (to === 'leaf' && act) {
        // Con una vista abierta no se espera a que se guarde todo: la página se desvanece y la hoja llega encima.
        visit += 1;
        root.classList.add('is-fading');
        void dive.go(0).then((isThere) => isThere && finish());
      }
      return trip.go(to === 'desk' ? 1 : 0);
    },
    place(at) {
      trip.place(at === 'desk' ? 1 : 0);
      if (at === 'leaf') finish();
      dogEar();
      wake();
    },
    setTheme(to, isInstant = false) {
      theme = to;
      if (isInstant) hour.place(to === 'soul');
      else hour.turn(to === 'soul');
      wake();
    },
    async rest() {
      isCalm = true;
      wake();
      await new Promise((done) => setTimeout(done, CALM_DOWN));
    },
    stir() {
      isCalm = false;
      wake();
    },
    flipLamp() {
      hour.flipLamp();
      wake();
    },
    reread() {
      isInkStale = true;
      if (act === show) show.refit();
      wake();
    },
    dispose() {
      off.abort();
      cancelAnimationFrame(frame);
      host.term.watch(() => undefined);
      if (act) finish();
      for (const way of [trip, dive]) way.place(way.at);
      room.dispose();
    },
  };
}

/** Las dos ramas de la ventana, cada una a su ritmo. */
const gusts = (time: number, on: number): Scene['gust'] => [
  on * 0.012 * Math.sin(time * 0.62),
  on * 0.005 * Math.sin(time * 0.47 + 1),
  on * 0.009 * Math.sin(time * 0.81 + 2.2),
  on * 0.006 * Math.sin(time * 0.53 + 0.4),
];
