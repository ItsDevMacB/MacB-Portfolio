// El sol (MENTE) y la luna (ALMA) que cuelgan del marco del teatro. Subir, bajar y caer son transiciones de splash.css;
// aquí están los empujones: cada uno es una oscilación que se va apagando y, si llega otro a la mitad, se suman.
import type { Theme } from '../prefs';

export interface Rigs {
  /** El adorno baja a su lugar; si ya estaba colgado no pasa nada. */
  hang: (which: Theme) => void;
  /** Lo empuja: los grados que alcanza, con signo hacia donde se va primero. */
  push: (which: Theme, degrees: number) => void;
  destroy: () => void;
}

interface Swing {
  /** Lo que gira, cuánto obedece al empujón y cuánto tarda en ir y volver (la etiqueta es más ligera y va más rápido). */
  el: HTMLElement;
  gain: number;
  period: number;
}

const SECONDS = 4.4;
const FADE = 0.95;
const FRAMES = 72;
/** Entre un empujón con el puntero y el siguiente. */
const REST = 260;

export function createRigs(splash: HTMLElement, moves: () => boolean): Rigs {
  const orbs = (['mind', 'soul'] as const).map((which) => {
    const el = splash.querySelector<HTMLElement>(`.tpick--${which}`);
    if (!el) throw new Error(`Falta .tpick--${which} en el splash`);
    const part = (sel: string) => el.querySelector<HTMLElement>(sel)!;
    const swings: Swing[] = [
      { el: part('.tp-kick'), gain: 1, period: 1.7 },
      { el: part('.tp-tagkick'), gain: -1.6, period: 1.05 },
    ];
    return { which, el, swings, pushes: [] as { at: number; force: number }[], last: 0 };
  });
  const find = (which: Theme) => orbs.find((o) => o.which === which)!;

  function push(which: Theme, degrees: number) {
    if (!moves()) return;
    const orb = find(which);
    const now = performance.now() / 1000;
    orb.pushes = [...orb.pushes.filter((p) => now - p.at < SECONDS), { at: now, force: degrees }];
    for (const { el, gain, period } of orb.swings) {
      const angle = (t: number) =>
        orb.pushes.reduce((sum, p) => {
          const age = now + t - p.at;
          return sum + p.force * gain * Math.exp(-FADE * age) * Math.sin((age * 2 * Math.PI) / period);
        }, 0);
      const frames = Array.from({ length: FRAMES + 1 }, (_, i) => ({
        rotate: `${angle((i / FRAMES) * SECONDS).toFixed(3)}deg`,
      }));
      el.getAnimations().forEach((a) => a.cancel());
      el.animate(frames, SECONDS * 1000);
    }
  }

  const clear = orbs.map((orb) => {
    const onEnter = (e: PointerEvent) => {
      const now = performance.now();
      if (e.pointerType !== 'mouse' || now - orb.last < REST) return;
      orb.last = now;
      // Hacia donde iba el puntero; si entró casi derecho, hacia el lado contrario de donde lo tocó.
      const box = orb.el.getBoundingClientRect();
      const way = Math.abs(e.movementX) > 1 ? -e.movementX : e.clientX - (box.left + box.width / 2);
      push(orb.which, Math.sign(way || 1) * Math.min(7, 3.2 + Math.abs(e.movementX) * 0.16));
    };
    orb.el.addEventListener('pointerenter', onEnter);
    return () => orb.el.removeEventListener('pointerenter', onEnter);
  });

  return {
    hang(which) {
      const { classList } = find(which).el;
      if (classList.contains('is-hung')) return;
      classList.add('is-hung');
      push(which, which === 'mind' ? 3.4 : -3.4);
    },
    push,
    destroy() {
      clear.forEach((off) => off());
      orbs.forEach((orb) => orb.swings.forEach(({ el }) => el.getAnimations().forEach((a) => a.cancel())));
    },
  };
}
