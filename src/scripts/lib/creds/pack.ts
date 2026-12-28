// La bolsita de stickers: al abrirla, cada logo sale por la boca, cae en su lugar y se pega; luego asoma su nombre. Al cerrarla
// regresan. Todo sale de un solo reloj en segundos (0 adentro, `end` pegados): si le picas a medio vuelo, vuelven desde ahí.
import gsap from 'gsap';

interface Point {
  x: number;
  y: number;
}
interface Flight {
  /** La copia de adentro, el logo de la lista y su etiqueta. */
  item: HTMLElement;
  badge: HTMLElement;
  label: HTMLElement;
  from: Point;
  to: Point;
  /** Punto más alto del brinco (px). */
  top: number;
  /** Cuándo sale y cuánto tarda en caer (s). */
  at: number;
  fall: number;
  /** Tamaño de adentro contra el de afuera, y giros (grados). */
  small: number;
  lean: readonly [inside: number, outside: number];
  spin: number;
}
interface Show {
  pack: HTMLElement;
  body: HTMLElement;
  list: HTMLElement;
  flights: Flight[];
  heads: HTMLElement[];
  height: number;
  /** Alto del plástico lleno y vacío (px). */
  puff: readonly [full: number, empty: number];
  end: number;
}
export interface PackCalls {
  /** Al empezar a abrir: orillas de arriba y de abajo de todo junto, en la pantalla (px). */
  follow(top: number, bottom: number): void;
  /** Al terminar, con la lista ya en su tamaño final. */
  settled(): void;
}

/** Subida, separación entre uno y otro, aplastón al pegarse y salida del nombre (s). */
const RISE = 0.24;
const STEP = 0.042;
const SLAP = 0.17;
const NAME = 0.3;
/** En cuánto crece la hoja (s): va por delante del primero que cae. */
const GROW = 0.4;
/** Cuándo se pega la cinta con el nombre de cada grupo (s): inicio de la primera, separación y duración. */
const TAPE = [0.12, 0.09, 0.26] as const;
/** Guardarlos corre más rápido que sacarlos. */
const BACK = 0.55;
/** Cuánto libra el cartón (px) y cuánto se acerca a la vista a medio brinco. */
const CLEAR = 6;
const NEAR = 0.2;
const SPINS = [0, 360, -360, 0, 360] as const;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const out3 = (t: number) => 1 - (1 - t) ** 3;
const px = (v: number) => `${v.toFixed(1)}px`;

let clock = { t: 0 };
let running: { tween: gsap.core.Tween; show: Show } | null = null;

const lean = (el: HTMLElement) => Number.parseFloat(el.style.getPropertyValue('--r')) || 0;
/** Orden de salida: las dos columnas se llenan de arriba abajo a la vez. */
const turn = (el: HTMLElement) => {
  const siblings = [...(el.parentElement?.children ?? [])];
  return siblings.indexOf(el);
};

/** Con la lista a la vista: la bolsita ya está vacía. */
function measure(pack: HTMLElement, list: HTMLElement): Show {
  const body = pack.querySelector<HTMLElement>('.bag-body');
  if (!body) throw new Error('A la bolsita le falta el plástico');
  const base = pack.getBoundingClientRect();
  const center = (el: Element): Point => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - base.left, y: r.top + r.height / 2 - base.top };
  };
  const stickers = [...list.querySelectorAll<HTMLElement>('.ck')];
  const spots = stickers.map((ck) => center(ck.querySelector('.ck-badge') ?? ck));
  const height = list.offsetHeight;
  const empty = body.offsetHeight;
  list.hidden = true;
  const full = body.offsetHeight;
  const order = [...stickers].sort((a, b) => turn(a) - turn(b));
  const flights = stickers.map((ck, i): Flight => {
    const item = pack.querySelector<HTMLElement>(`.bag-item[data-i="${ck.dataset.i}"]`);
    const badge = ck.querySelector<HTMLElement>('.ck-badge');
    const label = ck.querySelector<HTMLElement>('.ck-label');
    if (!item || !badge || !label) throw new Error('A un sticker le falta una parte');
    const from = center(item);
    const to = spots[i];
    const top = -item.offsetHeight / 2 - CLEAR - (i % 3) * 16;
    return {
      item,
      badge,
      label,
      from,
      to,
      top,
      at: order.indexOf(ck) * STEP,
      // La misma gravedad de subida y de bajada: lo que cae más lejos tarda más.
      fall: RISE * Math.sqrt((to.y - top) / (from.y - top)),
      small: item.offsetHeight / badge.offsetHeight,
      lean: [lean(item), lean(ck)],
      spin: SPINS[i % SPINS.length],
    };
  });
  list.hidden = false;
  const land = Math.max(...flights.map((f) => f.at + RISE + f.fall));
  const heads = [...list.querySelectorAll<HTMLElement>('.ck-head')];
  return { pack, body, list, flights, heads, height, puff: [full, empty], end: land + SLAP + NAME };
}

function render({ body, list, flights, heads, height, puff }: Show, t: number) {
  const grown = out3(clamp01(t / GROW));
  list.style.height = px(height * grown);
  // La bolsa se desinfla, así que la lista viene subiendo: a cada logo se le descuenta lo que falta.
  const extra = (puff[0] - puff[1]) * (1 - grown);
  body.style.height = px(puff[1] + extra);
  // La bolsa se sacude mientras salen.
  body.style.transform = `rotate(${(1.5 * Math.sin(t * 38) * Math.exp(-t * 4.5)).toFixed(2)}deg)`;
  heads.forEach((el, i) => {
    const laid = out3(clamp01((t - TAPE[0] - i * TAPE[1]) / TAPE[2]));
    el.style.clipPath = laid < 1 ? `inset(-9px ${(100 - laid * 104).toFixed(1)}% -9px -4%)` : '';
    el.style.visibility = laid ? 'visible' : 'hidden';
  });
  for (const f of flights) {
    const land = RISE + f.fall;
    const u = Math.min(Math.max(0, t - f.at), land);
    const air = u / land;
    const x = mix(f.from.x, f.to.x, air);
    const y = f.top + (f.from.y - f.top) * (u / RISE - 1) ** 2;
    const angle = mix(f.lean[0], f.lean[1] + f.spin, air);
    const since = clamp01((t - f.at - land) / SLAP);
    const size = mix(f.small, 1, air) * (1 + NEAR * Math.sin(Math.PI * air)) * (1 - 0.11 * Math.sin(Math.PI * since));
    // Hasta el punto más alto va por dentro (detrás del plástico y del cartón); de ahí en adelante, encima de todo.
    const inside = u < RISE;
    f.item.style.visibility = inside ? 'visible' : 'hidden';
    f.badge.style.visibility = inside ? 'hidden' : 'visible';
    if (inside) {
      const at = `translate(-50%,-50%) translate(${px(x - f.from.x)},${px(y - f.from.y)})`;
      f.item.style.transform = `${at} rotate(${angle.toFixed(2)}deg) scale(${(size / f.small).toFixed(3)})`;
    } else {
      // El renglón ya está girado: el camino se mide en su propio giro.
      const a = (-f.lean[1] * Math.PI) / 180;
      const [dx, dy] = [x - f.to.x, y - f.to.y - extra];
      const at = `translate(${px(dx * Math.cos(a) - dy * Math.sin(a))},${px(dx * Math.sin(a) + dy * Math.cos(a))})`;
      f.badge.style.transform = `${at} rotate(${(angle - f.lean[1]).toFixed(2)}deg) scale(${size.toFixed(3)})`;
    }
    const name = out3(clamp01((t - f.at - land - SLAP * 0.4) / NAME));
    f.label.style.visibility = name ? 'visible' : 'hidden';
    f.label.style.transform = `translateX(${px(-26 * (1 - name))})`;
    f.label.style.clipPath = name < 1 ? `inset(-24px ${(101 - name * 110).toFixed(1)}% -24px -14px)` : '';
  }
}

function clear({ pack, body, list, flights, heads }: Show) {
  pack.classList.remove('is-flying');
  list.style.height = body.style.height = body.style.transform = '';
  for (const el of [...heads, ...flights.flatMap((f) => [f.item, f.badge, f.label])]) {
    el.style.transform = el.style.visibility = el.style.clipPath = '';
  }
}

/** Saca o guarda los stickers. Devuelve cómo pararlo en seco, sin dejar rastro de la animación. */
export function unpack(pack: HTMLElement, list: HTMLElement, open: boolean, calls: PackCalls): () => void {
  if (!running && list.hidden !== open) return () => undefined;
  list.hidden = false;
  const show = running?.show ?? measure(pack, list);
  if (running) running.tween.kill();
  else clock = { t: open ? 0 : show.end };
  pack.classList.add('is-flying');
  render(show, clock.t);
  if (open) {
    const { body } = show;
    const { top } = pack.getBoundingClientRect();
    calls.follow(top, top + pack.offsetHeight - list.offsetHeight - body.offsetHeight + show.puff[1] + show.height);
  }
  const goal = open ? show.end : 0;
  const finish = () => {
    running = null;
    list.hidden = !open;
    clear(show);
    // Volver a medir la página la congela un momento: primero que se pinte el último cuadro. Si ya le picaron otra vez, se mide
    // al terminar esa.
    requestAnimationFrame(() =>
      window.setTimeout(() => {
        if (!running) calls.settled();
      }),
    );
  };
  const tween = gsap.to(clock, {
    paused: true,
    t: goal,
    duration: Math.abs(goal - clock.t) * (open ? 1 : BACK),
    ease: 'none',
    onUpdate: () => render(show, clock.t),
    onComplete: finish,
  });
  running = { tween, show };
  // Medir y pintar el primer cuadro cuesta: el reloj arranca después, para que el brinco se vea completo.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (running?.tween === tween) tween.play();
    }),
  );
  return () => {
    if (!running) return;
    running.tween.kill();
    running = null;
    clear(show);
  };
}
