// Una letra troquelada del footer: la ventanita que cuelga de su doblez, con su sombra y su punteado. Cuánto está abierta lo dice la
// escena (el globo la empuja con el scroll); cuánto cuelga, la bisagra (hinge.ts): se levanta con el puntero encima, se lleva con la mano
// a su hueco y, al soltarla, se cae.
import { angleAt, drop, fallOn, gripAt, grow, isCalm, isFront, type Fall, type Forces, type Lens } from './hinge';

export interface Leaf {
  /** Centro de la letra, en partes del ancho de la palabra. */
  readonly at: number;
  /** ¿La escena ya la abrió del todo? Solo entonces se puede tocar. */
  readonly ready: boolean;
  measure: (lens: Lens, size: { w: number; h: number }) => void;
  /** Cuánto la abrió la escena, de 0 (cerrada) a 1. */
  open: (t: number) => void;
  /** Avanza la física. Dice si todavía se mueve. */
  step: (dt: number) => boolean;
  /** ¿Se puede tomar de ese punto? En px de la palabra; `y`, desde el doblez. */
  covers: (x: number, y: number) => boolean;
  /** Cuánto la levanta el puntero (radianes). Dice si cambió. */
  lift: (v: number) => boolean;
  /** La mano: la toma de ese punto, la lleva y la suelta. */
  grab: (y: number) => void;
  pull: (y: number) => void;
  letGo: () => void;
  /** Un toque: sube sola a su hueco y se vuelve a caer. */
  toss: () => void;
  clear: () => void;
}

/** La mano la lleva pegada; en el toque sube con menos prisa y se queda un instante. */
const HAND = 38;
const TOSS = { firm: 19, time: 0.5 } as const;
/** Cerca de su hueco (radianes) entra sola, y para sacarla hay que jalarla un poco más. */
const SNAP = { into: 0.55, out: 0.7 } as const;
/** Se puede tomar de cualquier parte menos del mero doblez (partes de su alto), y un poco afuera de la orilla (px). */
const NEAR = 0.28;
const SLACK = 12;
/** La luz viene de arriba a la derecha: cuánto se corre la sombra a la izquierda y cuánto se alarga hacia abajo. */
const SLANT = 0.3;
const LONG = 0.22;
/** Alrededor de los 90° se dejan las dos caras: así la que sigue ya está pintada cuando le toca. */
const EDGE = 0.6;

export function makeLeaf(flap: HTMLElement, lines: readonly SVGPathElement[]): Leaf {
  const get = (sel: string): HTMLElement => {
    const el = flap.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en una letra del footer`);
    return el;
  };
  const leaf = get('.ft-leaf');
  const front = get('.ft-front');
  const edge = get('.ft-edge');
  const back = get('.ft-back');
  const cast = get('.ft-cast');
  const rest = Math.abs(parseFloat(flap.style.getPropertyValue('--a')) || 138) * (Math.PI / 180);

  let lens: Lens = { far: 2700, up: 1, x: 0 };
  let box = { from: 0, to: 0, at: 0, h: 1 };
  let scene = 0;
  let s: Fall = { a: rest, w: 0 };
  const forces: Forces = { rest, lift: 0 };
  let grip = 1;
  let left = 0;
  let fits = false;
  /** Va cayendo: hasta que se calma, el puntero de encima no la detiene. */
  let loose = false;
  let wish = 0;
  /** Lo último que se dibujó: lo que no cambió no se vuelve a tocar. */
  const seen = { key: '', tone: -1, shut: null as boolean | null, faces: '' };

  function draw(): void {
    const a = s.a * scene;
    const key = a.toFixed(4);
    if (key === seen.key) return;
    seen.key = key;
    const up = Math.sin(a);
    leaf.style.transform = `rotateX(${((-a * 180) / Math.PI).toFixed(2)}deg)`;
    const faces = Math.abs(a - Math.PI / 2) < EDGE ? 'both' : isFront(lens, a) ? 'front' : 'back';
    if (faces !== seen.faces) {
      seen.faces = faces;
      front.style.display = faces === 'back' ? 'none' : '';
      back.style.display = faces === 'front' ? 'none' : '';
    }
    // La luz repinta el papel completo: cambia por pasos, que no se notan, y no en cada cuadro.
    const tone = Math.round(up * 12) / 12;
    if (tone !== seen.tone) {
      seen.tone = tone;
      front.style.setProperty('--dim', (tone * 0.55).toFixed(3));
      back.style.setProperty('--lit', tone.toFixed(3));
    }
    // Su sombra en la hoja: la misma letra, unida por el doblez, que se acuesta más mientras más levantada está.
    cast.style.opacity = (Math.min(1, a / 0.4) * (0.6 - 0.24 * up)).toFixed(3);
    cast.style.transform = `matrix(1, 0, ${(SLANT * up).toFixed(4)}, ${(Math.cos(a) - LONG * up).toFixed(4)}, 0, 0)`;
    const shut = a < 0.02;
    if (shut === seen.shut) return;
    seen.shut = shut;
    // Embonada, la letra es la hoja: sin canto, solo su punteado.
    edge.style.display = shut ? 'none' : '';
    for (const line of lines) line.style.opacity = shut ? '1' : '0';
  }

  /** Hasta dónde llega la orilla de la letra, en px desde el doblez. */
  const reach = (a: number): number => drop(lens, box.h, a);
  const pull = (y: number): void => {
    const a = angleAt(lens, grip, y);
    fits = a < (fits ? SNAP.out : SNAP.into);
    forces.hold = { a: fits ? 0 : a, firm: HAND };
  };
  /** Sin mano: a caer. */
  const free = (): void => {
    left = 0;
    fits = false;
    loose = true;
    forces.hold = undefined;
    forces.lift = 0;
  };

  return {
    get at() {
      return box.at;
    },
    get ready() {
      return scene >= 1;
    },
    measure(next, size) {
      lens = next;
      const from = flap.offsetLeft;
      const to = from + flap.offsetWidth;
      box = { from, to, at: (from + to) / 2 / size.w, h: size.h };
      seen.key = '';
    },
    open(t) {
      scene = t;
      draw();
    },
    step(dt) {
      if (left > 0) {
        left -= dt;
        if (left <= 0) free();
      }
      s = fallOn(s, forces, dt);
      if (loose && Math.abs(s.a - rest) < 0.12 && Math.abs(s.w) < 1) {
        loose = false;
        forces.lift = wish;
      }
      const calm = isCalm(s, forces);
      if (calm) s = { a: rest - forces.lift, w: 0 };
      flap.classList.toggle('is-awake', !calm);
      draw();
      return !calm;
    },
    covers(x, y) {
      if (scene < 1) return false;
      // Cuenta todo lo que ocupa cuando descansa, aunque en este momento vaya subiendo: así no se le escapa al puntero.
      const now = reach(s.a);
      const top = now < 0 ? now - SLACK : 0;
      if (y < top || y > Math.max(reach(rest), now) + SLACK) return false;
      const a = y < 0 ? s.a : rest;
      const k = grow(lens, Math.min(box.h, Math.max(0, gripAt(lens, y, a))), a);
      const side = (v: number): number => lens.x + (v - lens.x) * k;
      return x > side(box.from) - 5 && x < side(box.to) + 5;
    },
    lift(v) {
      if (v === wish) return false;
      wish = v;
      if (!loose) forces.lift = v;
      return true;
    },
    grab(y) {
      left = 0;
      loose = false;
      const r = gripAt(lens, y, s.a);
      grip = r > 0 && Number.isFinite(r) ? Math.min(box.h, Math.max(box.h * NEAR, r)) : box.h;
      pull(y);
    },
    pull,
    letGo: free,
    toss() {
      left = TOSS.time;
      forces.hold = { a: 0, firm: TOSS.firm };
    },
    clear() {
      flap.classList.remove('is-awake');
      for (const el of [leaf, front, edge, back, cast]) el.removeAttribute('style');
      for (const line of lines) line.removeAttribute('style');
    },
  };
}
