// Notas dobladas de Preguntas. Al picarle a una se desdobla como acordeón, en 3D: tiras copiadas de la hoja que se abren en zigzag y al
// final dejan ver la hoja de verdad. Solo hay una abierta: la otra se dobla a la vez y las demás se recorren al mismo paso.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { px } from '../moment/ease';

interface Fan {
  note: HTMLElement;
  leaf: HTMLElement;
  box: HTMLElement;
  slats: HTMLElement[];
  high: number;
  opens: boolean;
}

const OPEN = 0.62;
const CLOSE = 0.36;
/** Alto aproximado de cada tira (px) y ángulo con el que están dobladas: de canto, para que al terminar nada brinque. */
const SLAT = 34;
const FOLDED = Math.PI / 2;

const button = (note: Element): HTMLButtonElement | null => note.querySelector('.nf-btn');
const isOpen = (note: Element): boolean => button(note)?.getAttribute('aria-expanded') === 'true';
function mark(note: Element, open: boolean): void {
  button(note)?.setAttribute('aria-expanded', String(open));
  const more = note.querySelector<HTMLElement>('.nf-more');
  if (more) more.hidden = !open;
}

let running: { tl: gsap.core.Tween; end: () => void } | null = null;
/** Alguien ya abrió o cerró una: el scroll deja de hacerlo por su cuenta. */
let touched = false;

/** Copia la hoja en tiras. Las copias no se leen ni se enfocan. */
function makeFan(note: HTMLElement, opens: boolean): Fan | null {
  const leaf = note.querySelector<HTMLElement>('.nf-leaf');
  const more = note.querySelector<HTMLElement>('.nf-more');
  if (!leaf || !more) return null;
  const high = leaf.offsetHeight;
  const n = Math.max(2, Math.round(high / SLAT));
  const each = high / n;
  const box = document.createElement('div');
  box.className = 'nf-fan';
  box.setAttribute('aria-hidden', 'true');
  box.style.top = px(more.offsetTop);
  const slats = Array.from({ length: n }, (_, i) => {
    const slat = document.createElement('div');
    slat.className = 'nf-slat';
    // Medio px de más: que no se vea la rendija entre tira y tira.
    slat.style.height = px(each + 0.6);
    const copy = leaf.cloneNode(true) as HTMLElement;
    copy.style.marginTop = px(-each * i);
    slat.append(copy);
    box.append(slat);
    return slat;
  });
  note.append(box);
  return { note, leaf, box, slats, high, opens };
}

/** Pone las tiras a cierto ángulo: una hacia quien mira y la siguiente de regreso. Regresa el alto que ocupan. */
function bend({ box, slats, high }: Fan, turn: number): number {
  const each = high / slats.length;
  const run = Math.cos(turn) * each;
  const rise = Math.sin(turn);
  slats.forEach((slat, i) => {
    const down = i % 2 === 0;
    slat.style.transform = `translate3d(0, ${px(run * i)}, ${px(down ? 0 : rise * each)}) rotateX(${(down ? turn : -turn).toFixed(4)}rad)`;
    // La que mira hacia arriba agarra luz; la otra queda en sombra.
    slat.style.setProperty(
      '--shade',
      down ? `rgb(255 255 255 / ${(rise * 0.34).toFixed(3)})` : `rgb(27 26 24 / ${(rise * 0.42).toFixed(3)})`,
    );
  });
  // La caja lleva la sombra del papel; doblado por completo ya no se asoma nada.
  const tall = run * slats.length;
  box.style.height = px(tall);
  box.style.visibility = turn >= FOLDED ? 'hidden' : '';
  return tall;
}

/** Abre o cierra una nota. `settled` corre cuando ya nada se mueve (el tablero pudo cambiar de alto). */
export function toggleNote(note: HTMLElement, { moves, settled }: { moves: boolean; settled: () => void }): void {
  const list = note.closest<HTMLElement>('.nf-list');
  if (!list) return;
  running?.end();
  const notes = Array.from(list.querySelectorAll<HTMLElement>('.nf'));
  const opens = !isOpen(note);
  const other = notes.find((n) => n !== note && isOpen(n));

  if (!moves) {
    if (other) mark(other, false);
    mark(note, opens);
    return settled();
  }

  const closing = opens ? other : note;
  // La que se cierra se copia antes de quitarla; la que se abre, ya puesta en su lugar.
  const shut = closing ? makeFan(closing, false) : null;
  if (closing) mark(closing, false);
  if (opens) mark(note, true);
  const show = opens ? makeFan(note, true) : null;
  if (show) show.leaf.style.visibility = 'hidden';
  const at = (fan: Fan | null): number => (fan ? notes.indexOf(fan.note) : Infinity);
  const [showAt, shutAt] = [at(show), at(shut)];

  const st = { p: 0 };
  const draw = (): void => {
    const grown = show ? bend(show, FOLDED * (1 - st.p)) - show.high : 0;
    const left = shut ? bend(shut, FOLDED * Math.min(1, st.p * (show ? OPEN / CLOSE : 1))) : 0;
    notes.forEach((n, i) => {
      const y = (i > showAt ? grown : 0) + (i > shutAt ? left : 0);
      n.style.transform = y ? `translateY(${px(y)})` : '';
    });
  };
  const end = (): void => {
    running = null;
    tl.kill();
    for (const fan of [show, shut]) fan?.box.remove();
    if (show) show.leaf.style.visibility = '';
    for (const n of notes) n.style.transform = '';
    settled();
  };
  const tl = gsap.to(st, {
    p: 1,
    duration: show ? OPEN : CLOSE,
    ease: show ? 'power2.out' : 'power2.inOut',
    onUpdate: draw,
    onComplete: end,
  });
  running = { tl, end };
  draw();
}

/** La persona le picó a una nota. */
export function pickNote(note: HTMLElement, options: { moves: boolean; settled: () => void }): void {
  touched = true;
  toggleNote(note, options);
}

/**
 * Con movimiento, la primera nota llega doblada y se abre sola al bajar, para que se note que se abren. Si la persona regresa sin haber
 * tocado ninguna, se vuelve a doblar.
 */
export function initNotes(list: HTMLElement, settled: () => void): () => void {
  const first = list.querySelector<HTMLElement>('.nf');
  if (!first || touched) return () => undefined;
  const set = (open: boolean): void => {
    if (!touched && isOpen(first) !== open) toggleNote(first, { moves: true, settled });
  };
  if (list.getBoundingClientRect().top > window.innerHeight * 0.6 && isOpen(first)) {
    mark(first, false);
    settled();
  }
  const watch = ScrollTrigger.create({
    trigger: first,
    start: 'top 56%',
    onEnter: () => set(true),
    onLeaveBack: () => set(false),
  });
  return () => {
    watch.kill();
    running?.end();
    if (!touched) mark(first, true);
  };
}
