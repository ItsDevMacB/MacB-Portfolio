// El corazón de Créditos: un globito a medio inflar, amarrado a la firma, que se infla al darlo. Es el mismo del footer (lib/hearts.ts): si
// ya se dio allá, aquí llega inflado. Cómo se ve cada estado está en styles/sky.css; aquí, cuándo cambia y los corazoncitos que suelta.
import { hearts } from '../hearts';

interface Words {
  ask: string;
  off: string;
  on: string;
  said: string;
  one: string;
  many: string;
}

export interface Like {
  /** Lo tocaron. `true` = lo acaban de dar. */
  press(isMoving: boolean): boolean;
  /** Cambió el idioma: los textos llegaron como si no se hubiera dado. */
  reread(): void;
}

/** Tres soplidos, y se asienta. */
const FILL: Keyframe[] = [
  { scale: 0.8 },
  { scale: 0.95, offset: 0.13 },
  { scale: 0.89, offset: 0.23 },
  { scale: 1.08, offset: 0.38 },
  { scale: 1.01, offset: 0.48 },
  { scale: 1.24, offset: 0.68 },
  { scale: 0.96, offset: 0.84 },
  { scale: 1 },
];
const FILL_MS = 1150;
/** Ya estaba dado: un apretoncito. */
const SQUEEZE: Keyframe[] = [{ scale: 1 }, { scale: 0.88, offset: 0.25 }, { scale: 1.07, offset: 0.6 }, { scale: 1 }];
const SQUEEZE_MS = 480;

const between = (from: number, to: number): number => from + Math.random() * (to - from);

/** Un corazoncito que se suelta y se va al cielo como globo, meciéndose. Vive fuera de la página de letras, que se traduce nodo por nodo. */
function release(root: HTMLElement, from: HTMLImageElement, wait: number): void {
  const [sky, box] = [root.getBoundingClientRect(), from.getBoundingClientRect()];
  const bit = from.cloneNode() as HTMLImageElement;
  const size = between(11, 24);
  bit.className = 'sky-bit';
  bit.width = size;
  bit.height = size;
  bit.style.left = `${box.left - sky.left + box.width / 2 - size / 2}px`;
  bit.style.top = `${box.top - sky.top + box.height * 0.3 - size / 2}px`;
  root.append(bit);
  const [side, rise, sway] = [between(-74, 40), between(150, 340), between(10, 26) * (Math.random() < 0.5 ? -1 : 1)];
  const at = (k: number, x: number, scale: number, opacity: number): Keyframe => ({
    transform: `translate(${side * k + x}px, ${-rise * k}px) rotate(${x * 0.7}deg) scale(${scale})`,
    opacity,
    offset: k,
    easing: 'ease-in-out',
  });
  const frames = [
    at(0, 0, 0.2, 0),
    at(0.14, sway, 1, 1),
    at(0.42, -sway, 1, 1),
    at(0.72, sway, 0.94, 0.9),
    at(1, -sway * 0.6, 0.8, 0),
  ];
  const flight = bit.animate(frames, { duration: between(2600, 4200), delay: wait, fill: 'backwards' });
  void flight.finished.finally(() => bit.remove());
}

/** `onWords`: cambió lo que dice y hay que volver a escribirlo en el lienzo. */
export function createLike(root: HTMLElement, onWords: () => void): Like {
  const $ = <E extends HTMLElement = HTMLElement>(sel: string): E => {
    const el = root.querySelector<E>(sel);
    if (!el) throw new Error(`Falta ${sel} en Créditos`);
    return el;
  };
  const [btn, lift, full] = [$('.sky-heart'), $('.sky-lift'), $<HTMLImageElement>('.sky-lift .is-full')];
  const [ask, said] = [$('.sky-ask'), $('.sky-said')];
  const words = (): Words => JSON.parse(btn.dataset.t ?? '{}') as Words;

  function sync(): void {
    const { given, count } = hearts;
    const t = words();
    btn.setAttribute('aria-pressed', String(given));
    ask.textContent = given ? t.on : t.ask;
    const name = given ? t.on : t.off;
    if (count === null) return btn.setAttribute('aria-label', name);
    const style = count > 9999 ? 'compact' : 'standard';
    const total = new Intl.NumberFormat(document.documentElement.lang, { notation: style }).format(count);
    lift.dataset.n = total;
    btn.setAttribute('aria-label', `${name} (${total} ${count === 1 ? t.one : t.many})`);
  }

  btn.hidden = false;
  ask.hidden = false;
  hearts.watch((change) => {
    sync();
    if (change === 'given') onWords();
  });
  void hearts.ask();
  sync();

  return {
    press(isMoving) {
      const isNew = hearts.give();
      if (isNew) said.textContent = words().said;
      if (!isMoving) return isNew;
      lift.animate(isNew ? FILL : SQUEEZE, { duration: isNew ? FILL_MS : SQUEEZE_MS, easing: 'ease-in-out' });
      const [many, start] = isNew ? [8, FILL_MS * 0.62] : [2, SQUEEZE_MS * 0.4];
      for (let i = 0; i < many; i += 1) release(root, full, start + i * 110);
      return isNew;
    },
    reread: sync,
  };
}
