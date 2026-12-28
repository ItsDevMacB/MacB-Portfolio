// «Dicen que soy…»: los tres mensajes llegan con tu scroll y al regresar se deshacen igual. La hoja de Omar y la consola de Carlos
// vuelan y se asientan; la lata de Mauricio rueda y va soltando su nota. Los detalles de cada uno son CSS (testimonials.css).
import gsap from 'gsap';
import { makeCan, type Can } from './can';

/** Desde dónde vuela cada una. */
const FLIGHTS: Record<string, gsap.TweenVars> = {
  '.sd--omar': { xPercent: -22, y: -60, rotationX: 38, rotationY: -26, rotation: -10 },
  '.sd--carlos': { xPercent: 24, y: -50, rotationX: 34, rotationY: 28, rotation: 11 },
};
const LANDED = { xPercent: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotation: 0 };
/** Parte del recorrido en la que el papel ya toca la mesa y empiezan sus detalles. */
const TOUCH = 0.86;
/** El detalle de cada quien: qué botón, qué clase prende y cuánto dura (ms). */
const POKES = [
  ['.om-plate', 'is-rep', 1600],
  ['.ml-can', 'is-open', 2400],
  ['.gb-a', 'is-boom', 3450],
] as const;

/** Al picarle al disco, a la lata o al botón A. Funciona también sin movimiento. */
export function initPokes(board: HTMLElement): () => void {
  const timers = new Set<number>();
  const drops = POKES.map(([selector, on, ms]) => {
    const button = board.querySelector<HTMLElement>(selector);
    const note = button?.closest('.sd');
    if (!button || !note) return () => undefined;
    const poke = () => {
      if (note.classList.contains(on)) return;
      note.classList.add(on);
      const timer = window.setTimeout(() => {
        note.classList.remove(on);
        timers.delete(timer);
      }, ms);
      timers.add(timer);
    };
    button.addEventListener('click', poke);
    return () => {
      button.removeEventListener('click', poke);
      note.classList.remove(on);
    };
  });
  return () => {
    for (const timer of timers) clearTimeout(timer);
    for (const drop of drops) drop();
  };
}

function scrub(note: HTMLElement, end: string): gsap.core.Timeline {
  note.classList.add('is-air');
  return gsap.timeline({
    defaults: { ease: 'power1.inOut', duration: 1 },
    scrollTrigger: { trigger: note, start: 'top 102%', end, scrub: 0.45 },
    onUpdate() {
      note.classList.toggle('is-in', this.progress() > TOUCH);
    },
  });
}

/** La nota se va viendo detrás de la lata, que rueda hacia abajo hasta su lugar. */
function roll(note: HTMLElement): { play: gsap.core.Timeline; dispose(): void } {
  const need = <T extends HTMLElement>(selector: string) => {
    const el = note.querySelector<T>(selector);
    if (!el) throw new Error(`Falta ${selector} en la nota de la lata`);
    return el;
  };
  const [sheet, cast, holder, body] = [need('.ml-note'), need('.sd-cast'), need('.ml-can'), need('.ml-body')];
  const travel = holder.offsetTop + holder.offsetHeight * 0.2;
  const state = { left: travel, rock: 0 };
  let can: Can | null = null;
  let alive = true;
  const render = () => {
    holder.style.transform = `translate3d(0,${(-state.left).toFixed(2)}px,0)`;
    const cut = `inset(-60px -60px ${Math.max(0, state.left + holder.offsetHeight * 0.18).toFixed(1)}px -60px)`;
    sheet.style.clipPath = state.left < 0.5 ? '' : cut;
    cast.style.clipPath = sheet.style.clipPath;
    can?.turn((state.left + state.rock) / can.radius);
  };
  const play = scrub(note, 'top 54%').to(state, { left: 0, ease: 'power1.out', onUpdate: render }, 0);
  // Al llegar se mece un poco, como cualquier cosa redonda.
  const settle = gsap
    .timeline({ paused: true })
    .fromTo(
      state,
      { rock: -26 },
      { rock: 0, duration: 1.1, ease: 'elastic.out(1, 0.42)', onUpdate: render, immediateRender: false },
    );
  let down = false;
  const land = () => {
    const now = play.progress() > 0.97;
    if (now !== down) {
      down = now;
      if (now) settle.restart();
      else settle.pause(0);
    }
  };
  play.eventCallback('onUpdate', () => {
    note.classList.toggle('is-in', play.progress() > TOUCH);
    land();
  });
  render();
  makeCan(body)
    .then((made) => {
      if (!alive) return made.dispose();
      can = made;
      render();
    })
    .catch((error: unknown) => console.error('La lata se quedó sin girar', error));
  return {
    play,
    dispose() {
      alive = false;
      settle.kill();
      can?.dispose();
      holder.style.transform = '';
      sheet.style.clipPath = '';
      cast.style.clipPath = '';
    },
  };
}

export function initSaid(board: HTMLElement): () => void {
  const flights = Object.entries(FLIGHTS).flatMap(([selector, from]) => {
    const note = board.querySelector<HTMLElement>(selector);
    if (!note) return [];
    return scrub(note, 'top 60%')
      .fromTo(note.querySelector('.sd-paper'), { ...from, z: 250, transformPerspective: 1200 }, LANDED)
      .fromTo(
        note.querySelector('.sd-cast'),
        { x: -70, y: 110, scale: 0.86, opacity: 0.3 },
        { x: 0, y: 0, scale: 1, opacity: 1 },
        0,
      );
  });
  const mau = board.querySelector<HTMLElement>('.sd--mau');
  const rolled = mau ? roll(mau) : null;
  return () => {
    for (const flight of rolled ? [...flights, rolled.play] : flights) {
      flight.scrollTrigger?.kill();
      flight.revert();
    }
    rolled?.dispose();
    for (const note of board.querySelectorAll('.sd')) note.classList.remove('is-air', 'is-in');
  };
}
