// Boleto para raspar de Preguntas. La capa plateada se pinta en un <canvas> y la ficha le quita material por donde pasa: con el mouse
// encima raspa angosto, y apretando (o con el dedo) raspa parejo. Al bajar, el scroll da la primera raspada para que se note que se
// puede. Con algo más de la mitad raspado se destapa lo que falta, para leer cómodo. El botón lo hace de una vez.
import gsap from 'gsap';
import { clamp01, mix, smooth, type Point } from '../moment/ease';

interface Options {
  /** Hay movimiento: rebabas, ficha que viaja y primera raspada con el scroll. */
  moves: () => boolean;
}

/** Ancho de la raspada (px): apretando, con el mouse encima y la del botón. */
const PRESS = 34;
const HOVER = 17;
const SWEEP = 78;
const STEP = 4;
const MAX_TOUCHES = 60;
const OPEN_AT = 0.56;
const LOOK_EVERY = 260;
/** Cuánto se puede alejar la ficha de la orilla del boleto (px) antes de volver sola a su lugar. */
const LEASH = 190;
/** El borde de la ficha que raspa, respecto a su centro y en partes de su ancho. */
const EDGE: Point = { x: -0.36, y: 0.34 };
/** Dónde queda el centro de la ficha con la nota destapada (px desde la esquina de la ventana). */
const OPEN_REST = { right: 32, top: 24 };
const BITS_MAX = 22;
const BIT_EVERY = 15;
/** La primera raspada, la del scroll: [x, y] en partes de la ventana. */
const TEASE: readonly Point[] = [
  { x: 0.05, y: 0.3 },
  { x: 0.2, y: 0.05 },
  { x: 0.12, y: 0.34 },
  { x: 0.31, y: 0.06 },
  { x: 0.23, y: 0.36 },
  { x: 0.42, y: 0.08 },
];

/** Huella de la ficha: se lleva todo por el centro, y a los lados deja hilitos en el sentido de la raspada. */
function makeBrush(size: number): HTMLCanvasElement {
  const brush = document.createElement('canvas');
  brush.width = brush.height = Math.max(6, Math.round(size));
  const ctx = brush.getContext('2d');
  if (!ctx) return brush;
  const n = brush.width;
  const img = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) {
    const v = (y / n) * 2 - 1;
    // Cada renglón es un hilito: cerca de la orilla unos raspan y otros no.
    const thread = Math.abs(Math.sin(y * 12.9898) * 43758.5453) % 1;
    const bites = Math.abs(v) < 0.62 ? 1 - 0.22 * thread : thread > (Math.abs(v) - 0.5) * 2 ? 0.9 : 0.08;
    for (let x = 0; x < n; x++) {
      const u = (x / n) * 2 - 1;
      const inside = clamp01((1 - Math.hypot(u, v)) * 9);
      img.data[(y * n + x) * 4 + 3] = 255 * inside * bites;
    }
  }
  ctx.putImageData(img, 0, 0);
  return brush;
}

export async function initTicket(wrap: HTMLElement, { moves }: Options): Promise<() => void> {
  const get = <T extends Element = HTMLElement>(sel: string): T => {
    const el = wrap.querySelector<T>(sel);
    if (!el) throw new Error(`Falta ${sel} en el boleto`);
    return el;
  };
  const card = get('.sct');
  const win = get('.sct-win');
  const canvas = get<HTMLCanvasElement>('.sct-coat');
  const coin = get('.sct-coin');
  const button = get<HTMLButtonElement>('.sct-all');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no puede pintar la capa del boleto');

  const foil = new Image();
  foil.src = win.dataset.latex ?? '';
  await Promise.all([foil.decode().catch(() => undefined), document.fonts.ready]);

  let size = { w: 0, h: 0 };
  let scale = 1;
  let brushes = { press: makeBrush(1), hover: makeBrush(1), sweep: makeBrush(1) };
  let last: Point | null = null;
  let travel = 0;
  let looked = 0;
  let full = 1;
  let open = false;
  let running: gsap.core.Timeline | null = null;
  let touched = false;

  /** Capa nueva: metal cepillado, llaves impresas y el aviso. Las orillas quedan un poco disparejas. */
  function coat(): void {
    if (!ctx) return;
    size = { w: win.offsetWidth, h: win.offsetHeight };
    scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.w * scale);
    canvas.height = Math.round(size.h * scale);
    const { w, h } = size;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#a9b0ba';
    ctx.fillRect(0, 0, w, h);
    if (foil.naturalWidth) {
      const k = Math.max(w / foil.naturalWidth, h / foil.naturalHeight);
      ctx.drawImage(foil, 0, 0, foil.naturalWidth * k, foil.naturalHeight * k);
    }
    const css = getComputedStyle(card);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.3);
    ctx.font = `700 15px ${css.getPropertyValue('--ff-t')}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(38, 46, 60, 0.17)';
    for (let row = -9; row <= 9; row++)
      for (let col = -7; col <= 7; col++) ctx.fillText('{ }', col * 58 + (row % 2) * 29, row * 27);
    ctx.restore();
    const [first = '', ...rest] = (win.dataset.here ?? '').split(' ');
    const lines = [first, rest.join(' ')].filter(Boolean);
    const type = Math.min(44, (w * 0.86) / Math.max(...lines.map((l) => l.length)) / 0.72);
    ctx.font = `900 ${type.toFixed(1)}px ${css.getPropertyValue('--ff-d')}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((text, i) => {
      const y = h / 2 + (i - (lines.length - 1) / 2) * type * 1.04;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillText(text, w / 2 + 0.8, y + 1.2);
      ctx.fillStyle = 'rgba(34, 42, 56, 0.82)';
      ctx.fillText(text, w / 2, y);
    });
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < (w + h) / 3; i++) {
      const along = Math.random();
      const side = i % 4;
      const r = 0.6 + Math.random() * 1.5;
      ctx.beginPath();
      ctx.arc(side < 2 ? along * w : side === 2 ? 0 : w, side < 2 ? (side ? h : 0) : along * h, r, 0, 7);
      ctx.fill();
    }
    brushes = { press: makeBrush(PRESS * scale), hover: makeBrush(HOVER * scale), sweep: makeBrush(SWEEP * scale) };
    canvas.style.opacity = '';
    win.classList.add('is-coated');
    win.classList.remove('is-open');
    open = false;
    full = amount() || 1;
  }

  const probe = document.createElement('canvas');
  probe.width = 48;
  probe.height = 32;
  const look = probe.getContext('2d', { willReadFrequently: true });
  function amount(): number {
    if (!look || !canvas.width) return 0;
    look.clearRect(0, 0, 48, 32);
    look.drawImage(canvas, 0, 0, 48, 32);
    const { data } = look.getImageData(0, 0, 48, 32);
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i];
    return sum;
  }

  function scratch(from: Point, to: Point, brush: HTMLCanvasElement): void {
    if (!ctx) return;
    const far = Math.hypot(to.x - from.x, to.y - from.y);
    const n = Math.min(MAX_TOUCHES, Math.max(1, Math.ceil(far / STEP)));
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    const turn = Math.atan2(to.y - from.y, to.x - from.x);
    const r = brush.width / scale / 2;
    for (let i = 1; i <= n; i++) {
      ctx.save();
      ctx.translate(mix(from.x, to.x, i / n), mix(from.y, to.y, i / n));
      ctx.rotate(turn);
      ctx.drawImage(brush, -r, -r, r * 2, r * 2);
      ctx.restore();
    }
    ctx.restore();
    travel += far;
  }

  let alive = 0;
  /** Rebaba plateada que salta de la raspada y cae. */
  function bit(at: Point): void {
    if (!moves() || alive >= BITS_MAX) return;
    alive++;
    const el = document.createElement('i');
    el.className = 'sct-bit';
    el.style.left = `${at.x}px`;
    el.style.top = `${at.y}px`;
    win.append(el);
    const dx = gsap.utils.random(-30, 24);
    const turn = gsap.utils.random(-220, 220);
    el.animate(
      [
        { transform: 'translate(0, 0) rotate(0deg)', easing: 'cubic-bezier(0.3, 0, 0.7, 0.4)' },
        {
          transform: `translate(${dx * 0.5}px, ${gsap.utils.random(-14, -4)}px) rotate(${turn * 0.4}deg)`,
          offset: 0.25,
        },
        {
          transform: `translate(${dx}px, ${gsap.utils.random(48, 110)}px) rotate(${turn}deg)`,
          opacity: 1,
          offset: 0.85,
        },
        { transform: `translate(${dx}px, ${gsap.utils.random(110, 130)}px) rotate(${turn}deg)`, opacity: 0 },
      ],
      { duration: gsap.utils.random(520, 820), easing: 'linear' },
    ).onfinish = () => {
      el.remove();
      alive--;
    };
  }

  /** La ficha, con la orilla que raspa en un punto de la ventana. `up`: despegada del papel. */
  function carry(at: Point, up: number, turn = 0): void {
    const w = coin.offsetWidth;
    const x = win.offsetLeft + at.x - coin.offsetLeft - w / 2 - EDGE.x * w;
    const y = win.offsetTop + at.y - coin.offsetTop - w / 2 - EDGE.y * w;
    coin.style.setProperty('--up', up.toFixed(2));
    coin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg)`;
  }
  /** La suelta: tapado, en su esquina; destapado, arriba a la derecha, donde no tapa ni el texto ni la firma. */
  function drop(): void {
    coin.classList.remove('is-held');
    if (open) {
      const w = coin.offsetWidth;
      carry({ x: win.offsetWidth - OPEN_REST.right + EDGE.x * w, y: OPEN_REST.top + EDGE.y * w }, 0);
      return;
    }
    coin.style.removeProperty('--up');
    coin.style.transform = '';
  }

  function reveal(): void {
    if (open) return;
    open = true;
    last = null;
    unhold();
    win.classList.add('is-open');
    button.textContent = button.dataset.again ?? '';
  }

  /** La ficha recorre toda la ventana en zigzag, a lo mucho en un segundo, y vuelve a su esquina. */
  function sweep(): void {
    if (open || running) return;
    if (!moves()) {
      reveal();
      return drop();
    }
    const rows = Math.max(3, Math.round(size.h / (SWEEP * 0.62)));
    const at: Point = last ? { ...last } : { x: 0, y: 0 };
    let prev: Point | null = null;
    coin.classList.add('is-held');
    running = gsap.timeline({
      onComplete: () => {
        running = null;
        reveal();
        drop();
      },
    });
    for (let i = 0; i <= rows; i++) {
      running.to(at, {
        x: i % 2 ? size.w * 0.98 : size.w * 0.02,
        y: mix(size.h * 0.06, size.h * 0.96, i / rows),
        duration: i ? 0.78 / rows : 0.14,
        ease: 'sine.inOut',
        onUpdate: () => {
          const now = { ...at };
          if (i && prev) scratch(prev, now, brushes.sweep);
          prev = now;
          carry(now, 0.3, i % 2 ? 9 : -9);
          if (travel > BIT_EVERY * 2) {
            travel = 0;
            bit(now);
          }
        },
      });
    }
  }

  function check(force = false): void {
    if (open || running) return;
    const now = performance.now();
    if (!force && now - looked < LOOK_EVERY) return;
    looked = now;
    if (1 - amount() / full >= OPEN_AT) sweep();
  }

  // ---- A mano. El dedo raspa de lado; hacia arriba y abajo la página sigue bajando (touch-action: pan-y).
  const spotOf = (e: PointerEvent): Point => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * size.w, y: ((e.clientY - r.top) / r.height) * size.h };
  };
  let pressed = false;
  const inWindow = (at: Point): boolean => at.x >= 0 && at.y >= 0 && at.x <= size.w && at.y <= size.h;
  /** Qué tan lejos del boleto anda el puntero (px). */
  const away = (e: PointerEvent): number => {
    const r = card.getBoundingClientRect();
    return Math.hypot(
      Math.max(r.left - e.clientX, 0, e.clientX - r.right),
      Math.max(r.top - e.clientY, 0, e.clientY - r.bottom),
    );
  };
  const onMove = (e: PointerEvent): void => {
    if (open || running) return;
    if (e.pointerType === 'touch' && !pressed) return;
    const at = spotOf(e);
    const inside = inWindow(at);
    if (!inside) {
      // Con el mouse la ficha se deja sacar un buen tramo. Sobre un botón o un enlace regresa, para no taparlo.
      const control = e.target instanceof Element && e.target.closest('a, button');
      if (e.pointerType !== 'touch' && (control || away(e) > LEASH)) return letGo();
    }
    touched = true;
    hold();
    if (last) {
      scratch(last, at, pressed ? brushes.press : brushes.hover);
      if (!inside) travel = 0;
      while (travel > BIT_EVERY) {
        travel -= BIT_EVERY;
        bit(at);
      }
    }
    carry(at, pressed && inside ? 0 : 0.35, last ? gsap.utils.clamp(-14, 14, (at.x - last.x) * 1.6) : 0);
    last = at;
    if (inside) check();
  };
  /** La trae en la mano: la sigue también fuera de la ventana. */
  let holding = false;
  function hold(): void {
    coin.classList.add('is-held');
    if (holding) return;
    holding = true;
    window.addEventListener('pointermove', onMove);
    document.documentElement.addEventListener('pointerleave', letGo);
  }
  function unhold(): void {
    holding = false;
    window.removeEventListener('pointermove', onMove);
    document.documentElement.removeEventListener('pointerleave', letGo);
  }
  function letGo(): void {
    pressed = false;
    unhold();
    if (running) return;
    last = null;
    drop();
    check(true);
  }
  const onDown = (e: PointerEvent): void => {
    if (open || running || e.button) return;
    pressed = true;
    // Con el dedo no hay «encima»: la raspada empieza donde se toca.
    if (e.pointerType === 'touch') last = null;
    const at = spotOf(e);
    last ??= { x: at.x - 1, y: at.y };
    onMove(e);
  };
  const onUp = (e: PointerEvent): void => {
    if (!holding) return;
    if (e.pointerType === 'touch') return letGo();
    pressed = false;
    check(true);
  };
  const onButton = (): void => {
    if (running) return;
    touched = true;
    if (!open) return sweep();
    coat();
    drop();
    button.textContent = button.dataset.all ?? '';
    if (moves())
      canvas.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }], {
        duration: 420,
        easing: 'ease-out',
      });
  };
  canvas.addEventListener('pointerenter', onMove);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', letGo);
  button.addEventListener('click', onButton);

  coat();

  // ---- La primera raspada la da el scroll. No se deshace: lo raspado, raspado está.
  const hint = { p: 0 };
  let given = 0;
  const legs = TEASE.length - 1;
  const teaseAt = (t: number): Point => {
    const at = clamp01(t) * legs;
    const i = Math.min(legs - 1, Math.floor(at));
    const go = smooth(at - i);
    return { x: mix(TEASE[i].x, TEASE[i + 1].x, go) * size.w, y: mix(TEASE[i].y, TEASE[i + 1].y, go) * size.h };
  };
  const tease = moves()
    ? gsap.to(hint, {
        p: 1,
        ease: 'none',
        onUpdate: () => {
          if (!moves() || touched || open || running || hint.p <= given) return;
          const hops = Math.max(1, Math.ceil((hint.p - given) * legs * 6));
          for (let i = 1; i <= hops; i++)
            scratch(teaseAt(mix(given, hint.p, (i - 1) / hops)), teaseAt(mix(given, hint.p, i / hops)), brushes.press);
          given = hint.p;
          if (travel > BIT_EVERY) {
            travel = 0;
            bit(teaseAt(given));
          }
          coin.classList.add('is-held');
          if (given < 1) carry(teaseAt(given), 0, Math.cos(given * legs * Math.PI) * 9);
          else drop();
        },
        scrollTrigger: { trigger: card, start: 'top 62%', end: 'top 30%', scrub: 0.4 },
      })
    : null;

  // Si la ventana cambia de tamaño se vuelve a cubrir: lo raspado ya no coincide con el texto. Destapada, solo se acomoda la ficha.
  let timer = 0;
  const watch = new ResizeObserver(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (running || Math.abs(win.offsetWidth - size.w) + Math.abs(win.offsetHeight - size.h) < 2) return;
      if (!open) coat();
      drop();
    }, 200);
  });
  watch.observe(win);

  return () => {
    window.clearTimeout(timer);
    watch.disconnect();
    running?.progress(1);
    tease?.scrollTrigger?.kill();
    tease?.kill();
    unhold();
    canvas.removeEventListener('pointerenter', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', letGo);
    button.removeEventListener('click', onButton);
    drop();
  };
}
