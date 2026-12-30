// El corazón en Mi rincón: una etiqueta de papel colgada arriba a la derecha, espejo de la de «volver». Es el mismo del footer y de Créditos
// (lib/hearts.ts): si ya se dio allá, aquí llega lleno. Estilos: «El corazón» en styles/corner.css.
import { hearts } from '../hearts';

interface Words {
  ask: string;
  given: string;
  label: string;
  said: string;
  one: string;
  many: string;
}

export interface CornerLike {
  /** Lo tocaron. */
  press(isMoving: boolean): void;
  /** Cambió el idioma: los textos llegaron como si no se hubiera dado. */
  reread(): void;
}

const POP: Keyframe[] = [
  { scale: 1 },
  { scale: 0.8, offset: 0.2 },
  { scale: 1.35, offset: 0.55 },
  { scale: 0.95, offset: 0.8 },
  { scale: 1 },
];
const POP_MS = 620;

export function createCornerLike(root: HTMLElement): CornerLike {
  const $ = (sel: string): HTMLElement => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en Mi rincón`);
    return el;
  };
  const [btn, heart, text] = [$('.rn-like'), $('.rn-like-heart'), $('.rn-like-text')];
  const [total, said] = [$('.rn-like-n'), $('.rn-said')];
  const words = (): Words => JSON.parse(btn.dataset.t ?? '{}') as Words;

  function sync(): void {
    const { given, count } = hearts;
    const t = words();
    const seen = given ? t.given : t.ask;
    const name = given ? t.given : `${t.ask} ${t.label}`;
    btn.setAttribute('aria-pressed', String(given));
    text.textContent = seen;
    if (count === null) return btn.setAttribute('aria-label', name);
    const style = count > 9999 ? 'compact' : 'standard';
    const n = new Intl.NumberFormat(document.documentElement.lang, { notation: style }).format(count);
    total.dataset.n = n;
    btn.setAttribute('aria-label', `${name} (${n} ${count === 1 ? t.one : t.many})`);
  }

  btn.hidden = false;
  hearts.watch(sync);
  void hearts.ask();
  sync();

  return {
    press(isMoving) {
      if (hearts.give()) said.textContent = words().said;
      if (isMoving) heart.animate(POP, { duration: POP_MS, easing: 'ease-in-out' });
    },
    reread: sync,
  };
}
