// El cielo vivo: el reloj, el vuelo y todo lo que se mueve en él. Lo prende sky.ts, para la página de Créditos y para el viaje desde la
// home. La cuenta del vuelo está en flight.ts; la pintura, en stage.ts; el acomodo, en styles/sky.css.
import type { Theme } from '../prefs';
import { clamp01, mix, part, smooth } from '../moment/ease';
import { clearing, cloudsAt } from './clouds';
import { DOWN_SECONDS, flightAt, INSIDE, UP_SECONDS, type Flight, type Pose, type View } from './flight';
import { bindHands } from './hands';
import { writeInk } from './ink';
import { inkedAt, lowOf, moonOf, restOf, wordsOf } from './measure';
import { createQuality, listenBeat } from './quality';
import { WRITING } from './shaders';
import { createStage, openContext, type Disc, type Stage } from './stage';
import { createSway } from './sway';
import { loadArt, sendArt } from './textures';
import { veilOf } from './veil';

export interface ShowOptions {
  theme: Theme;
  /** Dónde empieza el vuelo: 0 = en el footer, INSIDE = dentro de la nube, 1 = ya arriba. */
  start: number;
  /** Dónde está el globo del footer. Se pregunta al salir, al regresar y si cambia la ventana. */
  from?: () => Pose;
  /** Cada cuadro, ya pintado: la home mueve su hoja con esto. */
  onFrame?: (progress: number, flight: Flight) => void;
  /** El cielo ya no se puede pintar: queda la versión quieta. */
  onFail: () => void;
}

export interface Show {
  /** 0 = al footer, INSIDE = dentro de la nube, 1 = arriba. Avisa `true` al llegar y `false` si otro vuelo lo interrumpió. */
  fly(to: number): Promise<boolean>;
  /** Se pone ahí de golpe, sin que nadie lo vea. */
  place(at: number): void;
  setTheme(theme: Theme): void;
  /** «Pausar movimiento»: el paisaje se va frenando hasta quedarse quieto. */
  hold(isHeld: boolean): void;
  /** Los textos cambiaron de idioma: hay que volver a medir. */
  reread(): void;
  dispose(): void;
}

/** Cuánto tarda en tomar velocidad o en frenar: también suaviza el cambio de rumbo a medio viaje. */
const INERTIA = 7;
/** Desde aquí entran las letras y los botones (sky-scene.css, .is-up). */
const WORDS_AT = 0.86;
/** Lo que dura la tarde completa, del sol alto a la noche cerrada. Si ya se va de regreso o el movimiento está en pausa, se apura. */
export const MOOD_SECONDS = 14;
export const MOOD_RUSH = 1.6;
/** Lo que tarda la tinta en irse. */
const DRY = 0.24;
const SLIDE = 22;
const LONGEST_FRAME = 0.05;
/** Con el paisaje detenido y sin nada pendiente ya no se pinta. */
const STILL = 0.002;

/** Todo listo para prender el cielo: la tarjeta y cada cuánto pinta el navegador. */
export interface Ready {
  stage: Stage;
  beat: number;
}

/** Baja las imágenes y compila sin pintar nada todavía: se puede hacer mucho antes de que haga falta. */
export async function prepareStage(root: HTMLElement): Promise<Ready> {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.sky-view');
  const gl = canvas && openContext(canvas);
  if (!gl) throw new Error('Este navegador no da WebGL2');
  const art = loadArt().then((files) => sendArt(gl, files));
  const [stage, beat] = await Promise.all([createStage(gl, art), listenBeat()]);
  warm(stage);
  return { stage, beat };
}

/** Un cuadro diminuto con todo adentro: la tarjeta termina de alistar cada sombreador antes del primer cuadro de verdad. */
function warm(stage: Stage): void {
  const view: View = { w: 1440, h: 900 };
  const pose: Pose = { x: 720, y: 450, h: 400, turn: 0 };
  stage.resize(view, 0.02, 1);
  stage.ink({ canvas: document.createElement('canvas'), top: 0 });
  for (const at of [0.3, 0.7]) {
    const flight = flightAt(at, view, pose, pose);
    const sprites = cloudsAt(flight, view, { time: 0, slide: 0, low: 0 });
    stage.draw({
      flight,
      sprites,
      clearing: 1,
      time: 0,
      mood: at,
      isDawn: false,
      moon: [0, 0, 1],
      yaw: [0, 0],
      swing: 0,
      pen: [1, 1],
    });
  }
  stage.ink(null);
}

const elapsed = (dt: number, speed: number): number => 1 - Math.exp(-dt * speed);
/** La tarde avanza casi pareja: solo arranca y termina con calma. */
const daylight = (t: number): number => mix(t, smooth(t), 0.45);

export function openShow(root: HTMLElement, { stage, beat: pulse }: Ready, options: ShowOptions): Show {
  const $ = (sel: string): HTMLElement => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en Créditos`);
    return el;
  };
  const [page, poke] = [$('.sky-page'), $('.sky-poke')];
  const hands = new AbortController();
  const sway = createSway();
  const quality = createQuality(pulse);

  let view: View = { w: root.clientWidth, h: root.clientHeight };
  let rest: Pose = { x: 0, y: 0, h: 1, turn: 0 };
  let from: Pose = rest;
  let moon: Disc = [0, 0, 1];
  let low = 0;
  let fitted = '';
  let isDirty = true;

  let [progress, speed, goal] = [options.start, 0, options.start];
  let arrive: ((isThere: boolean) => void) | null = null;
  // `time` es el del paisaje: `flow` lo frena con la pausa.
  let [time, flow, last] = [0, 1, 0];
  let [mood, moodTo] = options.theme === 'soul' ? [1, 1] : [0, 0];
  // Empezó de noche: va amaneciendo. Si se arrepiente a la mitad, regresa por el mismo camino.
  let isDawn = mood === 1;
  // La tinta: cuánto lleva escribiéndose y cuánto se ve.
  let [written, wet] = [0, 0];
  let isHeld = false;
  let isUp = false;
  // Cuando se entra o se sale por la nube, adentro no se ve ni el globo: del otro lado empieza otra página.
  let isMasked = options.start === INSIDE;
  let frame = 0;

  function fit(): void {
    isDirty = false;
    // Con decimales: en una pantalla al 125 % lo que mide la página no es un número entero y las letras se verían borrosas.
    const { width: w, height: h } = root.getBoundingClientRect();
    view = { w, h };
    const { dpr, detail, isSharp } = quality.sizeFor(view);
    const words = wordsOf(root);
    low = lowOf(root);
    rest = restOf(root);
    from = options.from?.() ?? { x: view.w * 0.86, y: view.h * 0.86, h: 122, turn: 0 };
    moon = moonOf(root);
    const key = JSON.stringify([view, dpr, detail, words, rest, moon, inkedAt(root)]);
    if (key === fitted) return;
    fitted = key;
    stage.resize(view, dpr, detail);
    stage.hush(veilOf(words, view));
    const { width, height } = stage.gl.canvas;
    const sheet = isSharp ? writeInk(root, { w: width, h: height }, dpr) : null;
    stage.ink(sheet);
    root.classList.toggle('is-ink', sheet !== null);
    poke.style.width = `${rest.h * 0.82}px`;
    poke.style.height = `${rest.h}px`;
    poke.style.transform = `translate(${rest.x - rest.h * 0.41}px, ${rest.y - rest.h / 2}px)`;
  }

  function travel(dt: number): void {
    if (!arrive) return;
    const way = Math.sign(goal - progress);
    speed = mix(speed, way / (way > 0 ? UP_SECONDS : DOWN_SECONDS), elapsed(dt, INERTIA));
    progress += speed * dt;
    if (way !== 0 && (goal - progress) * way > 0) return;
    progress = goal;
    speed = 0;
    const done = arrive;
    arrive = null;
    isMasked = goal === INSIDE;
    page.inert = goal < 1;
    done(true);
  }

  function tellTime(dt: number): void {
    flow = mix(flow, isHeld ? 0 : 1, elapsed(dt, 3));
    time += dt * flow;
    const step = dt / (isHeld || goal < 1 ? MOOD_RUSH : MOOD_SECONDS);
    mood += Math.max(-step, Math.min(step, moodTo - mood));
    if (mood === moodTo) isDawn = mood === 1;
  }

  function speak(dt: number): void {
    const isNow = progress >= WORDS_AT && goal === 1;
    if (isNow !== isUp) {
      isUp = isNow;
      root.classList.toggle('is-up', isUp);
      if (isUp) written = 0;
    }
    written += dt;
    wet = clamp01(wet + (isUp ? dt : -dt) / DRY);
  }

  function paint(dt: number): void {
    const at = clamp01(progress);
    const flown = flightAt(at, view, from, rest);
    // Mientras sigue pegado al papel no se mece.
    const flight = { ...flown, balloon: sway.step(dt * flow, time, flown.balloon, smooth(part(at, [0.04, 0.3]))) };
    const open = isMasked ? smooth(part(Math.abs(at - INSIDE), [0.02, 0.18])) : 1;
    stage.draw({
      flight,
      sprites: cloudsAt(flight, view, { time, slide: sway.lean * SLIDE, low }),
      clearing: clearing(at) * open,
      time,
      mood: daylight(mood),
      isDawn,
      moon,
      yaw: sway.yaw,
      swing: sway.swing,
      pen: [written, wet],
    });
    options.onFrame?.(at, flight);
  }

  /** Quieto de verdad: en pausa, o guardado en el footer sin que se vea. */
  const isResting = (): boolean =>
    !arrive &&
    !isDirty &&
    mood === moodTo &&
    (!isUp || written > WRITING) &&
    ((isHeld && flow < STILL) || progress === 0);

  function beat(ms: number): void {
    if (stage.lost) return options.onFail();
    const raw = last ? (ms - last) / 1000 : 0;
    const dt = Math.min(LONGEST_FRAME, raw);
    last = ms;
    if (raw < 0.2 && quality.watch(raw)) isDirty = true;
    if (isDirty) fit();
    travel(dt);
    tellTime(dt);
    speak(dt);
    paint(dt);
    frame = isResting() ? 0 : requestAnimationFrame(beat);
  }

  function wake(): void {
    if (frame || hands.signal.aborted) return;
    last = 0;
    frame = requestAnimationFrame(beat);
  }

  function remeasure(): void {
    isDirty = true;
    wake();
  }

  function reread(): void {
    fitted = '';
    remeasure();
  }

  function fly(to: number): Promise<boolean> {
    arrive?.(false);
    goal = to;
    isMasked ||= to === INSIDE;
    page.inert = true;
    // Saliendo de una punta todavía se puede volver a medir sin que nada brinque.
    if (progress === 0 || progress === 1) isDirty = true;
    return new Promise((done) => {
      arrive = done;
      wake();
    });
  }

  const resized = new ResizeObserver(remeasure);
  bindHands(root, poke, { look: sway.look, pull: sway.pull, push: sway.push }, hands.signal);
  // Al llegar las letras de verdad, lo escrito con las de repuesto ya no sirve.
  void document.fonts.ready.then(reread);
  poke.hidden = false;
  page.inert = options.start < 1;
  resized.observe(root);
  wake();
  if (import.meta.env.DEV) expose();

  /** Solo al desarrollar: deja la escena quieta en un punto del vuelo, para las capturas (docs/tools/shots/sky.mjs). */
  function expose(): void {
    const freeze = (at: number, secs: number, hour = moodTo, dawn = false): void => {
      cancelAnimationFrame(frame);
      frame = 0;
      [progress, goal, speed, time, last] = [at, at, 0, 0, 0];
      arrive = null;
      page.inert = false;
      fit();
      for (let t = 0; t < secs; t += 1 / 60) tellTime(1 / 60);
      [mood, isDawn, written, wet] = [hour, dawn, WRITING + 1, at >= WORDS_AT ? 1 : 0];
      root.classList.toggle('is-up', at >= WORDS_AT);
      for (let i = 0; i < 30; i += 1) paint(1 / 60);
    };
    Object.assign(window, { __sky: { freeze, fly, stage } });
  }

  return {
    fly,
    place(at) {
      arrive?.(false);
      arrive = null;
      [progress, goal, speed, mood] = [at, at, 0, moodTo];
      page.inert = at < 1;
      remeasure();
    },
    setTheme(theme) {
      moodTo = theme === 'soul' ? 1 : 0;
      wake();
    },
    hold(held) {
      isHeld = held;
      wake();
    },
    reread,
    dispose() {
      cancelAnimationFrame(frame);
      hands.abort();
      resized.disconnect();
      arrive?.(false);
      poke.hidden = true;
      page.inert = false;
      root.classList.remove('is-up', 'is-ink');
      stage.dispose();
    },
  };
}
