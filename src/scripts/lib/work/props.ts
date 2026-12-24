// Objetos de la agenda que hacen su trabajo con el scroll: la liga que se suelta antes de abrir, el marcatextos que llena la barra de
// NoteTify y el peón que recorre el mapa de 3K. Cada uno sale entero del avance: al subir, se deshace.
import gsap from 'gsap';
import { all, clamp01, offsetIn, type Prop } from './shared';

const part = (t: number, from: number, to: number): number => clamp01((t - from) / (to - from));
const px = (v: number): string => `${v.toFixed(1)}px`;

/** La liga se jala de en medio hacia la orilla, se zafa y se va por atrás de la libreta. */
export function makeBand(cover: HTMLElement, from: number, to: number): Prop | null {
  const band = cover.querySelector<HTMLElement>('.cv-band');
  const [top, low] = band ? all(band, 'i') : [];
  if (!band || !top || !low) return null;
  const grip = gsap.parseEase('power2.inOut');
  const snap = gsap.parseEase('power3.in');
  const loose = from + (to - from) * 0.62;
  let gap = 0;
  let half = 1;
  return {
    measure: () => {
      gap = cover.offsetWidth - band.offsetLeft;
      half = band.offsetHeight / 2 || 1;
    },
    render: (t) => {
      const pull = grip(part(t, from, loose));
      const slip = snap(part(t, loose, to));
      const lean = Math.atan2(gap * 0.82 * pull * (1 - slip), half);
      const x = px(gap * 1.12 * slip);
      // Estirada se adelgaza.
      const thin = (1 - 0.16 * pull * (1 - slip)).toFixed(3);
      top.style.transform = `translateX(${x}) skewX(${lean.toFixed(4)}rad) scaleX(${thin})`;
      low.style.transform = `translateX(${x}) skewX(${(-lean).toFixed(4)}rad) scaleX(${thin})`;
      band.style.visibility = slip >= 1 ? 'hidden' : '';
    },
    reset: () => {
      band.style.visibility = '';
      top.style.transform = '';
      low.style.transform = '';
    },
  };
}

/** La punta del marcatextos dentro de su render, en partes de su caja. */
const NIB = { x: 0.087, y: 0.106 };

/** El marcatextos deja su lugar, llena la barra de avance de izquierda a derecha y regresa. */
export function makeMarker(scope: Element, t0: number, k: number): Prop | null {
  const pen = scope.querySelector<HTMLElement>('.nt-marker');
  const body = pen?.querySelector<HTMLElement>('.nt-marker-b');
  const shade = pen?.querySelector<HTMLElement>('.nt-marker-sh');
  const bar = scope.querySelector<HTMLElement>('.nt-bar');
  const ink = bar?.querySelector<HTMLElement>('i');
  const canvas = scope.querySelector<HTMLElement>('.pg-canvas');
  if (!pen || !body || !shade || !bar || !ink || !canvas) return null;
  const io = gsap.parseEase('power2.inOut');
  const draw = gsap.parseEase('sine.inOut');
  const at = (f: number): number => t0 + f * 0.062 * k;
  const full = parseFloat(bar.dataset.full ?? '1');
  let rest = { x: 0, y: 0 };
  let line = { x0: 0, x1: 0, y: 0 };
  let size = { w: 1, h: 1 };
  return {
    measure: () => {
      size = { w: pen.offsetWidth, h: pen.offsetHeight };
      rest = offsetIn(pen, canvas);
      const b = offsetIn(bar, canvas);
      line = { x0: b.x + 3, x1: b.x + bar.offsetWidth * full - 3, y: b.y + bar.offsetHeight * 0.52 };
    },
    render: (t) => {
      const go = io(part(t, at(0), at(0.3)));
      const sweep = draw(part(t, at(0.34), at(0.72)));
      const back = io(part(t, at(0.76), at(1)));
      const away = go * (1 - back);
      const nib = { x: line.x0 + (line.x1 - line.x0) * sweep, y: line.y };
      const x = (nib.x - size.w * NIB.x - rest.x) * away;
      const y = (nib.y - size.h * NIB.y - rest.y) * away;
      const up = Math.sin(Math.PI * part(t, at(0), at(0.32))) + Math.sin(Math.PI * part(t, at(0.75), at(1)));
      const place = `translate(${px(x)}, ${px(y)})`;
      body.style.transform = `${place} rotate(${(away * 9).toFixed(2)}deg) scale(${(1 + up * 0.06).toFixed(3)})`;
      shade.style.transform = `${place} translate(${px(-up * 12)}, ${px(up * 16)}) rotate(${(away * 9).toFixed(2)}deg)`;
      shade.style.opacity = (1 - up * 0.4).toFixed(2);
      ink.style.clipPath = `inset(-20% ${((1 - full * sweep) * 100).toFixed(2)}% -20% -4%)`;
    },
    reset: () => [body, shade, ink].forEach((el) => el.removeAttribute('style')),
  };
}

/** El peón brinca de un nivel al siguiente hasta el que está en curso. */
export function makePawn(scope: Element, t0: number, k: number): Prop | null {
  const pawn = scope.querySelector<HTMLElement>('.kk-pawn');
  const body = pawn?.querySelector<HTMLElement>('.kk-pawn-b');
  const shade = pawn?.querySelector<HTMLElement>('.kk-pawn-sh');
  const levels = all(scope, '.kk-lv');
  const goal = levels.findIndex((lv) => lv.classList.contains('is-now'));
  if (!pawn || !body || !shade || goal < 1) return null;
  const io = gsap.parseEase('power1.inOut');
  const span = 0.05 * k;
  let stops: { x: number; y: number }[] = [];
  let home = { x: 0, y: 0 };
  return {
    measure: () => {
      // `left` y `top` de cada nivel son el centro de su casilla (se centra con `translate`).
      stops = levels.slice(0, goal + 1).map((lv) => ({ x: lv.offsetLeft, y: lv.offsetTop }));
      home = { x: pawn.offsetLeft, y: pawn.offsetTop };
    },
    render: (t) => {
      if (!stops.length) return;
      const way = part(t, t0, t0 + span) * goal;
      const i = Math.min(goal - 1, Math.floor(way));
      const f = way - i;
      // Cada brinco: se agacha, vuela y cae.
      const fly = io(part(f, 0.14, 0.84));
      const [a, b] = [stops[i], stops[i + 1]];
      const x = a.x + (b.x - a.x) * fly - home.x;
      const y = a.y + (b.y - a.y) * fly - home.y;
      const high = Math.sin(Math.PI * fly);
      const crouch = Math.sin(Math.PI * part(f, 0, 0.14)) + Math.sin(Math.PI * part(f, 0.84, 1));
      body.style.transform = `translate(${px(x)}, ${px(y - high * 46)}) rotate(${(high * 9).toFixed(1)}deg) scale(${(1 + crouch * 0.07).toFixed(3)}, ${(1 - crouch * 0.12).toFixed(3)})`;
      shade.style.transform = `translate(${px(x - high * 12)}, ${px(y + high * 10)}) scale(${(1 - high * 0.25).toFixed(3)})`;
      shade.style.opacity = (1 - high * 0.45).toFixed(2);
    },
    reset: () => [body, shade].forEach((el) => el.removeAttribute('style')),
  };
}
