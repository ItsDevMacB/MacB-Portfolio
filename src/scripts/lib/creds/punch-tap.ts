// La perforadora también responde a la mano: con el puntero encima se cierra apenas y al picarle muerde. Con el golpe, los
// confetis de alrededor brincan en la mesa (deal-pose.ts). Es un juguete: no hace nada más, por eso no lleva foco.
import gsap from 'gsap';

export interface Tap {
  /** Cuánto la aprieta la mano: 0 suelta, 1 cerrada. Al soltarla, el resorte la abre un poco de más. */
  readonly squeeze: number;
  /** El brinco de los confetis: 0 recién golpeados, 1 quietos. */
  readonly hop: number;
  destroy: () => void;
}

/** Lo que se cierra con el puntero encima: avisa que responde. */
const READY = 0.22;
const CLOSE = { duration: 0.09, ease: 'power2.in' } as const;
const OPEN = { duration: 0.26, ease: 'back.out(2.2)' } as const;
const NEAR = { duration: 0.16, ease: 'power2.out' } as const;
const HOP = 0.38;

export function initTap(halves: HTMLElement[], draw: () => void): Tap {
  const st = { squeeze: 0, hop: 1 };
  const off = new AbortController();
  let held = false;
  let over = false;
  /** Un toque corto también cierra completo: mientras cierra, nada la abre. */
  let closing = false;

  const to = (squeeze: number, how: gsap.TweenVars) =>
    gsap.to(st, { squeeze, ...how, overwrite: 'auto', onUpdate: draw });
  const settle = (how: gsap.TweenVars) => {
    if (!held && !closing) to(over ? READY : 0, how);
  };

  function press() {
    held = closing = true;
    to(1, {
      ...CLOSE,
      onComplete() {
        closing = false;
        gsap.fromTo(st, { hop: 0 }, { hop: 1, duration: HOP, ease: 'none', overwrite: 'auto', onUpdate: draw });
        settle(OPEN);
      },
    });
  }
  function release() {
    held = false;
    settle(OPEN);
  }

  for (const half of halves) {
    const on = <K extends keyof HTMLElementEventMap>(type: K, run: (e: HTMLElementEventMap[K]) => void) =>
      half.addEventListener(type, run, { signal: off.signal });
    on('pointerdown', (e) => {
      if (e.button === 0) press();
    });
    on('pointerup', () => held && release());
    on('pointercancel', () => held && release());
    on('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      over = true;
      settle(NEAR);
    });
    // Con el dedo, soltar también cuenta como salir.
    on('pointerleave', () => {
      over = false;
      if (held) release();
      else settle(NEAR);
    });
  }

  return {
    get squeeze() {
      return st.squeeze;
    },
    get hop() {
      return st.hop;
    },
    destroy() {
      off.abort();
      gsap.killTweensOf(st);
    },
  };
}
