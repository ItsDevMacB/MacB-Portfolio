// Libretitas de argollas («Soy …», «Soy … lover», «Dicen que soy …»): cada palabra es una hoja. La de arriba se dobla, pasa
// sobre el alambre y cae atrás; debajo ya estaba la siguiente.
// Una sola variable manda, `at`: la hoja puesta. El vuelo es pura apariencia y tanto él como la espera corren con los cuadros
// del navegador: si la pestaña se esconde se detienen juntos, y al volver nunca hay dos palabras a la vista (lección 58).
import gsap from 'gsap';

export interface PadOptions {
  /** ¿Puede cambiar alguna ahora? (no durante el splash ni el barrido del tema). */
  ready: () => boolean;
}

/** Tramos en que se dobla la hoja. */
const LEAVES = 6;
/** Lo que tarda en voltearse, lo que cada hoja se queda puesta y lo mínimo entre una libreta y otra (s). */
const TURN = 0.95;
const CALM = 3.1;
const BEAT = 1.2;
/** Hasta dónde gira: pasa de los 270° en que queda de canto, ya detrás del block. */
const OVER = 278;
/** Con el puntero encima, la hoja se despega un poco (grados en las argollas y en la orilla). */
const PEEK = [2, 26] as const;
/** Cuánta luz recibe la hoja acostada. La lámpara está arriba y al frente. */
const FLAT = 0.85;
const LAMP = { up: 0.52, front: FLAT } as const;

interface Leaf {
  el: HTMLElement;
  front: HTMLElement;
  back: HTMLElement;
  word: HTMLElement;
}

interface Pad {
  el: HTMLElement;
  pages: HTMLElement[];
  fly: HTMLElement;
  cast: HTMLElement;
  leaves: Leaf[];
  /** La hoja puesta. */
  at: number;
  /** ¿La hoja de arriba está despegada? */
  up: boolean;
  /** Avance del vuelo y cuánto se asoma (0 a 1). */
  turn: number;
  peek: number;
  seen: boolean;
  held: boolean;
}

const clamp = gsap.utils.clamp(0, 1);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

/** Ángulo de un tramo (`k`: 0 en las argollas, 1 en la orilla). La orilla sale primero y al caer es la última. */
function angle(k: number, turn: number, peek: number): number {
  const root = OVER * inOut(clamp((turn - 0.2) / 0.62));
  const tip = OVER * inOut(turn);
  const lift = peek * (1 - clamp(turn / 0.3));
  return mix(root, tip, k) + lift * mix(PEEK[0], PEEK[1], k ** 1.5);
}

/** Sombra o brillo del papel según cuánta luz recibe, como color para encimarle (--dusk: la sombra propia de cada block). */
function tint(light: number): string {
  return light < FLAT
    ? `rgb(var(--dusk) / ${(clamp((FLAT - light) / FLAT) * 0.52).toFixed(3)})`
    : `rgb(255 255 255 / ${(clamp((light - FLAT) / (1 - FLAT)) * 0.09).toFixed(3)})`;
}

const make = (cls: string, parent: Element) => {
  const el = document.createElement('span');
  el.className = cls;
  parent.append(el);
  return el;
};

function build(el: HTMLElement): Pad {
  const pages = [...el.querySelectorAll<HTMLElement>('.fp-page')];
  const cast = make('fp-cast', el);
  const fly = make('fp-fly', el);
  fly.style.setProperty('--n', String(LEAVES));
  const leaves: Leaf[] = [];
  for (let i = 0; i < LEAVES; i++) {
    const leaf = make('fp-leaf', leaves[i - 1]?.el ?? fly);
    leaf.style.setProperty('--i', String(i));
    const back = make('fp-face is-back', leaf);
    const front = make('fp-face', leaf);
    leaves.push({ el: leaf, front, back, word: make('fp-page bn-sheet', front) });
  }
  fly.hidden = cast.hidden = true;
  return { el, pages, fly, cast, leaves, at: 0, up: false, turn: 0, peek: 0, seen: false, held: false };
}

export function initFlipPads(hosts: readonly HTMLElement[], { ready }: PadOptions): () => void {
  const pads = hosts.map(build);
  const listening = new AbortController();
  const { signal } = listening;

  const show = (pad: Pad, k: number) => pad.pages.forEach((page, i) => page.classList.toggle('is-on', i === k));
  const next = (pad: Pad) => (pad.at + 1) % pad.pages.length;

  /** Despega la hoja de arriba: la palabra pasa a los tramos y debajo queda la siguiente. */
  function raise(pad: Pad) {
    if (pad.up) return;
    pad.up = true;
    for (const { word } of pad.leaves) word.textContent = pad.pages[pad.at].textContent;
    // La hoja se acomoda antes de mostrarse: traía la posición del giro anterior (acostada atrás) y, por un cuadro, se veía la
    // palabra de abajo y luego otra vez la de arriba.
    draw(pad);
    show(pad, next(pad));
    pad.fly.hidden = pad.cast.hidden = false;
  }
  function draw(pad: Pad) {
    const bend = pad.leaves.map((_, i) => angle(i / (LEAVES - 1), pad.turn, pad.peek));
    const light = bend.map((deg) => {
      const rad = (deg * Math.PI) / 180;
      return LAMP.up * Math.sin(rad) + LAMP.front * Math.cos(rad);
    });
    pad.leaves.forEach(({ el, front, back }, i) => {
      el.style.transform = `rotateX(${(bend[i] - (bend[i - 1] ?? 0)).toFixed(2)}deg)`;
      // Cada tramo se funde con sus vecinos: la luz corre pareja por la curva.
      const top = (light[i] + (light[i - 1] ?? light[i])) / 2;
      const low = (light[i] + (light[i + 1] ?? light[i])) / 2;
      front.style.setProperty('--sh', `linear-gradient(${tint(top)}, ${tint(low)})`);
      back.style.setProperty('--sh', `linear-gradient(${tint(-low)}, ${tint(-top)})`);
    });
    const root = angle(0, pad.turn, pad.peek);
    pad.fly.classList.toggle('is-behind', root > 180);
    // Su sombra sobre la hoja de abajo: se encoge conforme se para y se va al pasar al otro lado.
    const middle = (angle(0.6, pad.turn, pad.peek) * Math.PI) / 180;
    pad.cast.style.transform = `scaleY(${Math.max(0, Math.cos(middle) + 0.34 * Math.sin(middle)).toFixed(3)})`;
    pad.cast.style.opacity =
      middle < Math.PI ? Math.sin(Math.min(middle * 1.6, Math.PI / 2 + middle * 0.5)).toFixed(3) : '0';
  }
  /** Todo en su lugar: solo se ve la hoja `at`. */
  function settle(pad: Pad) {
    gsap.killTweensOf(pad);
    if (pad.turn > 0) pad.at = next(pad);
    pad.turn = pad.peek = 0;
    pad.up = false;
    pad.fly.hidden = pad.cast.hidden = true;
    show(pad, pad.at);
  }
  function lift(pad: Pad, on: boolean) {
    if (pad.turn > 0) return;
    if (on) raise(pad);
    gsap.to(pad, {
      peek: on ? 1 : 0,
      duration: on ? 0.32 : 0.42,
      ease: on ? 'back.out(1.6)' : 'power2.out',
      overwrite: true,
      onUpdate: draw,
      onUpdateParams: [pad],
      onComplete: () => void (on || settle(pad)),
    });
  }
  function flip(pad: Pad) {
    if (pad.turn > 0) return;
    raise(pad);
    gsap.to(pad, {
      turn: 1,
      duration: TURN,
      ease: 'none',
      overwrite: true,
      onUpdate: draw,
      onUpdateParams: [pad],
      onComplete() {
        settle(pad);
        // El block se sacude cuando la hoja cae atrás.
        gsap.fromTo(pad.el, { '--jolt': '1.1deg' }, { '--jolt': '0deg', duration: 0.8, ease: 'elastic.out(1, 0.4)' });
        if (pad.el.matches(':hover')) lift(pad, true);
      },
    });
  }

  // ------------------------------------------------------------- El turno: cambia una libreta a la vez
  let last = -1;
  let wait: gsap.core.Tween;
  function beat() {
    const seen = pads.filter((pad) => pad.seen).length;
    wait = gsap.delayedCall(Math.max(BEAT, CALM / Math.max(1, seen)), beat);
    if (!seen || !ready()) return;
    for (let k = 1; k <= pads.length; k++) {
      const i = (last + k) % pads.length;
      if (!pads[i].seen || pads[i].held || pads[i].turn > 0) continue;
      last = i;
      flip(pads[i]);
      return;
    }
  }

  const io = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const pad = pads.find(({ el }) => el === target);
      if (pad) pad.seen = isIntersecting;
    }
  });
  for (const pad of pads) {
    pad.el.classList.add('is-live');
    io.observe(pad.el);
    // Con el puntero sobre la frase, espera a que la leas; sobre la libreta, la hoja se asoma.
    const line = pad.el.closest<HTMLElement>('p, h3') ?? pad.el;
    line.addEventListener('pointerenter', (e) => void (pad.held = e.pointerType === 'mouse'), { signal });
    line.addEventListener('pointerleave', () => void (pad.held = false), { signal });
    pad.el.addEventListener('pointerenter', (e) => void (e.pointerType === 'mouse' && lift(pad, true)), { signal });
    pad.el.addEventListener('pointerleave', () => lift(pad, false), { signal });
    pad.el.addEventListener('click', () => flip(pad), { signal });
  }
  // Al esconder la pestaña no queda ninguna hoja en el aire.
  document.addEventListener('visibilitychange', () => document.hidden && pads.forEach(settle), { signal });
  wait = gsap.delayedCall(CALM, beat);

  return () => {
    listening.abort();
    io.disconnect();
    wait.kill();
    for (const pad of pads) {
      settle(pad);
      gsap.killTweensOf(pad.el);
      pad.el.style.removeProperty('--jolt');
      pad.el.classList.remove('is-live');
      pad.fly.remove();
      pad.cast.remove();
      // Al rearmarse empieza otra vez por la primera.
      show(pad, 0);
    }
  };
}
