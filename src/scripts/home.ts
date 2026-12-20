// Interacción y animación de la página principal.
// GSAP orquesta el splash, el papel rasgado, los barridos de tema e idioma y los
// efectos de scroll (ScrollTrigger); Lenis suaviza el scroll. Con movimiento
// «Reducido» o «Pausado» todo eso se desmonta y el contenido queda quieto y completo.
import gsap from 'gsap';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { HomeStrings } from '../lib/home-view';
import { announcer } from './lib/announce';
import { arrowStep, draggable, setOffset, type Hit, type Offset } from './lib/drag';
import {
  applyPrefClasses,
  applyTheme,
  defaultPrefs,
  loadPrefs,
  loadTheme,
  moves,
  savePrefs,
  saveTheme,
  type Prefs,
  type Theme,
} from './lib/prefs';
import { bindAnchors, smooth } from './lib/smooth';
import { resetAscent, runAscent } from './lib/ascent';
import { guardViewTransitions, handoff } from './lib/corner-handoff';
import { privacyReturn } from './lib/privacy-return';
import { createPeel } from './lib/peel';
import { createSplashScene, type SplashScene } from './lib/splash-scene';
import { createEraser, crumb } from './lib/eraser';
import { createScratch, type Scratch } from './lib/scratch';
import { impact, playSticker } from './lib/sticker-fx';
import { load, save, session } from './lib/storage';
import { hideSignature, writeSignature } from './lib/signature';
import { bookFits, deskShown, initWorkBook, initWorkSheets, REST } from './lib/work-book';

gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin, MotionPathPlugin);

const root = document.querySelector<HTMLElement>('.macb');
if (root) initHome(root);

function initHome(root: HTMLElement) {
  const T = JSON.parse(root.dataset.t ?? '{}') as HomeStrings;
  const $ = <E extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<E>(sel);
  const $$ = <E extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => [
    ...scope.querySelectorAll<E>(sel),
  ];
  const must = <E extends Element = HTMLElement>(sel: string) => {
    const el = $<E>(sel);
    if (!el) throw new Error(`Falta ${sel} en la página principal`);
    return el;
  };
  const say = announcer($('[data-live]'));
  /** En `astro dev` o `wrangler dev`: el corazón se anima y el total se lee, pero nunca se suma de verdad. */
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.local');
  const finePointer = () => window.matchMedia('(pointer: fine)').matches;

  const state = {
    theme: loadTheme() as Theme,
    prefs: loadPrefs(),
    phase: (root.classList.contains('ph-splash') ? 'splash' : 'hero') as 'splash' | 'leaving' | 'hero',
    // «stk3»: el hero cambió de distribución, las posiciones guardadas con la anterior ya no sirven.
    offsets: load<Record<string, Offset>>('stk3', {}),
    lamp: Boolean(root.querySelector('.hero-lamp.is-on')),
    // «lamp1»: ya tocó la lámpara alguna vez; el garabato que invita a tocarla ya no aparece.
    lampTried: load('lamp1', false),
    // «heart1»: el corazón ya se mandó al contador universal desde este navegador (no se puede quitar).
    // En local siempre arranca sin corazón, para poder probarlo cuantas veces haga falta.
    liked: isLocal ? false : load('heart1', false),
    photoColor: false,
    hintDismissed: false,
    ri: 0,
    rotHold: false,
    wiping: false,
  };

  const nav = must('#nav');
  const scroller = must('.scroller');
  const menu = must<HTMLDialogElement>('#menu');
  const panel = must<HTMLDialogElement>('#a11y-panel');
  const menuBtn = must('#menu-btn');

  // Nombre a mano junto al logo del navbar: se vuelve a escribir, letra por letra, al pasar el mouse o al
  // llegar con el teclado. Sin movimiento (reducido o pausado) se queda quieto.
  const navLogo = must('#nav-logo');
  let nameBusy = false;
  function rewriteName() {
    const strokes = $$('.nav-name .nm', navLogo);
    if (nameBusy || !strokes.length || !moves(state.prefs) || state.phase !== 'hero') return;
    nameBusy = true;
    gsap.fromTo(
      strokes,
      { drawSVG: '0%' },
      {
        drawSVG: '100%',
        duration: 0.34,
        stagger: 0.12,
        ease: 'power1.inOut',
        onComplete: () => {
          gsap.set(strokes, { clearProps: 'strokeDasharray,strokeDashoffset' });
          nameBusy = false;
        },
      },
    );
  }
  navLogo.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse') rewriteName();
  });
  navLogo.addEventListener('focus', () => {
    if (navLogo.matches(':focus-visible')) rewriteName();
  });

  // ---------------------------------------------------------------- Fase (splash / hero)
  function setPhase(phase: typeof state.phase) {
    state.phase = phase;
    root.classList.remove('ph-splash', 'ph-leaving', 'ph-hero');
    root.classList.add(`ph-${phase}`);
    const blocked = phase !== 'hero';
    nav.inert = blocked;
    scroller.inert = blocked;
    if (blocked) smooth.stop();
    else smooth.start();
  }

  // ---------------------------------------------------------------- Movimiento, Lenis y ScrollTrigger
  let fx: gsap.Context | null = null;
  let revealSafety = false;

  function setupMotion() {
    fx?.revert();
    fx = null;
    const doodle = must('#faq-doodle');
    if (moves(state.prefs)) {
      smooth.enable();
      doodle.classList.remove('is-full');
      fx = gsap.context(() => {
        const cleanMoment = initMoment();
        const cleanWork = startWork();
        initDraws();
        initReveals();
        initBoard();
        const cleanContact = initContact();
        return () => {
          cleanMoment();
          cleanWork();
          cleanContact();
        };
      }, root);
    } else {
      smooth.disable();
      doodle.classList.add('is-full');
    }
    if (state.phase !== 'hero') smooth.stop();
    renderRotators();
    ScrollTrigger.refresh();
  }

  // Línea de progreso y nav compacta: siempre activas (no son movimiento decorativo).
  // El plumón de la punta se inclina un poco al scrollear rápido, como si escribiera.
  const progress = must('.progress');
  const pen = $('.progress-pen');
  let penRest = 0;
  const setProgress = (p: number) => {
    progress.style.setProperty('--p', p.toFixed(4));
    progress.classList.toggle('has-p', p > 0.002);
  };
  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onRefresh: (self) => setProgress(self.progress),
    onUpdate(self) {
      setProgress(self.progress);
      if (!pen || !moves(state.prefs)) return;
      const v = Math.min(1, Math.abs(self.getVelocity()) / 2600);
      pen.style.rotate = `${(-16 - v * 9 * self.direction).toFixed(1)}deg`;
      window.clearTimeout(penRest);
      penRest = window.setTimeout(() => pen.style.removeProperty('rotate'), 160);
    },
  });
  ScrollTrigger.create({
    start: 40,
    end: 'max',
    onToggle: (self) => root.classList.toggle('nav-compact', self.isActive),
  });

  /**
   * «Una persona, muchas ideas». Mientras la sección sube, la frase se ve completa y quieta.
   * Cuando queda centrada (la caja es sticky), tras un respiro la letra larga se infla una
   * por una con rebote y de algunas saltan ideas (stickers). Si la línea ya no cabe, se
   * recorre a la izquierda dejando a la vista «…ooot of ideas»; la primera línea y las capas
   * del tablero se desplazan en horizontal a distinta velocidad. Al final, «ideas» se marca
   * con plumón. Todo va atado al scroll, así que al regresar se desarma igual.
   */
  function initMoment() {
    const moment = must('#moment');
    const l1 = must('.mo-l1');
    const l2 = must('#moment-strip');
    const extra = $$('.mo-x', l2);
    const pops = $$('.mo-pop', l2);
    const layers = $$<HTMLElement>('.mo-layer', moment).map((el) => ({ el, depth: Number(el.dataset.depth) || 0 }));
    const st = { q: 0 };
    const ps = extra.map(() => ({ p: 0 }));
    // Medidas en caché: place() corre en cada cuadro del scroll y no debe leer el layout (reflow forzado).
    let vw = 0,
      m = 20,
      w1 = 0,
      base2 = 0,
      fs = 16,
      unit = 0.64;
    const measure = () => {
      vw = document.documentElement.clientWidth;
      m = vw < 701 ? 20 : Math.min(64, vw * 0.04);
      extra.forEach((x) => x.style.setProperty('--p', '0'));
      fs = parseFloat(getComputedStyle(l2).fontSize) || 16;
      const g = l2.querySelector<HTMLElement>('.mo-g');
      unit = g ? g.offsetWidth / fs : 0.64;
      l2.style.setProperty('--w', unit.toFixed(4));
      l1.style.transform = '';
      l2.style.transform = '';
      w1 = l1.offsetWidth;
      base2 = l2.offsetWidth;
    };
    const place = () => {
      const q = st.q;
      let sum = 0;
      ps.forEach(({ p }, i) => {
        extra[i].style.setProperty('--p', p.toFixed(3));
        sum += p;
      });
      const w2 = base2 + sum * unit * fs;
      l1.style.transform = `translate3d(${((vw - w1) / 2 - q * 0.24 * vw).toFixed(1)}px,0,0)`;
      l2.style.transform = `translate3d(${Math.min((vw - w2) / 2, vw - m - w2).toFixed(1)}px,0,0)`;
      layers.forEach(({ el, depth }) => (el.style.transform = `translate3d(${(-q * depth * vw).toFixed(1)}px,0,0)`));
    };
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate: place,
      scrollTrigger: {
        trigger: moment,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.4,
        invalidateOnRefresh: true,
        onRefreshInit: measure,
        onRefresh: place,
      },
    });
    tl.to(st, { q: 1, duration: 1 }, 0);
    const from = 0.08;
    const gap = 0.62 / extra.length;
    ps.forEach((o, i) => tl.fromTo(o, { p: 0 }, { p: 1, duration: gap * 1.7, ease: 'back.out(2.6)' }, from + i * gap));
    pops.forEach((p) => {
      const i = extra.indexOf(p.parentElement as HTMLElement);
      const r = parseFloat(p.style.getPropertyValue('--r')) || 0;
      tl.fromTo(
        p,
        { scale: 0, rotation: r - 40 },
        { scale: 1, rotation: r, duration: 0.06, ease: 'back.out(3)' },
        from + i * gap + gap * 0.9,
      );
    });
    tl.fromTo('.mo-ul', { scaleX: 0 }, { scaleX: 1, duration: 0.06, ease: 'power2.out' }, from)
      .fromTo('.mo-mark', { scaleX: 0 }, { scaleX: 1, duration: 0.08, ease: 'power3.out' }, 0.82)
      .set({}, {}, 1);
    measure();
    place();
    return () => {
      [l1, l2, ...layers.map((l) => l.el)].forEach((el) => (el.style.transform = ''));
      extra.forEach((x) => x.style.setProperty('--p', '1'));
    };
  }

  /**
   * Preguntas, tablero de corcho en capas: el corcho se desliza más lento que la página, los hilos rojos a
   * media velocidad, y los papelitos caen y se clavan uno por uno (la chincheta da un golpecito) al llegar.
   */
  function initBoard() {
    const board = $('#faq-board');
    if (!board) return;
    const along = { trigger: board, start: 'top bottom', end: 'bottom top', scrub: true };
    gsap.fromTo('.fb-cork', { yPercent: 6 }, { yPercent: -6, ease: 'none', scrollTrigger: along });
    gsap.fromTo('.fb-yarn', { y: 46 }, { y: -46, ease: 'none', scrollTrigger: along });
    const slips = $$('.faq-board .qwrap');
    gsap.set(slips, { autoAlpha: 0 });
    ScrollTrigger.batch(slips, {
      start: 'top 102%',
      once: true,
      onEnter: (batch) => {
        batch.forEach((el, i) => {
          const side = i % 2 ? 1 : -1;
          gsap
            .timeline({ delay: i * 0.09 })
            .fromTo(
              el,
              { y: -64, rotation: side * 7, scale: 1.06, autoAlpha: 0 },
              {
                y: 0,
                rotation: 0,
                scale: 1,
                autoAlpha: 1,
                duration: 0.55,
                ease: 'back.out(1.7)',
                clearProps: 'transform',
              },
            )
            .fromTo(
              $('.fast', el),
              { scale: 1.7, y: -8 },
              { scale: 1, y: 0, duration: 0.22, ease: 'power3.in', clearProps: 'transform' },
              0.32,
            );
        });
      },
    });
  }

  /**
   * Contacto: la sección se fija y el scroll abre el sobre. Primero salta el lacre, la solapa gira hacia
   * arriba (al pasar la mitad queda detrás de la carta) y la carta sube y crece hasta quedar afuera, con el
   * pie metido en el bolsillo; el sobre baja un poco (otra capa). Solo en pantallas donde cabe la escena;
   * en celular, con texto más grande o sin movimiento, la carta ya está afuera (CSS).
   */
  function initContact() {
    const contact = must('#contact');
    const stage = must('#contact .mail-stage');
    // Si carta y sobre no caben bajo el menú, el escenario entero se reduce lo justo; si tendría que quedar
    // demasiado pequeño, no hay escena y la carta queda afuera, estática (como en celular).
    const room = window.innerHeight - 64 - 28;
    const fit = Math.min(1, room / stage.offsetHeight);
    if (window.innerWidth <= 700 || fit < 0.72 || state.prefs.scale >= 125) return () => undefined;
    contact.classList.add('is-scene');
    stage.style.scale = fit < 1 ? fit.toFixed(3) : '';
    const letter = must('#contact .letter');
    const env = must('#contact .env');
    const flap = must('#contact .env-flap');
    const seal = must('#contact .env-seal');
    // Las piezas del sobre se mueven por separado: un transform en .env lo volvería un contexto de apilamiento
    // y la carta ya no podría quedar entre la parte de atrás y el bolsillo.
    const parts = [must('#contact .env-back'), must('#contact .env-front'), flap, seal];
    // Al empezar, el sobre está centrado (sube la mitad de lo que ocupa la carta) y la carta está adentro,
    // a la mitad de su tamaño, con su borde de arriba justo bajo el borde del sobre.
    const lift = () => -env.offsetTop / 2;
    const inside = () => env.offsetTop / 2 + env.offsetHeight * 0.08 - letter.offsetTop;
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: contact,
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    tl.fromTo(parts, { y: lift }, { y: 16, duration: 0.5, ease: 'power1.inOut' }, 0.3)
      .fromTo(
        seal,
        { autoAlpha: 1, scale: 1, rotation: 0 },
        { autoAlpha: 0, scale: 1.35, rotation: -24, duration: 0.12, ease: 'power2.in' },
        0.04,
      )
      .fromTo(
        flap,
        { rotationX: 180, transformPerspective: 1400, zIndex: 4 },
        { rotationX: 0, duration: 0.26, ease: 'power2.inOut' },
        0.06,
      )
      .set(flap, { zIndex: 1 }, 0.19)
      // Escala inicial: la carta cabe completa dentro del sobre (en una columna es más alta).
      .fromTo(
        letter,
        {
          y: inside,
          scale: () => Math.min(0.4, (env.offsetHeight * 0.82) / letter.offsetHeight),
          transformOrigin: '50% 0%',
        },
        { y: 0, scale: 1, duration: 0.5, ease: 'power2.out' },
        0.3,
      )
      .fromTo(
        $$('.cc-socials li', letter),
        { scale: 0.6, rotation: -12, autoAlpha: 0 },
        { scale: 1, rotation: 0, autoAlpha: 1, stagger: 0.03, duration: 0.08, ease: 'back.out(2.4)' },
        0.72,
      )
      .fromTo('.lt-sign', { autoAlpha: 0, x: -16 }, { autoAlpha: 1, x: 0, duration: 0.08 }, 0.84)
      // «Escríbeme.» queda encerrado con un círculo a mano.
      .fromTo('.lt-ring path', { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.12, ease: 'power1.inOut' }, 0.8)
      .set({}, {}, 1);

    // Los lados: la estampilla, el matasellos, los sobrecitos y el garabato llegan desde fuera y luego flotan
    // a distinta velocidad (capas). Un avión de papel cruza la escena dejando su estela mientras sale la carta.
    const side = $$('.md-stamp, .md-postmark, .md-env, .md-squig', contact);
    const plane = must('#contact .md-plane');
    tl.fromTo(
      side,
      { autoAlpha: 0, y: 90, x: (i) => (i % 2 ? 60 : -60) },
      { autoAlpha: 1, y: 0, x: 0, stagger: 0.025, duration: 0.14, ease: 'power3.out' },
      0.02,
    )
      .to(
        side,
        { y: (i) => -40 - (i % 3) * 30, rotation: (i) => (i % 2 ? '+=8' : '-=8'), duration: 0.8, ease: 'none' },
        0.2,
      )
      .fromTo('#md-path', { drawSVG: '0% 0%' }, { drawSVG: '0% 100%', duration: 0.55 }, 0.28)
      .fromTo(plane, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.02 }, 0.28)
      .to(
        plane,
        {
          motionPath: { path: '#md-path', align: '#md-path', alignOrigin: [0.5, 0.5], autoRotate: true },
          duration: 0.55,
        },
        0.28,
      )
      .to('#md-path', { drawSVG: '100% 100%', duration: 0.14 }, 0.84);
    return () => {
      contact.classList.remove('is-scene');
      stage.style.scale = '';
      gsap.set(
        [letter, ...parts, ...$$('.cc-socials li', letter), '.lt-sign', '.lt-ring path', '#md-path', plane, ...side],
        { clearProps: 'all' },
      );
    };
  }

  /**
   * Trabajos: la agenda (scripts/lib/work-book.ts). Si alguna hoja no cabe en la pantalla con la
   * escena fija (celulares, ventanas apaisadas chicas) o el texto va más grande, van como hojas sueltas que se
   * arman en capas al pasar (.is-flow; con .k125/.k150 el CSS ya las suelta).
   */
  let workDesk = false;
  function startWork() {
    const work = must('#work');
    workDesk = false;
    if (state.prefs.scale >= 125) return initWorkSheets(work);
    if (!bookFits(work)) {
      work.classList.add('is-flow');
      const clean = initWorkSheets(work);
      return () => {
        clean();
        work.classList.remove('is-flow');
      };
    }
    workDesk = deskShown(work);
    return initWorkBook(work);
  }
  // Al cambiar el tamaño de la ventana se vuelve a medir: si cambia de agenda a hojas sueltas (o al revés), se rearma.
  let fitTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(fitTimer);
    fitTimer = window.setTimeout(() => {
      if (!moves(state.prefs) || state.prefs.scale >= 125) return;
      const work = must('#work');
      const flow = work.classList.contains('is-flow');
      const fits = bookFits(work);
      if (flow) work.classList.add('is-flow');
      // También si aparece o desaparece el escritorio alrededor de la agenda (solo se arma cuando se ve).
      if (fits === flow || (fits && deskShown(work) !== workDesk)) setupMotion();
    }, 300);
  });

  /**
   * Lo que se pega en el tablero mientras bajas (fuera del hero):
   * - stickers: se pegan en stop-motion (≈10 fps), de grande y girados a su lugar;
   * - post-its y notas: caen con una palmada, girados, y se asientan;
   * - parallax suave en los stickers y giro lento de los motivos de los costados (atados al scroll).
   * Todo queda dentro de setupMotion: con movimiento reducido o pausado se desmonta y se ve todo quieto.
   */
  function initReveals() {
    // Sin `once`: al dispararse durante un refresh, ScrollTrigger se borraba a sí mismo a medio recorrido y en
    // celular dejaba piezas ocultas. `toggleActions` solo la reproduce al entrar y la deja hecha.
    const once = (trigger: Element) => ({ trigger, start: 'top 88%', toggleActions: 'play none none none' });
    // Solo lo que se ve a este ancho (los stickers con display:none no llevan disparador).
    const shown = (el: HTMLElement) => el.getClientRects().length > 0;
    const pending = (sel: string) => $$(sel).filter(shown);
    pending('.about .stk-art, .w-intro .stk-art, .faq .stk-art, .foot .stk-art').forEach((art) => {
      gsap
        .timeline({ scrollTrigger: once(art) })
        .fromTo(
          art,
          { scale: 1.5, rotation: gsap.utils.random(-24, 24), autoAlpha: 0 },
          { scale: 0.9, rotation: 0, autoAlpha: 1, duration: 0.3, ease: 'steps(3)' },
        )
        .to(art, { scale: 1, duration: 0.2, ease: 'steps(2)', clearProps: 'transform,opacity,visibility' });
    });
    pending('.ab-post1 .pi, .ab-post2 .pi, .ab-post3 .pi, .ab-note, .ab-stamp').forEach((el, i) => {
      const side = i % 2 ? 1 : -1;
      gsap
        .timeline({ scrollTrigger: once(el) })
        .fromTo(
          el,
          { y: -46, x: side * 18, rotation: side * 9, scale: 1.08, autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.06, ease: 'none' },
        )
        .to(
          el,
          {
            y: 0,
            x: 0,
            rotation: 0,
            scale: 1,
            duration: 0.5,
            ease: 'back.out(2)',
            clearProps: 'transform,opacity,visibility',
          },
          0,
        )
        // Los testimonios tienen su remate al caer (testimonials.css): globo, impresión y sello, zetas.
        .call(() => el.classList.add('is-in'), [], 0);
    });
    pending('.about .stk-drop, .w-intro .stk-drop, .faq .stk-drop').forEach((drop, i) => {
      const d = 22 + (i % 3) * 12;
      gsap.fromTo(
        drop,
        { y: d },
        { y: -d, ease: 'none', scrollTrigger: { trigger: drop, start: 'top bottom', end: 'bottom top', scrub: 0.6 } },
      );
    });
    // Seguro: si por lo que sea algo sigue oculto ya estando en pantalla, al terminar el scroll se muestra.
    if (!revealSafety) {
      revealSafety = true;
      ScrollTrigger.addEventListener('scrollEnd', () => {
        $$(
          '.about .stk-art, .w-intro .stk-art, .faq .stk-art, .foot .stk-art, .ab-post1 .pi, .ab-post2 .pi, .ab-post3 .pi, .ab-note, .ab-stamp, .faq-board .qwrap',
        ).forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.bottom > 0 && r.top < window.innerHeight * 0.85 && getComputedStyle(el).visibility === 'hidden') {
            gsap.set(el, { clearProps: 'transform,opacity,visibility' });
          }
        });
      });
    }
    $$('.ab-rings, .ab-arc').forEach((m, i) => {
      gsap.fromTo(
        m,
        { rotation: i ? -16 : -20 },
        {
          rotation: i ? 16 : 25,
          ease: 'none',
          scrollTrigger: { trigger: '#about', start: 'top bottom', end: 'bottom top', scrub: 0.8 },
        },
      );
    });
  }

  /** Firma del footer y garabato de «¿Alguna pregunta?»: se dibujan al aparecer. */
  function initDraws() {
    // La firma queda sin trazar hasta que aparece; al revertir el contexto (otro movimiento) vuelve completa.
    // Footer: las letras recortadas del nombre se pegan una por una en stop-motion (de grandes y giradas a su
    // lugar, a saltos como los stickers) y, ya pegadas, se escribe el autógrafo encima.
    const sign = $$<SVGPathElement>('#signature .sg-floor path');
    const letters = $$<HTMLElement>('.foot-name .fn-l');
    hideSignature(sign);
    gsap.set(letters, { autoAlpha: 0 });
    ScrollTrigger.create({
      trigger: '.foot-name',
      start: 'top 85%',
      once: true,
      // Un ScrollTrigger creado en el contexto ejecuta sus callbacks dentro de él (se revierte solo). No usar
      // fx aquí: si la firma ya está a la vista, onEnter corre antes de que gsap.context devuelva fx.
      onEnter: () => {
        const stuck = gsap.fromTo(
          letters,
          { autoAlpha: 0, scale: 1.8, rotation: () => gsap.utils.random(-28, 28), y: -14 },
          { autoAlpha: 1, scale: 1, rotation: 0, y: 0, duration: 0.24, ease: 'steps(3)', stagger: 0.075 },
        );
        void writeSignature(sign, stuck.duration() + 0.15);
      },
    });
    const paths = $$<SVGPathElement>('#faq-doodle path');
    paths.forEach((p) => {
      const len = p.getTotalLength();
      gsap.set(p, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len, transition: 'none' });
    });
    ScrollTrigger.create({
      trigger: '#faq-doodle',
      start: 'top 80%',
      once: true,
      onEnter: () => void gsap.to(paths, { strokeDashoffset: 0, duration: 1.3, ease: 'expo.out', stagger: 0.5 }),
    });
  }

  /** Pestañas y miniaturas: con la agenda, a donde esa hoja queda quieta y armada; si no, a la hoja suelta. */
  function goWork(i: number) {
    const work = must('#work');
    const target = must(['#work-intro', '#work-socio', '#work-note', '#work-3k'][i]);
    const pinned = moves(state.prefs) && state.prefs.scale < 125 && !work.classList.contains('is-flow');
    if (!pinned || i === 0) {
      smooth.scrollTo(target.getBoundingClientRect().top + window.scrollY - (i === 0 ? 0 : 84));
      return;
    }
    const track = must('#work-track');
    const top = track.getBoundingClientRect().top + window.scrollY;
    const span = track.offsetHeight - window.innerHeight;
    tourTo(top + span * REST[0], top + span * REST[i], target);
  }

  /**
   * Recorrido hasta una hoja de la agenda (el gafete de «Quién soy», las miniaturas y las pestañas): en vez de saltar,
   * baja con calma; si viene de antes de la agenda, se detiene un momento frente a ella cerrada y luego la abre y
   * pasa las hojas hasta la elegida. La rueda, el dedo o una tecla de la persona lo interrumpen. Sin scroll suave
   * (movimiento reducido), salta directo.
   */
  let tourCancel: (() => void) | null = null;
  const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
  function tourTo(closed: number, dest: number, sheet: HTMLElement) {
    tourCancel?.();
    if (!smooth.on) {
      smooth.scrollTo(dest);
      return;
    }
    const PX_PER_S = 1300;
    const PAUSE = 450;
    const glide = (to: number, max: number) => gsap.utils.clamp(0.7, max, Math.abs(to - window.scrollY) / PX_PER_S);
    let timer = 0;
    let alive = true;
    const stop = () => {
      alive = false;
      window.clearTimeout(timer);
      removeEventListener('wheel', stop);
      removeEventListener('touchstart', stop);
      removeEventListener('keydown', onKey);
      tourCancel = null;
    };
    // Solo las teclas que mueven la página lo cancelan (Tab o Shift no); Lenis no las escucha, así que se le detiene aquí.
    const onKey = (e: KeyboardEvent) => {
      if (!SCROLL_KEYS.has(e.key)) return;
      stop();
      smooth.scrollTo(window.scrollY, true);
    };
    tourCancel = stop;
    addEventListener('wheel', stop, { passive: true });
    addEventListener('touchstart', stop, { passive: true });
    addEventListener('keydown', onKey);
    const finish = () => {
      if (!alive) return;
      stop();
      if (!sheet.hasAttribute('tabindex')) sheet.setAttribute('tabindex', '-1');
      sheet.focus({ preventScroll: true });
    };
    const open = () => {
      if (!alive) return;
      smooth.scrollTo(dest, false, { duration: glide(dest, 2.2), easing: gsap.parseEase('sine.inOut'), done: finish });
    };
    if (window.scrollY < closed - 2) {
      const arrive = () => {
        if (!alive) return;
        // Si otro scroll (la barra, otro enlace) la movió durante la pausa, el recorrido ya no manda.
        timer = window.setTimeout(() => (Math.abs(window.scrollY - closed) > 4 ? stop() : open()), PAUSE);
      };
      smooth.scrollTo(closed, false, {
        duration: glide(closed, 2.4),
        easing: gsap.parseEase('sine.inOut'),
        done: arrive,
      });
    } else {
      open();
    }
  }

  // ---------------------------------------------------------------- Splash
  const splash = must('#splash');
  const contBtn = must<HTMLButtonElement>('#splash-continue');
  const ring = must('#splash-ring');
  const logoBox = must('#splash-logo');
  let loaded = false;
  let scene: SplashScene | null = null;

  /**
   * Carga: el hombrecito sostiene el globo, que se infla a soplidos (cada uno estira el hule, lo deja
   * asentarse y sube el globo) hasta el 99 %. Con las fuentes listas, el último soplido lo llena de más, rebota y se amarra el nudo; el
   * globo levanta al hombrecito y quedan flotando (lib/splash-scene.ts). Con movimiento reducido el CSS
   * muestra la escena quieta y completa (.sc-full) y aquí solo avanza el porcentaje.
   */
  function startLoader() {
    const pct = must('.sp-pct');
    const sc = createSplashScene(logoBox, root, { moves: () => moves(state.prefs) });
    scene = sc;
    const b = { p: 0, wob: 0, tie: 0 };
    const draw = () => {
      sc.setFill(b.p, b.wob);
      sc.tie(b.tie);
    };
    const show = (n: number) => {
      pct.textContent = `${n}%`;
      pct.setAttribute('aria-valuenow', String(n));
    };
    // Llega a 99 % y espera las fuentes (máximo 3,2 s) para no mostrar letras de respaldo.
    const fonts = Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 3200))]);
    const puffs = [0.22, 0.43, 0.62, 0.8, 0.93];
    const tl = gsap.timeline({
      onUpdate: () => {
        draw();
        show(Math.round(tl.progress() * 99));
      },
      onComplete: () => void fonts.then(lastPuff),
    });
    let at = 0.18;
    puffs.forEach((to, i) => {
      const blow = 0.26 + i * 0.015;
      tl.call(() => sc.hop(), [], at)
        .to(b, { p: to, duration: blow, ease: 'power2.out' }, at)
        .to(b, { wob: 1, duration: blow * 0.5, ease: 'power1.out' }, at)
        .to(b, { wob: 0, duration: 0.42, ease: 'elastic.out(1, 0.5)' }, at + blow * 0.5)
        .to(b, { p: to - 0.018, duration: 0.14, ease: 'sine.inOut' }, at + blow);
      at += blow + 0.14;
    });

    function lastPuff() {
      gsap
        .timeline({ onUpdate: draw })
        .to(b, { p: 1.045, duration: 0.24, ease: 'power2.out' })
        .to(b, { wob: 1.35, duration: 0.12, ease: 'power1.out' }, 0)
        .to(b, { p: 1, duration: 0.7, ease: 'elastic.out(1, 0.38)' }, 0.24)
        .to(b, { wob: 0, duration: 0.8, ease: 'elastic.out(1, 0.32)' }, 0.12)
        .to(b, { keyframes: { tie: [0, -14, 10, -5, 2, 0] }, duration: 0.6, ease: 'sine.inOut' }, 0.22)
        .call(ready, [], 0.3);
      if (moves(state.prefs))
        gsap.fromTo(
          logoBox,
          { y: 0 },
          { y: -10, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: 1, delay: 0.2, clearProps: 'transform' },
        );
    }

    function ready() {
      show(100);
      pct.textContent = T.readyShort;
      pct.setAttribute('aria-valuetext', T.ready);
      pct.classList.add('is-ready');
      loaded = true;
      splash.classList.add('is-loaded');
      contBtn.disabled = false;
      say(T.ready);
      // Lleno, el globo levanta al hombrecito y quedan flotando.
      sc.float(true);
    }
  }

  function onContinue() {
    if (state.phase !== 'splash' || !loaded) return;
    session.set('splash', '1');
    ringOff();
    if (!moves(state.prefs)) {
      gsap.to(splash, { autoAlpha: 0, duration: 0.2, onComplete: () => heroShown(true) });
      return;
    }
    setPhase('leaving');
    splash.classList.add('is-leaving');
    runTear();
  }

  /**
   * El hombrecito suelta el globo: vuela en curva al navbar y se vuelve el ícono, el nombre se escribe junto
   * a él, y el splash se rasga en dos (el hombrecito se va con la mitad izquierda). Los destinos se
   * miden ahora, al dar clic: la ventana pudo cambiar de tamaño durante la carga.
   */
  function runTear() {
    const ease = 'power2.inOut';
    const tl = gsap.timeline();
    const logo = must('#nav-logo');
    const icon = $('.logo-svg', logo);
    if (icon) scene?.leave({ icon, name: $('.nav-name', logo), tear: { at: 0.14, duration: 1.05, ease } }, tl, 0);
    tl.to('#tear-l', { xPercent: -64, yPercent: 4, rotation: -6, duration: 1.05, ease }, 0.14)
      .to('#tear-r', { xPercent: 64, yPercent: 5, rotation: 7, duration: 1.05, ease }, 0.14)
      .call(heroEntrance, [], 0.56)
      .call(() => heroShown(true), [], 1.22);
  }

  /** Las palabras del hero «golpean» y los stickers caen sobre la mesa. */
  function heroEntrance() {
    // Las palabras usan las propiedades CSS rotate/translate; el golpe va en `scale`
    // (no en el transform de GSAP, que las convertiría en «none»).
    $$('.phrase .w').forEach((w, i) => {
      w.style.scale = '1.16';
      gsap
        .timeline({ delay: i * 0.095 })
        .call(() => void (w.style.scale = '0.95'), [], 0.1)
        .call(() => void w.style.removeProperty('scale'), [], 0.2);
    });
    gsap.from($$('.stickers .stk-drop'), {
      y: -26,
      rotation: -4,
      autoAlpha: 0,
      duration: 0.42,
      ease: 'back.out(1.7)',
      stagger: 0.05,
      delay: 0.16,
      clearProps: 'all',
    });
    // La lámpara entra columpiándose desde su pinza, con su luz.
    const swing = $$('.hl-swing');
    if (swing.length)
      gsap.fromTo(
        swing,
        { rotation: -14 },
        {
          rotation: 0,
          duration: 1.1,
          ease: 'elastic.out(1, 0.45)',
          transformOrigin: '100% 0%',
          delay: 0.2,
          clearProps: 'transform',
        },
      );
  }

  function heroShown(fromSplash: boolean) {
    setPhase('hero');
    if (!state.lampTried) window.setTimeout(() => lamp?.classList.add('is-hinting'), fromSplash ? 1400 : 900);
    if (fromSplash) window.setTimeout(() => must('#hero-title').focus({ preventScroll: true }), 40);
    if (!state.hintDismissed && !Object.keys(state.offsets).length) {
      window.setTimeout(() => {
        if (!state.hintDismissed) showDragHint();
      }, 3000);
    }
    ScrollTrigger.refresh();
  }

  /**
   * «arrastra los stickers»: sale donde no tape la frase, un sticker, la lámpara ni la barra de abajo.
   * Primero en su lugar (CSS); si choca, debajo de la frase (a la izquierda, al borde o al centro).
   * Si no cabe en ningún lado, no sale. Se mide sin transformaciones (la entrada la escala).
   */
  function showDragHint() {
    const hint = must('.hint');
    const hero = must('.hero');
    hint.style.removeProperty('left');
    hint.style.removeProperty('top');
    hint.hidden = false;
    const box = hero.getBoundingClientRect();
    // Con la frase y la barra, 8 px de aire. Con los stickers se permite rozar 10 px: su caja (girada)
    // incluye el margen transparente del troquel.
    const rects = (sel: string, gap: number) =>
      $$(sel)
        .map((e) => e.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map((o) => ({ left: o.left - gap, top: o.top - gap, right: o.right + gap, bottom: o.bottom + gap }));
    const blockers = [
      ...rects('.phrase .w', 8),
      ...rects('.hero .rail > *', 8),
      ...rects('.hero .stk', -10),
      ...rects('.hero .hl-btn', -10),
    ];
    const fits = () => {
      const l = box.left + hint.offsetLeft;
      const t = box.top + hint.offsetTop;
      const r = l + hint.offsetWidth;
      const b = t + hint.offsetHeight;
      if (l < box.left || r > box.right) return false;
      return !blockers.some((o) => l < o.right && r > o.left && t < o.bottom && b > o.top);
    };
    if (fits()) return;
    const ph = must('.phrase').getBoundingClientRect();
    hint.style.top = `${(ph.bottom - box.top + 14).toFixed(0)}px`;
    for (const x of [ph.left - box.left, 16, (box.width - hint.offsetWidth) / 2]) {
      hint.style.left = `${Math.max(8, x).toFixed(0)}px`;
      if (fits()) return;
    }
    hint.hidden = true;
  }

  // Anillo «¿Continuar?»: sigue al puntero con un poco de inercia. Vive dentro del logo, así
  // se mece con él; sus letras son blancas sobre el fondo y una segunda capa, recortada con
  // la silueta blanca del logo (máscara), las pinta del color del fondo al pasar por encima.
  const logoZone = must('.sp-logo-zone');
  const ringInk = must('.ring-ink');
  const ringAt = { x: 0, y: 0, tx: 0, ty: 0, live: false };
  const RING_R = 90;
  const ringTick = () => {
    ringAt.x += (ringAt.tx - ringAt.x) * 0.24;
    ringAt.y += (ringAt.ty - ringAt.y) * 0.24;
    ring.style.translate = `${ringAt.x.toFixed(1)}px ${ringAt.y.toFixed(1)}px`;
    ringInk.style.setProperty('--mx', `${(RING_R - ringAt.x).toFixed(1)}px`);
    ringInk.style.setProperty('--my', `${(RING_R - ringAt.y).toFixed(1)}px`);
  };
  const ringPoint = (e: PointerEvent): [number, number] => {
    const r = logoBox.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function ringOn(e: PointerEvent) {
    if (!loaded || state.phase !== 'splash' || !moves(state.prefs) || !finePointer()) return;
    const [x, y] = ringPoint(e);
    Object.assign(ringAt, { x, y, tx: x, ty: y });
    ringInk.style.setProperty('--lw', `${logoBox.offsetWidth}px`);
    ringInk.style.setProperty('--lh', `${logoBox.offsetHeight}px`);
    ringTick();
    ring.classList.add('is-on');
    if (!ringAt.live) {
      ringAt.live = true;
      gsap.ticker.add(ringTick);
    }
  }
  function ringOff() {
    ring.classList.remove('is-on');
    if (!ringAt.live) return;
    ringAt.live = false;
    gsap.ticker.remove(ringTick);
  }
  logoZone.addEventListener('pointerenter', ringOn);
  logoZone.addEventListener('pointermove', (e) => {
    // Si la carga terminó con el puntero ya encima, el anillo aparece al primer movimiento.
    if (!ring.classList.contains('is-on')) return ringOn(e);
    [ringAt.tx, ringAt.ty] = ringPoint(e);
  });
  logoZone.addEventListener('pointerleave', ringOff);

  // ---------------------------------------------------------------- Tema (barrido de papel)
  function syncTheme() {
    const soul = state.theme === 'soul';
    $$('[data-act="setMind"]').forEach((b) => b.setAttribute('aria-pressed', String(!soul)));
    $$('[data-act="setSoul"]').forEach((b) => b.setAttribute('aria-pressed', String(soul)));
    $('[data-act="toggleTheme"]')?.setAttribute('aria-label', soul ? T.toMind : T.toSoul);
    syncPhotoLabel();
  }

  function switchTheme(to: Theme) {
    if (to === state.theme || state.wiping) return;
    const done = () => {
      saveTheme(to);
      say(to === 'soul' ? T.themeSoul : T.themeMind);
    };
    const commit = () => {
      state.theme = to;
      applyTheme(root, to);
      syncTheme();
    };
    if (!moves(state.prefs)) {
      commit();
      done();
      return;
    }
    state.wiping = true;
    const wipe = must('.wipe');
    const sheet = must('.wipe-sheet');
    wipe.classList.add('is-on', `to-${to}`);
    gsap
      .timeline({
        defaults: { duration: 0.56, ease: 'power2.inOut' },
        onComplete: () => {
          wipe.classList.remove('is-on', 'to-soul', 'to-mind');
          state.wiping = false;
          done();
        },
      })
      .fromTo(sheet, { skewX: -18, xPercent: 60 }, { xPercent: -30 })
      .call(commit)
      .to(sheet, { xPercent: -110 });
  }

  // ---------------------------------------------------------------- Idioma (vuelta de página)
  const turn = must('.turn');
  const turnSheet = must('.turn-sheet');

  function onLangLink(e: MouseEvent, link: HTMLAnchorElement) {
    if (link.getAttribute('aria-current') === 'page') {
      e.preventDefault();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    session.set('turn', String(Math.round(window.scrollY)));
    if (!moves(state.prefs)) return;
    e.preventDefault();
    if (menu.open) menu.close();
    turn.classList.add('is-on');
    gsap.fromTo(
      turnSheet,
      { xPercent: 104, rotation: 3 },
      {
        xPercent: 0,
        rotation: 0,
        duration: 0.48,
        ease: 'power2.inOut',
        onComplete: () => window.location.assign(link.href),
      },
    );
  }

  /** Al llegar desde el otro idioma: misma posición y la hoja termina de pasar. */
  function arriveFromOtherLang() {
    const y = session.get('turn');
    if (y == null) return;
    session.remove('turn');
    window.scrollTo(0, Number(y) || 0);
    if (!root.classList.contains('is-turning')) return;
    turn.classList.add('is-on');
    gsap.fromTo(
      turnSheet,
      { xPercent: 0, rotation: 0 },
      {
        xPercent: -104,
        rotation: -2,
        duration: 0.48,
        ease: 'power2.inOut',
        delay: 0.05,
        onComplete: () => {
          root.classList.remove('is-turning');
          turn.classList.remove('is-on');
          gsap.set(turnSheet, { clearProps: 'all' });
        },
      },
    );
  }

  /** La página terminó de medirse (carga, fuentes, escenas fijas), con un tope de 2.5 s por si algo no llega. */
  function laidOut(): Promise<unknown> {
    const loaded = new Promise<void>((r) =>
      document.readyState === 'complete' ? r() : window.addEventListener('load', () => r(), { once: true }),
    );
    return Promise.race([
      Promise.all([loaded, document.fonts?.ready]).then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
      new Promise((r) => window.setTimeout(r, 2500)),
    ]);
  }

  /** Llega de Mi rincón sin bfcache: la capa ya cubre (is-uncorner); se baja al footer y la hoja se acuesta. */
  function arriveFromCorner() {
    const back = handoff.takeBack();
    if (!root.classList.contains('is-uncorner')) return;
    if (!back || !peel || !moves(state.prefs)) {
      root.classList.remove('is-uncorner');
      return;
    }
    // La capa ya cubre. Cuando la página termina de medirse se baja al fondo: la esquina de la hoja tiene que quedar
    // en la esquina de la pantalla.
    void laidOut().then(() => {
      ScrollTrigger.refresh();
      // Nativo: Lenis se entera por el evento de scroll (su límite puede estar desactualizado).
      window.scrollTo(0, document.documentElement.scrollHeight);
      return peel.lay();
    });
  }

  // Ida y vuelta a Privacidad: «Volver» regresa al mismo punto del footer (lib/privacy-return.ts).
  const PRIVACY_PATH = /\/(privacidad|privacy)\/?$/;
  const privacyLinks = $$<HTMLAnchorElement>('a[href]').filter(
    (a) => a.origin === location.origin && PRIVACY_PATH.test(a.pathname),
  );
  privacyLinks.forEach((a) => a.addEventListener('click', (e) => privacyReturn.leave(a, e)));

  /** Llega con «Volver» de Privacidad: el enlace queda a la misma altura de la pantalla que tenía al salir. */
  function arriveFromPrivacy() {
    const top = privacyReturn.take();
    const link = privacyLinks.find((a) => a.getClientRects().length > 0);
    if (top == null || !link) return;
    // Nativo, como arriba: Lenis se entera por el evento de scroll.
    const align = () => window.scrollTo(0, link.getBoundingClientRect().top + window.scrollY - top);
    align();
    // Las escenas fijas y las fuentes cambian el alto al terminar de cargar: se alinea otra vez entonces, salvo que la
    // persona ya se haya movido (rueda, dedo o teclado): su scroll manda.
    let moved = false;
    const stop = () => (moved = true);
    const kinds = ['wheel', 'touchstart', 'keydown'] as const;
    kinds.forEach((k) => window.addEventListener(k, stop, { once: true, passive: true }));
    void laidOut().then(() => {
      kinds.forEach((k) => window.removeEventListener(k, stop));
      ScrollTrigger.refresh();
      if (!moved) align();
    });
  }

  // ---------------------------------------------------------------- Menú y panel (dialog nativo)
  let a11yOpener: HTMLElement | null = null;

  function openMenu() {
    menu.showModal();
    menuBtn.setAttribute('aria-expanded', 'true');
    trailClear();
  }
  let menuTarget: HTMLElement | null = null;
  menu.addEventListener('close', () => {
    menuBtn.setAttribute('aria-expanded', 'false');
    if (menuTarget) {
      // Desde el menú se va a una sección: el foco pasa a ella, no al botón del menú.
      if (!menuTarget.hasAttribute('tabindex')) menuTarget.setAttribute('tabindex', '-1');
      menuTarget.focus({ preventScroll: true });
      menuTarget = null;
    } else if (!panel.open) {
      menuBtn.focus();
    }
  });

  function menuGo(e: Event, id: string) {
    e.preventDefault();
    menuTarget = $(`#${id}`);
    menu.close();
    if (menuTarget) {
      smooth.scrollTo(menuTarget);
      history.pushState(null, '', `#${id}`);
    }
  }

  function openA11y(btn: HTMLElement) {
    a11yOpener = btn.id === 'a11y-menu' ? menuBtn : btn;
    if (menu.open) menu.close();
    panel.showModal();
    must('#a11y-title').focus();
    trailClear();
  }
  panel.addEventListener('close', () => a11yOpener?.focus());
  // Clic en el fondo oscuro (fuera de la hoja) cierra el panel.
  panel.addEventListener('click', (e) => {
    if (e.target !== panel) return;
    const r = panel.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
  });

  // ---------------------------------------------------------------- Preferencias
  function syncPrefs() {
    const p = state.prefs;
    $$('[data-act^="pref:motion:"]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.act === `pref:motion:${p.motion}`)),
    );
    $$('[data-act^="pref:scale:"]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.act === `pref:scale:${p.scale}`)),
    );
    // Lo que está en «próximamente» (disabled) conserva su estado fijo: no se sincroniza con las preferencias.
    $$('.switch[data-act^="toggle:"]:not(:disabled)').forEach((b) => {
      const on = Boolean(p[b.dataset.act!.slice(7) as keyof Prefs]);
      b.setAttribute('aria-checked', String(on));
      if (b.lastElementChild) b.lastElementChild.textContent = on ? T.on : T.off;
    });
    $$('[data-act="toggleSound"]:not(:disabled)').forEach((b) => b.setAttribute('aria-pressed', String(p.sound)));
    const pause = $('.pause-btn');
    pause?.setAttribute('aria-pressed', String(p.motion === 'paused'));
    const lbl = $('.pause-btn .lbl');
    if (lbl) lbl.textContent = p.motion === 'paused' ? T.resume : T.pause;
  }

  function setPrefs(patch: Partial<Prefs>) {
    const motionBefore = state.prefs.motion;
    state.prefs = { ...state.prefs, ...patch };
    savePrefs(state.prefs);
    applyPrefClasses(root, state.prefs);
    syncPrefs();
    if (state.prefs.motion !== motionBefore) {
      ringOff();
      trailClear();
      setupMotion();
      // En el splash: el vaivén del globo lleno se apaga o se reanuda.
      if (state.phase === 'splash' && loaded) scene?.float(moves(state.prefs));
    }
  }

  // ---------------------------------------------------------------- Stickers
  // Lámpara del hero: enciende y apaga el cono de luz.
  const lamp = $('.hero-lamp');
  const lampBtn = $('.hl-btn');

  function toggleLamp() {
    if (!lamp || !lampBtn) return;
    state.lamp = !state.lamp;
    lamp.classList.toggle('is-on', state.lamp);
    if (!state.lampTried) {
      state.lampTried = true;
      save('lamp1', true);
      // El garabato se borra (vuelve a trazo 0) y se desvanece; la lámpara deja de mecerse.
      lamp.classList.remove('is-hinting');
      lamp.classList.add('is-hint-out');
    }
    lampBtn.setAttribute('aria-pressed', String(state.lamp));
    say(state.lamp ? T.lampOn : T.lampOff);
  }

  // Cada sticker tiene su animación (lib/sticker-fx.ts): al pasar el mouse, al tocarlo o con Enter.
  // Siempre se ve completa y termina como empezó; mientras corre, otro hover o toque no hace nada.
  // Arrastrar no la dispara, y con movimiento reducido o pausado no hay animación.
  const stkRunning = new WeakSet<HTMLElement>();
  /** Sección de cada sticker (de la que no puede salir al arrastrarlo). */
  const STK_HOME = '.moment-sticky, .w-intro, .hero, .about, .faq, .foot';
  /** Stickers que vuelven solos a su lugar al soltarlos (ver createHoming). */
  const RETURNS_HOME = new Set(['ab-mano']);
  const stkDrags = new WeakMap<HTMLElement, { wasDrag: () => boolean }>();
  function stickerPlay(el: HTMLElement) {
    if (stkRunning.has(el) || !moves(state.prefs) || el.classList.contains('is-lifted') || stkDrags.get(el)?.wasDrag())
      return;
    const tl = playSticker(el, el.dataset.kind ?? '');
    if (!tl) return;
    stkRunning.add(el);
    tl.eventCallback('onComplete', () => stkRunning.delete(el));
  }

  /** Textos que borra la goma de cada sección (ver «Goma que borra», abajo). */
  const ERASE_TARGETS: Record<string, string> = {
    hero: '.phrase .txt',
    faq: '.faq-head h2, .faq-doodle .qm-g, .q-btn > span:first-child',
  };
  let erasedOnce = load<boolean>('erased', false);
  if (erasedOnce) $$('[data-er-note]').forEach((n) => (n.hidden = true));

  $$('.stk[data-stk]').forEach((el) => {
    const id = el.dataset.stk!;
    // Los que vuelven a su lugar (la mano) ignoran una posición vieja guardada.
    const homing = RETURNS_HOME.has(id) ? createHoming(el, id) : null;
    if (!homing && state.offsets[id]) setOffset(el, state.offsets[id]);
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') stickerPlay(el);
    });
    const commit = (offset: Offset) => {
      state.offsets = { ...state.offsets, [id]: offset };
      setOffset(el, offset);
      save('stk3', state.offsets);
      state.hintDismissed = true;
      must('.hint').hidden = true;
      say(T.moved);
    };
    // Cada sticker vive en su sección: al tocar el borde se suelta y rebota hacia adentro.
    const section = el.closest<HTMLElement>(STK_HOME);
    const rub = el.dataset.kind === 'goma' && section ? eraserFor(el, section) : null;
    stkDrags.set(
      el,
      draggable(el, {
        longPressTouch: true,
        liftClass: 'is-lifted',
        stuckClass: 'is-stuck',
        current: () => homing?.live() ?? state.offsets[id] ?? [0, 0],
        contain: () => section,
        onHit: (offset, hit) => (homing ? homing.hit(offset, hit) : bounceBack(el, offset, hit, commit)),
        commit: homing ? homing.send : commit,
        onGrab: homing?.grab,
        ...rub,
      }),
    );
  });

  /**
   * Stickers que siempre vuelven a su lugar al soltarlos: la mano de «Quién soy» sostiene la foto. Regresa todavía
   * levantada (sombra grande), con un resorte corto y un giro que se endereza, y al llegar se «pega» (is-stuck).
   * Con flechas, regresa un momento después de la última; re-agarrarla a medio camino la detiene donde va.
   */
  function createHoming(el: HTMLElement, id: string) {
    const HOME_DELAY_KEYS = 1.1;
    const art = $('.stk-art', el);
    let tl: gsap.core.Timeline | null = null;
    let live: Offset | null = null;
    let viaKeys = false;
    // Una posición vieja guardada de antes de esta regla se descarta.
    if (state.offsets[id]) {
      const { [id]: _old, ...rest } = state.offsets;
      state.offsets = rest;
      save('stk3', rest);
    }
    /** Endereza el dibujo: el giro dura más que el viaje, y un tl.kill() a medias lo dejaría torcido. */
    const straighten = () => {
      if (!art) return;
      gsap.killTweensOf(art);
      gsap.set(art, { clearProps: 'transform' });
    };
    const stop = () => {
      tl?.kill();
      tl = null;
      straighten();
      el.classList.remove('is-lifted');
    };
    const settle = () => {
      tl = null;
      live = null;
      straighten();
      setOffset(el, [0, 0]);
      el.classList.remove('is-lifted');
      el.classList.add('is-stuck');
      window.setTimeout(() => el.classList.remove('is-stuck'), 240);
    };
    const send = (from: Offset) => {
      stop();
      el.classList.remove('is-stuck');
      live = from;
      setOffset(el, from);
      if (Math.hypot(from[0], from[1]) < 1) return settle();
      const calm = !moves(state.prefs);
      const pos = { x: from[0], y: from[1] };
      tl = gsap.timeline({ delay: viaKeys ? HOME_DELAY_KEYS : 0, onComplete: settle });
      viaKeys = false;
      if (!calm) tl.call(() => el.classList.add('is-lifted'));
      tl.to(pos, {
        x: 0,
        y: 0,
        duration: calm ? 0.2 : 0.62,
        ease: calm ? 'power2.out' : 'back.out(1.5)',
        onUpdate: () => {
          live = [pos.x, pos.y];
          setOffset(el, live);
        },
      });
      if (!calm && art) {
        tl.fromTo(
          art,
          { rotation: gsap.utils.clamp(-10, 10, from[0] * -0.04) },
          { rotation: 0, duration: 0.8, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' },
          '<',
        );
      }
    };
    // Las flechas llaman a `send` en el mismo keydown: se marca antes para que espere a la última.
    el.addEventListener('keydown', (e) => (viaKeys = arrowStep(e) !== null), { capture: true });
    // Un toque o clic a medio regreso (sin arrastrar) no la deja a medias.
    const resume = () => {
      if (!tl && live) send(live);
    };
    el.addEventListener('pointerup', resume);
    el.addEventListener('pointercancel', resume);
    return {
      live: () => live,
      grab: () => {
        viaKeys = false;
        stop();
      },
      send,
      hit: (offset: Offset, hit: Hit) => {
        if (moves(state.prefs)) impact(hit.at[0], hit.at[1], hit.side);
        send(offset);
      },
    };
  }

  // ---------------------------------------------------------------- Goma que borra
  // La goma del hero y la de Preguntas borran letras de su sección al arrastrarlas (lib/eraser.ts).
  // La primera vez que la sección se ve, la goma hace una demostración sola; una nota a mano dice
  // cómo usarla (mouse o dedo) y se tacha la primera vez que borras algo de verdad.
  function markErased() {
    if (erasedOnce) return;
    erasedOnce = true;
    save('erased', true);
    $$('[data-er-note]').forEach((n) => {
      n.classList.add('is-done');
      window.setTimeout(() => (n.hidden = true), 900);
    });
  }

  function eraserFor(stk: HTMLElement, section: HTMLElement) {
    const key = section.classList.contains('hero') ? 'hero' : section.classList.contains('faq') ? 'faq' : '';
    const targets = key ? $$(ERASE_TARGETS[key], section) : [];
    if (!targets.length) return null;
    /** Del puntero al centro de la goma; se mide en el primer movimiento, ya con la goma bajo el puntero. */
    let grab: [number, number] | null = null;
    let on = false;
    // Lo que borra la demostración no cuenta como «ya sabe usarla»: solo lo que borra la persona.
    const er = createEraser({ stk, targets, onErased: () => on && markErased() });
    const sc = key === 'faq' ? scratchFor(stk, section, () => stopDemo()) : null;
    let demo: gsap.core.Timeline | null = null;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        er.cache();
        sc?.get()?.cache();
      });
    };
    /** Talla letras y grafito con la goma centrada en (x, y). */
    const rub = (x: number, y: number) => {
      er.rubAt(x, y);
      if (sc?.get()?.rubAt(x, y) && on) markErased();
    };
    const center = () => {
      const r = stk.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2] as const;
    };

    // Demostración: va sola a la letra más cercana, talla un poco y regresa a su lugar.
    const playDemo = () => {
      if (erasedOnce || !moves(state.prefs) || on) return;
      if (state.phase !== 'hero') {
        window.setTimeout(playDemo, 500);
        return;
      }
      er.cache();
      const [cx, cy] = center();
      const box = er.nearest(cx, cy);
      if (!box) return;
      const id = stk.dataset.stk!;
      const base = state.offsets[id] ?? [0, 0];
      const to: Offset = [base[0] + box.left + box.width / 2 - cx, base[1] + box.top + box.height / 2 - cy];
      const pos = { x: base[0], y: base[1] };
      const put = () => {
        setOffset(stk, [pos.x, pos.y]);
        const [x, y] = center();
        er.rubAt(x, y);
      };
      stk.classList.add('is-lifted');
      demo = gsap
        .timeline({
          delay: 0.9,
          onComplete: () => {
            stk.classList.remove('is-lifted');
            setOffset(stk, base);
            er.endRub();
            demo = null;
          },
        })
        .to(pos, {
          x: to[0],
          y: to[1],
          duration: 0.6,
          ease: 'power2.inOut',
          onUpdate: () => setOffset(stk, [pos.x, pos.y]),
        })
        .add(() => er.rubAt(...center()))
        .to(pos, { x: to[0] + 16, duration: 0.11, ease: 'sine.inOut', yoyo: true, repeat: 5, onUpdate: put })
        .to(
          pos,
          {
            x: base[0],
            y: base[1],
            duration: 0.55,
            ease: 'power2.inOut',
            onUpdate: () => setOffset(stk, [pos.x, pos.y]),
          },
          '+=0.15',
        );
    };
    const stopDemo = () => {
      if (!demo) return;
      demo.progress(1);
    };
    stk.addEventListener('pointerdown', stopDemo);
    ScrollTrigger.create({ trigger: section, start: 'top 60%', end: 'bottom 40%', once: true, onEnter: playDemo });

    return {
      onStart: () => {
        on = moves(state.prefs);
        if (!on) return;
        er.cache();
        sc?.get()?.cache();
        grab = null;
        window.addEventListener('scroll', onScroll, { passive: true });
      },
      // drag.ts llama a onStart con la goma aún en su lugar y luego la coloca y llama a onMove: medir el agarre en
      // onStart lo desviaría tanto como el primer salto del puntero (y la goma tallaría fuera de donde se ve).
      onMove: (e: PointerEvent) => {
        if (!on) return;
        // Con el dedo se talla justo bajo el dedo: tapa la goma, así que lo que se espera es que borre ahí (con el
        // agarre a la orilla de la goma borraba a media goma de distancia). Con mouse o lápiz, bajo el centro de la goma.
        if (!grab) {
          const [cx, cy] = center();
          grab = e.pointerType === 'touch' ? [0, 0] : [cx - e.clientX, cy - e.clientY];
        }
        rub(e.clientX + grab[0], e.clientY + grab[1]);
      },
      onEnd: () => {
        if (!on) return;
        on = false;
        window.removeEventListener('scroll', onScroll);
        er.endRub();
        sc?.get()?.endRub();
      },
    };
  }

  /**
   * Rasca y borra de Preguntas (lib/scratch.ts): la capa de grafito se pinta cuando cargan las fuentes (para medir la
   * tarjeta ya con su tamaño final). El aviso «bórralo con la goma» es un botón: la goma hace una pasada en zigzag
   * sobre la tarjeta (sirve con teclado); con movimiento reducido o pausado la destapa con un fundido.
   */
  function scratchFor(stk: HTMLElement, section: HTMLElement, stopDemo: () => void) {
    const card = $<HTMLElement>('.rb-card', section);
    const hint = $<HTMLButtonElement>('.rb-hint', section);
    if (!card) return null;
    let sc: Scratch | null = null;
    const dust = () => getComputedStyle(card).getPropertyValue('--rb-dust').trim() || '#3a3a40';
    let pass: gsap.core.Timeline | null = null;
    let pending = false;
    document.fonts.ready.then(() => {
      sc = createScratch({
        card,
        tip: () => stk.offsetWidth * 0.6,
        onCrumb: (x, y) => moves(state.prefs) && crumb(x + gsap.utils.random(-12, 12), y, dust()),
      });
      // Sin canvas (o sin tamaño) no hay grafito que borrar: la nota queda a la vista, no tapada por el gris de CSS.
      if (!sc) card.classList.add('is-revealed');
      else if (pending) runPass();
    });
    hint?.addEventListener('click', () => {
      if (!sc) {
        pending = true;
        return;
      }
      runPass();
    });
    function runPass() {
      pending = false;
      if (!sc || pass) return;
      stopDemo();
      if (!moves(state.prefs)) {
        sc.reveal();
        markErased();
        return;
      }
      const s = sc;
      const id = stk.dataset.stk!;
      const base = state.offsets[id] ?? [0, 0];
      const r0 = stk.getBoundingClientRect();
      const c0 = [r0.left + r0.width / 2, r0.top + r0.height / 2];
      const pos = { x: base[0], y: base[1] };
      const step = () => {
        setOffset(stk, [pos.x, pos.y]);
        s.rubAt(c0[0] + pos.x - base[0], c0[1] + pos.y - base[1]);
      };
      const pts = s.path();
      // Celular y tableta: la nota está lejos del lugar de la goma (después de las preguntas); al terminar se queda
      // junto a la nota, abajo a la derecha, bajo el aviso (sin tapar la firma ni el texto), y se guarda ahí en vez de volver hasta arriba.
      const rest: Offset = (() => {
        if (window.innerWidth > 1100 || !card) return base;
        const cr = card.getBoundingClientRect();
        const x = cr.right - r0.width / 2 - 4;
        const y = (hint?.getBoundingClientRect().bottom ?? cr.bottom) + r0.height / 2 + 4;
        return [Math.round(base[0] + x - c0[0]), Math.round(base[1] + y - c0[1])];
      })();
      stk.classList.add('is-lifted');
      pass = gsap.timeline({
        onComplete: () => {
          stk.classList.remove('is-lifted');
          setOffset(stk, rest);
          if (rest !== base) {
            state.offsets = { ...state.offsets, [id]: rest };
            save('stk3', state.offsets);
          }
          s.endRub();
          markErased();
          pass = null;
        },
      });
      pts.forEach(([x, y], i) => {
        const to = { x: base[0] + x - c0[0], y: base[1] + y - c0[1] };
        pass!.to(pos, {
          ...to,
          duration: i ? 0.42 : 0.5,
          ease: i ? 'sine.inOut' : 'power2.inOut',
          onUpdate: i ? step : () => setOffset(stk, [pos.x, pos.y]),
        });
        if (!i) pass!.add(() => s.endRub());
      });
      pass
        .add(() => s.endRub())
        .to(
          pos,
          {
            x: rest[0],
            y: rest[1],
            duration: 0.5,
            ease: 'power2.inOut',
            onUpdate: () => setOffset(stk, [pos.x, pos.y]),
          },
          '+=0.1',
        );
    }
    stk.addEventListener('pointerdown', () => pass?.progress(1));
    return { get: () => sc };
  }

  /**
   * Rebote contra el borde de la sección: el sticker se aplasta del lado del golpe, salen rayitas de impacto y
   * regresa adentro con resorte (un poco más allá del borde, para que no quede pegado). Al final se guarda.
   */
  function bounceBack(el: HTMLElement, offset: Offset, hit: Hit, commit: (o: Offset) => void) {
    const n = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[hit.side];
    const target: Offset = [
      Math.round(offset[0] + hit.push[0] + n[0] * 26),
      Math.round(offset[1] + hit.push[1] + n[1] * 26),
    ];
    if (!moves(state.prefs)) {
      commit(target);
      return;
    }
    const art = $('.stk-art', el);
    const horiz = n[0] !== 0;
    const origin = { left: '0% 50%', right: '100% 50%', top: '50% 0%', bottom: '50% 100%' }[hit.side];
    const pos = { x: offset[0], y: offset[1] };
    impact(hit.at[0], hit.at[1], hit.side);
    const tl = gsap.timeline({ onComplete: () => commit(target) });
    tl.to(
      pos,
      {
        x: target[0],
        y: target[1],
        duration: 0.62,
        ease: 'back.out(2.6)',
        onUpdate: () => setOffset(el, [pos.x, pos.y]),
      },
      0,
    );
    if (art) {
      tl.fromTo(
        art,
        {
          scaleX: horiz ? 0.72 : 1.16,
          scaleY: horiz ? 1.16 : 0.72,
          rotation: (n[0] || n[1]) * -9,
          transformOrigin: origin,
        },
        {
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          duration: 0.75,
          ease: 'elastic.out(1, 0.32)',
          transformOrigin: origin,
          clearProps: 'transform',
        },
        0,
      );
    }
  }

  function tidy() {
    const offsets = state.offsets;
    state.offsets = {};
    save('stk3', {});
    $$('.stk[data-stk]').forEach((el) => {
      const from = offsets[el.dataset.stk!];
      if (!from) return;
      if (!moves(state.prefs)) {
        setOffset(el, [0, 0]);
        return;
      }
      const pos = { x: from[0], y: from[1] };
      gsap.to(pos, { x: 0, y: 0, duration: 0.6, ease: 'back.out(1.4)', onUpdate: () => setOffset(el, [pos.x, pos.y]) });
    });
    say(T.tidied);
  }

  // ---------------------------------------------------------------- Quién soy
  const photoFig = must('.ab-photo');
  const photoBtn = must('.photo-btn');
  const phStack = must('.ph-stack');
  // La foto a color se colorea a crayón: un garabato blanco (máscara SVG con el filtro #crayon) se va
  // trazando sobre la fotocopia desde la esquina por donde entra el puntero; al final una capa lisa
  // tapa los huecos de la textura. Todo cuelga de un solo valor (ink.p, 0…1): entrar y salir rápido
  // solo cambia hacia dónde va, nunca se reinicia ni se traba.
  const scrib = must<SVGGElement>('.ph-scrib');
  const scribPath = must<SVGPathElement>('.ph-scrib path');
  const scribFill = must<SVGRectElement>('.ph-scrib-fill');
  const ink = { p: 0 };
  let inkTween: gsap.core.Tween | null = null;
  const drawInk = () => {
    scribPath.style.strokeDashoffset = (1 - ink.p).toFixed(4);
    scribFill.setAttribute('opacity', gsap.utils.clamp(0, 1, (ink.p - 0.74) / 0.26).toFixed(3));
  };
  drawInk();

  /** Punto del puntero dentro de la foto (0…1 en cada eje). */
  type PhotoPoint = { x: number; y: number };
  const photoPoint = (e: PointerEvent): PhotoPoint => {
    const r = phStack.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };

  function colorTo(on: boolean, from: PhotoPoint = { x: 0.5, y: 0.5 }) {
    // El garabato arranca en la esquina más cercana al puntero (solo si aún no hay color).
    if (on && ink.p < 0.02) {
      const fx = from.x > 0.5;
      const fy = from.y > 0.55;
      scrib.setAttribute(
        'transform',
        `translate(${fx ? 735 : 0} ${fy ? 818 : 0}) scale(${fx ? -1 : 1} ${fy ? -1 : 1})`,
      );
    }
    inkTween?.kill();
    const to = on ? 1 : 0;
    if (!moves(state.prefs)) {
      ink.p = to;
      drawInk();
      return;
    }
    const dist = Math.abs(to - ink.p);
    inkTween = gsap.to(ink, {
      p: to,
      duration: on ? 0.2 + 0.7 * dist : 0.14 + 0.42 * dist,
      ease: on ? 'power1.inOut' : 'power2.out',
      onUpdate: drawInk,
    });
  }

  // En los dos temas: duotono por defecto y color al pasar el cursor o al tocar.
  // El botón dice lo que hará (ver a color / ver en fotocopia), sin aria-pressed.
  function syncPhotoLabel() {
    photoBtn.textContent = state.photoColor ? T.seeCopy : T.seeColor;
  }

  function togglePhoto(at?: PhotoPoint) {
    state.photoColor = !state.photoColor;
    photoFig.classList.toggle('is-color', state.photoColor);
    syncPhotoLabel();
    colorTo(state.photoColor, at);
  }

  // Con mouse, el color se pinta al entrar (también sobre el botón) y se borra al salir.
  // Con el dedo, tocar la foto alterna el color; si el toque acaba en scroll, llega pointercancel.
  const reveal = (e: PointerEvent, on: boolean) => {
    if (state.photoColor || e.pointerType === 'touch') return;
    colorTo(on, photoPoint(e));
  };
  photoFig.addEventListener('pointerenter', (e) => reveal(e, true));
  photoFig.addEventListener('pointerleave', (e) => reveal(e, false));
  phStack.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'touch') togglePhoto(photoPoint(e));
  });

  // Frases que rotan: «Soy …», «Dicen que soy …», «… lover». Cada una es una pila: todas las variantes
  // ocupan la misma celda de una cuadrícula, así la caja mide lo de la más alta y al rotar nada se
  // mueve (antes la frase cambiaba de largo, partía en más o menos líneas y empujaba toda la página).
  // El relevo es un «sticker» que entra rebotando mientras el anterior sale hacia arriba.
  const rotSets = $$('.rot-set');
  function renderRotators(animate = false) {
    const all = !moves(state.prefs);
    rotSets.forEach((set, n) => {
      const items = $$('.rot', set);
      set.classList.toggle('is-all', all);
      if (all) {
        // Sin movimiento: se ven todas las variantes, quietas, una junto a otra.
        items.forEach((el) => {
          gsap.killTweensOf(el);
          el.classList.add('is-on');
          gsap.set(el, { clearProps: 'opacity,transform' });
        });
        return;
      }
      const next = items[state.ri % items.length];
      const prev = items.find((el) => el.classList.contains('is-on') && el !== next);
      if (!animate || !prev) {
        items.forEach((el) => {
          gsap.killTweensOf(el);
          gsap.set(el, { clearProps: 'opacity,transform' });
          el.classList.toggle('is-on', el === next);
        });
        return;
      }
      next.classList.add('is-on');
      gsap.fromTo(
        next,
        { opacity: 0, yPercent: 55, scale: 0.9 },
        {
          opacity: 1,
          yPercent: 0,
          scale: 1,
          duration: 0.55,
          ease: 'back.out(2.2)',
          delay: n * 0.12 + 0.26,
          clearProps: 'opacity,transform',
        },
      );
      gsap.to(prev, {
        opacity: 0,
        yPercent: -55,
        duration: 0.24,
        ease: 'power2.in',
        delay: n * 0.12,
        onComplete() {
          prev.classList.remove('is-on');
          gsap.set(prev, { clearProps: 'opacity,transform' });
        },
      });
    });
  }
  // Solo rotan mientras alguna frase está en pantalla: fuera de vista no hay por qué animar ni recalcular estilos.
  let rotSeen = false;
  if (rotSets.length && 'IntersectionObserver' in window) {
    const seen = new Set<Element>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)));
      rotSeen = seen.size > 0;
    });
    rotSets.forEach((set) => io.observe(set));
  } else rotSeen = true;
  window.setInterval(() => {
    if (
      rotSeen &&
      moves(state.prefs) &&
      !state.rotHold &&
      !state.wiping &&
      state.phase === 'hero' &&
      !document.hidden
    ) {
      state.ri += 1;
      renderRotators(true);
    }
  }, 2600);
  // Lo que no está en pantalla no anima: los bucles CSS (stickers que hierven, garabatos) de las secciones lejanas se
  // pausan con .is-away (macb.css). Si siguieran, el navegador recalcularía estilos y capas en cada cuadro mientras
  // recorres la agenda. #work-intro va aparte: queda lejos mientras la agenda está fija en pantalla.
  if ('IntersectionObserver' in window) {
    const away = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.target.classList.toggle('is-away', !e.isIntersecting)),
      { rootMargin: '25% 0px' },
    );
    document.querySelectorAll('main > section, #work-intro, #footer').forEach((el) => away.observe(el));
  }

  const abRight = $('.ab-right');
  abRight?.addEventListener('pointerenter', () => (state.rotHold = true));
  abRight?.addEventListener('pointerleave', () => (state.rotHold = false));
  abRight?.addEventListener('focusin', () => (state.rotHold = true));
  abRight?.addEventListener('focusout', () => (state.rotHold = false));

  const passSwing = $('.pass-swing');
  passSwing?.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !moves(state.prefs)) return;
    const r = passSwing.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    passSwing.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`);
    passSwing.style.setProperty('--tilt', `${((x - 0.5) * 5).toFixed(2)}deg`);
  });
  passSwing?.addEventListener('pointerleave', () => {
    passSwing.style.removeProperty('--gx');
    passSwing.style.removeProperty('--tilt');
  });

  function toggleCerts(btn: HTMLElement) {
    const list = must('#certs-more');
    const open = Boolean(list.hidden);
    list.hidden = !open;
    list.classList.toggle('is-open', open);
    btn.classList.toggle('is-open', open);
    btn.setAttribute('aria-expanded', String(open));
    const label = $('[data-label]', btn);
    if (label) label.textContent = open ? T.less : T.more;
    requestAnimationFrame(() => ScrollTrigger.refresh());
  }

  // ---------------------------------------------------------------- Preguntas, contacto y footer
  function toggleFaq(btn: HTMLElement) {
    const answer = $(`#${btn.getAttribute('aria-controls')}`);
    if (!answer) return;
    const open = answer.hidden;
    answer.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  }

  let copyTimer = 0;
  function copyText(text: string, kind: 'email' | 'discord') {
    const label = $(
      '[data-label]',
      must(kind === 'email' ? '[data-act="copyEmail"]' : '.soc2[data-act="copyDiscord"]'),
    );
    const idle = kind === 'email' ? T.copy : T.discord;
    const show = (ok: boolean) => {
      if (label) label.textContent = ok ? (kind === 'email' ? T.copied : T.discordCopied) : T.fail;
      if (ok) say(kind === 'email' ? T.copiedSaid : T.discordSaid);
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        if (label) label.textContent = idle;
      }, 2400);
    };
    if (navigator.clipboard?.writeText)
      navigator.clipboard.writeText(text).then(
        () => show(true),
        () => show(false),
      );
    else show(false);
  }

  // ---------------------------------------------------------------- Globo del footer: subir al cielo (Créditos)
  // Clic normal con movimiento completo: el globo sube y la página se va al cielo antes de abrir Créditos.
  // Con teclas (nueva pestaña) o sin movimiento, el enlace funciona como siempre.
  const footBalloon = $<HTMLAnchorElement>('a.foot-balloon');
  footBalloon?.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !moves(state.prefs))
      return;
    e.preventDefault();
    runAscent(footBalloon, root);
  });
  // «Atrás» desde Créditos restaura la home tal como se fue (bfcache): se quita el velo.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) resetAscent(root);
  });

  // ---------------------------------------------------------------- «Mi rincón»: levantar la esquina del footer
  // Clic normal con movimiento completo: la hoja se despega por completo (scripts/lib/peel.ts), debajo queda el
  // escritorio armado y entonces se navega; Mi rincón arranca con ese mismo cuadro. Sin movimiento, con teclas o clic
  // medio, el enlace funciona como siempre. «Atrás» desde Mi rincón: del bfcache la home vuelve con la capa cubriendo
  // y la hoja se acuesta; sin bfcache, Mi rincón deja `corner-back` y la home arranca cubierta (is-uncorner).
  const cornerLink = $<HTMLAnchorElement>('a.corner-link');
  const peel = cornerLink ? createPeel(root, cornerLink) : null;
  if (cornerLink && peel) {
    guardViewTransitions(new URL(cornerLink.href, location.href).pathname);
    cornerLink.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!moves(state.prefs) || state.phase !== 'hero') {
        // Sin despegue: igual la home queda en el historial para que «volver» use history.back().
        handoff.markHome();
        return;
      }
      e.preventDefault();
      peel.lift(() => {
        handoff.markArrival();
        location.assign(cornerLink.href);
      });
    });
    // Cuando el footer se acerca (~1 pantalla) la escena de abajo se rinde oculta y se precarga la ruta.
    const foot = $('.foot');
    if (foot && moves(state.prefs) && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          if (!entries.some((en) => en.isIntersecting)) return;
          io.disconnect();
          peel.warm();
        },
        { rootMargin: '0px 0px 100% 0px' },
      );
      io.observe(foot);
    }
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      // Volvió del bfcache tal como se fue: la marca `corner-back` que haya dejado Mi rincón ya no hace falta.
      handoff.takeBack();
      if (peel.covering) void peel.lay();
    });
    // Gancho de depuración: /?pkseek=0.5 congela el despegue a mitad de camino (capturas y revisión de cuadros).
    const seek = new URLSearchParams(location.search).get('pkseek');
    if (seek != null)
      window.setTimeout(() => {
        smooth.scrollTo(document.documentElement.scrollHeight, true);
        peel.seek(Number(seek) || 0);
      }, 1200);
  }

  // ---------------------------------------------------------------- Corazón (contador universal)
  // El total vive en el Worker (/api/hearts). No es en vivo: se pide una sola vez, cuando el footer
  // se acerca, y al recargar se ve el valor más reciente. Cada navegador manda un corazón una sola
  // vez; el servidor además cuenta una vez por conexión al día y limita los intentos por minuto.
  const HEART_API = '/api/hearts';
  const heartBtn = must('.heart');
  const heartFx = must('.heart .heart-fx');
  const heartSvg = must<SVGSVGElement>('.heart svg');
  const heartCount = must('[data-heart-count]');
  const heartN = must('[data-heart-n]');
  const heartW = must('[data-heart-w]');
  const heartLabel = must('[data-heart-label]');
  const numFmt = new Intl.NumberFormat(document.documentElement.lang || 'es');
  const heart = { count: null as number | null, sending: false, requested: false };

  function renderCount(animate: boolean) {
    const n = heart.count;
    heartCount.classList.toggle('is-ready', n != null);
    if (n == null) return;
    const write = () => {
      heartN.textContent = numFmt.format(n);
      heartW.textContent = n === 1 ? T.one : T.many;
    };
    if (!animate || !moves(state.prefs)) return write();
    // Rueda de número: el anterior sube y se va, el nuevo llega desde abajo (con un poco de desenfoque).
    gsap
      .timeline()
      .to(heartN, { yPercent: -70, opacity: 0, filter: 'blur(3px)', duration: 0.16, ease: 'power2.in' })
      .call(write)
      .fromTo(
        heartN,
        { yPercent: 70, opacity: 0, filter: 'blur(3px)' },
        { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: 0.42, ease: 'back.out(2.4)', clearProps: 'all' },
      );
  }

  function syncLike(animate = false) {
    heartBtn.setAttribute('aria-pressed', String(state.liked));
    heartBtn.setAttribute('aria-label', state.liked ? T.loved : T.heartLabel);
    const text = state.liked ? T.loved : T.like;
    if (heartLabel.textContent === text) return;
    if (!animate || !moves(state.prefs)) {
      heartLabel.textContent = text;
      return;
    }
    gsap
      .timeline()
      .to(heartLabel, { opacity: 0, y: -6, filter: 'blur(4px)', duration: 0.14, ease: 'power2.in' })
      .call(() => {
        heartLabel.textContent = text;
      })
      .fromTo(
        heartLabel,
        { opacity: 0, y: 10, rotation: -5, filter: 'blur(4px)' },
        {
          opacity: 1,
          y: 0,
          rotation: 0,
          filter: 'blur(0px)',
          duration: 0.5,
          ease: 'back.out(2)',
          clearProps: 'opacity,transform,filter',
        },
      );
  }

  async function fetchHearts() {
    if (heart.requested) return;
    heart.requested = true;
    try {
      const r = await fetch(HEART_API, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(String(r.status));
      const { count } = (await r.json()) as { count: number };
      // Si el clic llegó antes que la respuesta, no se pisa la suma local.
      if (heart.count == null) heart.count = count;
    } catch {
      // Sin respuesta (sin red o el Worker caído): se muestra 0 antes que dejar el hueco vacío.
      heart.count ??= 0;
    }
    renderCount(false);
  }

  // Pedir el total solo cuando el footer está por verse: nada de red al cargar la página.
  const heartIo = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        heartIo.disconnect();
        fetchHearts();
      }
    },
    { rootMargin: '600px 0px' },
  );
  heartIo.observe(heartBtn);

  /** Ráfaga: corazoncitos y papelitos que salen del corazón y caen. */
  const BURST_COLORS = ['#D6284A', '#F0C32E', '#F4EFE2', '#2F5DA8', '#E9A88A'];
  const MINI_HEART =
    'M50 86C20 66 6 50 6 30 6 16 17 6 30 6 40 6 46 12 50 20 54 12 60 6 70 6 83 6 94 16 94 30 94 50 80 66 50 86Z';
  function heartBurst(count: number, reach: number) {
    for (let i = 0; i < count; i++) {
      const a = (-90 + (i - (count - 1) / 2) * (300 / count)) * (Math.PI / 180) + gsap.utils.random(-0.2, 0.2);
      const isHeart = i % 3 === 0;
      const el = document.createElement('i');
      el.className = isHeart ? 'hfx hfx-heart' : 'hfx hfx-bit';
      const color = BURST_COLORS[i % BURST_COLORS.length];
      if (isHeart)
        el.innerHTML = `<svg viewBox="0 0 100 92"><path d="${MINI_HEART}" fill="${color}" stroke="#1B1A18" stroke-width="7"/></svg>`;
      else el.style.background = color;
      heartFx.append(el);
      const dist = reach * gsap.utils.random(0.75, 1.15);
      gsap
        .timeline({ onComplete: () => el.remove() })
        .fromTo(
          el,
          { x: 0, y: 0, scale: 0.4, rotation: 0, opacity: 1 },
          {
            x: Math.cos(a) * dist,
            y: Math.sin(a) * dist,
            scale: isHeart ? gsap.utils.random(0.8, 1.1) : 1,
            rotation: gsap.utils.random(-160, 160),
            duration: 0.55,
            ease: 'power3.out',
          },
        )
        .to(
          el,
          { y: `+=${gsap.utils.random(18, 34)}`, opacity: 0, scale: 0.5, duration: 0.45, ease: 'power1.in' },
          '-=0.08',
        );
    }
  }

  function heartPop(first: boolean) {
    if (!moves(state.prefs)) return;
    const fill = $$('.h-fill, .h-scrib', heartSvg);
    const tl = gsap.timeline();
    // Anticipación (se encoge), golpe (se pasa) y asentado, como un latido.
    tl.to(heartSvg, { scale: 0.78, duration: 0.1, ease: 'power2.out', transformOrigin: '50% 60%' })
      .to(heartSvg, { scale: first ? 1.22 : 1.1, rotation: first ? -6 : 0, duration: 0.2, ease: 'back.out(3)' })
      .to(heartSvg, { scale: 1, rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' });
    if (first) {
      tl.fromTo(
        fill,
        { scale: 0.3, opacity: 0, transformOrigin: '50% 60%' },
        { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(2)', clearProps: 'all' },
        0.08,
      );
      tl.call(() => heartBurst(12, 92), [], 0.12);
    } else {
      tl.call(() => heartBurst(5, 60), [], 0.1);
    }
  }

  async function sendHeart() {
    if (state.liked) {
      // Ya se contó: solo un latido de cariño, sin red.
      heartPop(false);
      return;
    }
    if (heart.sending) return;
    heart.sending = true;
    state.liked = true;
    if (!isLocal) save('heart1', true);
    heartPop(true);
    syncLike(true);
    say(T.lovedSaid);
    // Suma optimista; luego se toma el total real del servidor.
    if (heart.count != null) {
      heart.count += 1;
      renderCount(true);
    }
    if (isLocal) {
      // Solo se ve la suma en pantalla: el contador real no cambia y al recargar vuelve al total publicado.
      heart.sending = false;
      return;
    }
    try {
      const r = await fetch(HEART_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ heart: 1 }),
      });
      const data = (await r.json().catch(() => null)) as { count?: number } | null;
      if (typeof data?.count === 'number' && data.count !== heart.count) {
        heart.count = data.count;
        renderCount(true);
      }
    } catch {
      /* sin red: el corazón queda guardado en este navegador */
    } finally {
      heart.sending = false;
    }
  }

  // ---------------------------------------------------------------- Clics (delegados)
  root.addEventListener('click', (e) => {
    const target = e.target as Element;
    const link = target.closest<HTMLAnchorElement>('a[data-lang-link]');
    if (link) {
      onLangLink(e, link);
      return;
    }
    const btn = target.closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act!;
    const [name, arg, value] = act.split(':');
    switch (name) {
      case 'setMind':
        return switchTheme('mind');
      case 'setSoul':
        return switchTheme('soul');
      case 'toggleTheme':
        return switchTheme(state.theme === 'soul' ? 'mind' : 'soul');
      case 'toggleSound':
        return setPrefs({ sound: !state.prefs.sound });
      case 'openA11y':
        return openA11y(btn);
      case 'closeA11y':
        return panel.close();
      case 'resetA11y':
        setPrefs({ ...defaultPrefs(), hc: false });
        return say(T.resetSaid);
      case 'openMenu':
        return openMenu();
      case 'closeMenu':
        return menu.close();
      case 'go':
        return menuGo(e, arg);
      case 'continue':
        return onContinue();
      case 'tidy':
        return tidy();
      case 'togglePause': {
        const paused = state.prefs.motion === 'paused';
        setPrefs({ motion: paused ? 'full' : 'paused' });
        return say(paused ? T.resumed : T.paused);
      }
      case 'togglePhoto':
        return togglePhoto();
      case 'toggleCerts':
        return toggleCerts(btn);
      case 'work':
        e.preventDefault();
        return goWork(Number(arg));
      case 'faq':
        return toggleFaq(btn);
      case 'copyEmail':
        return copyText('itsmacb.dev@gmail.com', 'email');
      case 'copyDiscord':
        return copyText('devmacb', 'discord');
      case 'toggleLike':
        return void sendHeart();
      case 'pref':
        return setPrefs(
          arg === 'motion' ? { motion: value as Prefs['motion'] } : { scale: Number(value) as Prefs['scale'] },
        );
      case 'toggle': {
        const key = arg as keyof Prefs;
        return setPrefs({ [key]: !state.prefs[key] } as Partial<Prefs>);
      }
      case 'lamp':
        return toggleLamp();
      case 'stk':
        return stickerPlay(btn);
    }
  });

  bindAnchors(root);

  // ---------------------------------------------------------------- Estela del cursor
  const trail = must<HTMLCanvasElement>('.trail');
  const ctx = trail.getContext('2d');
  let pts: { x: number; y: number; t: number; brk?: boolean }[] = [];
  let drawing = false;
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  const sizeTrail = () => {
    trail.width = Math.round(window.innerWidth * dpr());
    trail.height = Math.round(window.innerHeight * dpr());
  };
  const trailOn = () =>
    state.phase === 'hero' && state.prefs.cursorFx && moves(state.prefs) && !menu.open && !panel.open;
  function trailClear() {
    pts = [];
    ctx?.clearRect(0, 0, trail.width, trail.height);
  }
  /**
   * Vida de cada punto de la estela (ms), espacio mínimo entre muestras (px), tope de puntos por rendimiento y cuántos
   * de los más viejos se desvanecen cuando se llega al tope (movimientos muy rápidos), para que la cola no se corte seca.
   */
  const TRAIL_LIFE = 620;
  const TRAIL_STEP = 4;
  const TRAIL_MAX = 280;
  const TRAIL_FADE = 90;
  function drawTrail() {
    if (!ctx) return;
    const now = performance.now();
    const d = dpr();
    pts = pts.filter((p) => now - p.t < TRAIL_LIFE);
    ctx.clearRect(0, 0, trail.width, trail.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const soul = state.theme === 'soul';
    const mid = (p: { x: number; y: number }, q: { x: number; y: number }) => [(p.x + q.x) / 2, (p.y + q.y) / 2];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (b.brk) continue;
      // Se apaga con la edad y, cerca del tope de puntos, también por posición (la cola se desvanece, no se corta).
      const tail = (i + TRAIL_MAX - pts.length) / TRAIL_FADE;
      const k = Math.max(0, Math.min(1 - (now - b.t) / TRAIL_LIFE, tail));
      ctx.strokeStyle = soul ? `rgba(237,230,211,${(k * 0.7).toFixed(3)})` : `rgba(27,26,24,${(k * 0.62).toFixed(3)})`;
      ctx.lineWidth = (1.1 + 1.7 * k) * d;
      // Curva por los puntos medios con la muestra como control: aunque haya pocas muestras (movimiento brusco),
      // el trazo sale redondo y cada tramo empieza justo donde acabó el anterior, sin huecos.
      const prev = pts[i - 2];
      const [sx, sy] = !a.brk && prev ? mid(prev, a) : [a.x, a.y];
      const next = pts[i + 1];
      const [ex, ey] = !next || next.brk ? [b.x, b.y] : mid(a, b);
      ctx.beginPath();
      ctx.moveTo(sx * d, sy * d);
      ctx.quadraticCurveTo(a.x * d, a.y * d, ex * d, ey * d);
      ctx.stroke();
    }
    if (!pts.length) {
      gsap.ticker.remove(drawTrail);
      drawing = false;
    }
  }
  // El puntero salió de la ventana: al volver, la estela empieza otro trazo en vez de unir la salida con la entrada.
  let trailLeft = false;
  window.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget) trailLeft = true;
  });
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || !trailOn()) return;
      // Con movimientos bruscos el navegador junta varias posiciones en un solo evento: se usan todas.
      const samples = e.getCoalescedEvents?.() ?? [];
      for (const s of samples.length ? samples : [e]) {
        const now = performance.now();
        const last = pts[pts.length - 1];
        const dist = last ? Math.hypot(s.clientX - last.x, s.clientY - last.y) : 0;
        // Otro trazo solo si de verdad hubo un salto: entró desde fuera de la ventana, o tras una pausa apareció lejos
        // (una reentrada que no avisó). La velocidad sola ya no corta: un mouse no se teletransporta.
        const brk = !last || trailLeft || (now - last.t > 120 && dist > 140);
        trailLeft = false;
        if (!brk && dist < TRAIL_STEP) continue;
        pts.push({ x: s.clientX, y: s.clientY, t: now, brk });
      }
      if (pts.length > TRAIL_MAX) pts = pts.slice(-TRAIL_MAX);
      if (!drawing) {
        drawing = true;
        gsap.ticker.add(drawTrail);
      }
    },
    { passive: true },
  );
  window.addEventListener('resize', sizeTrail);
  sizeTrail();

  // ---------------------------------------------------------------- Hora en Puebla
  const clock = () => {
    let time: string;
    try {
      time = new Intl.DateTimeFormat('es-MX', {
        timeZone: 'America/Mexico_City',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date());
    } catch {
      const d = new Date();
      time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
    $$('[data-time]').forEach((el) => (el.textContent = time));
  };
  clock();
  window.setInterval(clock, 15000);

  // ---------------------------------------------------------------- Arranque
  syncTheme();
  syncPrefs();
  syncLike();
  setPhase(state.phase);
  arriveFromOtherLang();
  setupMotion();
  if (state.phase === 'splash') startLoader();
  else heroShown(false);
  arriveFromCorner();
  arriveFromPrivacy();
}
