// La laptop en pantallas paradas o bajitas (celular y tablet): se ve el mismo escritorio que en compu, entero, y se acerca con dos dedos,
// con doble toque o con los botones. Un dedo lo mueve. Estilos: «La pantalla entera» en styles/corner-screen.css.

/** Mide 16:9, como el vidrio de la laptop: así llena la pantalla del cuarto. */
export const DESK = { w: 1280, h: 720 };
/** Por debajo de este alto (celular acostado), igual que de pie, la laptop se ve entera y con zoom. */
const SHORT = 560;
/** Cuánto se puede acercar, y cuánto acerca cada botón. */
const MOST = 1.8;
const STEP = 1.5;
/** Lo que un dedo puede temblar sin dejar de ser un toque, y lo que dura un doble toque. */
const SLOP = 8;
const TAP_MS = 320;
const TAP_NEAR = 40;

interface Point {
  x: number;
  y: number;
}
interface View {
  s: number;
  x: number;
  y: number;
}

const clamp = (n: number, low: number, high: number): number => Math.min(Math.max(n, low), high);
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

interface Room {
  top: number;
  w: number;
  h: number;
}

/** Dónde cabe la pantalla: debajo de los botones de la página y sin tapar los de zoom (abajo de pie, a un lado acostado). */
function roomFor(view: HTMLElement, bar: HTMLElement): Room {
  const top = (view.closest('.rn')?.querySelector<HTMLElement>('.rn-bar')?.offsetHeight ?? 60) + 8;
  const [w, h] = [view.offsetWidth, view.offsetHeight];
  if (w > h) return { top, w: w - bar.offsetWidth - 16, h: h - top - 8 };
  return { top, w, h: h - top - bar.offsetHeight - 16 };
}
const fitIn = (area: Room): number => Math.min((area.w - 16) / DESK.w, area.h / DESK.h);

/** La caja donde queda la pantalla sin acercar, en px de la ventana: ahí se detiene la cámara del cuarto. `null` si no lleva zoom. */
export function restingBox(view: HTMLElement): { x: number; y: number; w: number; h: number } | null {
  const bar = view.querySelector<HTMLElement>('.tm-zoom');
  if (!bar || !view.classList.contains('is-mini')) return null;
  const area = roomFor(view, bar);
  const s = fitIn(area);
  const [w, h] = [DESK.w * s, DESK.h * s];
  return { x: (area.w - w) / 2, y: area.top + (area.h - h) / 2, w, h };
}

/** `onChange` avisa que la pantalla cambió, para que la copia que se ve de lejos la vuelva a pintar. */
export function createZoom(root: HTMLElement, onChange: () => void): void {
  const view = root.querySelector<HTMLElement>('.rn-stack');
  const desk = view?.querySelector<HTMLElement>('.tm-desk');
  const bar = view?.querySelector<HTMLElement>('.tm-zoom');
  if (!view || !desk || !bar) throw new Error('Falta el zoom de la laptop');

  let now: View = { s: 1, x: 0, y: 0 };
  let isMini = false;
  const fingers = new Map<number, Point>();
  let from: Point = { x: 0, y: 0 };
  let isMoving = false;
  /** El dedo agarró la barra de la ventana: ese arrastre es de desktop.ts. */
  let isHeld = false;
  let tap = { at: 0, x: 0, y: 0 };
  let span = 0;

  const room = (): Room => roomFor(view!, bar!);
  const fit = (): number => fitIn(room());

  function put(next: View): void {
    const area = room();
    const s = clamp(next.s, fit(), MOST);
    const [w, h] = [DESK.w * s, DESK.h * s];
    now = {
      s,
      x: w <= area.w ? (area.w - w) / 2 : clamp(next.x, area.w - w, 0),
      y: h <= area.h ? area.top + (area.h - h) / 2 : clamp(next.y, area.top + area.h - h, area.top),
    };
    desk!.style.transform = `translate(${now.x}px, ${now.y}px) scale(${now.s})`;
    view!.classList.toggle('is-zoomed', now.s > fit() * 1.05);
  }

  /** Acerca o aleja sin que se mueva lo que hay bajo ese punto de la ventana. */
  function zoomAt(s: number, at: Point): void {
    const to = clamp(s, fit(), MOST);
    const k = to / now.s;
    put({ s: to, x: at.x - (at.x - now.x) * k, y: at.y - (at.y - now.y) * k });
  }
  const centre = (): Point => {
    const area = room();
    return { x: area.w / 2, y: area.top + area.h / 2 };
  };
  const reset = (): void => put({ s: fit(), x: 0, y: 0 });

  const local = (e: PointerEvent): Point => {
    const box = view!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  /** Si el dedo va sobre la terminal y esta tiene más texto, primero recorre el texto. Devuelve lo que sobró. */
  function scrollText(target: EventTarget | null, dy: number): number {
    const body = (target as Element | null)?.closest?.<HTMLElement>('.tm-body');
    if (!body || body.scrollHeight <= body.clientHeight) return dy;
    const before = body.scrollTop;
    body.scrollTop -= dy / now.s;
    return dy + (body.scrollTop - before) * now.s;
  }

  view.addEventListener('pointerdown', (e) => {
    if (!isMini || (e.target as Element).closest('.tm-zoom')) return;
    fingers.set(e.pointerId, local(e));
    if (fingers.size === 1) {
      from = local(e);
      isMoving = false;
      isHeld = !!(e.target as Element).closest('.tm-top') && !(e.target as Element).closest('button');
      return;
    }
    const [a, b] = [...fingers.values()];
    span = apart(a, b);
    isMoving = true;
    view.classList.add('is-pinching');
  });

  view.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const at = local(e);
    if (fingers.size > 1) {
      const before = [...fingers.values()];
      fingers.set(e.pointerId, at);
      const after = [...fingers.values()];
      const [old, mid] = [middle(before[0], before[1]), middle(after[0], after[1])];
      const next = apart(after[0], after[1]);
      zoomAt(now.s * (span ? next / span : 1), old);
      put({ s: now.s, x: now.x + mid.x - old.x, y: now.y + mid.y - old.y });
      span = next;
      return;
    }
    fingers.set(e.pointerId, at);
    if (isHeld || (!isMoving && apart(at, from) < SLOP)) return;
    if (!isMoving) {
      isMoving = true;
      view.setPointerCapture(e.pointerId);
    }
    const dy = scrollText(e.target, at.y - was.y);
    put({ s: now.s, x: now.x + at.x - was.x, y: now.y + dy });
  });

  function lift(e: PointerEvent): void {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) return;
    view!.classList.remove('is-pinching');
    const at = local(e);
    if (e.type !== 'pointerup' || isMoving || apart(at, from) >= SLOP) return;
    // Doble toque: entra a leer ahí, o regresa a verlo todo. Los botones y la barra de la ventana tienen lo suyo.
    if (isHeld || (e.target as Element).closest('button')) return;
    const isDouble = e.timeStamp - tap.at < TAP_MS && apart(at, tap) < TAP_NEAR;
    tap = { at: isDouble ? 0 : e.timeStamp, ...at };
    if (!isDouble) return;
    if (now.s > fit() * 1.2) reset();
    else zoomAt(1, at);
  }
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);

  bar.addEventListener('click', (e) => {
    const how = (e.target as Element).closest<HTMLElement>('[data-zoom]')?.dataset.zoom;
    if (how === 'fit') reset();
    else if (how) zoomAt(how === 'in' ? now.s * STEP : now.s / STEP, centre());
  });

  // Con teclado se puede llegar a algo que quedó fuera de la vista: se enseña todo otra vez.
  desk.addEventListener('focusin', (e) => {
    if (!isMini) return;
    const box = (e.target as Element).getBoundingClientRect();
    const screen = view.getBoundingClientRect();
    if (box.left < screen.left || box.right > screen.right || box.top < screen.top || box.bottom > screen.bottom)
      reset();
  });
  // Enfocar algo dentro de una caja transformada puede recorrer la sección.
  view.addEventListener('scroll', () => isMini && view.scrollTo(0, 0));

  let seen = '';
  function check(): void {
    const [w, h] = [view!.offsetWidth, view!.offsetHeight];
    if (!w || !h) return;
    const will = root.classList.contains('is-js') && (h > w || h < SHORT);
    // En celular el alto cambia cuando se esconden las barras: se conserva el zoom, solo se vuelve a acomodar.
    const size = `${will}:${w}`;
    isMini = will;
    view!.classList.toggle('is-mini', will);
    if (!will) {
      desk!.style.transform = '';
      view!.classList.remove('is-zoomed');
    } else if (size !== seen || !view!.classList.contains('is-zoomed'))
      reset(); // sin acercar, siempre se vuelve a centrar
    else put(now);
    if (size !== seen) onChange();
    seen = size;
  }
  // Los botones cambian de medida al llegar la letra, y con ellos el hueco que queda para la pantalla.
  const sized = new ResizeObserver(check);
  sized.observe(view);
  sized.observe(bar);

  // Al llegar la cámara y antes de irse (laptop.ts), la pantalla vuelve a su lugar de reposo.
  view.addEventListener('tm:rest', () => isMini && reset());
  // Al salir, vuelve a verse entera: así entra la próxima vez y así se pinta de lejos.
  let wasOpen = false;
  new MutationObserver(() => {
    const isOpen = view.classList.contains('is-open');
    if (wasOpen && !isOpen && isMini) {
      reset();
      onChange();
    }
    wasOpen = isOpen;
  }).observe(view, { attributeFilter: ['class'] });

  check();
}
