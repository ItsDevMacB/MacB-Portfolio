// La carta en la versión viva: se levanta de la mesa, llega doblada hasta enfrente de quien la va a leer y se abre en sus dos dobleces.
// Hasta ahí es la del cuarto 3D; en ese instante la hoja de la página toma su lugar, del mismo tamaño y con la misma portada. Estilos:
// styles/corner-letter.css (.ca-fold).
import { clamp01, mix, part, smooth, type Span } from '../moment/ease';
import type { Act } from './act';
import { add, cross, frame, len, lerp, mul, pose, times, unit, type Mat4, type Vec3 } from './mat';
import { axes, type Layout, type Shot } from './rig';
import type { Sheets } from './sheets';
import type { Size } from './spots';
import { glide } from './way';

export interface LetterAct extends Act {
  /** Dónde va la carta del cuarto en ese punto. */
  placeAt(at: number): Mat4;
  /** Qué tanto es ya la hoja de la página: 0–1. */
  heldAt(at: number): number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Doblada, en cm, y qué tan arriba queda su cara (room_desk.py). */
const FOLDED = { w: 21.6, h: 11.4, high: 0.62 };
const SECONDS = { come: 1.05, open: 1.05, shut: 0.8, back: 0.9 };
/** En qué parte de la apertura gira cada tercio: primero el de arriba, que es el que tapa. */
const TOP: Span = [0, 0.68];
const LOW: Span = [0.3, 1];
/** La hoja se pasa un pelo de plana y regresa. */
const SPRING = 0.03;
/** Lo que tardan en irse la polaroid y las otras hojas antes de doblarla (corner-letter.css, .is-folded). */
const TIDY = 260;

const third = (n: number): string => `${((n * 100) / 3).toFixed(3)}%`;
const column = (m: Mat4, i: number): Vec3 => [m[i * 4], m[i * 4 + 1], m[i * 4 + 2]];

/** De un lugar a otro por una curva, sin que la hoja se deforme en el camino. */
function carried(a: Mat4, b: Mat4, t: number): Mat4 {
  const x = unit(lerp(column(a, 0), column(b, 0), t));
  const z = unit(cross(x, unit(lerp(unit(column(a, 1)), unit(column(b, 1)), t))));
  const tall = mix(len(column(a, 1)), len(column(b, 1)), t);
  // Sube de más y se adelanta: como cuando alguien la levanta y te la acerca.
  const bow = 4 * t * (1 - t);
  const at = add(lerp(column(a, 3), column(b, 3), t), [bow * -2.5, bow * -5, bow * 9]);
  const flutter = pose([0, 0, 0], [Math.sin(t * Math.PI) * 13, Math.sin(t * Math.PI * 2) * 5, 0]);
  return mul(frame(x, times(cross(z, x), tall), z, at), flutter);
}

/** Frente a la cámara, justo donde está ese cuadro de la ventana. */
function facing(shot: Shot, box: Box, size: Size): Mat4 {
  const tan = Math.tan(shot.fov / 2);
  const [right, up, ahead] = axes(shot);
  const away = (FOLDED.w * size.h) / (2 * tan * box.w);
  const x = ((2 * (box.x + box.w / 2)) / size.w - 1) * tan * (size.w / size.h) * away;
  const y = (1 - (2 * (box.y + box.h / 2)) / size.h) * tan * away;
  const at = add(shot.at, add(times(ahead, away + FOLDED.high), add(times(right, x), times(up, y))));
  // En el celular la hoja puede ser más larga que la de verdad: se estira a la par.
  const tall = box.h / box.w / (FOLDED.h / FOLDED.w);
  return frame(right, times(up, tall), times(ahead, -1), at);
}

/** Llega con un rebote chiquito. */
const settleIn = (t: number): number => smooth(t) + SPRING * Math.sin(t * Math.PI) * t * t * 2;

export function createLetter(
  root: HTMLElement,
  sheets: Sheets,
  { layout, size, eye }: { layout(): Layout; size(): Size; eye(): Shot },
): LetterAct {
  const $ = (sel: string): HTMLElement => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en la carta`);
    return el;
  };
  const [view, pile] = [$('.rn-letter'), $('.ca-pile')];
  const first = $('.ca-sheet');
  const paper = $('.ca-sheet .ca-paper');
  /** Los dos tercios que giran y la sombra de la hoja: solo existen mientras se abre o se cierra. */
  let fold: { box: HTMLElement; top: HTMLElement; low: HTMLElement; cast: HTMLElement } | null = null;
  let goal: Mat4 | null = null;

  const div = (name: string, ...inside: Node[]): HTMLElement => {
    const el = document.createElement('div');
    el.className = name;
    el.append(...inside);
    return el;
  };

  /** Un tercio de la hoja, con sus dos caras. `skip` = cuántos tercios hay arriba de él. */
  function leaf(skip: number, back: string): HTMLElement {
    const copy = paper.cloneNode(true) as HTMLElement;
    copy.style.top = `${skip * -100}%`;
    const el = div('ca-leaf', div('ca-face', copy), div(`ca-face is-back${back}`));
    el.style.top = third(skip);
    el.style.transformOrigin = skip ? '50% 0%' : '50% 100%';
    return el;
  }

  function wrap(): void {
    if (fold) return;
    const [top, low, cast] = [leaf(0, ' is-cover'), leaf(2, ''), div('ca-cast')];
    const box = div('ca-fold', cast, low, top);
    box.ariaHidden = 'true';
    first.append(box);
    pile.classList.add('is-folded');
    fold = { box, top, low, cast };
  }

  function unwrap(): void {
    fold?.box.remove();
    fold = null;
    pile.classList.remove('is-folded');
  }

  function turn(el: HTMLElement, angle: number, lift: number, isTop: boolean): number {
    el.style.transform = `translateZ(${lift.toFixed(2)}px) rotateX(${angle.toFixed(2)}deg)`;
    // Con la luz arriba a la derecha, el tercio de arriba se apaga al pasar de canto y el de abajo se enciende.
    const side = Math.sin((Math.abs(angle) * Math.PI) / 180);
    el.style.setProperty('--dim', (side * (isTop ? 0.3 : 0.16)).toFixed(3));
    return Math.max(0, Math.cos((angle * Math.PI) / 180));
  }

  /** 0 = doblada en tres, 1 = abierta. */
  function open(u: number): void {
    if (!fold) return;
    const [top, low] = [settleIn(part(u, TOP)), settleIn(part(u, LOW))];
    const up = turn(fold.top, -180 * (1 - top), 1.6 * (1 - top), true);
    const down = turn(fold.low, 180 * (1 - low), 0.8 * (1 - low), false);
    fold.cast.style.inset = `${third(1 - up)} 0 ${third(1 - down)}`;
  }

  function middle(): Box {
    const { left, top, width, height } = paper.getBoundingClientRect();
    return { x: left, y: top + height / 3, w: width, h: height / 3 };
  }

  return {
    last: 2,
    arc: [0, 0, 0],
    seconds: (at, isBack) => (at >= 1 ? (isBack ? SECONDS.shut : SECONDS.open) : isBack ? SECONDS.back : SECONDS.come),
    // Se asoma tantito a la mesa: lo que se acerca es la carta.
    shot: () => {
      const { at, yaw, pitch, fov } = layout().desk;
      return { at: add(at, [1.5, 5, 5]), yaw, pitch: pitch + 0.045, fov };
    },
    begin() {
      view.classList.add('is-open');
      view.style.opacity = '0';
      sheets.open(true);
      wrap();
      open(0);
      goal = facing(this.shot(), middle(), size());
    },
    ready: () => Promise.resolve(),
    lay(at) {
      view.style.opacity = at < 1 ? '0' : '1';
      if (at < 1) return;
      if (at < 2) wrap();
      open(at - 1);
    },
    settle: unwrap,
    async leave() {
      await sheets.rewind();
      goal = facing(this.shot(), middle(), size());
      if (fold) return;
      pile.classList.add('is-tidy');
      await new Promise((done) => setTimeout(done, TIDY));
      pile.classList.remove('is-tidy');
    },
    end() {
      unwrap();
      view.classList.remove('is-open');
      view.style.opacity = '';
    },
    placeAt(at) {
      const { letter } = layout();
      if (!goal || at <= 0) return letter;
      return at >= 1 ? facing(eye(), middle(), size()) : carried(letter, goal, glide(at));
    },
    heldAt: (at) => clamp01((at - 0.35) / 0.6),
  };
}
