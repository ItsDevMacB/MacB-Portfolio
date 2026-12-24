// El cierre: el globo con cara pasa por detrás de la hoja con el scroll y empuja cada letra troquelada de «GRACIAS», que se abre como
// ventanita con bisagra abajo; al llegar a la última se sale por el hueco y se queda junto a la firma. Todo sale de un solo avance
// (0 a 1): regresar las cierra. Además, el puntero hace viento: las ventanitas cercanas se mecen. Sin escena, ya están abiertas (foot.css).
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { clamp01, mix, part, px, smooth, type Point, type Span } from '../moment/ease';

/** Tramos del avance: el globo recorre la palabra, y se sale por la última letra. */
const FLY: Span = [0, 0.8];
const OUT: Span = [0.8, 1];
/** La letra empieza a abrirse cuando el globo va a llegar a su centro, y en cuánto recorrido se abre (partes del ancho). */
const EARLY = 0.1;
const SWING = 0.15;
/** Cuánto cierra el viento del puntero a la ventanita que tiene encima (grados) y hasta dónde llega (partes del ancho). */
const GUST = 40;
const REACH = 0.16;

interface Leaf {
  flap: HTMLElement;
  leaf: HTMLElement;
  front: HTMLElement;
  back: HTMLElement;
  cast: HTMLElement;
  /** Centro de la letra, en partes del ancho de la palabra. */
  at: number;
  /** Ángulo con el que descansa abierta. */
  open: number;
  wind: { v: number };
  /** Lo último que se dibujó: una ventanita que no cambió no se vuelve a tocar. */
  key: string;
  tone: number;
  shut: boolean | null;
  turned: boolean | null;
}

export function initWord(word: HTMLElement, balloon: HTMLElement): () => void {
  const view = word.querySelector<HTMLElement>('.ft-view');
  const fly = word.querySelector<HTMLElement>('.ft-fly');
  if (!view || !fly) throw new Error('Faltan piezas de la palabra del footer');
  const get = (from: HTMLElement, sel: string): HTMLElement => {
    const el = from.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en una letra del footer`);
    return el;
  };
  const leaves: Leaf[] = [...word.querySelectorAll<HTMLElement>('.ft-flap')].map((flap) => ({
    flap,
    leaf: get(flap, '.ft-leaf'),
    front: get(flap, '.ft-front'),
    back: get(flap, '.ft-back'),
    cast: get(flap, '.ft-cast'),
    at: 0,
    open: parseFloat(flap.style.getPropertyValue('--a')) || -138,
    wind: { v: 0 },
    key: '',
    tone: -1,
    shut: null,
    turned: null,
  }));
  const lines = [...word.querySelectorAll<SVGSVGElement>('.ft-line')].map((svg) => [...svg.querySelectorAll('path')]);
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
    for (const l of leaves) l.at = (l.flap.offsetLeft + l.flap.offsetWidth / 2) / size.w;
    const was = balloon.style.transform;
    balloon.style.transform = 'none';
    const a = word.getBoundingClientRect();
    const b = balloon.getBoundingClientRect();
    balloon.style.transform = was;
    for (const l of leaves) l.key = '';
    home = { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top };
    small = bird.w / (b.width || 1);
  }

  function drawLeaf(l: Leaf, bird_: number, k: number): void {
    const raw = clamp01((bird_ - (l.at - EARLY)) / SWING);
    // El empujón la pasa tantito de su lugar y regresa.
    const t = swing(raw) + Math.sin(Math.PI * raw) * 0.05 * raw;
    const angle = l.open * t + l.wind.v * t;
    const rad = (angle * Math.PI) / 180;
    const key = angle.toFixed(2);
    if (key === l.key) return;
    l.key = key;
    const up = Math.abs(Math.sin(rad));
    l.leaf.style.transform = `rotateX(${key}deg)`;
    // De canto se cambia de cara: solo existe la que se ve, y el navegador arma la mitad de las capas.
    const turned = angle < -90;
    if (turned !== l.turned) {
      l.turned = turned;
      l.front.style.display = turned ? 'none' : '';
      l.back.style.display = turned ? '' : 'none';
    }
    // La luz repinta el papel completo: cambia por pasos, que no se notan, y no en cada cuadro.
    const tone = Math.round(up * 9) / 9;
    if (tone !== l.tone) {
      l.tone = tone;
      l.front.style.setProperty('--dim', (tone * 0.55).toFixed(3));
      l.back.style.setProperty('--lit', tone.toFixed(3));
    }
    // La sombra: la misma letra tirada en la hoja, más corrida mientras más levantada está.
    const lay = -Math.cos(rad);
    l.cast.style.opacity = (clamp01(t * 3) * (0.62 - 0.3 * up)).toFixed(3);
    l.cast.style.transform = `translate(${px(-size.h * 0.16 * up - 4 * t)}, ${px(size.h * 0.12 * up + 5 * t)}) scaleY(${(-Math.max(lay, 0.06)).toFixed(3)})`;
    const shut = raw <= 0.02;
    if (shut === l.shut) return;
    l.shut = shut;
    for (const set of lines) if (set[k]) set[k].style.opacity = shut ? '1' : '0';
  }

  function draw(): void {
    const ahead = part(st.p, FLY);
    const last = leaves[leaves.length - 1].at;
    const at = mix(-0.09, last, ahead);
    const bob = Math.sin(ahead * Math.PI * 5) * size.h * 0.09;
    const out = part(st.p, OUT);
    const lean = Math.sin(ahead * Math.PI * 5 + 0.9) * 7;
    const x = at * size.w;
    const y = size.h * 0.5 + bob * (1 - out);
    fly!.style.transform = `translate(${px(x - bird.w / 2)}, ${px(y - bird.h * 0.4)}) rotate(${(lean * (1 - out)).toFixed(2)}deg)`;
    // Detrás de la hoja, el paisaje baja más lento que la página.
    view!.style.transform = `translateY(${mix(-8, -33, smooth(st.p)).toFixed(2)}%)`;
    leaves.forEach((l, k) => drawLeaf(l, at, k));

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

  // ---- Viento: el puntero pasa por encima y las ventanitas cercanas se cierran un poco; al irse, se mecen y vuelven.
  const pushes = leaves.map((l) =>
    gsap.quickTo(l.wind, 'v', { duration: 0.9, ease: 'elastic.out(1, 0.42)', onUpdate: draw }),
  );
  const last = leaves.map(() => 0);
  const blow = (k: number, v: number): void => {
    if (Math.abs(last[k] - v) < 0.6) return;
    last[k] = v;
    pushes[k](v);
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const r = word.getBoundingClientRect();
    const at = (e.clientX - r.left) / r.width;
    leaves.forEach((l, k) => blow(k, GUST * smooth(clamp01(1 - Math.abs(at - l.at) / REACH))));
  };
  const onLeave = (): void => leaves.forEach((_, k) => blow(k, 0));
  word.addEventListener('pointermove', onMove);
  word.addEventListener('pointerleave', onLeave);

  return () => {
    word.removeEventListener('pointermove', onMove);
    word.removeEventListener('pointerleave', onLeave);
    tween.scrollTrigger?.kill();
    tween.kill();
    for (const l of leaves) {
      gsap.killTweensOf(l.wind);
      for (const el of [l.leaf, l.front, l.back, l.cast]) el.removeAttribute('style');
    }
    for (const el of [view, fly, balloon]) el.removeAttribute('style');
    for (const set of lines) for (const path of set) path.removeAttribute('style');
    word.classList.remove('is-live', 'is-settled');
    balloon.classList.remove('is-flying');
  };
}
