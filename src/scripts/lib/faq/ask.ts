// El «?» de Preguntas: al llegar se rellena de color y, con el scroll, la goma talla el boceto a lápiz hasta dejar limpio el papel.
// Lo borrado ya no vuelve: la escena solo avanza, aunque la persona regrese. También se puede borrar a mano arrastrando la goma.
import gsap from 'gsap';
import { setOffset, type Offset } from '../drag';
import { crumb } from '../eraser';
import { clamp01, mix, part, smooth, type Point, type Span } from '../moment/ease';

interface Options {
  goma: HTMLElement;
  /** Dónde la dejó la persona. */
  home: () => Offset;
  /** La trae agarrada. */
  held: () => boolean;
}

export interface Ask {
  /** Talla con la goma centrada en (x, y) de pantalla. Dice si había lápiz abajo. */
  rubAt: (x: number, y: number) => boolean;
  endRub: () => void;
  /** La persona la agarró: deja de moverse sola. Regresa dónde iba, para que siga bajo el puntero. */
  letGo: () => Offset | null;
  stop: () => void;
}

/** Tramos del avance: la goma llega, talla y regresa. */
const REACH: Span = [0, 0.13];
const RUB: Span = [0.13, 0.9];
const LEAVE: Span = [0.9, 1];
/** Tallones de lado a lado. */
const ROWS = 13;
/** Punta de la goma respecto a su centro, en partes de su ancho, y tamaño de lo que toca el papel. */
const TIP: Point = { x: -0.24, y: 0.16 };
const TIP_SIZE = 0.66;
const TIP_TURN = (-24 * Math.PI) / 180;
/** Separación entre toques (px) y cuánto se lleva cada uno. */
const STEP = 5;
const BITE = 0.3;
const MAX_TOUCHES = 40;
const CRUMB_EVERY = 34;
/** Con tanto borrado a mano se da por limpio. */
const CLEAN_AT = 0.86;
const LEAD_COLOR = '#575764';

/** Ya se borró en esta visita: si las escenas se rearman (tema, preferencias), el papel sigue limpio. */
let wiped = false;

/** La huella de la goma: se lleva el grafito a vetas, más en unas partes que en otras. */
function makeTip(w: number, h: number): HTMLCanvasElement {
  const tip = document.createElement('canvas');
  tip.width = Math.max(4, Math.round(w));
  tip.height = Math.max(4, Math.round(h));
  const ctx = tip.getContext('2d');
  if (!ctx) return tip;
  const img = ctx.createImageData(tip.width, tip.height);
  for (let y = 0; y < tip.height; y++) {
    const vein = 0.45 + 0.55 * Math.abs(Math.sin(y * 1.7) * Math.cos(y * 0.63 + 1));
    for (let x = 0; x < tip.width; x++) {
      const u = (x / tip.width) * 2 - 1;
      const v = (y / tip.height) * 2 - 1;
      const soft = clamp01((1 - (u * u) ** 2 - (v * v) ** 1.5) * 2.4);
      img.data[(y * tip.width + x) * 4 + 3] = 255 * soft * vein * (0.7 + 0.3 * Math.random());
    }
  }
  ctx.putImageData(img, 0, 0);
  return tip;
}

/** El recorrido de la goma, en partes del dibujo: va y viene subiendo un poco hacia la derecha, como talla una mano. */
function route(t: number): Point {
  const at = clamp01(t) * ROWS;
  const row = Math.min(ROWS - 1, Math.floor(at));
  const go = smooth(at - row);
  const from = row % 2 ? 0.94 : 0.04;
  const to = row % 2 ? 0.04 : 0.94;
  const x = mix(from, to, go);
  return { x, y: mix(0.1, 0.96, (row + go) / ROWS) - (x - 0.5) * 0.12 };
}

/** Trae el boceto y regresa cómo montar la escena: si ya no hace falta cuando llega, nada quedó a medias. */
export async function loadAsk(mark: HTMLElement): Promise<(options: Options) => Ask> {
  const img = new Image();
  img.src = mark.dataset.lead ?? '';
  await img.decode();
  return (options) => initAsk(mark, img, options);
}

function initAsk(mark: HTMLElement, img: HTMLImageElement, { goma, home, held }: Options): Ask {
  const canvas = mark.querySelector<HTMLCanvasElement>('.ask-lead');
  const ctx = canvas?.getContext('2d');
  const fill = Array.from(mark.querySelectorAll<SVGPathElement>('.ask-go'));
  const crumbs = Array.from(mark.querySelectorAll<SVGPathElement>('.ask-crumbs path'));
  const wax = mark.querySelector<SVGElement>('.ask-wax image');
  const art = goma.querySelector<HTMLElement>('.stk-drop');
  if (!canvas || !ctx || !wax) throw new Error('Falta el boceto del «?»');

  let size = { w: 0, h: 0 };
  let scale = 1;
  let tip: HTMLCanvasElement | null = null;
  /** Del centro de la goma en su lugar a la esquina del dibujo. */
  let corner: Point = { x: 0, y: 0 };
  let wide = 0;
  let last: Point | null = null;
  let travel = 0;
  /** Lo más lejos que ha llegado la escena. */
  let reached = 0;
  let clean = wiped;
  let moving = false;
  let shed = -1;
  /** Si el scroll se detiene a medio tallón, la goma se asienta en el papel en vez de quedarse en el aire. */
  const settle = gsap.delayedCall(0.6, () => goma.classList.remove('is-lifted')).pause();

  function measure(): void {
    const m = mark.getBoundingClientRect();
    const g = goma.getBoundingClientRect();
    const [ox, oy] = home();
    const now = goma.style.translate.split(' ').map((v) => parseFloat(v) || 0);
    size = { w: mark.offsetWidth, h: mark.offsetHeight };
    wide = goma.offsetWidth;
    corner = {
      x: m.left + m.width / 2 - size.w / 2 - (g.left + g.width / 2 - (now[0] ?? 0) + ox),
      y: m.top + m.height / 2 - size.h / 2 - (g.top + g.height / 2 - (now[1] ?? 0) + oy),
    };
  }

  function sketch(): void {
    if (!canvas || !ctx || !size.w) return;
    scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.w * scale);
    canvas.height = Math.round(size.h * scale);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    tip = makeTip(wide * TIP_SIZE * scale, wide * TIP_SIZE * 0.5 * scale);
  }

  function touch(x: number, y: number, power: number): void {
    if (!ctx || !tip) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = Math.min(0.9, power * (0.7 + Math.random() * 0.6));
    ctx.translate(x * scale, y * scale);
    ctx.rotate(TIP_TURN);
    ctx.drawImage(tip, -tip.width / 2, -tip.height / 2);
    ctx.restore();
  }

  /** Talla de un punto del dibujo a otro (px). */
  function drag(from: Point, to: Point): void {
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const wanted = Math.max(1, Math.ceil(far / STEP));
    const n = Math.min(MAX_TOUCHES, wanted);
    for (let i = 1; i <= n; i++) touch(mix(from.x, to.x, i / n), mix(from.y, to.y, i / n), BITE * (wanted / n));
    travel += far;
  }

  /** Virutas que se quedan en el papel, según cuánto se ha tallado. */
  function leave(t: number): void {
    const n = Math.round(t * crumbs.length);
    if (n === shed) return;
    shed = n;
    crumbs.forEach((c, i) => (c.style.visibility = i < n ? 'visible' : 'hidden'));
  }

  function drop(at: Point): void {
    if (travel < CRUMB_EVERY) return;
    travel %= CRUMB_EVERY;
    const m = canvas!.getBoundingClientRect();
    crumb(
      m.left + (at.x / size.w) * m.width + gsap.utils.random(-14, 14),
      m.top + (at.y / size.h) * m.height + 8,
      LEAD_COLOR,
    );
  }

  /** Pone la punta de la goma en un punto del dibujo; `near` va de su lugar (0) al papel (1). */
  function carry(at: Point, near: number, swing: number): void {
    const [ox, oy] = home();
    const x = corner.x + at.x - TIP.x * wide;
    const y = corner.y + at.y - TIP.y * wide;
    const lift = Math.sin(near * Math.PI) * 26;
    setOffset(goma, [ox + x * near, oy + y * near - lift]);
    if (art) art.style.rotate = `${(swing * 7).toFixed(1)}deg`;
  }

  function finish(): void {
    clean = wiped = true;
    canvas!.width = 0;
    mark.classList.remove('is-live');
    leave(1);
  }

  /** Suelta la goma: vuelve a donde la dejó la persona. */
  function rest(): void {
    if (!moving) return;
    moving = false;
    settle.pause();
    goma.classList.remove('is-lifted');
    if (art) art.style.rotate = '';
    if (!held()) setOffset(goma, home());
  }

  function draw(p: number): void {
    if (clean) return rest();
    if (held()) return;
    if (p <= reached) return;
    const before = part(reached, RUB);
    reached = p;
    const now = part(p, RUB);
    moving = true;
    goma.classList.add('is-lifted');
    settle.restart(true);
    if (now > before) {
      // Un salto grande de scroll también pasa por todos los tallones que se brincó.
      const hops = Math.max(1, Math.ceil((now - before) * ROWS * 6));
      for (let i = 1; i <= hops; i++) {
        const q = route(mix(before, now, i / hops));
        const to = { x: q.x * size.w, y: q.y * size.h };
        if (last) drag(last, to);
        last = to;
      }
      if (last) drop(last);
      leave(now);
    }
    const q = route(now);
    const at = { x: q.x * size.w, y: q.y * size.h };
    const swing = now > 0 && now < 1 ? Math.cos(now * ROWS * Math.PI) : 0;
    carry(at, p < RUB[0] ? smooth(part(p, REACH)) : 1 - smooth(part(p, LEAVE)), swing);
    // Lo poquito que quede en el papel se va con los últimos tallones.
    canvas!.style.opacity = (1 - smooth(clamp01((now - 0.72) / 0.28))).toFixed(3);
    if (p >= 1) {
      finish();
      rest();
    }
  }

  /** Cuánto lápiz se ha ido, mirando una copia chiquita. */
  const probe = document.createElement('canvas');
  probe.width = probe.height = 40;
  const look = probe.getContext('2d', { willReadFrequently: true });
  let full = 0;
  function amount(): number {
    if (!look || !canvas!.width) return 0;
    look.clearRect(0, 0, 40, 40);
    look.drawImage(canvas!, 0, 0, 40, 40);
    const { data } = look.getImageData(0, 0, 40, 40);
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i];
    return sum;
  }

  const st = { p: 0 };
  let tween: gsap.core.Tween | null = null;
  let paint: gsap.core.Tween | null = null;
  if (!clean) {
    mark.classList.add('is-live');
    wax.setAttribute('mask', 'url(#ask-fill)');
    measure();
    sketch();
    full = amount();
    leave(0);
    paint = gsap.fromTo(
      fill,
      { strokeDasharray: '1 1', strokeDashoffset: 1 },
      {
        strokeDashoffset: 0,
        duration: (i: number) => (i ? 0.16 : 0.62),
        delay: (i: number) => (i ? 0.56 : 0),
        ease: 'power1.inOut',
        onComplete: () => wax.removeAttribute('mask'),
        scrollTrigger: { trigger: mark, start: 'top 82%', toggleActions: 'play none none none' },
      },
    );
    tween = gsap.to(st, {
      p: 1,
      ease: 'none',
      onUpdate: () => draw(st.p),
      scrollTrigger: {
        trigger: mark,
        start: 'top 60%',
        end: 'center 34%',
        scrub: 0.5,
        onRefresh: measure,
      },
    });
  }

  return {
    rubAt(x, y) {
      if (clean) return false;
      const m = canvas.getBoundingClientRect();
      const at = {
        x: ((x - m.left) / m.width) * size.w + TIP.x * wide,
        y: ((y - m.top) / m.height) * size.h + TIP.y * wide,
      };
      const near = at.x > -wide && at.y > -wide && at.x < size.w + wide && at.y < size.h + wide;
      if (!near) {
        last = null;
        return false;
      }
      if (last) drag(last, at);
      last = at;
      drop(at);
      return true;
    },
    endRub() {
      last = null;
      if (clean || !full) return;
      const gone = 1 - amount() / full;
      leave(Math.max(gone, part(reached, RUB)));
      if (gone >= CLEAN_AT) gsap.to(canvas, { opacity: 0, duration: 0.3, onComplete: finish });
    },
    letGo() {
      if (!moving) return null;
      const [x = 0, y = 0] = goma.style.translate.split(' ').map((v) => parseFloat(v) || 0);
      moving = false;
      settle.pause();
      if (art) art.style.rotate = '';
      return [x, y];
    },
    stop() {
      paint?.scrollTrigger?.kill();
      paint?.kill();
      tween?.scrollTrigger?.kill();
      tween?.kill();
      rest();
      // Las escenas se rearman desde cero, pero lo que ya se borró se queda borrado.
      if (reached > 0) wiped = true;
      settle.kill();
      mark.classList.remove('is-live');
      wax.removeAttribute('mask');
      canvas.width = 0;
      canvas.style.opacity = '';
      for (const el of [...fill, ...crumbs]) el.removeAttribute('style');
    },
  };
}
