// Lo que hace que la laptop se sienta como una computadora: la ventana se arrastra por su barra (no se cierra) y la mascota, con su
// gorra, pasea por el escritorio: camina por abajo, se sube a la ventana y brinca si le pican. Estilos: styles/corner-screen.css.
import { CAP } from '../clawd/art';
import { drawBody } from '../clawd/body';
import { BODY, CELL, createPen, SHEET } from '../clawd/pen';

/** Lo que de la ventana nunca sale de la pantalla, en px: alcanza para volver a agarrarla. */
const KEPT = 96;
/** Lo que camina por segundo, en cuerpos; lo que dura un brinco y cada paso, en ms. */
const PACE = 1.15;
const JUMP_MS = 620;
const STEP_MS = 140;
/** Lo que se espera al abrir: la cámara ya llegó (laptop.ts) y la ventana está en su sitio. */
const OPEN_MS = 1500;

const between = (a: number, b: number): number => a + Math.random() * (b - a);
const clamp = (n: number, low: number, high: number): number => Math.min(Math.max(n, low), Math.max(low, high));

type Floor = 'desk' | 'window';
type Doing = 'wait' | 'walk' | 'jump';

/** La pantalla sobre la que se miden las cosas: en celular es la caja con zoom; en compu, la sección entera. */
const stageOf = (view: HTMLElement): HTMLElement =>
  view.classList.contains('is-mini') ? (view.querySelector<HTMLElement>('.tm-desk') ?? view) : view;
/** Cuánto se ve encogida (zoom, o la cámara acercándose). */
const scaleOf = (el: HTMLElement): number => el.getBoundingClientRect().width / el.offsetWidth || 1;

/** La ventana se mueve agarrándola de la barra de pestañas; doble clic la regresa a su lugar. */
function drag(view: HTMLElement, win: HTMLElement, top: HTMLElement, onMove: () => void): void {
  let at = { x: 0, y: 0 };
  let hold: { x: number; y: number; low: [number, number]; high: [number, number]; k: number } | null = null;

  const put = (x: number, y: number): void => {
    at = { x, y };
    win.style.transform = x || y ? `translate(${x}px, ${y}px)` : '';
  };

  top.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (e.target as Element).closest('button')) return;
    const box = win.getBoundingClientRect();
    const stage = stageOf(view);
    const screen = stage.getBoundingClientRect();
    const k = scaleOf(stage);
    const ceiling = view.querySelector('.tm-bar')?.getBoundingClientRect().bottom ?? screen.top;
    hold = {
      k,
      x: e.clientX / k - at.x,
      y: e.clientY / k - at.y,
      low: [at.x + (screen.left - box.right) / k + KEPT, at.y + (Math.max(screen.top, ceiling) - box.top) / k],
      high: [at.x + (screen.right - box.left) / k - KEPT, at.y + (screen.bottom - box.top) / k - 48],
    };
    top.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  top.addEventListener('pointermove', (e) => {
    // Con un segundo dedo se está acercando la pantalla, no moviendo la ventana.
    if (!hold || view.classList.contains('is-pinching')) return;
    const [x, y] = [e.clientX / hold.k - hold.x, e.clientY / hold.k - hold.y];
    put(clamp(x, hold.low[0], hold.high[0]), clamp(y, hold.low[1], hold.high[1]));
  });
  const drop = (): void => {
    if (!hold) return;
    hold = null;
    onMove();
  };
  top.addEventListener('pointerup', drop);
  top.addEventListener('pointercancel', drop);
  top.addEventListener('dblclick', (e) => {
    if ((e.target as Element).closest('button')) return;
    put(0, 0);
    onMove();
  });
  // Con otro ancho de pantalla, el lugar de antes puede quedar fuera. El alto solo cambia al esconderse las barras del celular.
  let wide = window.innerWidth;
  window.addEventListener('resize', () => {
    if (window.innerWidth === wide) return;
    wide = window.innerWidth;
    put(0, 0);
  });
}

/** La mascota solo se mueve con la pantalla abierta, a la vista y con el movimiento encendido; si no, queda el dibujo quieto. */
function roam(root: HTMLElement, view: HTMLElement, win: HTMLElement, home: HTMLElement): void {
  const found = view.querySelector<HTMLCanvasElement>('canvas.tm-walker');
  if (!found) return;
  const canvas: HTMLCanvasElement = found;
  const pen = createPen(canvas);

  let unit = 2;
  let dpr = 1;
  let [x, y] = [0, 0];
  let floor: Floor = 'desk';
  let doing: Doing = 'wait';
  let goal = 0;
  let until = 0;
  let isLeft = true;
  let blinkAt = 0;
  let glanceAt = 0;
  let glance = 0;
  let happyUntil = 0;
  let jump = { from: { x: 0, y: 0 }, to: 'desk' as Floor, at: 0 };
  let frame = 0;
  let wake = 0;
  let last = 0;

  const width = (): number => BODY.w * unit;
  const stage = (): HTMLElement => stageOf(view);
  /** El borde de arriba de la ventana, en medidas de la pantalla de la laptop. */
  function ledge(): { left: number; right: number; y: number; isRoomy: boolean } {
    const box = win.getBoundingClientRect();
    const screen = stage().getBoundingClientRect();
    const bar = view.querySelector('.tm-bar')?.getBoundingClientRect().bottom ?? screen.top;
    // Si la cámara todavía se acerca, o hay zoom, la pantalla se ve a otra escala: se mide en las suyas.
    const k = scaleOf(stage());
    const limit = stage().clientWidth - width();
    const left = clamp((box.left - screen.left) / k, 0, limit);
    const right = clamp((box.right - screen.left) / k - width(), left, limit);
    // Arriba de la ventana tiene que caber con todo y gorra, sin meterse bajo la barra.
    const isRoomy = (box.top - Math.max(bar, screen.top)) / k > (BODY.h + 10) * unit;
    return { left, right, y: (box.top - screen.top) / k, isRoomy };
  }
  const ground = (where: Floor): number => (where === 'desk' ? stage().clientHeight : ledge().y);
  const range = (where: Floor): [number, number] => {
    if (where === 'window') return [ledge().left, ledge().right];
    return [8, stage().clientWidth - width() - 8];
  };

  function measure(): void {
    // Medidas de maquetación: mientras la cámara se acerca, la pantalla se ve encogida.
    unit = home.offsetWidth / BODY.w || 2;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    pen.fit(unit * CELL * dpr);
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
  }

  function leap(to: Floor, now: number): void {
    const [low, high] = range(to);
    jump = { from: { x, y }, to, at: now };
    goal = clamp(x + between(-1, 1) * width(), low, high);
    isLeft = goal < x;
    doing = 'jump';
  }

  /** En celular la nota está abajo: la puede cruzar, pero no se queda parada tapándola. */
  function offNote(to: number): number {
    const note = view.querySelector<HTMLElement>('.tm-note');
    if (!note || note.offsetTop + note.offsetHeight < stage().clientHeight - BODY.h * unit) return to;
    const [from, end] = [note.offsetLeft, note.offsetLeft + note.offsetWidth];
    return to + width() > from && to < end ? Math.min(end + 4, stage().clientWidth - width() - 8) : to;
  }

  function decide(now: number): void {
    const dice = Math.random();
    if (floor === 'window' && dice < 0.3) return leap('desk', now);
    if (floor === 'desk' && dice < 0.22 && ledge().isRoomy) return leap('window', now);
    const [low, high] = range(floor);
    goal = floor === 'desk' ? offNote(between(low, high)) : between(low, high);
    isLeft = goal < x;
    doing = 'walk';
  }

  function step(now: number, dt: number): void {
    if (doing === 'jump') {
      const t = Math.min((now - jump.at) / JUMP_MS, 1);
      const land = ground(jump.to);
      x = jump.from.x + (goal - jump.from.x) * t;
      y = jump.from.y + (land - jump.from.y) * t - width() * 1.6 * Math.sin(Math.PI * t);
      if (t < 1) return;
      floor = jump.to;
      doing = 'wait';
      until = now + between(900, 2600);
    }
    // Si movieron la ventana y ya no cabe arriba, baja de un brinco.
    if (floor === 'window' && !ledge().isRoomy) return leap('desk', now);
    y = ground(floor);
    const [low, high] = range(floor);
    x = clamp(x, low, high);
    if (doing === 'walk') {
      const to = clamp(goal, low, high);
      x += Math.sign(to - x) * Math.min(Math.abs(to - x), PACE * width() * dt);
      if (Math.abs(to - x) < 1) {
        doing = 'wait';
        until = now + between(1500, 4200);
      }
    } else if (now > until) decide(now);
  }

  function draw(now: number): void {
    if (now > blinkAt + 140) blinkAt = now + between(1800, 4800);
    if (now > glanceAt) {
      glance = Math.round(between(-1, 1));
      glanceAt = now + between(1200, 3200);
    }
    const odd = Math.floor(now / STEP_MS) % 2;
    const isWalking = doing === 'walk';
    const isUp = doing === 'jump';
    const isHappy = now < happyUntil;
    const bob = isWalking ? odd : 0;
    let legs: [number, number, number, number] = [0, 0, 0, 0];
    if (isUp) legs = [2, 2, 2, 2];
    else if (isWalking) legs = odd ? [2, 0, 2, 0] : [0, 2, 0, 2];
    pen.clear();
    pen.within({ isFlipped: isWalking && isLeft }, () => {
      drawBody(pen, {
        y: bob,
        isTurned: isWalking,
        eyes: isHappy ? 'happy' : now > blinkAt ? 'shut' : 'open',
        look: isWalking || isUp ? [0, 0] : [glance, 0],
        legs,
        arms: isUp || isHappy ? [-4, -4] : [0, 0],
      });
      pen.art(CAP, 8, bob - 8, 2);
    });
    canvas.style.transform = `translate(${Math.round(x - SHEET.x * unit)}px, ${Math.round(y - (SHEET.y + BODY.h) * unit)}px)`;
  }

  function tick(now: number): void {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(now, dt);
    draw(now);
    frame = requestAnimationFrame(tick);
  }

  const isOn = (): boolean =>
    view.classList.contains('is-open') && !root.classList.contains('is-calm') && !document.hidden;

  function start(): void {
    wake = 0;
    if (frame || !isOn()) return;
    measure();
    // Sale de donde está dibujada quieta.
    x = clamp(home.offsetLeft, 8, stage().clientWidth - width() - 8);
    y = stage().clientHeight;
    floor = 'desk';
    doing = 'wait';
    last = performance.now();
    until = last + 1200;
    view.classList.add('has-walker');
    frame = requestAnimationFrame(tick);
  }
  function stop(): void {
    window.clearTimeout(wake);
    wake = 0;
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    view.classList.remove('has-walker');
    pen.clear();
  }

  function check(): void {
    if (!isOn()) return stop();
    if (!frame && !wake) wake = window.setTimeout(start, OPEN_MS);
  }
  const watch = new MutationObserver(check);
  watch.observe(view, { attributeFilter: ['class'] });
  watch.observe(root, { attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', check);
  window.addEventListener('resize', () => frame && measure());
  view.addEventListener('click', (e) => {
    if (!frame) return;
    const screen = stage().getBoundingClientRect();
    const k = scaleOf(stage());
    const [px, py] = [(e.clientX - screen.left) / k - x, y - (e.clientY - screen.top) / k];
    if (px < 0 || px > width() || py < 0 || py > BODY.h * unit) return;
    happyUntil = performance.now() + 900;
    if (doing !== 'jump') leap(floor, performance.now());
  });
  check();
}

/** `onMove` avisa que la pantalla cambió, para que la copia que se ve de lejos la vuelva a pintar. */
export function createDesktop(root: HTMLElement, onMove: () => void): void {
  const view = root.querySelector<HTMLElement>('.rn-stack');
  const win = view?.querySelector<HTMLElement>('.tm-win');
  const top = view?.querySelector<HTMLElement>('.tm-top');
  const pet = view?.querySelector<HTMLElement>('.tm-pet');
  if (!view || !win || !top || !pet) throw new Error('Falta el escritorio de la laptop');
  drag(view, win, top, onMove);
  roam(root, view, win, pet);
}
