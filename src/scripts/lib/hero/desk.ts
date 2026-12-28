// La mesa del hero. Cada recorte de la frase tiene una altura sobre la mesa (h) y de ella salen su sombra, su tamaño y su
// lugar: así la caída al entrar, el levantarse con el puntero, el brinco de cada tijeretazo y la despedida al scrollear son
// el mismo movimiento.
// La cabeza de la lámpara sigue al puntero; las sombras se alejan de ella y se marcan donde pega la luz. De eso aquí solo
// se escribe el destino: el recorrido lo hacen las transiciones de hero.css (ver follow.ts).
// Las medidas se toman una vez (al armar y al cambiar de tamaño), nunca en cada cuadro.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { followPointer } from '../follow';

interface Word {
  el: HTMLElement;
  paper: HTMLElement;
  /** Sombra: la caja se corre con la luz; lo de adentro (cast), con la altura. */
  shadow: HTMLElement;
  cast: HTMLElement;
  /** Tamaño de letra en px: las distancias van en proporción al recorte. */
  em: number;
  /** Hacia dónde cae la sombra (se aleja de la lámpara). */
  dx: number;
  dy: number;
  /** Ángulo con el que se ve desde la lámpara, en grados. */
  angle: number;
  /** Centro, en px dentro del hero. */
  cx: number;
  cy: number;
  /** Altura: 0 apoyado, 1 levantado con los dedos, DROP soltado desde arriba. */
  h: number;
  /** Giro extra que se va perdiendo al caer. */
  spin: number;
  /** Cuánto lo aplasta el golpe al caer (0–1). */
  press: number;
  /** Despedida: 0 sobre la mesa, 1 fuera de la pantalla. */
  out: number;
  /** Por dónde se va: parte del recorrido en la que arranca, px que avanza y grados que gira y se ladea. */
  way: { from: number; x: number; y: number; spin: number; lean: number };
}

export interface HeroDesk {
  /**
   * Entrada: la lámpara llega apagada, los recortes caen y la luz se prende. Todo se esconde al llamarla y se mueve
   * después de `delay` segundos.
   */
  enter: (delay: number) => void;
  /** Prende o apaga la luz. */
  light: (on: boolean) => void;
  /** Un tijeretazo en esta x: lo que está cerca brinca. */
  snip: (x: number) => void;
  destroy: () => void;
}

/** Eje de la luz con la cabeza en reposo (grados, 0 = derecha, sentido de las manecillas). */
const AXIS = 134;
/** Tope de giro de la cabeza y cuánto de la puntería obedece: apunta, pero no se retuerce. */
const TURN = 17;
const OBEY = 0.62;
/** Medio ángulo del haz: adentro la luz pega de lleno; en la orilla se pierde. */
const FULL = 14;
const EDGE = 42;
const DROP = 9;
/** Despedida: altura a la que llega cada recorte y cuánto se levanta de la orilla de arriba (grados). */
const AWAY = 8.4;
const TILT = 34;
/** Qué parte del recorrido se reparten para irse uno por uno, y cuánto dura todo contra lo que sube la hoja. */
const SPREAD = 0.46;
const LINGER = 1.16;
/** Planos de profundidad de los stickers: cuántos px se corren con el puntero de orilla a orilla. */
const DEPTH: Record<string, number> = {
  ramen: 26,
  estrella: 24,
  cafe: 22,
  goma: 20,
  laptop: 16,
  cerebro: 14,
  sushi: 14,
};
const FAR = 8;

const clamp = gsap.utils.clamp;
const deg = (rad: number) => (rad * 180) / Math.PI;
const smooth = (t: number) => t * t * (3 - 2 * t);

export interface HeroDeskOptions {
  /** La frase empieza a despegarse porque la hoja sube. */
  onLeave?: () => void;
}

export function initHeroDesk(root: HTMLElement, { onLeave }: HeroDeskOptions = {}): HeroDesk {
  const need = (sel: string) => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en el hero`);
    return el;
  };
  const hero = need('.hero');
  const lamp = need('.hero-lamp');
  const swing = need('.hl-swing');
  const head = need('.hl-head');
  const beam = need('.hero-beam');
  const say = need('.hero-say');
  const phrase = need('.phrase');
  const words: Word[] = [...phrase.querySelectorAll<HTMLElement>('.w')].map((el) => ({
    el,
    paper: el.querySelector<HTMLElement>('.w-in')!,
    shadow: el.querySelector<HTMLElement>('.w-sh')!,
    cast: el.querySelector<HTMLElement>('.w-sh > .fiber')!,
    em: 100,
    dx: -0.7,
    dy: 0.7,
    angle: AXIS,
    cx: 0,
    cy: 0,
    h: 0,
    spin: 0,
    press: 0,
    out: 0,
    way: { from: 0, x: 0, y: 0, spin: 0, lean: 0 },
  }));
  const drops = [...root.querySelectorAll<HTMLElement>('.hero .stickers .stk')].map((stk) => ({
    el: stk.querySelector<HTMLElement>('.stk-drop')!,
    plane: stk.querySelector<HTMLElement>('.stk-boil')!,
    depth: DEPTH[stk.dataset.stk ?? ''] ?? FAR,
    stk,
  }));

  /** Giro de la cabeza (grados) y si hay luz (0–1). */
  let turn = 0;
  let power = lamp.classList.contains('is-on') ? 1 : 0;
  let soul = root.classList.contains('t-soul');
  let neck = { x: 0, y: 0 };
  let width = 1;
  let height = 1;
  let ready = false;

  /** Dirección en la que se aleja de la lámpara lo que está en ese punto del hero. */
  function away(x: number, y: number): [dx: number, dy: number, angle: number] {
    const dx = x - neck.x;
    const dy = y - neck.y;
    const d = Math.hypot(dx, dy) || 1;
    // Aunque esté casi a la altura de la lámpara, algo de sombra cae hacia abajo: la luz también viene de frente.
    return [dx / d, Math.max(0.42, dy / d), deg(Math.atan2(dy, dx))];
  }
  /** Luz: hacia dónde y qué tan marcada cae la sombra. `time` acorta la transición (prender, cambiar de tema, medir). */
  function shade(w: Word, time = '') {
    const near = smooth(clamp(0, 1, (EDGE - Math.abs(AXIS + turn - w.angle)) / (EDGE - FULL)));
    const shine = near * power;
    const reach = (0.066 + 0.085 * shine) * w.em;
    w.shadow.style.transitionDuration = time;
    w.shadow.style.transform = `translate3d(${(w.dx * reach).toFixed(1)}px,${(w.dy * reach).toFixed(1)}px,0)`;
    w.shadow.style.opacity = ((soul ? 0.62 : 0.5) + (soul ? 0.2 : 0.3) * shine).toFixed(3);
  }
  /**
   * Altura: el papel sube hacia la luz y su sombra se separa, crece y se aclara. Al despedirse se levanta primero de la
   * orilla de arriba, agarra camino después, y la sombra gira según va pasando frente a la lámpara.
   */
  function raise(w: Word) {
    const peel = 1 - (1 - w.out) ** 2.4;
    const go = w.out ** 1.8;
    const h = w.h + AWAY * peel;
    const x = w.way.x * go;
    const y = w.way.y * go;
    const [dx, dy] = w.out ? away(w.cx + x, w.cy + y) : [w.dx, w.dy];
    const reach = 0.13 * h * w.em;
    const up = h * 0.045 * w.em;
    const size = 1 + h * 0.032 - w.press * 0.018;
    const spin = w.spin * Math.min(1, w.h / DROP) + w.way.spin * go;
    const tilt = w.out
      ? `perspective(${(w.em * 9).toFixed(0)}px) rotateX(${(-TILT * Math.sin(Math.PI * Math.min(1, w.out * 1.25) ** 0.8)).toFixed(2)}deg) rotateY(${(w.way.lean * peel).toFixed(2)}deg)`
      : '';
    w.el.style.transform = w.out ? `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)` : '';
    w.cast.style.transform = h
      ? `translate3d(${(dx * reach).toFixed(1)}px,${(dy * reach).toFixed(1)}px,0) rotate(${(w.way.spin * go).toFixed(2)}deg) scale(${(1 + h * 0.022).toFixed(4)})`
      : '';
    w.cast.style.opacity = Math.max(0.1, 1 - h * 0.11).toFixed(3);
    w.paper.style.transform = `translate3d(${(-dx * up).toFixed(1)}px,${(-dy * up).toFixed(1)}px,0) ${tilt} rotate(${spin.toFixed(2)}deg) scale(${size.toFixed(4)})`;
  }
  function relight(time?: string) {
    for (const w of words) shade(w, time);
  }

  function measure() {
    width = hero.clientWidth;
    height = hero.clientHeight;
    neck = { x: beam.offsetLeft, y: beam.offsetTop };
    // offsetLeft no ve transformaciones: da el lugar de cada recorte aunque esté en el aire o la frase esté corrida.
    const px = phrase.offsetLeft - phrase.offsetWidth / 2;
    const py = phrase.offsetTop - phrase.offsetHeight / 2;
    for (const w of words) {
      w.em = parseFloat(getComputedStyle(w.el).fontSize) || 100;
      w.cx = px + w.el.offsetLeft + w.el.offsetWidth / 2;
      w.cy = py + w.el.offsetTop + w.el.offsetHeight / 2;
      [w.dx, w.dy, w.angle] = away(w.cx, w.cy);
    }
    planLeave();
    words.forEach(raise);
    relight('0s');
  }

  // ------------------------------------------------------------- Despedida: la hoja sube y la mesa se despeja
  // Los recortes se despegan de arriba hacia abajo, antes de que el menú los alcance, y se van hacia quien mira. Para
  // cuando entran las tijeras la mesa ya está libre.
  const under = root.querySelector<HTMLElement>('.cut-under');
  const rises = under && getComputedStyle(under).display !== 'none' ? under : null;
  const leave = { t: 0 };
  let going: gsap.core.Tween | null = null;

  function planLeave() {
    if (!rises) return;
    const rise = rises.clientHeight;
    // Por renglones, y dentro de cada uno de izquierda a derecha.
    const row = (w: Word) => Math.round(w.cy / (w.em * 0.5));
    const queue = [...words].sort((a, b) => row(a) - row(b) || a.cx - b.cx);
    queue.forEach((w, i) => {
      const side = (w.cx - width / 2) / (width / 2);
      w.way = {
        from: (i / Math.max(1, queue.length - 1)) * SPREAD,
        x: side * width * 0.2,
        // Hasta salir por arriba, contando lo que ya sube la hoja y lo que crece al acercarse.
        y: -Math.max(0, w.cy - rise + w.el.offsetHeight * 1.1),
        spin: (i % 2 ? 1 : -1) * (7 + ((i * 5) % 8)),
        lean: side * 22,
      };
    });
  }
  function placeLeave() {
    for (const w of words) {
      const out = clamp(0, 1, (leave.t - w.way.from) / (1 - SPREAD));
      if (out === w.out) continue;
      w.out = out;
      raise(w);
    }
    const over = leave.t > 0.02;
    if (over && !say.classList.contains('is-over')) onLeave?.();
    say.classList.toggle('is-over', over);
    say.classList.toggle('is-gone', leave.t >= 1);
  }

  // ------------------------------------------------------------- Puntero: la lámpara apunta y las capas se separan
  function look(to: number, x: number, y: number) {
    turn = to;
    head.style.transform = beam.style.transform = `rotate(${turn.toFixed(2)}deg)`;
    relight();
    for (const { plane, depth } of drops) {
      plane.style.translate = `${(x * depth).toFixed(1)}px ${(y * depth * 0.6).toFixed(1)}px`;
    }
  }
  const stopFollow = followPointer(
    hero,
    (x, y) => {
      if (!ready) return;
      const want = deg(Math.atan2(y - neck.y, x - neck.x));
      // Arriba de la lámpara el ángulo da la vuelta: ahí se queda viendo hacia la izquierda.
      const to = clamp(-TURN, TURN, ((want < -40 ? 180 : want) - AXIS) * OBEY);
      look(to, 0.5 - x / width, 0.5 - y / height);
    },
    () => look(0, 0, 0),
  );

  /** Levanta un recorte con los dedos, o lo suelta. */
  const lift = (w: Word, up: boolean) => {
    if (!ready) return;
    gsap.to(w, {
      h: up ? 1 : 0,
      duration: up ? 0.32 : 0.42,
      ease: up ? 'power3.out' : 'bounce.out',
      overwrite: 'auto',
      onUpdate: raise,
      onUpdateParams: [w],
    });
  };
  const offWords = words.map((w) => {
    const over = (e: PointerEvent) => e.pointerType === 'mouse' && lift(w, true);
    const out = (e: PointerEvent) => e.pointerType === 'mouse' && lift(w, false);
    w.el.addEventListener('pointerenter', over);
    w.el.addEventListener('pointerleave', out);
    return () => {
      w.el.removeEventListener('pointerenter', over);
      w.el.removeEventListener('pointerleave', out);
    };
  });

  // ------------------------------------------------------------- Brincos
  /** El recorte brinca y vuelve a caer; force (0–1) es qué tan cerca fue el golpe. */
  function hop(w: Word, force: number) {
    if (force < 0.05 || w.h > 1.2 || w.out) return;
    gsap
      .timeline({ onUpdate: raise, onUpdateParams: [w] })
      .to(w, { h: 0.95 * force, duration: 0.08, ease: 'power2.out' })
      .to(w, { h: 0, duration: 0.26, ease: 'bounce.out' });
  }
  function hopStickers(x: number, y: number, reach: number, high: number) {
    for (const { el, stk } of drops) {
      if (!stk.offsetWidth) continue;
      const d = Math.hypot(stk.offsetLeft + stk.offsetWidth / 2 - x, stk.offsetTop + stk.offsetHeight / 2 - y);
      const force = clamp(0, 1, 1 - d / reach);
      if (force < 0.05) continue;
      const spin = gsap.utils.random(-5, 5) * force;
      gsap
        .timeline()
        .to(el, { yPercent: -high * force, rotation: spin, duration: 0.09, ease: 'power2.out' })
        .to(el, { yPercent: 0, rotation: 0, duration: 0.3, ease: 'bounce.out' });
    }
  }
  function snip(x: number) {
    if (!ready) return;
    for (const w of words) hop(w, clamp(0, 1, 1 - Math.hypot(w.cx - x, (height - w.cy) * 0.55) / (width * 0.34)));
    hopStickers(x, height, Math.max(260, width * 0.26), 16);
  }

  // ------------------------------------------------------------- Luz
  function light(on: boolean) {
    lamp.classList.toggle('is-on', on);
    beam.classList.toggle('is-on', on);
    power = on ? 1 : 0;
    relight('0.2s');
  }

  // ------------------------------------------------------------- Entrada
  function enter(delay: number) {
    ready = false;
    const keep = lamp.classList.contains('is-on');
    lamp.classList.remove('is-on');
    beam.classList.remove('is-on');
    power = 0;
    relight('0s');
    const tl = gsap.timeline({
      delay,
      onComplete: () => {
        ready = true;
      },
    });
    tl.fromTo(
      swing,
      { rotation: -22 },
      { rotation: 0, duration: 1.15, ease: 'elastic.out(1, 0.5)', transformOrigin: '100% 0%', clearProps: 'transform' },
      0,
    );
    words.forEach((w, i) => {
      w.h = DROP;
      w.spin = (i % 2 ? 1 : -1) * (7 + (i % 3) * 3);
      raise(w);
      w.paper.style.opacity = w.cast.style.opacity = '0';
      const at = 0.06 + i * 0.1;
      tl.to(w.paper, { opacity: 1, duration: 0.1, ease: 'none', clearProps: 'opacity' }, at)
        .to(w, { h: 0, duration: 0.42, ease: 'power2.in', onUpdate: raise, onUpdateParams: [w] }, at)
        // Cae de golpe: se aplasta un instante y los que ya estaban puestos brincan.
        .fromTo(
          w,
          { press: 1 },
          {
            press: 0,
            duration: 0.34,
            ease: 'elastic.out(1, 0.45)',
            immediateRender: false,
            onStart: () =>
              words.slice(0, i).forEach((o) => hop(o, clamp(0, 0.42, 0.5 - Math.abs(o.cx - w.cx) / width))),
            onUpdate: raise,
            onUpdateParams: [w],
          },
          at + 0.42,
        );
    });
    tl.from(
      drops.map((d) => d.el),
      { y: -34, rotation: -5, autoAlpha: 0, duration: 0.42, ease: 'back.out(1.7)', stagger: 0.045, clearProps: 'all' },
      0.2,
    );
    if (!keep) return;
    // El foco parpadea y se queda: ahí aparecen las sombras largas.
    const on = 0.98;
    [0, 0.07, 0.15, 0.19, 0.32].forEach((t, i) => tl.call(light, [i % 2 === 0], on + t));
  }

  measure();
  if (rises)
    going = gsap.to(leave, {
      t: 1,
      ease: 'none',
      onUpdate: placeLeave,
      scrollTrigger: {
        trigger: '.cut-track',
        start: 'top top',
        end: () => `+=${rises.clientHeight * LINGER}`,
        scrub: 0.35,
        invalidateOnRefresh: true,
        onRefresh: placeLeave,
      },
    });
  ready = true;
  const sizes = new ResizeObserver(() => measure());
  sizes.observe(phrase);
  sizes.observe(hero);
  const themes = new MutationObserver(() => {
    const now = root.classList.contains('t-soul');
    if (now === soul) return;
    soul = now;
    relight('0.3s');
  });
  themes.observe(root, { attributeFilter: ['class'] });
  void document.fonts?.ready.then(() => {
    measure();
    ScrollTrigger.update();
  });

  return {
    enter,
    light,
    snip,
    destroy() {
      sizes.disconnect();
      themes.disconnect();
      stopFollow();
      offWords.forEach((off) => off());
      going?.scrollTrigger?.kill();
      going?.kill();
      gsap.killTweensOf(words);
      say.classList.remove('is-over', 'is-gone');
      head.style.transform = beam.style.transform = '';
      for (const w of words) {
        for (const el of [w.el, w.paper, w.cast, w.shadow]) el.style.transform = el.style.opacity = '';
        w.shadow.style.transitionDuration = '';
      }
      for (const { plane } of drops) plane.style.translate = '';
    },
  };
}
