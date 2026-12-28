// Todo lo que hace falta tener listo antes de prender el cuarto: la malla, las imágenes, los sombreadores y qué tan rápida es la tarjeta. Se
// alista a escondidas (desde el footer de la home, o detrás de la foto quieta): así el primer cuadro ya sale completo.
import paperUrl from '../../../assets/macb/bench/paper-hd@2x.webp?url';
import frontUrl from '../../../assets/macb/corner/room/front.avif?url';
import phoneUrl from '../../../assets/macb/corner/room/phone.avif?url';
import plasterUrl from '../../../assets/macb/corner/room/wall.avif?url';
import { wait } from '../layer';
import { listenBeat } from '../sky/quality';
import { hangUp } from './cards';
import { createCinema, type CinemaGl } from './cinema';
import { OPEN, openness } from './cloth';
import { createRoomGl, openRoom as openContext, type RoomGl, type Scene } from './gl-room';
import { createLeaf, type LeafGl } from './leaf';
import { decode, loadRoom } from './maps';
import { lightFor } from './mood';
import { rangeFor } from './pace';
import { layoutFor, lens } from './rig';
import { printsOf } from './spots';

export interface Kit {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  room: RoomGl;
  leaf: LeafGl;
  /** Las obras que cuelgan, ya en la tarjeta. */
  arts: ReadonlyMap<string, WebGLTexture | null>;
  /** Los fondos de la laptop y del celular. */
  wall: ImageBitmap;
  sky: ImageBitmap;
  /** Cada cuántos segundos pinta el navegador, y cuántos ms le cuesta a la tarjeta un millón de pixeles. */
  beat: number;
  speed: number;
  /** El sombreador de la función: se pide hasta que ya se ve el cuarto. */
  cinema(): Promise<CinemaGl>;
}

/** Con qué tamaño se toma el tiempo, cuántas veces y cuánto rato a lo mucho (ms). */
const TRIAL = { w: 1200, h: 750, rounds: 14, till: 260 } as const;
/** La página de abajo también le pide a la tarjeta: si el tiempo salió malo, se vuelve a tomar otro par de veces, con este descanso (ms). */
const AGAIN = { times: 2, rest: 420 } as const;
/** La tarjeta despierta poco a poco: ya andando, tarda esta parte de lo que midió. Si no fue así, pace.ts baja un escalón. */
const AWAKE = 0.64;
/** Con más ms por millón de pixeles que estos no hay tarjeta de video: pinta el procesador, y no va a mejorar. */
const NO_CARD = 400;

/** Espera a que la tarjeta termine lo que tiene pendiente, sin detener la página. */
function finished(gl: WebGL2RenderingContext): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return Promise.reject(new Error('La tarjeta dejó de contestar'));
  gl.flush();
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return port2.postMessage(0);
      gl.deleteSync(sync);
      port1.close();
      done();
    };
    port2.postMessage(0);
  });
}

/** El cuarto de día, sin que nadie lo toque: con él se calienta la tarjeta y se le toma el tiempo. */
function trial(root: HTMLElement, arts: Kit['arts']): { scene: Scene; line: ReturnType<typeof hangUp> } {
  const aspect = TRIAL.w / TRIAL.h;
  const layout = layoutFor(aspect);
  const line = hangUp(printsOf(root), layout);
  const switches = { night: 0, led: 1, screen: 0.5, keys: 1, strip: 1, beam: 0.01, tint: [0.4, 0.1, 0.1] } as const;
  const scene: Scene = {
    eye: lens(layout.desk, aspect),
    look: layout.desk.at,
    light: lightFor({ ...switches, open: openness(OPEN) }),
    spread: OPEN,
    places: new Map([
      ['letter', layout.letter],
      ['title-es', layout.title],
    ]),
    hidden: new Set(['title-en']),
    pins: line.pins,
    cards: line.spots.map((spot) => ({
      ...spot,
      sway: [0, 0, 0, 0],
      model: layout.title,
      art: arts.get(spot.id) ?? null,
    })),
    blobs: [],
    press: new Float32Array(88),
    wind: [0, 0, 0],
    gust: [0, 0, 0, 0],
    shove: [0, 0],
    screen: null,
    phone: null,
    plain: 0,
    held: 0,
  };
  return { scene, line };
}

/** Los ms que tarda un millón de pixeles. Vale el mejor intento. */
async function clock(
  root: HTMLElement,
  { canvas, gl, room, arts }: Omit<Kit, 'speed'>,
  { fine, most }: ReturnType<typeof rangeFor>,
  signal: AbortSignal,
): Promise<number> {
  const { scene, line } = trial(root, arts);
  const { w, h, rounds, till } = TRIAL;
  [canvas.width, canvas.height] = [w, h];
  room.resize(w, h, { shadow: 1024, taps: 12 });
  room.cord(line.rope.points, line.rope.normals, line.rope.index);
  let speed = Infinity;
  for (let go = 0; go <= AGAIN.times && !signal.aborted; go++) {
    if (go) await wait(AGAIN.rest);
    const since = performance.now();
    for (let i = 0; i < rounds && !signal.aborted && (i < 3 || performance.now() - since < till); i++) {
      const start = performance.now();
      room.draw(scene, true);
      await finished(gl);
      // El primero incluye lo que la tarjeta deja para la hora de la hora.
      if (i > 0) speed = Math.min(speed, ((performance.now() - start) * AWAKE) / ((w * h) / 1e6));
    }
    // Con esto ya sale todo; o va tan lenta que repetirlo solo trabaría la página.
    if (speed <= fine || speed > most * 3) break;
  }
  return speed;
}

/** `null` = ahorita la tarjeta no alcanza a mover el cuarto en esta ventana (puede estar ocupada con otra cosa), o ya no se necesita. */
export async function prepareRoom(root: HTMLElement, signal: AbortSignal): Promise<Kit | null> {
  const canvas = root.querySelector<HTMLCanvasElement>('canvas.rn-scene');
  const gl = canvas && openContext(canvas);
  if (!canvas || !gl) throw new Error('Este navegador no da WebGL2');
  const wallpaper = root.querySelector<HTMLImageElement>('.tm-wall');
  const pieces = [...root.querySelectorAll<HTMLElement>('.sh-piece')];
  const small = pieces.map(async ({ dataset }) => [dataset.piece ?? '', await decode(dataset.small ?? '')] as const);
  const [room, leaf, beat, wall, sky, ...prints] = await Promise.all([
    createRoomGl(gl, loadRoom()),
    createLeaf(gl, decode(paperUrl)),
    listenBeat(),
    decode(wallpaper?.src ?? ''),
    decode(phoneUrl),
    ...small,
  ]);
  const arts = new Map(prints.map(([id, image]) => [id, room.picture(image)] as const));
  let coming: Promise<CinemaGl> | null = null;
  const cinema = (): Promise<CinemaGl> => {
    if (coming) return coming;
    const maps = Promise.all([decode(plasterUrl), decode(frontUrl)]).then(([plaster, front]) => ({
      wall: plaster,
      front,
    }));
    coming = createCinema(gl, maps);
    // Si falló la red, se vuelve a pedir cuando haga falta.
    coming.catch(() => (coming = null));
    return coming;
  };
  const kit = { canvas, gl, room, leaf, arts, wall, sky, beat, cinema };
  const range = rangeFor({ w: root.clientWidth || window.innerWidth, h: root.clientHeight || window.innerHeight });
  const speed = await clock(root, kit, range, signal);
  if (speed <= range.most && !signal.aborted) return { ...kit, speed };
  room.dispose();
  if (speed <= NO_CARD || signal.aborted) return null;
  throw new Error(`No hay tarjeta de video: ${speed.toFixed(0)} ms por millón de pixeles`);
}
