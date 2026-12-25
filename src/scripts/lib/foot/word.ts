// El cierre: el globo con cara pasa por detrás de la hoja con el scroll y empuja cada letra troquelada de «GRACIAS», que se abre como
// ventanita con bisagra abajo; al llegar a la última se sale por el hueco y se queda junto a la firma. Todo sale de un solo avance
// (0 a 1): regresar las cierra. Ya abiertas, las letras son de quien las toque (hands.ts) y se caen por su peso (leaf.ts, hinge.ts).
// Sin escena, ya están abiertas (foot.css).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp01, mix, part, px, smooth, type Point, type Span } from '../moment/ease';
import { takeHands } from './hands';
import type { Lens } from './hinge';
import { makeLeaf } from './leaf';

/** Tramos del avance: el globo recorre la palabra y se sale por la última letra, que termina de abrirse mientras él sale. */
const FLY: Span = [0, 0.8];
const OUT: Span = [0.8, 1];
const LAST: Span = [0.8, 0.92];
/** La letra empieza a abrirse cuando el globo va a llegar a su centro, y en cuánto recorrido se abre (partes del ancho). */
const EARLY = 0.1;
const SWING = 0.15;

export function initWord(word: HTMLElement, balloon: HTMLElement): () => void {
  const view = word.querySelector<HTMLElement>('.ft-view');
  const fly = word.querySelector<HTMLElement>('.ft-fly');
  if (!view || !fly) throw new Error('Faltan piezas de la palabra del footer');
  const zone = word.parentElement ?? word;
  const lines = [...word.querySelectorAll<SVGSVGElement>('.ft-line')].map((svg) => [...svg.querySelectorAll('path')]);
  const leaves = [...word.querySelectorAll<HTMLElement>('.ft-flap')].map((flap, k) =>
    makeLeaf(
      flap,
      lines.map((set) => set[k]),
    ),
  );
  const swing = gsap.parseEase('power2.inOut');
  const st = { p: 0 };
  let size = { w: 1, h: 1 };
  let bird = { w: 1, h: 1 };
  /** Dónde queda el globo suelto respecto a la palabra (su centro) y qué tanto más chico va por dentro. */
  let home: Point = { x: 0, y: 0 };
  let small = 1;

  function measure(): void {
    size = { w: word.offsetWidth || 1, h: word.offsetHeight || 1 };
    bird = { w: fly!.offsetWidth || 1, h: fly!.offsetHeight || 1 };
    const css = getComputedStyle(word);
    const [x, y] = css.perspectiveOrigin.split(' ').map(parseFloat);
    const lens: Lens = { far: parseFloat(css.perspective) || 2700, up: size.h - y, x };
    for (const l of leaves) l.measure(lens, size);
    const was = balloon.style.transform;
    balloon.style.transform = 'none';
    const a = word.getBoundingClientRect();
    const b = balloon.getBoundingClientRect();
    balloon.style.transform = was;
    home = { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top };
    small = bird.w / (b.width || 1);
  }

  /** Cuánto abrió el globo una letra: el empujón la pasa tantito de su lugar y regresa. */
  const opening = (raw: number): number => swing(raw) + Math.sin(Math.PI * raw) * 0.05 * raw;

  function draw(): void {
    const ahead = part(st.p, FLY);
    const at = mix(-0.09, leaves[leaves.length - 1].at, ahead);
    const bob = Math.sin(ahead * Math.PI * 5) * size.h * 0.09;
    const out = part(st.p, OUT);
    const lean = Math.sin(ahead * Math.PI * 5 + 0.9) * 7;
    const x = at * size.w;
    const y = size.h * 0.5 + bob * (1 - out);
    fly!.style.transform = `translate(${px(x - bird.w / 2)}, ${px(y - bird.h * 0.4)}) rotate(${(lean * (1 - out)).toFixed(2)}deg)`;
    // Detrás de la hoja, el paisaje baja más lento que la página.
    view!.style.transform = `translateY(${mix(-8, -33, smooth(st.p)).toFixed(2)}%)`;
    const push = at + (SWING - EARLY) * part(st.p, LAST);
    for (const l of leaves) l.open(opening(clamp01((push - l.at + EARLY) / SWING)));

    // Ya en su lugar, las ventanitas se mecen; mientras se mueven con el scroll, no.
    word.classList.toggle('is-settled', out >= 0.98);

    // Se asoma por el hueco (un círculo que se abre), crece y se va flotando a su lugar.
    const go = smooth(part(out, [0.12, 1]));
    const seen = out > 0.02;
    fly!.style.visibility = seen ? 'hidden' : '';
    balloon.style.visibility = seen ? '' : 'hidden';
    // Su letrero se pega hasta que ya casi llegó.
    balloon.classList.toggle('is-flying', go < 0.86);
    const scale = mix(small, 1, go);
    const dy = y + bird.h * 0.1;
    const wave = Math.sin(go * Math.PI) * size.h * 0.34;
    balloon.style.transform = `translate(${px((x - home.x) * (1 - go))}, ${px((dy - home.y) * (1 - go) - wave)}) scale(${scale.toFixed(3)}) rotate(${(Math.sin(go * Math.PI * 2) * -8).toFixed(2)}deg)`;
    balloon.style.clipPath = go < 0.5 ? `circle(${mix(30, 130, go * 2).toFixed(1)}% at 50% 40%)` : '';
  }

  word.classList.add('is-live');
  measure();
  draw();
  const tween = gsap.to(st, {
    p: 1,
    ease: 'none',
    onUpdate: draw,
    scrollTrigger: {
      trigger: word,
      start: 'top 94%',
      // Es lo último de la página: termina un poco antes de que se acabe el scroll, mida lo que mida la ventana.
      end: (self) => {
        const from = self?.start ?? 0;
        const fit = word.getBoundingClientRect().bottom + window.scrollY - window.innerHeight * 0.44;
        return Math.max(from + 200, Math.min(fit, ScrollTrigger.maxScroll(window) - 26));
      },
      scrub: 0.5,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: draw,
    },
  });

  // ---- La mano. La física solo corre mientras una letra se mueve; al quedarse quietas se duerme.
  const off = new AbortController();
  const awake = new Set<(typeof leaves)[number]>();
  const tick = (_: number, ms: number): void => {
    hands.follow();
    for (const l of awake) if (!l.step(ms / 1000)) awake.delete(l);
    if (!awake.size) gsap.ticker.remove(tick);
  };
  const wake = (): void => {
    for (const l of leaves) awake.add(l);
    gsap.ticker.add(tick);
  };
  const hands = takeHands({ zone, word, leaves, wake, signal: off.signal });

  return () => {
    hands.still();
    off.abort();
    gsap.ticker.remove(tick);
    tween.scrollTrigger?.kill();
    tween.kill();
    for (const l of leaves) l.clear();
    for (const el of [view, fly, balloon]) el.removeAttribute('style');
    word.classList.remove('is-live', 'is-settled');
    balloon.classList.remove('is-flying');
  };
}
