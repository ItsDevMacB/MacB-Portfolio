// «Caos»: al pasar el mouse, tocar o dar Enter, las letras se sueltan como recortes de revista, cambian de lugar y se
// vuelven a acomodar. Al terminar asoma una nota que estaba metida detrás de la palabra.
// Sin movimiento solo sale la nota. El botón va encima de la palabra porque la frase se lee completa en el h1.
import gsap from 'gsap';
import { splitLetters } from '../eraser';

export interface ChaosOptions {
  /** ¿Se puede animar? Depende de las preferencias. */
  moves: () => boolean;
  /** Se llama al abrir con clic o teclado, para leer la nota en voz alta. */
  onOpen: () => void;
}

/** Papel y tinta de cada letra suelta. */
const CHIPS = [
  ['var(--mus)', 'var(--ink)'],
  ['var(--ink)', 'var(--sheet)'],
  ['var(--car)', '#fff'],
  ['var(--pas)', 'var(--ink)'],
  ['var(--ter)', 'var(--ink)'],
] as const;

/**
 * A qué lugar brinca cada letra, según el largo de la palabra. En español las paradas también son palabras: cosa y saco.
 */
const SHUFFLES: Record<number, number[][]> = {
  4: [
    [0, 3, 1, 2],
    [2, 1, 3, 0],
  ],
  5: [
    [2, 4, 0, 1, 3],
    [4, 2, 1, 3, 0],
  ],
};
/** Lo que la nota queda metida debajo del recorte. */
const TUCK = 28;
const EDGE = 12;
/** Tiempo de gracia al salir con el mouse: alcanza para llegar a leer la nota sin que se esconda. */
const LINGER = 420;

/** Regresa cómo cerrar la nota desde afuera (la frase se va cuando la hoja sube). */
export function initChaos(root: HTMLElement, { moves, onOpen }: ChaosOptions): () => void {
  const hero = root.querySelector<HTMLElement>('.hero');
  const say = root.querySelector<HTMLElement>('.hero-say');
  const word = root.querySelector<HTMLElement>('.phrase .w.is-it');
  const btn = root.querySelector<HTMLButtonElement>('.ch-btn');
  const slot = root.querySelector<HTMLElement>('.ch-slot');
  const note = root.querySelector<HTMLElement>('.ch-note');
  const phrase = root.querySelector<HTMLElement>('.phrase');
  const lamp = root.querySelector<HTMLElement>('.hero-lamp');
  const text = word?.querySelector<HTMLElement>('.txt');
  if (!hero || !say || !word || !btn || !slot || !note || !phrase || !text) return () => {};

  // La nota va adentro de la frase: solo así puede salir por detrás de «caos» y pasar por delante de los demás recortes. En inglés
  // la palabra va en el segundo renglón, y desde afuera quedaba tapada por los de arriba.
  phrase.append(slot);

  const letters = splitLetters([text]) as HTMLElement[];
  let run: gsap.core.Timeline | null = null;
  let over = false;
  let pinned = false;
  let open = false;
  let timer = 0;

  /** El botón calca la palabra y la nota se cuelga de su orilla de arriba (o de abajo, si arriba no cabe). */
  function place() {
    const [px, py] = [phrase!.offsetLeft - phrase!.offsetWidth / 2, phrase!.offsetTop - phrase!.offsetHeight / 2];
    const left = px + word!.offsetLeft;
    const top = py + word!.offsetTop;
    const { offsetWidth: w, offsetHeight: h } = word!;
    Object.assign(btn!.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
    btn!.style.rotate = getComputedStyle(word!).rotate;
    const nav = parseFloat(getComputedStyle(hero!).getPropertyValue('--nav-h')) || 0;
    // Arriba y abajo no mide lo mismo de ancho: se decide siempre con la medida de arriba.
    slot!.classList.remove('is-below');
    const below = top + TUCK - note!.offsetHeight < nav + 6;
    slot!.classList.toggle('is-below', below);
    const x = left + w * 0.5 - note!.offsetWidth * 0.42;
    // Arriba, además, no se mete debajo de la lámpara.
    const room = hero!.clientWidth - (below ? 0 : (lamp?.offsetWidth ?? 0)) - note!.offsetWidth - EDGE;
    slot!.style.left = `${(Math.max(EDGE, Math.min(room, x)) - px).toFixed(0)}px`;
    slot!.style.top = `${((below ? top + h - 6 : top + TUCK - note!.offsetHeight) - py).toFixed(0)}px`;
  }

  function show() {
    if (open) return;
    open = true;
    place();
    btn!.setAttribute('aria-expanded', 'true');
    say!.classList.add('is-noting');
    note!.classList.add('is-out');
    const from = slot!.classList.contains('is-below') ? -106 : 106;
    if (moves())
      gsap.fromTo(note, { yPercent: from }, { yPercent: 0, duration: 0.52, ease: 'back.out(1.25)', overwrite: true });
    else gsap.set(note, { yPercent: 0 });
  }
  function hide() {
    window.clearTimeout(timer);
    if (!open) return;
    open = pinned = false;
    btn!.setAttribute('aria-expanded', 'false');
    const done = () => {
      note!.classList.remove('is-out');
      say!.classList.remove('is-noting');
    };
    if (!moves()) return done();
    const to = slot!.classList.contains('is-below') ? -106 : 106;
    gsap.to(note, { yPercent: to, duration: 0.24, ease: 'power2.in', overwrite: true, onComplete: done });
  }

  /** Centro de cada letra si la palabra se escribiera en ese orden, medido desde su lugar original. */
  function shifts(order: number[]): number[] {
    const wide = letters.map((l) => l.offsetWidth);
    const home = letters.map((l) => l.offsetLeft + l.offsetWidth / 2);
    const start = letters[0].offsetLeft;
    const out: number[] = [];
    let x = start;
    for (let k = 0; k < letters.length; k++) {
      const i = order.indexOf(k);
      out[i] = x + wide[i] / 2 - home[i];
      x += wide[i];
    }
    return out;
  }

  function scramble(then: () => void) {
    if (run) return;
    const em = parseFloat(getComputedStyle(text!).fontSize);
    const rnd = gsap.utils.random;
    letters.forEach((l, i) => {
      const [paper, ink] = CHIPS[i % CHIPS.length];
      l.style.setProperty('--chip', paper);
      l.style.setProperty('--chip-ink', ink);
    });
    run = gsap.timeline({
      onComplete: () => {
        run = null;
        then();
      },
    });
    // Se despegan de la palabra.
    letters.forEach((l, i) => {
      run!
        .call(() => l.classList.add('is-chip'), [], i * 0.045)
        .fromTo(
          l,
          { scale: 1 },
          { scale: 1.1, y: -em * rnd(0.05, 0.16), rotation: rnd(-14, 14), duration: 0.16, ease: 'back.out(2.4)' },
          i * 0.045,
        );
    });
    // Brincan de lugar; unas pasan por arriba y otras por abajo para no atravesarse.
    (SHUFFLES[letters.length] ?? []).forEach((order, n) => {
      const at = 0.3 + n * 0.46;
      shifts(order).forEach((x, i) => {
        const arc = em * rnd(0.22, 0.42) * ((i + n) % 2 ? -1 : 0.7);
        run!
          .to(letters[i], { x, rotation: rnd(-20, 20), duration: 0.36, ease: 'power2.inOut' }, at + i * 0.018)
          .to(letters[i], { y: arc, duration: 0.18, ease: 'power2.out' }, at + i * 0.018)
          .to(letters[i], { y: em * rnd(-0.06, 0.08), duration: 0.18, ease: 'power2.in' }, at + 0.18 + i * 0.018);
      });
    });
    // Y todo se acomoda, letra por letra.
    const back = run.duration() + 0.12;
    letters.forEach((el, i) => {
      run!
        .to(el, { x: 0, y: 0, rotation: 0, scale: 1, duration: 0.4, ease: 'back.out(1.5)' }, back + i * 0.06)
        .call(() => el.classList.remove('is-chip'), [], back + i * 0.06 + 0.26)
        .set(el, { clearProps: 'transform' }, back + i * 0.06 + 0.41);
    });
  }

  btn.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    over = true;
    window.clearTimeout(timer);
    if (open) return;
    if (moves()) scramble(() => (over || pinned) && show());
    else show();
  });
  const leave = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    over = false;
    window.clearTimeout(timer);
    if (!pinned) timer = window.setTimeout(hide, LINGER);
  };
  btn.addEventListener('pointerleave', leave);
  note.addEventListener('pointerenter', () => {
    over = true;
    window.clearTimeout(timer);
  });
  note.addEventListener('pointerleave', leave);
  btn.addEventListener('click', () => {
    if (open && pinned) return hide();
    pinned = true;
    onOpen();
    if (open) return;
    if (moves()) scramble(show);
    // Si ya se estaban acomodando, la nota sale al terminar (pinned queda puesto).
    if (!run) show();
  });
  btn.addEventListener('blur', () => pinned && hide());
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open) hide();
  });
  document.addEventListener('pointerdown', (e) => {
    if (open && pinned && !btn.contains(e.target as Node) && !note.contains(e.target as Node)) hide();
  });

  new ResizeObserver(place).observe(phrase);
  void document.fonts?.ready.then(place);
  place();
  btn.hidden = false;
  return hide;
}
