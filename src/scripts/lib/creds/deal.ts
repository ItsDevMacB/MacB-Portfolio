// Cursos: tu scroll reparte los boletos. El mazo llega, la perforadora lo muerde una sola vez y cada boleto cae en su lugar, ya
// picado. Todo sale del avance (deal-pose.ts), así que al regresar se vuelve a juntar igual.
// Sin esta escena (sin movimiento, texto grande, pantalla muy baja o si no carga) el CSS ya los muestra repartidos.
import gsap from 'gsap';
import {
  arm,
  BITE_AT,
  chadHop,
  chadPose,
  planDeal,
  PUNCH,
  punchDraw,
  punchPose,
  ticketPose,
  type Home,
  type Plan,
} from './deal-pose';
import { initTap } from './punch-tap';

export interface DealOptions {
  /** La perforadora pasa por debajo del gafete y lo empuja (1 a la derecha, −1 a la izquierda). */
  onBrush?: (side: 1 | -1) => void;
}

interface Ticket {
  el: HTMLElement;
  sheet: HTMLElement;
  cast: HTMLElement;
  down: boolean;
}

/** Aire entre los mangos y el gafete, y margen para que nada asome por la orilla de la pantalla (px). */
const CLEAR = 14;
const HIDDEN = 24;
/** En una columna la perforadora puede salirse por la derecha: el mazo queda a media pantalla. */
const MIDDLE = 0.5;
/** En lo más alto: cuánto crece la pieza y a dónde se va su sombra (px). La lámpara está arriba a la derecha. */
const GROW = 0.055;
const SHADOW = { x: -27, y: 35 } as const;
const TOOL_SHADOW = { x: -17, y: 23 } as const;
/** Giro del talón cuando `--fold` vale 1 (creds.css). */
const FOLD = 30;
/** Al picarle en la mesa, el mango de abajo también gira (grados). */
const TAP_GRIP = 1.3;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const px = (n: number) => `${n.toFixed(1)}px`;

export function initDeal(creds: HTMLElement, { onBrush }: DealOptions = {}): () => void {
  const need = (sel: string, scope: ParentNode = creds) => {
    const el = scope.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en los boletos`);
    return el;
  };
  const tickets: Ticket[] = [...creds.querySelectorAll<HTMLElement>('.creds-stubs > .hl')].map((el) => ({
    el,
    sheet: need('.hl-ticket', el),
    cast: need('.hl-cast', el),
    down: false,
  }));
  const pass = need('.pass');
  const lower = need('.cr-punch[data-piece="punch-lo"]');
  const upper = need('.cr-punch[data-piece="punch-up"]');
  const shades = [lower, upper].map((half) => need('.bn-shadow', half));
  const chads = [...creds.querySelectorAll<HTMLElement>('.cr-chad')];
  const tap = initTap([lower, upper], () => {
    const u = mix(plan.from, plan.to, st.t);
    placePunch(u);
    if (u > 0) placeChads(u);
  });

  const st = { t: 0 };
  let plan: Plan;
  let width = 1;
  let side = 0;

  // ------------------------------------------------------------- Medidas (solo al refrescar)
  function measure() {
    const left = creds.getBoundingClientRect().left;
    const page = document.documentElement.clientWidth;
    const homes = tickets.map(({ el }): Home => {
      const css = getComputedStyle(el);
      // El origen del giro es el centro del hueco.
      const [ox, oy] = css.transformOrigin.split(' ').map(parseFloat);
      return { x: el.offsetLeft + ox, y: el.offsetTop + oy, r: parseFloat(css.getPropertyValue('--r')) || 0 };
    });
    const big = tickets[0].el;
    const edge = big.offsetLeft + big.offsetWidth - homes[0].x;
    width = lower.offsetWidth;
    const handles = (PUNCH.end - PUNCH.die.x) * width;
    const r = parseFloat(getComputedStyle(lower).getPropertyValue('--tilt')) || 0;
    const reach = arm(r, width);
    const rest = {
      x: lower.offsetLeft + PUNCH.pivot.x * width - reach.x,
      y: lower.offsetTop + PUNCH.pivot.y * width * PUNCH.ratio - reach.y,
      r,
    };
    const beside = pass.offsetLeft > big.offsetLeft + big.offsetWidth;
    const column = tickets[1].el.offsetLeft === tickets[2].el.offsetLeft;
    const fits = beside ? pass.offsetLeft - CLEAR - handles : page - left - handles;
    const bite = {
      x: Math.min(homes[0].x, column ? Math.max(creds.clientWidth * MIDDLE, fits) : fits),
      y: homes[0].y,
    };
    const tip = (PUNCH.die.x - PUNCH.tip) * width;
    plan = planDeal({
      homes,
      bite,
      rest,
      chads: chads.map((c) => ({ x: c.offsetLeft + c.offsetWidth / 2, y: c.offsetTop + c.offsetHeight / 2 })),
      column,
      beside,
      hideLeft: left + bite.x + edge + HIDDEN,
      hideRight: page - left - Math.min(bite.x, rest.x) + tip + HIDDEN,
      view: window.innerHeight,
    });
  }

  // ------------------------------------------------------------- Dibujo
  function placeTicket(t: Ticket, i: number, u: number) {
    const pose = ticketPose(plan, i, u);
    if (pose.down !== t.down) {
      t.down = pose.down;
      t.el.classList.toggle('is-down', t.down);
      // En su lugar manda el CSS: así responde al puntero.
      if (t.down) {
        t.el.style.transform = t.cast.style.transform = t.cast.style.opacity = '';
        t.sheet.style.removeProperty('--fold');
      }
    }
    if (t.down) return;
    const home = plan.homes[i];
    t.el.style.transform = `translate3d(${px(pose.x - home.x)},${px(pose.y - home.y)},0) rotate(${pose.r.toFixed(2)}deg) scale(${(1 + pose.lift * GROW).toFixed(4)})`;
    t.cast.style.transform = `translate3d(${px(SHADOW.x * pose.lift)},${px(SHADOW.y * pose.lift)},0)`;
    t.cast.style.opacity = (pose.cast * (1 - 0.42 * pose.lift)).toFixed(3);
    t.sheet.style.setProperty('--fold', (-pose.fold / FOLD).toFixed(3));
  }
  function placePunch(u: number) {
    const pose = punchPose(plan, u);
    const at = punchDraw(pose, plan.rest, width);
    const grow = 1 + pose.lift * GROW * 0.7;
    const hand = Math.min(tap.squeeze, 1 - pose.squeeze);
    const turn = { lower: at.lower + TAP_GRIP * hand, upper: at.upper + (TAP_GRIP - PUNCH.bite) * hand };
    lower.style.transform = `translate3d(${px(at.x)},${px(at.y)},0) rotate(${turn.lower.toFixed(2)}deg) scale(${grow.toFixed(4)})`;
    upper.style.transform = `translate3d(${px(at.x)},${px(at.y)},0) rotate(${turn.upper.toFixed(2)}deg) scale(${grow.toFixed(4)})`;
    for (const shade of shades) {
      shade.style.transform = `translate3d(${px(TOOL_SHADOW.x * pose.lift)},${px(TOOL_SHADOW.y * pose.lift)},0)`;
      shade.style.opacity = (0.8 - 0.32 * pose.lift).toFixed(3);
    }
    if (!plan.beside) return;
    // De qué lado del gafete va: al cruzarlo por debajo, lo mueve.
    const now = pose.x > (plan.bite.x + plan.rest.x) / 2 ? 1 : -1;
    if (side && now !== side) onBrush?.(now);
    side = now;
  }
  function placeChads(u: number) {
    chads.forEach((el, i) => {
      const { x, y, r, size } = chadPose(plan, i, u);
      const spot = plan.chads[i];
      const up = tap.hop < 1 ? chadHop(plan, i, tap.hop) : 0;
      el.style.transform = `translate3d(${px(x - spot.x)},${px(y - spot.y - up)},0) rotate(${r.toFixed(0)}deg) scale(${size.toFixed(3)})`;
    });
  }
  function place() {
    const u = mix(plan.from, plan.to, st.t);
    creds.classList.toggle('is-punched', u > 0);
    tickets.forEach((t, i) => placeTicket(t, i, u));
    placePunch(u);
    if (u > 0) placeChads(u);
  }

  measure();
  creds.classList.add('is-live');
  const tween = gsap.to(st, {
    t: 1,
    ease: 'none',
    onUpdate: place,
    scrollTrigger: {
      trigger: creds,
      start: () => `top+=${plan.bite.y + plan.from} ${BITE_AT * 100}%`,
      end: () => `+=${plan.to - plan.from}`,
      scrub: 0.35,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: place,
      onToggle: (self) => creds.classList.toggle('is-dealing', self.isActive),
    },
  });
  place();

  return () => {
    tap.destroy();
    tween.scrollTrigger?.kill();
    tween.kill();
    creds.classList.remove('is-live', 'is-punched', 'is-dealing');
    for (const { el, sheet, cast } of tickets) {
      el.classList.remove('is-down');
      el.style.transform = cast.style.transform = cast.style.opacity = '';
      sheet.style.removeProperty('--fold');
    }
    for (const el of [lower, upper, ...chads]) el.style.transform = '';
    for (const shade of shades) shade.style.transform = shade.style.opacity = '';
  };
}
