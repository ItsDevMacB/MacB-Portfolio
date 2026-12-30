// La tira de «¿Cómo trabajas?»: un cursor de cartón jala la última cara, la tira se abre como acordeón y al final le da clic al botón.
// Todo sale de un solo avance (0 a 1), así que regresar la dobla igual. Sin escena, la tira está abierta y el cursor descansa sobre el
// botón (fold-strip.css).
import gsap from 'gsap';
import { clamp01, mix, part, px, smooth, spot, type Point, type Span } from '../moment/ease';

/** Tramos del avance: jala, va al botón y le da clic. */
const PULL: Span = [0, 0.76];
const GO: Span = [0.76, 0.93];
const TAP: Span = [0.93, 1];
/** Ángulo de cada cara respecto al tablero (radianes): doblada, y abierta. El papel nunca queda liso del todo. */
const FOLDED = 1.46;
const REST = 0.1;
/** De lado, los dobleces más cerca de la mano se abren primero: cuánto espera cada par. */
const LAG = 0.2;
/** Hacia abajo, cada paso se abre cuando llega: empieza y termina cuando su orilla de arriba pasa por estas alturas de la pantalla. */
const OPENS = { from: 0.98, to: 0.66 };
/** Igual que `perspective` y `perspective-origin` de .lp-strip. */
const LENS = 1300;
const EYE: Point = { x: 0.5, y: 0.3 };
/** La punta de la flecha dentro de su render, en partes de su caja. */
const TIP: Point = { x: 0.09, y: 0.1 };

export function initStrip(section: HTMLElement): () => void {
  const strip = section.querySelector<HTMLElement>('.lp-strip');
  const faces = Array.from(section.querySelectorAll<HTMLElement>('.lp-face'));
  const hand = section.querySelector<HTMLElement>('.lp-hand');
  const shade = section.querySelector<HTMLElement>('.lp-shade');
  const button = section.querySelector<HTMLElement>('.lp-cta');
  if (!strip || !hand || !shade || !button || !faces.length) throw new Error('Faltan piezas de la tira plegada');
  const lights = faces.map((face) => face.querySelector<HTMLElement>('.lp-lit'));
  const pairs = Math.ceil(faces.length / 2);

  let across = true;
  let sizes: number[] = [];
  let starts: number[] = [];
  let room = { w: 1, h: 1 };
  let size = { w: 1, h: 1 };
  let goal: Point = { x: 0, y: 0 };
  const st = { p: 0 };

  function measure(): void {
    if (!strip || !hand || !button) return;
    across = getComputedStyle(strip).getPropertyValue('--across').trim() === '1';
    sizes = faces.map((face) => (across ? face.offsetWidth : face.offsetHeight));
    starts = faces.map((face) => (across ? face.offsetLeft : face.offsetTop));
    room = { w: strip.offsetWidth, h: strip.offsetHeight };
    size = { w: hand.offsetWidth, h: hand.offsetHeight };
    const at = spot(button, strip);
    // Donde la flecha no tapa ni la palabra del botón ni el texto del paso: a la derecha si el texto va abajo, y si va a un lado, abajo.
    const words = button.closest('.lp-face')?.querySelector<HTMLElement>('.lp-txt');
    const beside = !across && Boolean(words && words.offsetTop < button.offsetTop + button.offsetHeight / 2);
    goal = {
      x: at.x + button.offsetWidth * (beside ? 0.34 : 0.97),
      y: at.y + button.offsetHeight * (beside ? 0.9 : 0.72),
    };
  }

  /** Dónde se ve en el tablero un punto de la tira que está a `z` px de altura. */
  const seen = (at: Point, z: number): Point => {
    const k = LENS / (LENS - z);
    const eye = { x: room.w * EYE.x, y: room.h * EYE.y };
    return { x: eye.x + (at.x - eye.x) * k, y: eye.y + (at.y - eye.y) * k };
  };

  function draw(): void {
    if (!strip || !hand || !shade) return;
    const pull = part(st.p, PULL);
    const view = window.innerHeight;
    const top = across ? 0 : strip.getBoundingClientRect().top;
    let at = 0;
    let z = 0;
    faces.forEach((face, i) => {
      const rises = i % 2 === 0;
      let angle: number;
      if (rises) {
        const wait = (pairs - 1 - i / 2) * LAG;
        const open = across
          ? clamp01((pull - wait) / (1 - (pairs - 1) * LAG))
          : clamp01((view * OPENS.from - top - at) / (view * (OPENS.from - OPENS.to)));
        angle = mix(FOLDED, REST, smooth(open));
      } else angle = Math.asin(Math.min(1, z / sizes[i]));
      const shift = px(at - starts[i]);
      const turn = `${(rises ? -angle : angle).toFixed(4)}rad`;
      face.style.transform = across
        ? `translate3d(${shift}, 0, ${px(z)}) rotateY(${turn})`
        : `translate3d(0, ${shift}, ${px(z)}) rotateX(${(rises ? angle : -angle).toFixed(4)}rad)`;
      const lit = lights[i];
      if (lit) lit.style.opacity = (0.16 + 0.84 * Math.sin(angle)).toFixed(3);
      at += sizes[i] * Math.cos(angle);
      z = rises ? sizes[i] * Math.sin(angle) : 0;
    });
    const long = across ? room.w : room.h;
    shade.style.transform = across ? `scaleX(${(at / long).toFixed(4)})` : `scaleY(${(at / long).toFixed(4)})`;

    // La flecha: agarrada de la orilla mientras jala; luego se levanta, va al botón y pica.
    const edge = seen(across ? { x: at - 16, y: room.h * 0.44 } : { x: room.w * 0.6, y: at - 20 }, z);
    const go = smooth(part(st.p, GO));
    const tap = part(st.p, TAP);
    const hop = Math.sin(Math.PI * go);
    const spotX = mix(edge.x, goal.x, go) + hop * 26;
    const spotY = mix(edge.y, goal.y, go) + hop * 18;
    const press = Math.sin(Math.PI * clamp01(tap * 1.25));
    const up = mix(0.55, 0.34, go) + hop * 0.6 - press * 0.34;
    hand.style.setProperty('--up', up.toFixed(3));
    hand.style.transform = `translate(${px(spotX - size.w * TIP.x)}, ${px(spotY - size.h * TIP.y)}) rotate(${(mix(across ? 7 : -4, 0, go) + hop * -9).toFixed(2)}deg) scale(${(1 + up * 0.05).toFixed(3)})`;
    section.classList.toggle('is-tapped', tap > 0.18 && tap < 0.72);
    section.classList.toggle('is-clicked', tap > 0.3);
  }

  section.classList.add('is-live');
  measure();
  draw();
  const tween = gsap.to(st, {
    p: 1,
    ease: 'none',
    onUpdate: draw,
    scrollTrigger: {
      trigger: strip,
      start: 'top 88%',
      // De lado se abre mientras cruza la pantalla; hacia abajo, la orilla va con la línea de lectura.
      end: () => (across ? 'center 50%' : 'bottom 64%'),
      scrub: 0.45,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: draw,
    },
  });

  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
    section.classList.remove('is-live', 'is-tapped', 'is-clicked');
    for (const el of [...faces, ...lights, hand, shade]) el?.removeAttribute('style');
  };
}
