// El gafete cuelga de su cinta y se columpia de verdad (pendulum.ts): lo mueven el scroll, el puntero al pasar y la mano que lo
// jala. Solo se calcula mientras se mueve; al parar se duerme.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { isCalm, MAX_ANGLE, REST, swingOn, type Forces, type Swing } from './pendulum';

export interface Pass {
  /** Un empujón, en rad/s: positivo hacia la izquierda. */
  kick: (push: number) => void;
  destroy: () => void;
}

/** Velocidad de scroll (px/s) con la que ya no se inclina más, y cuánto empuja entonces. */
const FAST = 2600;
const WIND = 2.5;
/** Lo que empuja el puntero al pasar rozando (rad/s por cada px/ms). */
const BRUSH = 0.075;
/** Antes de moverse esto (px) es un clic, no un jalón. */
const SLOP = 6;
/** La cinta casi no da de sí, y menos al empujarla hacia arriba. */
const GIVE = 26;

const clamp = (lo: number, hi: number, v: number) => Math.min(hi, Math.max(lo, v));
const deg = (rad: number) => (rad * 180) / Math.PI;

export function initPass(pass: HTMLElement): Pass {
  const need = (sel: string) => {
    const el = pass.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en el gafete`);
    return el;
  };
  const swing = need('.pass-swing');
  const strap = need('.pass-strap');
  const hang = need('.pass-hang');
  const shine = need('.pass-gloss > i');
  const off = new AbortController();
  const on = { signal: off.signal };

  let s: Swing = REST;
  let awake = false;
  let length = 1;
  let grab: { id: number; x: number; y: number; from: number; far: number; held: boolean } | null = null;
  let hold: Forces['hold'];
  let dragged = false;
  let last = { x: 0, t: 0 };

  function draw() {
    swing.style.transform = `rotate(${deg(s.a).toFixed(3)}deg)`;
    hang.style.transform = `translate3d(0,${s.pull.toFixed(2)}px,0) rotate(${deg(s.lag).toFixed(3)}deg)`;
    strap.style.transform = `scaleY(${(1 + s.pull / length).toFixed(4)})`;
    shine.style.transform = `translate3d(${(-s.a * 130).toFixed(1)}%,0,0)`;
  }
  function tick(_: number, ms: number) {
    const push = hold ? 0 : -clamp(-1, 1, trigger.getVelocity() / FAST) * WIND;
    s = swingOn(s, { push, hold }, ms / 1000);
    if (!hold && Math.abs(push) < 0.01 && isCalm(s)) {
      sleep();
      return;
    }
    draw();
  }
  function wake() {
    if (awake) return;
    awake = true;
    length = strap.offsetHeight || 1;
    pass.classList.add('is-awake');
    gsap.ticker.add(tick);
  }
  function sleep() {
    awake = false;
    s = REST;
    gsap.ticker.remove(tick);
    pass.classList.remove('is-awake');
    for (const el of [swing, hang, strap, shine]) el.style.transform = '';
  }

  const trigger = ScrollTrigger.create({
    trigger: pass,
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: wake,
    onLeave: sleep,
    onLeaveBack: sleep,
  });

  // ------------------------------------------------------------- La mano
  /** Ángulo y distancia del puntero vistos desde la cinta. */
  function reach(e: PointerEvent) {
    const box = pass.getBoundingClientRect();
    const x = e.clientX - (box.left + box.width / 2);
    const y = Math.max(24, e.clientY - box.top);
    return { a: Math.atan2(-x, y), far: Math.hypot(x, y) };
  }
  function release() {
    if (!grab) return;
    grab = null;
    hold = undefined;
    pass.classList.remove('is-held');
  }

  swing.addEventListener(
    'pointerdown',
    (e) => {
      if (grab || e.button !== 0) return;
      dragged = false;
      const { a, far } = reach(e);
      grab = { id: e.pointerId, x: e.clientX, y: e.clientY, from: a - s.a, far, held: false };
    },
    on,
  );
  swing.addEventListener(
    'pointermove',
    (e) => {
      // Soltó fuera del gafete antes de jalarlo: aquí ya no hay mano.
      if (grab?.id === e.pointerId && !e.buttons) release();
      if (grab?.id === e.pointerId) {
        if (!grab.held) {
          if (Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < SLOP) return;
          grab.held = dragged = true;
          swing.setPointerCapture(e.pointerId);
          pass.classList.add('is-held');
        }
        const { a, far } = reach(e);
        const over = far - grab.far;
        hold = {
          a: clamp(-MAX_ANGLE, MAX_ANGLE, a - grab.from),
          pull: GIVE * Math.tanh(over / (over > 0 ? 160 : 420)),
        };
        wake();
        return;
      }
      if (e.pointerType !== 'mouse') return;
      // Pasar rozando lo empuja en la misma dirección; despacio, casi nada: el enlace tiene que quedar quieto para tocarlo.
      const ms = e.timeStamp - last.t;
      const speed = ms > 0 && ms < 80 ? (e.clientX - last.x) / ms : 0;
      last = { x: e.clientX, t: e.timeStamp };
      if (Math.abs(speed) > 0.4) kick(-clamp(-3, 3, speed) * BRUSH);
    },
    on,
  );
  // Solo lo suelta el dedo que lo tiene. Y al pasar el puntero a `swing`, la pieza que tocaste avisa que lo perdió: no cuenta.
  function letGo(e: PointerEvent) {
    if (e.pointerId !== grab?.id) return;
    if (e.type === 'lostpointercapture' && e.target !== swing) return;
    release();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    swing.addEventListener(type, letGo, on);
  // Un jalón no abre el enlace (Enter sí: llega con detail 0), y el enlace no se arrastra como archivo.
  swing.addEventListener(
    'click',
    (e) => {
      if (!dragged || !e.detail) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true, signal: off.signal },
  );
  swing.addEventListener('dragstart', (e) => e.preventDefault(), on);

  function kick(push: number) {
    if (!trigger.isActive || hold) return;
    s = { ...s, w: clamp(-3.2, 3.2, s.w + push) };
    wake();
  }

  return {
    kick,
    destroy() {
      off.abort();
      release();
      trigger.kill();
      sleep();
    },
  };
}
