// El pliego kraft de la portadilla de Trabajos: llega doblado en tres y se abre con el scroll, primero la hoja de arriba y luego la
// de abajo. Ya abierto, la goma borra la cota que el lápiz dejó debajo del título y deja sus virutas. Todo sale de un solo avance:
// al subir, la goma se va y el pliego se vuelve a doblar. Sin escena, el CSS lo muestra abierto y ya borrado.
import gsap from 'gsap';
import { clamp01, deg, mix, part, px, smooth, type Span } from './moment/ease';

/** Tramos del avance, de 0 a 1. */
const TOP: Span = [0, 0.44];
const LOW: Span = [0.2, 0.66];
const RUB: Span = [0.6, 1];
/** Parte del tramo de la goma que se va en llegar del escritorio a la raya. */
const REACH = 0.24;
/** Giro de cada hoja, de doblada a abierta. El de abierta es el mismo que deja work-intro.css. */
const TURN = { top: [-177, -9], low: [178.4, 7] } as const;
const PERSPECTIVE = 1400;
/** Dónde empieza a tallar la goma y dónde descansa, en % del ancho del título (el reposo es el mismo del CSS). */
const START_AT = 97;
const REST_AT = 13;

interface Flap {
  el: HTMLElement;
  dusk: HTMLElement;
  drop: HTMLElement;
  hood: HTMLElement;
  turn: readonly [closed: number, open: number];
  /** Lo que se apaga cada cara al ponerse de canto: una mira a la lámpara y la otra a la mesa. */
  dim: { front: number; back: number };
}

export function initFold(sheet: HTMLElement): () => void {
  const get = <T extends Element = HTMLElement>(sel: string): T => {
    const el = sheet.querySelector<T>(sel);
    if (!el) throw new Error(`Falta ${sel} en el pliego`);
    return el;
  };
  const flap = (side: 'top' | 'low', dim: Flap['dim']): Flap => ({
    el: get(`.wi-flap.is-${side}`),
    dusk: get(`.wi-flap.is-${side} > .wi-dusk`),
    drop: get(`.wi-drop.is-${side}`),
    hood: get(`.wi-hood.is-${side}`),
    turn: TURN[side],
    dim,
  });
  const top = flap('top', { front: 0.5, back: 0.1 });
  const low = flap('low', { front: 0.1, back: 0.5 });
  const line = get<SVGSVGElement>('.wi-dim:not(.is-gone)');
  const eraser = get('.wi-eraser');
  const crumbs = Array.from(sheet.querySelectorAll<SVGPathElement>('.wi-crumbs path'));

  let title = 0;
  let away = 0;
  let shed = -1;

  function measure(): void {
    title = line.getBoundingClientRect().width;
    // Espera en el escritorio, a la derecha del pliego (en celular, fuera de la pantalla).
    away = sheet.offsetWidth - eraser.offsetLeft + 22;
  }

  function unfold({ el, dusk, drop, hood, turn, dim }: Flap, t: number): void {
    const angle = mix(turn[0], turn[1], smooth(t));
    const rad = (Math.abs(angle) * Math.PI) / 180;
    const up = Math.sin(rad);
    const open = Math.cos(rad);
    el.style.transform = `perspective(${PERSPECTIVE}px) rotateX(${deg(angle)})`;
    el.classList.toggle('is-over', open < 0);
    dusk.style.opacity = (0.03 + up * (open < 0 ? dim.back : dim.front)).toFixed(3);
    drop.style.transform = `scaleY(${Math.max(0, open).toFixed(3)})`;
    drop.style.opacity = clamp01(open * 1.8).toFixed(3);
    hood.style.transform = `scaleY(${Math.max(0, -open).toFixed(3)})`;
    hood.style.opacity = open < 0 ? up.toFixed(3) : '0';
  }

  function rub(t: number): void {
    const reach = smooth(clamp01(t / REACH));
    const wipe = clamp01((t - REACH) / (1 - REACH));
    // Talla en vaivén mientras avanza; el vaivén se apaga al llegar.
    const swing = wipe > 0 ? Math.sin(wipe * Math.PI * 15) * Math.min(1, (1 - wipe) * 5) : 0;
    const at = mix(START_AT, REST_AT, wipe) + swing * 1.5;
    const spot = (percent: number): number => ((percent - REST_AT) / 100) * title;
    const x = wipe > 0 ? spot(at) : mix(away, spot(START_AT), reach);
    const lift = Math.sin(reach * Math.PI);
    const turn = 11 * (1 - reach) + swing * 5;
    eraser.style.transform = `translate3d(${px(x)},${px(swing * 2.5 - 26 * lift)},0) rotate(${deg(turn)}) scale(${(1 + 0.07 * lift).toFixed(3)})`;
    const edge = wipe > 0 ? 100 - at : -10;
    line.style.clipPath = `inset(-20% ${edge.toFixed(2)}% -20% -10%)`;
    const n = Math.round(wipe * crumbs.length);
    if (n === shed) return;
    shed = n;
    crumbs.forEach((crumb, i) => (crumb.style.visibility = i < n ? 'visible' : 'hidden'));
  }

  const st = { p: 0 };
  const draw = (): void => {
    unfold(top, part(st.p, TOP));
    unfold(low, part(st.p, LOW));
    rub(part(st.p, RUB));
  };

  measure();
  sheet.classList.add('is-live');
  draw();
  const tween = gsap.to(st, {
    p: 1,
    ease: 'none',
    onUpdate: draw,
    scrollTrigger: {
      trigger: get('.wi-mid'),
      start: 'top 94%',
      end: 'center 34%',
      scrub: 0.5,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: draw,
    },
  });

  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
    sheet.classList.remove('is-live');
    for (const { el, dusk, drop, hood } of [top, low]) {
      el.classList.remove('is-over');
      for (const piece of [el, dusk, drop, hood]) piece.removeAttribute('style');
    }
    for (const el of [line, eraser, ...crumbs]) el.removeAttribute('style');
  };
}
