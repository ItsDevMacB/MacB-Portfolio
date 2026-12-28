// Trabajos: la agenda (components/home/Work.astro, styles/work*.css). Se carga al acercarse (home.ts, startWork).
//
// La agenda llega sola: cae sobre la mesa, se desliza frenando por la fricción y queda centrada (una vez, con su
// propio tiempo: no depende del scroll). Las piezas del escritorio brincan cuando cae.
// Después, un solo timeline atado al recorrido fijo (#work-track) cuenta lo demás:
//   se suelta la liga → se abre la tapa → la hoja se arma en capas (sheet.ts) → la hoja se voltea (curl.ts) → la siguiente se arma…
// Cada hoja se arma como se diseña: el lápiz se saca punta, va a la hoja y traza el boceto (pencil.ts); luego caen los recortes, los
// botones y los pines, se escriben las notas y el objeto de esa hoja hace lo suyo (props.ts, beads.ts).
// La tapa gira rígida sobre el lomo y tiene canto: mientras sube se ve su grosor. Ya volteadas, la tapa y las hojas se quedan arriba.
// Solo se animan transform, opacidad, clip-path y el trazo de los bocetos; nada lee el layout en cada cuadro (las medidas se toman al
// montar y en cada refresh de ScrollTrigger). Nunca se cambia la opacidad de una hoja entera.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { smooth } from '../smooth';
import { makeBand } from './band';
import { makeBeads } from './beads';
import { renderCurl, type Curl } from './curl';
import { buildDesk } from './desk';
import { deskShown, REST } from './fit';
import { makePencil } from './pencil';
import { makeMarker, makePawn } from './props';
import { all, BAND, FLIPS, tilts, type Prop } from './shared';
import { buildSheet, type SheetTimes } from './sheet';

/**
 * Las escenas se arman al acercarse, ya fuera del contexto de setupMotion: cada una lleva el suyo, y al soltarla se van sus animaciones
 * y sus disparadores de scroll. Si no, al cambiar una preferencia quedarían dos agendas encimadas.
 */
function inContext(work: HTMLElement, mount: () => () => void): () => void {
  let stop: () => void = () => undefined;
  const ctx = gsap.context(() => {
    stop = mount();
  });
  return () => {
    stop();
    ctx.revert();
    // GSAP pasa la inclinación del CSS (`rotate`) a su transform y al soltar no siempre la regresa: la siguiente agenda la leería en 0
    // (shared.ts, tilts) y todos los papeles quedarían derechos.
    const straight = all(work, '.wk-track [style*="rotate: none"]');
    if (straight.length) gsap.set(straight, { clearProps: 'transform' });
  };
}

/** Los objetos con oficio de cada hoja: marcatextos en NoteTify; cuentitas y peón en 3K. `redraw` corre cuando llegan las cuentitas. */
function addProps(
  pages: HTMLElement[],
  times: SheetTimes[],
  k: number,
  add: (prop: Prop | null) => void,
  redraw: () => void,
  live: () => boolean,
): void {
  const [, note, k3] = pages.slice(-3);
  const [, tNote, t3] = times.slice(-3);
  if (note && tNote) add(makeMarker(note, tNote.notes + 0.004 * k, k));
  if (!k3 || !t3) return;
  add(makePawn(k3, t3.notes + 0.006 * k, k));
  makeBeads(k3, t3.paper - 0.004 * k, t3.stk + 0.024 * k)
    .then((beads) => {
      // La escena pudo soltarse mientras cargaba la imagen.
      if (!beads || !live()) return;
      add(beads);
      redraw();
    })
    // Sin cuentitas se ve la computadora de pixeles de siempre.
    .catch((error: unknown) => console.error('Las cuentitas de 3K no cargaron', error));
}

// ==================================================================== Hojas sueltas
/**
 * Hojas sueltas (celular, texto grande): sin escena fija. Cada hoja se arma en capas mientras su dibujo cruza la
 * pantalla. Lo pegado no flota: va sobre el papel. El texto no se mueve.
 */
export const initWorkSheets = (work: HTMLElement): (() => void) => inContext(work, () => mountSheets(work));
function mountSheets(work: HTMLElement): () => void {
  let alive = true;
  const stops: (() => void)[] = [];
  all(work, '.pg:not(.pg-cover)').forEach((pg, i) => {
    const canvas = pg.querySelector<HTMLElement>('.pg-canvas');
    if (!canvas) return;
    const k = 5;
    const props: Prop[] = [];
    const render = (): void => props.forEach((prop) => prop.render(tl.time()));
    const measure = (): void => {
      props.forEach((prop) => prop.measure());
      render();
    };
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate: render,
      scrollTrigger: { trigger: canvas, start: 'top 90%', end: 'bottom 62%', scrub: 0.6, onRefresh: measure },
    });
    const times = buildSheet(tl, pg, 0, k);
    // `addProps` cuenta desde la última hoja: aquí va una sola, en su lugar de siempre.
    const pages = [pg, pg, pg].map((el, n) => (n === i ? el : document.createElement('i')));
    addProps(
      pages,
      [times, times, times],
      k,
      (prop) => prop && props.push(prop),
      measure,
      () => alive,
    );
    tl.set({}, {}, 1);
    measure();
    stops.push(() => props.forEach((prop) => prop.reset()));
  });
  return () => {
    alive = false;
    stops.forEach((stop) => stop());
  };
}

// ==================================================================== La agenda
/** Monta la agenda. Regresa cómo desmontarla. */
export const initWorkBook = (work: HTMLElement): (() => void) => inContext(work, () => mountBook(work));
function mountBook(work: HTMLElement): () => void {
  const track = work.querySelector<HTMLElement>('.wk-track');
  const pad = work.querySelector<HTMLElement>('.pad');
  if (!track || !pad) return () => undefined;
  const pages = all(pad, '.pg');
  const tabs = all(pad, '.w-tabs button');
  const face = (el: Element) => el.querySelector(':scope > .pg-front') ?? el;
  // La inclinación de la agenda en la mesa (antes de que GSAP la absorba).
  const [padR] = tilts([pad]);
  const desk = deskShown(work);
  // Las hojas que se doblan: Sociograma y NoteTify (la tapa es rígida y 3K no se voltea).
  const curls: Curl[] = [];
  pages.slice(1, FLIPS.length).forEach((pg, i) => {
    const front = pg.querySelector<HTMLElement>(':scope > .pg-front');
    const back = pg.querySelector<HTMLElement>(':scope > .pg-rev');
    const [a, b] = FLIPS[i + 1];
    const roll = pg.querySelector<HTMLElement>(':scope > .pg-roll');
    if (front && back)
      curls.push({
        pg,
        front,
        back,
        roll,
        lift: back.querySelector('.pg-lift'),
        curl: roll?.querySelector('.pg-curl') ?? null,
        cast: pg.querySelector('.pg-cast'),
        a,
        b,
        z: i + 1,
        u: -1,
      });
  });
  /** Lo que se dibuja a mano en cada cuadro: el lápiz, la liga, el marcatextos, el peón y las cuentitas. */
  const props: Prop[] = [];
  const add = (prop: Prop | null): void => {
    if (prop) props.push(prop);
  };
  let ready = false;
  let alive = true;
  let W = 0;
  let H = 0;

  // ---------------------------------------------------------------- Llegada (con su propio tiempo)
  // Alguien la avienta a la mesa: cae (aún grande, un poco en el aire), y se desliza girando hasta quedar centrada.
  // La fricción frena parejo (power2.out es desaceleración constante); el giro termina un poco después, como cuando
  // la esquina que arrastra pivota. Al caer, lo que está en el escritorio brinca.
  const intro = gsap.timeline({ paused: true });
  intro
    .fromTo(pad, { xPercent: -78, yPercent: 72 }, { xPercent: 0, yPercent: 0, duration: 1.35, ease: 'power2.out' }, 0)
    .fromTo(pad, { rotation: padR - 30 }, { rotation: padR, duration: 1.6, ease: 'power2.out' }, 0)
    .fromTo(pad, { scale: 1.045 }, { scale: 1, duration: 0.24, ease: 'power2.in' }, 0);
  if (desk) {
    const items = all(
      work,
      '.wk-desk > :is(.wd-sheet, .wd-glue, .wd-scissors, .wd-note, .wd-fan, .wd-tools), .wd-pencil',
    ).filter((el) => el.getClientRects().length);
    if (items.length)
      intro.to(
        items,
        {
          y: -3,
          rotation: '+=0.9',
          duration: 0.07,
          ease: 'power2.out',
          yoyo: true,
          repeat: 1,
          stagger: { each: 0.03, from: 'random' },
        },
        0.24,
      );
  }
  if (track.getBoundingClientRect().top < window.innerHeight * 0.7) intro.progress(1);
  else ScrollTrigger.create({ trigger: track, start: 'top 70%', once: true, onEnter: () => void intro.play() });

  // ---------------------------------------------------------------- Pestañas
  let current = -1;
  /** La hoja que se ve: cambia a media vuelta. */
  const pageAt = (p: number) => FLIPS.filter(([a, b]) => p >= (a + b) / 2).length;
  const syncTabs = (p: number) => {
    const i = pageAt(p);
    if (i === current) return;
    current = i;
    tabs.forEach((b, k) => (k + 1 === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  };

  // ---------------------------------------------------------------- Lo que se dibuja cuadro a cuadro
  const measure = (): void => {
    if (!ready || !alive) return;
    W = pad.offsetWidth;
    H = pad.offsetHeight;
    curls.forEach((c) => (c.u = -1));
    props.forEach((prop) => prop.measure());
  };
  const render = (p: number): void => {
    if (!ready || !alive) return;
    curls.forEach((c) => renderCurl(c, p, W, H));
    // La tapa abierta queda abajo de las hojas que se voltean después.
    pages[0].style.zIndex = p > FLIPS[0][0] ? '10' : '';
    props.forEach((prop) => prop.render(p));
    // Si bajas antes de que termine de llegar, llega más rápido (nunca se abre en el aire).
    if (intro.progress() < 1 && p > BAND[0]) intro.timeScale(3.5).play();
  };

  // El ScrollTrigger se crea al final, con el timeline ya armado (sus callbacks lo usan).
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' }, onUpdate: () => render(tl.progress()) });

  // ---------------------------------------------------------------- La tapa
  // Rígida, gira sobre el lomo y se queda acostada arriba (enseña el forro). Mientras sube se oscurece (la luz viene de
  // frente) y su sombra barre la primera hoja. El lomo se marca (sombra del pliegue) en cuanto la agenda queda abierta.
  // Con cada vuelta el canto del bloque se adelgaza (pasa una hoja al otro lado): un salto de 1 px; moverlo poco a poco
  // repintaría la agenda entera en cada cuadro.
  const block = pad.querySelector<HTMLElement>('.pad-block');
  const gutter = pad.querySelector<HTMLElement>('.pad-gutter');
  FLIPS.forEach(([a, b], i) => {
    const d = b - a;
    if (block)
      tl.fromTo(
        block,
        { y: -i },
        { y: -(i + 1), duration: d * 0.25, ease: 'steps(1)', immediateRender: i === 0 },
        a + d * 0.55,
      );
    if (i > 0) return;
    const [cover, next] = pages;
    tl.fromTo(cover, { rotationX: 0 }, { rotationX: 180, duration: d, ease: 'power3.inOut' }, a)
      .fromTo(
        all(cover, ':scope > .pg-front > .pg-dim'),
        { opacity: 0 },
        { opacity: 1, duration: d * 0.5, ease: 'power1.in' },
        a,
      )
      .fromTo(
        all(next, ':scope > .pg-front > .pg-shade'),
        { opacity: 1 },
        { opacity: 0, duration: d * 0.8, ease: 'power1.in' },
        a,
      );
    if (gutter) tl.fromTo(gutter, { autoAlpha: 0 }, { autoAlpha: 1, duration: d * 0.3 }, a + d * 0.45);
  });

  // ---------------------------------------------------------------- Cada hoja se arma en capas
  const times = pages.slice(1).map((pg, k) => buildSheet(tl, face(pg), FLIPS[k][1] - 0.022));
  // La liga se quita justo antes de que suba la tapa.
  add(makeBand(pages[0], pad.querySelector<HTMLCanvasElement>('.pad-band'), ...BAND));
  addProps(
    pages,
    times,
    1,
    add,
    () => {
      measure();
      render(tl.progress());
    },
    () => alive,
  );
  // El escritorio (y el lápiz) solo se arman si se ven (en tableta están ocultos: ni tweens ni dibujos).
  if (desk) {
    buildDesk(tl, work, times);
    add(
      makePencil(
        work,
        pad,
        padR,
        times.map((t, k) => ({
          flip: FLIPS[k],
          t0: t.sketch,
          strokes: t.strokes,
          each: t.each,
          canvas: pages[k + 1].querySelector<HTMLElement>('.pg-canvas'),
        })),
      ),
    );
  }
  tl.set({}, {}, 1);
  ready = true;
  const st = ScrollTrigger.create({
    // Sin invalidateOnRefresh: ningún tween depende del layout, y al invalidar, los tweens escalonados solo
    // regresaban a su estado inicial la primera pieza de cada grupo (las demás se veían antes de tiempo).
    animation: tl,
    trigger: track,
    start: 'top top',
    end: 'bottom bottom',
    scrub: 0.65,
    onUpdate: (self) => syncTabs(self.progress),
    onRefresh: (self) => {
      syncTabs(self.progress);
      measure();
      render(tl.progress());
    },
  });
  measure();
  render(tl.progress());

  // ---------------------------------------------------------------- Nunca a medias
  // Si el scroll se detiene con una hoja a medio girar, termina el giro; con la liga a medio jalar, la suelta o la regresa. Espera un respiro (un trackpad lento hace
  // pausas cortas) y sigue la intención: bajando basta con haber levantado un 30 % de la hoja para pasarla;
  // subiendo, con haberla regresado un 30 %. La liga es corta: con un solo paso de rueda ya se suelta.
  const HALFWAY = [[...BAND, 0.1], ...FLIPS.map(([a, b]) => [a, b, 0.3])];
  let settleT = 0;
  const cancelSettle = () => window.clearTimeout(settleT);
  const settle = () => {
    cancelSettle();
    settleT = window.setTimeout(() => {
      if (!st.isActive) return;
      const p = st.progress;
      for (const [a, b, enough] of HALFWAY) {
        if (p > a + 0.004 && p < b - 0.004) {
          const f = (p - a) / (b - a);
          const forward = st.direction > 0 ? f > enough : f > 1 - enough;
          smooth.scrollTo(st.start + (st.end - st.start) * (forward ? b : a));
          return;
        }
      }
    }, 380);
  };
  ScrollTrigger.addEventListener('scrollEnd', settle);
  ScrollTrigger.addEventListener('scrollStart', cancelSettle);

  // ---------------------------------------------------------------- Teclado
  // Si el foco llega a un enlace de otra hoja (Tab o Shift+Tab), la agenda va a esa hoja.
  const onFocus = (e: FocusEvent) => {
    const pg = (e.target as Element).closest<HTMLElement>('.pg');
    const i = Number(pg?.dataset.pg ?? 0);
    if (i > 0 && i !== current) smooth.scrollTo(st.start + (st.end - st.start) * REST[i], true);
  };
  pad.addEventListener('focusin', onFocus);

  return () => {
    cancelSettle();
    ScrollTrigger.removeEventListener('scrollEnd', settle);
    ScrollTrigger.removeEventListener('scrollStart', cancelSettle);
    pad.removeEventListener('focusin', onFocus);
    tabs.forEach((b) => b.removeAttribute('aria-current'));
    curls.forEach((c) => {
      c.pg.classList.remove('is-turning');
      c.pg.style.zIndex = '';
      c.front.style.clipPath = '';
      c.back.style.cssText = '';
      if (c.roll) c.roll.style.cssText = '';
      if (c.lift) c.lift.style.cssText = '';
      if (c.curl) c.curl.style.cssText = '';
      if (c.cast) c.cast.style.cssText = '';
    });
    pages[0].style.zIndex = '';
    alive = false;
    props.forEach((prop) => prop.reset());
  };
}
