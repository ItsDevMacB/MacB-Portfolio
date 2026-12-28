// La mascota de Claude Code junto a «MacB y Claude»: se pinta en su lienzo (pen.ts), hace sus gracias en su lugar (brain.ts), se deja
// jalar (hand.ts) y regresa sola (ways.ts). En pausa o con movimiento reducido se sienta y cierra los ojos; si la tocan, saluda.
import { FPS, sleep, stand, type Around, type Hour } from './acts';
import { bindHand } from './hand';
import { createPen, SHEET, BODY, CELL, type Pen } from './pen';
import { createBrain } from './brain';
import { byChute, drawHeld, wayHome, type Edges, type Point, type Spot, type Way } from './ways';

export interface Pet {
  /** Cambió la hora del cielo o se pausó el movimiento. */
  wear(mood: { theme: 'mind' | 'soul'; isCalm: boolean }): void;
  /** Dieron corazón. */
  love(): void;
  /** En qué tiempo va la música; `null` = no suena. */
  hear(beat: () => number | null): void;
}

const GREETING = 900;
/** Desde qué tan arriba llega la primera vez. */
const ARRIVAL = 220;
const LONGEST_FRAME = 0.05;
/** Con Créditos guardado, cada cuánto se asoma a ver si ya volvió, en ms. */
const PEEK = 500;
/** A esta distancia del puntero ya le llama la atención. */
const NEAR = 140;
const HOME: Spot = { x: 0, y: 0, turn: 0 };

/** El lienzo al tamaño de la pantalla: cada unidad cae en pixeles enteros. */
function fitSheet(pet: HTMLElement, canvas: HTMLCanvasElement, pen: Pen): number {
  pet.style.width = '';
  pet.style.height = '';
  const dpr = window.devicePixelRatio || 1;
  const want = ((pet.offsetWidth || 32) / (BODY.w / CELL)) * dpr;
  const cell = CELL * Math.max(1, Math.round(want / CELL));
  pen.fit(cell);
  const unit = cell / CELL / dpr;
  Object.assign(pet.style, { width: `${BODY.w * unit}px`, height: `${BODY.h * unit}px` });
  Object.assign(canvas.style, {
    width: `${canvas.width / dpr}px`,
    height: `${canvas.height / dpr}px`,
    left: `${-SHEET.x * unit}px`,
    top: `${-SHEET.y * unit}px`,
    transformOrigin: `${(SHEET.x + BODY.w / 2) * unit}px ${(SHEET.y + BODY.h / 2) * unit}px`,
  });
  return unit;
}

export function createPet(root: HTMLElement, isLoved: () => boolean): Pet | null {
  const pet = root.querySelector<HTMLElement>('.sky-pet');
  const canvas = pet?.querySelector('canvas');
  if (!pet || !canvas) return null;
  const pen = createPen(canvas);
  const brain = createBrain();
  const life = new AbortController();
  const signal = life.signal;

  let unit = fitSheet(pet, canvas, pen);
  let spot: Spot = HOME;
  let way: Way | null = null;
  let pointer: Point | null = null;
  let beat: () => number | null = () => null;
  let hour: Hour = 'day';
  let isCalm = false;
  let isHeld = false;
  let hasArrived = false;
  let owesLove = false;
  let [clock, last, drawn, frame, greeting, peek] = [0, 0, -1, 0, 0, 0];

  const now = (): number => Math.floor(clock * FPS);
  /** En la versión quieta está siempre a la vista; en la viva, cuando ya entraron las letras. */
  const isSeen = (): boolean =>
    !root.classList.contains('is-boot') && (!root.classList.contains('is-live') || root.classList.contains('is-up'));
  /** Desde la home, Créditos se queda guardado encima, sin verse. */
  const isShown = (): boolean => root.checkVisibility({ visibilityProperty: true });

  function move(to: Spot): void {
    spot = to;
    const isAway = to !== HOME;
    pet!.style.translate = isAway ? `${to.x}px ${to.y}px` : '';
    canvas!.style.rotate = to.turn ? `${to.turn}deg` : '';
    pet!.closest('.sky-row')?.classList.toggle('is-out', isAway);
  }

  function edges(): Edges {
    const box = pet!.getBoundingClientRect();
    const [left, top] = [box.left - spot.x, box.top - spot.y];
    return { left, top, right: window.innerWidth - left - box.width, bottom: window.innerHeight - top - box.height };
  }

  /** Hacia dónde mira: a donde ande el puntero. */
  function around(): Around {
    const box = pet!.getBoundingClientRect();
    const [dx, dy] = pointer ? [pointer.x - box.left - box.width / 2, pointer.y - box.top - box.height / 2] : [0, 0];
    const side = (d: number): number => (Math.abs(d) > 40 ? Math.sign(d) : 0);
    return { look: [side(dx), side(dy)], beat: beat() };
  }

  function paint(f: number): void {
    drawn = f;
    pen.clear();
    pet!.classList.add('is-drawn');
    if (isHeld) return drawHeld(pen, f, around());
    if (way) return way.draw(pen, f, around());
    if (isCalm) return (greeting ? stand : sleep).draw(pen, greeting ? 5 : 0, { look: [0, 0], beat: null });
    const room = (window.innerWidth - pet!.getBoundingClientRect().right) / unit;
    const { act, since } = brain.at(f, hour, room, beat() !== null);
    act.draw(pen, f - since, around());
  }

  function fly(dt: number): void {
    if (!way || isHeld) return;
    const next = way.step(dt);
    if (next) return move(next);
    const { land } = way;
    way = null;
    move(HOME);
    brain.play(land, now());
    // El corazón que dieron mientras andaba volando lo celebra al llegar.
    if (owesLove) brain.love(now() + land.frames);
    owesLove = false;
  }

  /** La primera vez que se ve, baja en su paracaídas. */
  function arrive(): void {
    hasArrived = true;
    if (isCalm) return;
    const limits = edges();
    const from = { x: 0, y: -Math.min(ARRIVAL, Math.max(96, limits.top - 30)) };
    move({ ...from, turn: 0 });
    way = byChute({ from, speed: { x: 0, y: 90 }, edges: limits, isLoved: isLoved() });
  }

  function beatOnce(ms: number): void {
    if (!pet!.isConnected) return life.abort();
    if (!isShown()) {
      frame = 0;
      peek = window.setTimeout(wake, PEEK);
      return;
    }
    const dt = last ? Math.min(LONGEST_FRAME, (ms - last) / 1000) : 0;
    last = ms;
    clock += dt;
    if (isSeen() && !hasArrived) arrive();
    fly(dt);
    if (now() !== drawn || isHeld) paint(now());
    frame = isCalm && !way && !isHeld ? 0 : requestAnimationFrame(beatOnce);
  }

  function wake(): void {
    if (frame || signal.aborted) return;
    window.clearTimeout(peek);
    last = 0;
    frame = requestAnimationFrame(beatOnce);
  }

  /** Sin movimiento no brinca: abre los ojos y alza la cara un momento. */
  function greet(): void {
    window.clearTimeout(greeting);
    greeting = window.setTimeout(() => {
      greeting = 0;
      paint(now());
    }, GREETING);
    paint(now());
  }

  bindHand(
    pet,
    {
      where: () => ({ at: { x: spot.x, y: spot.y }, edges: edges() }),
      lift() {
        isHeld = true;
        way = null;
        pet.classList.add('is-held');
        wake();
      },
      drag: (to) => move({ ...to, turn: 0 }),
      drop(at, speed, limits) {
        isHeld = false;
        pet.classList.remove('is-held');
        brain.notice(now());
        if (isCalm || !isSeen()) {
          move(HOME);
          return paint(now());
        }
        way = wayHome({ from: at, speed, edges: limits, isLoved: isLoved() });
        wake();
      },
      tap() {
        if (way || isHeld) return;
        if (isCalm) return greet();
        const room = (window.innerWidth - pet.getBoundingClientRect().right) / unit;
        brain.tap(now(), hour, room);
        paint(now());
      },
    },
    signal,
  );
  window.addEventListener(
    'pointermove',
    (e) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (!frame) return;
      const box = pet.getBoundingClientRect();
      if (Math.hypot(e.clientX - box.left, e.clientY - box.top) < NEAR) brain.notice(now());
    },
    { passive: true, signal },
  );
  window.addEventListener(
    'resize',
    () => {
      // En la mano no se le mueve: se acomoda al soltarla.
      if (isHeld) return;
      unit = fitSheet(pet, canvas, pen);
      if (way && owesLove) brain.love(now());
      owesLove = false;
      way = null;
      move(HOME);
      paint(now());
    },
    { passive: true, signal },
  );
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(peek);
  });
  wake();

  return {
    wear(mood) {
      hour = mood.theme === 'soul' ? 'night' : 'day';
      isCalm = mood.isCalm;
      if (isCalm) {
        way = null;
        move(HOME);
        paint(now());
      }
      wake();
    },
    love() {
      if (isCalm) return greet();
      if (way || isHeld) owesLove = true;
      else brain.love(now());
      wake();
    },
    hear(next) {
      beat = next;
      wake();
    },
  };
}
