// El teatro de papel del splash: arma el lienzo, lo abre hoja por hoja con cada soplido del globo, cambia de día a noche,
// se asoma hacia donde está el puntero y se rasga al salir. Aquí solo se mueven números; el dibujo está en theatre-shader.ts.
import gsap from 'gsap';
import kraft from '../../../assets/macb/bench/kraft-hd.webp?url';
import kraftDense from '../../../assets/macb/bench/kraft-hd@2x.webp?url';
import paper from '../../../assets/macb/bench/paper-hd.webp?url';
import paperDense from '../../../assets/macb/bench/paper-hd@2x.webp?url';
import { compileAsync } from '../gl';
import { FRAGMENT, UNIFORMS, VERTEX } from './theatre-shader';

/** Los actores van encima del lienzo (son SVG). El teatro pregunta en cada dibujo dónde están, en px de la ventana. */
export interface Cast {
  /** Globo: centro, radio y qué tanto pesa su sombra (0–1). */
  ball: () => readonly [number, number, number, number];
  /** Pies del hombrecito y qué tan pegados están al suelo (0–1). */
  foot: () => readonly [number, number, number];
}

export interface TheatreOptions {
  cast: Cast;
  night: boolean;
  textures: boolean;
  /** El equipo soltó la tarjeta de video: hay que seguir con la escena fija. */
  onLost: () => void;
}

export interface Theatre {
  /** Abre todo lo que toca hasta ese soplido (1 a 5). */
  open: (step: number) => void;
  /** Anochece o amanece, y el panorama se recorre hasta el otro lado. La marca «dusk» es la mitad del cambio de luz. */
  turn: (night: boolean) => gsap.core.Timeline;
  /** Se rasga de arriba abajo y las dos mitades se enrollan hacia su lado. */
  rip: (tl: gsap.core.Timeline, at: number) => void;
  textures: (on: boolean) => void;
  destroy: () => void;
}

const START = {
  frame: 0, // hueco del marco
  sky: 0, // huecos de las tres hojas de cielo
  mid: 0,
  far: 0,
  front: 0, // cerros
  hill: 0,
  back: 0,
  peaks: 0,
  night: 0,
  dusk: 0,
  light: 0,
  /** De dónde sale la luz: 0 es el sol y 1 la luna. */
  moon: 0,
  /** Panorama: 0 es el poniente, con los volcanes, y 1 el oriente, con La Malinche y la ciudad. */
  pan: 0,
  rip: 0,
  curl: 0,
};
type Part = keyof typeof START;

/** Qué se abre con cada soplido, y con cuántos segundos de retraso. */
const OPENING: readonly (readonly (readonly [Part, number])[])[] = [
  [
    ['frame', 0],
    ['front', 0.1],
    ['hill', 0.2],
  ],
  [
    ['sky', 0],
    ['back', 0.14],
  ],
  [['mid', 0]],
  [
    ['far', 0],
    ['peaks', 0.12],
  ],
  [['light', 0.3]],
];

const MAX_DPR = 2;
/** Pixeles con los que arranca y tope: entre uno y otro decide lo que tarde la tarjeta en un cuadro. */
const START_PIXELS = 2.1e6;
const MAX_PIXELS = 8.3e6;
const MIN_SCALE = 0.6;
/** Milisegundos de tarjeta por cuadro, y cuántas veces se mide antes de ajustar. */
const BUDGET = 9;
const PROBES = 10;
/** En reposo solo se mueven el humo, las nubes y la luz, muy despacio: con 30 cuadros por segundo alcanza. */
const CALM = 1 / 30;
const CAM_SPEED = 4.2;
/** Lo que tarda el panorama en ir de un lado al otro, en segundos. */
const TURN = 1.9;

const clamp = gsap.utils.clamp;
const isMouse = (e: PointerEvent) => e.pointerType === 'mouse';

async function texture(gl: WebGL2RenderingContext, unit: number, src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
}

/** Devuelve null si el equipo no puede con WebGL2 o solo lo hace por software: entonces va la escena fija. */
export async function createTheatre(splash: HTMLElement, o: TheatreOptions): Promise<Theatre | null> {
  const stage = splash.querySelector<HTMLElement>('.sp-stage');
  if (!stage) throw new Error('Falta .sp-stage en el splash');
  const canvas = document.createElement('canvas');
  canvas.className = 'sp-gl';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;

  const dense = window.devicePixelRatio > 1.25;
  const [{ program, at }] = await Promise.all([
    compileAsync(gl, VERTEX, FRAGMENT, UNIFORMS),
    texture(gl, 0, dense ? paperDense : paper),
    texture(gl, 1, dense ? kraftDense : kraft),
  ]);
  gl.useProgram(program);
  gl.uniform1i(at.paper, 0);
  gl.uniform1i(at.kraft, 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.clearColor(0, 0, 0, 0);

  const s = { ...START, night: Number(o.night), moon: Number(o.night), pan: Number(o.night) };
  const cam = { x: 0, y: 0, tx: 0, ty: 0 };
  const touch = !window.matchMedia('(pointer: fine)').matches;
  let grain = Number(o.textures);
  let step = 0;
  let w = 1;
  let h = 1;
  let unit = 1;
  let hole: [number, number, number, number] = [0, 0, 1, 1];
  let lamps = [0, 0, 0, 0];
  /** Resolución respecto a la densidad de la pantalla. */
  let scale = 1;
  let dpr = 1;
  let drawn = 0;
  let alive = true;

  const density = () => Math.min(MAX_DPR, window.devicePixelRatio || 1);
  function fit() {
    dpr = density() * scale;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    gl!.viewport(0, 0, canvas.width, canvas.height);
  }

  function measure() {
    const all = splash.getBoundingClientRect();
    const box = stage!.getBoundingClientRect();
    const css = getComputedStyle(stage!);
    const orbX = (parseFloat(css.getPropertyValue('--orn-x')) / 100) * box.width;
    const orbY = box.top + parseFloat(css.getPropertyValue('--on')) * box.height;
    if (Math.abs(all.width - w) > 1 || Math.abs(all.height - h) > 1) {
      w = all.width;
      h = all.height;
      scale = Math.min(scale, Math.sqrt(START_PIXELS / (w * h)) / density());
      fit();
    }
    unit = clamp(0.55, 1.8, 0.35 + 0.65 * Math.min(w / 1440, h / 900));
    hole = [box.left, box.top, box.right, box.bottom];
    lamps = [box.left + orbX, orbY, box.right - orbX, orbY];
    drawn = 0;
  }

  // Cuánto tarda la tarjeta en un cuadro. Se mide con todo abierto, que es lo más pesado, y se ajusta una sola vez.
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const costs: number[] = [];
  let probe: WebGLQuery | null = null;
  function readProbe() {
    if (!probe || !timer || !gl!.getQueryParameter(probe, gl!.QUERY_RESULT_AVAILABLE)) return;
    costs.push(gl!.getQueryParameter(probe, gl!.QUERY_RESULT) / 1e6);
    gl!.deleteQuery(probe);
    probe = null;
    if (costs.length === PROBES) settle([...costs].sort((a, b) => a - b)[PROBES >> 1]);
  }
  function settle(ms: number) {
    const top = Math.min(1, Math.sqrt(MAX_PIXELS / (w * h)) / density());
    const next = clamp(Math.min(MIN_SCALE, top), top, scale * Math.sqrt(BUDGET / Math.max(0.5, ms)));
    if (Math.abs(next / scale - 1) < 0.1) return;
    scale = next;
    fit();
  }

  function draw(time: number) {
    const f = o.cast.foot();
    const [sunX, sunY, moonX, moonY] = lamps;
    gl!.uniform2f(at.res, w, h);
    gl!.uniform1f(at.dpr, dpr);
    gl!.uniform1f(at.unit, unit);
    gl!.uniform4f(at.stage, ...hole);
    gl!.uniform3f(at.foot, ...f);
    gl!.uniform4f(at.ball, ...o.cast.ball());
    gl!.uniform4f(at.holes, s.frame, s.sky, s.mid, s.far);
    gl!.uniform4f(at.hills, s.front, s.hill, s.back, s.peaks);
    gl!.uniform4f(at.mood, s.night, s.dusk, s.light, grain);
    gl!.uniform1f(at.pan, s.pan);
    gl!.uniform2f(at.lamp, sunX + (moonX - sunX) * s.moon, sunY + (moonY - sunY) * s.moon);
    gl!.uniform2f(at.cam, cam.x, cam.y);
    gl!.uniform1f(at.clock, time);
    gl!.uniform2f(at.rip, s.rip, s.curl);
    const ask = timer && !probe && step >= OPENING.length && costs.length < PROBES;
    if (ask) gl!.beginQuery(timer.TIME_ELAPSED_EXT, (probe = gl!.createQuery()));
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (ask) gl!.endQuery(timer.TIME_ELAPSED_EXT);
    drawn = time;
  }

  function tick(time: number, ms: number) {
    if (gl!.isContextLost()) return;
    readProbe();
    if (touch) {
      // Sin puntero, la escena se asoma sola, muy despacio: así también en el celular se ve que hay fondo.
      cam.tx = 0.6 * Math.sin(time * 0.42);
      cam.ty = 0.35 * Math.sin(time * 0.31 + 1);
    }
    const ease = 1 - Math.exp((-ms / 1000) * CAM_SPEED);
    const [dx, dy] = [cam.tx - cam.x, cam.ty - cam.y];
    cam.x += dx * ease;
    cam.y += dy * ease;
    const busy = (!touch && Math.abs(dx) + Math.abs(dy) > 0.004) || gsap.getTweensOf(s).some((t) => t.isActive());
    if (busy || time - drawn >= CALM - 0.004) draw(time);
  }

  const aim = (e: PointerEvent) => {
    if (!isMouse(e)) return;
    cam.tx = clamp(-1, 1, (e.clientX / w) * 2 - 1);
    cam.ty = clamp(-1, 1, (e.clientY / h) * 2 - 1);
  };
  const lost = (e: Event) => {
    e.preventDefault();
    destroy();
    o.onLost();
  };
  const sizes = new ResizeObserver(measure);

  function destroy() {
    if (!alive) return;
    alive = false;
    gsap.ticker.remove(tick);
    gsap.killTweensOf(s);
    sizes.disconnect();
    window.removeEventListener('pointermove', aim);
    canvas.removeEventListener('webglcontextlost', lost);
    gl!.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
    splash.classList.remove('has-gl');
  }

  // El primer cuadro es el cartón cerrado, igual al que ya pinta el CSS: el cambio no se nota.
  measure();
  draw(gsap.ticker.time);
  splash.prepend(canvas);
  splash.classList.add('has-gl');
  sizes.observe(splash);
  sizes.observe(stage);
  window.addEventListener('pointermove', aim, { passive: true });
  canvas.addEventListener('webglcontextlost', lost);
  gsap.ticker.add(tick);

  return {
    open(to) {
      let late = 0;
      for (; step < Math.min(to, OPENING.length); step++) {
        for (const [part, delay] of OPENING[step]) {
          // La luz parpadea al prender, como un foco; el papel llega con un rebote corto.
          const move =
            part === 'light'
              ? { keyframes: { light: [0, 0.6, 0.25, 0.95, 0.75, 1] }, duration: 0.7, ease: 'none' }
              : { [part]: 1, duration: 0.95, ease: 'back.out(1.3)' };
          gsap.to(s, { ...move, delay: delay + late });
        }
        late += 0.12;
      }
    },
    turn(night) {
      const to = Number(night);
      return gsap
        .timeline()
        .addLabel('dusk', TURN * 0.42)
        .to(s, { pan: to, duration: TURN, ease: 'power2.inOut' }, 0)
        .to(s, { night: to, duration: TURN * 0.8, ease: 'sine.inOut' }, TURN * 0.1)
        .to(s, { moon: to, duration: TURN * 0.8, ease: 'power2.inOut' }, TURN * 0.1)
        .to(
          s,
          { keyframes: { dusk: [0, 1, 0], light: [1, 0.55, 1] }, duration: TURN * 0.8, ease: 'sine.inOut' },
          TURN * 0.1,
        );
    },
    rip(tl, at) {
      tl.to(s, { rip: 1, duration: 0.5, ease: 'power1.in' }, at).to(
        s,
        { curl: 1, duration: 0.82, ease: 'power2.in' },
        at + 0.24,
      );
    },
    textures(on) {
      grain = Number(on);
      drawn = 0;
    },
    destroy,
  };
}
