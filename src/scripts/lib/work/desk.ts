import gsap from 'gsap';
import type { SheetTimes } from './sheet';
import { all, FLIPS, T, tilts } from './shared';

/**
 * El escritorio cuenta lo que la hoja no dice. Sus piezas están quietas sobre la mesa y solo cambian durante una
 * vuelta de hoja o junto a su capa:
 * - el pegamento llega tapado; al abrir la agenda salta la tapa y la barra sube a clics;
 * - el block de post-its: en cada vuelta se arranca el de arriba y en el de abajo se dibuja la marca del proyecto;
 * - el abanico aparta la muestra del proyecto que se va (gira sobre su remache) antes del cambio de pestaña;
 * - el sacapuntas suelta virutas mientras el lápiz se saca punta (el lápiz mismo va en makePencil);
 * - las tijeras dan dos tijeretazos y caen los recortes que sobran, con la receta de los recortes de la hoja;
 * - la planilla suelta cada sticker en el mismo cuadro en que se pega en la hoja.
 * Todo va en el timeline de la agenda (scrub): al subir se deshace.
 */
export function buildDesk(tl: gsap.core.Timeline, work: HTMLElement, at: SheetTimes[]): void {
  const q = <E extends Element = HTMLElement>(sel: string) => all<E>(work, `.wk-desk ${sel}`);
  const chips = q('.wd-chip');
  const blades = q('.wd-blade');
  const notes = q('.wd-pn');
  const cap = q('.wd-glue-cap');
  const glue = q('.wd-glue-bar');
  // La barra mide lo que su caja; los brincos de la tapa van en partes de ella.
  const tall = cap[0]?.offsetHeight ?? 0;
  // En la vuelta i se aparta la muestra que estaba arriba (en el DOM, de abajo arriba: 3K, NoteTify, Sociograma, tapa).
  const FANOUT = [
    [3, 36],
    [2, 24],
    [1, 12],
  ] as const;
  // Cada post-it está pegado por su orilla de arriba: se arranca levantando la de abajo.
  if (notes.length) gsap.set(notes, { transformOrigin: '50% 0%', transformPerspective: 520 });

  // El pegamento se destapa mientras se abre la tapa: la tapa salta, cae acostada al lado (con un rebote) y la
  // barra sube en tres clics, como cuando la giras.
  const [a0, b0] = FLIPS[0];
  const d0 = b0 - a0;
  if (cap.length) {
    gsap.set(cap, { transformOrigin: '50% 26%' });
    tl.fromTo(
      cap,
      { x: 0, y: 0, rotation: 0 },
      { x: tall * 0.05, y: tall * -0.3, rotation: -24, duration: d0 * 0.3, ease: 'power2.out' },
      a0 + d0 * 0.1,
    )
      .to(cap, { x: tall * 0.5, y: tall * 0.42, rotation: 96, duration: d0 * 0.36, ease: 'power2.in' }, a0 + d0 * 0.4)
      .to(cap, { y: tall * 0.37, rotation: 90, duration: d0 * 0.07, ease: 'power1.out' }, a0 + d0 * 0.76)
      .to(cap, { y: tall * 0.42, rotation: 95, duration: d0 * 0.07, ease: 'power1.in' }, a0 + d0 * 0.83);
  }
  // La barra sube en tres clics, como cuando giras la perilla.
  if (glue.length) tl.fromTo(glue, { y: tall * 0.1 }, { y: 0, duration: d0 * 0.3, ease: 'steps(3)' }, a0 + d0 * 0.78);

  FLIPS.forEach(([a, b], i) => {
    const d = b - a;
    const [c, deg] = FANOUT[i];
    // Primero el abanico (mientras la hoja sube), luego cambia la pestaña y al final el post-it.
    if (chips[c])
      tl.fromTo(chips[c], { rotation: 0 }, { rotation: deg, duration: d * 0.42, ease: 'back.out(1.4)' }, a + d * 0.08);
    // Virutas: salen del sacapuntas mientras el lápiz gira dentro (makePencil, del 10 al 55 % de la vuelta).
    const shav = q(`.wd-shav[data-sheet="${i + 1}"]`);
    const lies = tilts(shav);
    if (shav.length)
      tl.fromTo(
        shav,
        { autoAlpha: 0, scale: 0.3, rotation: (n: number) => lies[n] - 90, x: -14 },
        {
          autoAlpha: 1,
          scale: 1,
          rotation: (n: number) => lies[n],
          x: 0,
          duration: d * 0.12,
          ease: 'back.out(2)',
          stagger: d * 0.09,
        },
        a + d * 0.22,
      );
    const top = notes[i];
    const under = notes[i + 1];
    if (!top || !under) return;
    // Se arranca: la orilla de abajo se levanta (el pegamento de arriba aguanta), se desprende y sale volando.
    tl.fromTo(
      top,
      { rotationX: 0, rotation: 0, xPercent: 0, yPercent: 0, autoAlpha: 1 },
      { rotationX: 42, rotation: -5, duration: d * 0.2, ease: 'power1.in' },
      a + d * 0.1,
    ).to(
      top,
      {
        rotationX: 18,
        rotation: -32,
        xPercent: 70,
        yPercent: -95,
        autoAlpha: 0,
        duration: d * 0.28,
        ease: 'power2.in',
      },
      a + d * 0.3,
    );
    // En el de abajo se dibuja la marca del proyecto: tinta, luego el relleno de marcador y los nodos que se pegan.
    const ink = all<SVGPathElement>(under, '.wd-ink');
    const fill = all(under, '.wd-fill');
    const nodes = all(under, '.wd-node');
    tl.fromTo(
      ink,
      { drawSVG: '0%' },
      { drawSVG: '100%', duration: d * 0.3, stagger: { amount: d * 0.16 }, ease: 'power1.inOut' },
      a + d * 0.5,
    );
    if (fill.length)
      tl.fromTo(
        fill,
        { autoAlpha: 0 },
        { autoAlpha: 0.88, duration: d * 0.08, ease: 'steps(2)', stagger: d * 0.03 },
        a + d * 0.86,
      );
    if (nodes.length)
      tl.fromTo(
        nodes,
        { autoAlpha: 0, scale: 1.7, transformOrigin: '50% 50%' },
        { autoAlpha: 1, scale: 1, duration: d * 0.08, ease: 'steps(2)', stagger: d * 0.03 },
        a + d * 0.84,
      );
  });

  at.forEach((t, k) => {
    const first = k === 0;
    const sheet = `[data-sheet="${k + 1}"]`;
    // Dos tijeretazos y caen los sobrantes, igual que se pegan los recortes en la hoja.
    if (blades.length)
      tl.fromTo(
        blades,
        { rotation: 0 },
        {
          rotation: (i: number) => (i ? -9 : 9),
          duration: 0.006,
          ease: 'steps(1)',
          repeat: 3,
          yoyo: true,
          immediateRender: first,
        },
        t.paper - 0.008,
      );
    const scraps = q(`.wd-scrap${sheet}`);
    if (scraps.length) {
      const r = tilts(scraps);
      tl.fromTo(
        scraps,
        { autoAlpha: 0, scale: 1.16, rotation: (i: number) => r[i] + (i % 2 ? 7 : -6), y: -12 },
        {
          autoAlpha: 1,
          scale: 1,
          rotation: (i: number) => r[i],
          y: 0,
          duration: T.paper,
          ease: 'steps(3)',
          stagger: T.paperGap,
        },
        t.paper,
      );
    }
  });

  // La planilla: cada sticker sale hacia la cámara (crece y se va) en el cuadro en que en la hoja llega desde ella.
  const peel = (k: number, t0: number, dur: number, gap: number, n: number, s: number) => {
    const els = q(`.wd-peel[data-peel="${k}"]`);
    if (els.length)
      tl.fromTo(
        els,
        { autoAlpha: 1, scale: 1, rotation: 0, y: 0 },
        {
          autoAlpha: 0,
          scale: s,
          rotation: (i: number) => (i % 2 ? 18 : -22),
          y: -10,
          duration: dur,
          ease: `steps(${n})`,
          stagger: gap,
        },
        t0,
      );
  };
  if (at[0]) peel(1, at[0].dots, 0.012, 0.01, 2, 1.7); // puntos adhesivos (como los nodos de la hoja)
  if (at[1]) peel(2, at[1].stk, T.stk, T.stkGap, 3, 1.5); // el + y el rayo (mismo orden que .nt-fab y .nt-bolt)
  if (at[2]) peel(3, at[2].stk, T.stk, T.stkGap, 3, 1.5); // la computadora y la estrellita
}
