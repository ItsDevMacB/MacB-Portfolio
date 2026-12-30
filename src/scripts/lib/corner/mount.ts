// Mi rincón andando, se llegue como se llegue: por su propia página (scripts/corner.ts) o levantando la esquina de la home (trip.ts). Junta
// la barra (sky/panel.ts), las tres vistas y el cuarto en 3D (room.ts). Si el cuarto no se puede prender se queda su foto, con lo mismo.
import type { CornerWords, ViewKey } from '../../../components/corner/view';
import { loadPrefs, savePrefs } from '../prefs';
import { wait, whenStill } from '../layer';
import { bindPanel, tintBrowser, type Mood, type Tint } from '../sky/panel';
import { FLAT, type Fold } from './leaf';
import { createCornerLike } from './like';
import { createReel } from './reel';
import { layoutFor } from './rig';
import type { Kit, Place, Room } from './room';
import { createSheets } from './sheets';
import { createSpots } from './spots';
import { createDesktop } from './desktop';
import { createZoom } from './zoom';
import { createTerm } from './term';
import { createViews } from './views';

export interface CornerHost {
  /** Tocaron «volver» estando frente al escritorio. */
  onBack(e: MouseEvent): void;
  /** Tocaron «escríbeme», en la carta: lleva a Contacto. */
  onWrite?(e: MouseEvent): void;
  /** Cambió el tema, o se pausó el movimiento. */
  onMood?(mood: Mood): void;
  /** Dónde está la persona: con la página encima (`leaf`) o frente al escritorio. Sin ella, siempre frente al escritorio. */
  where?(): Place;
  /** La esquina doblada de la que sale la hoja. Sin ella, la hoja está en blanco y empieza plana. */
  fold?(): Fold;
  /** La hoja ya tapa (o ya destapó) toda la ventana. */
  onCover?(isCovered: boolean): void;
}

export interface Corner {
  readonly mood: Mood;
  readonly isLive: boolean;
  /** Cuántas entradas del historial hay que regresar para salir de aquí. */
  readonly depth: number;
  /** Prende el cuarto donde esté la persona. `false` = no se pudo o no hace falta, y se queda la versión quieta. */
  light(): Promise<boolean>;
  /** `false` = no llegó: otro viaje lo interrumpió. Si a medio camino se pierde la tarjeta, ya no hay hoja que esperar: `true`. */
  fly(to: Place): Promise<boolean>;
  place(at: Place): void;
  wear(mood: Mood): void;
  /** Pinta la barra del navegador como la cortina. */
  tint(): void;
  /** Abre la vista que diga la dirección. */
  sync(isInstant?: boolean): void;
}

/** Color de la barra del navegador: la cortina de día y de noche. */
const CLOTH: Tint = { mind: '#C9BEAC', soul: '#221C20' };
/** Lo que tarda en abrir o cerrar una vista en la quieta (corner.css). */
const FADE = 300;
/** Con un juego o un video de fondo, la tarjeta puede ir lenta un rato: cuánto se espera antes de cada otra oportunidad (ms). */
const CHANCES = [8000, 20000, 45000];

export function mountCorner(root: HTMLElement, start: Mood, host: CornerHost): Corner {
  const $ = (sel: string): HTMLElement => {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en Mi rincón`);
    return el;
  };
  const main = $('.rn-main');
  const lampButton = $('.rn-lamp');
  const sections = [...root.querySelectorAll<HTMLElement>('.rn-view')];
  let said = '';
  let client: CornerWords | null = null;
  let kit: { coming: Promise<Kit | null>; stop: AbortController } | null = null;
  let room: Room | null = null;
  /** Ya se intentó y no se pudo: quien entra ve la foto sin esperar. Las otras oportunidades son a escondidas (`later`). */
  let isBeaten = false;
  let misses = 0;
  let chance = 0;
  /** La obra que tocaron; sin ella, la función empieza donde iba. */
  let picked: string | undefined;

  function words(): CornerWords {
    const raw = main.dataset.t ?? '';
    if (!client || raw !== said) [client, said] = [JSON.parse(raw) as CornerWords, raw];
    return client;
  }

  const sheets = createSheets(root, words);
  const term = createTerm(root);
  createDesktop(root, () => term.poke());
  createZoom(root, () => term.poke());
  const reel = createReel(root, words, () => panel.mood.isCalm);
  const spots = createSpots(root);
  const like = createCornerLike(root);
  const views = createViews(root, { words, show });

  /** Con alto contraste (el del sitio o el del sistema) o los efectos 3D apagados se queda la versión quieta. */
  const isWanted = (): boolean =>
    !isBeaten &&
    !root.classList.contains('hc') &&
    loadPrefs().fx3d &&
    !window.matchMedia('(forced-colors: active)').matches;

  async function show(view: ViewKey | null, isInstant: boolean): Promise<boolean> {
    if (view === 'art') reel.open(picked);
    picked = undefined;
    if (room) return (await room.show(view, isInstant)) || isGone();
    for (const section of sections) section.classList.toggle('is-open', section.dataset.view === view);
    if (view === 'letter') sheets.open(!panel.mood.isCalm && !isInstant);
    if (!isInstant) await wait(FADE);
    return true;
  }

  /** La foto del cuarto se tomó con esta misma cámara: las etiquetas caen en su lugar. */
  function lay(): void {
    const size = { w: root.clientWidth, h: root.clientHeight };
    if (room || !size.w) return;
    const layout = layoutFor(size.w / size.h);
    spots.lay(layout.desk, layout, size);
  }

  /** Se perdió el cuarto mientras alguien esperaba que llegara. */
  const isGone = (): boolean => room === null;

  function pack(): NonNullable<typeof kit> {
    const stop = new AbortController();
    return { coming: import('./room').then(({ prepareRoom }) => prepareRoom(root, stop.signal)), stop };
  }

  /** Suelta la tarjeta, también si apenas se estaba alistando. */
  function drop(): void {
    const [was, old] = [room, kit];
    [room, kit] = [null, null];
    old?.stop.abort();
    if (was) return was.dispose();
    old?.coming.then(
      (ready) => ready?.room.dispose(),
      () => undefined,
    );
  }

  /** Se queda la versión quieta. El lienzo se cambia por uno limpio: uno que ya soltó la tarjeta no se puede volver a usar. */
  function settle(): void {
    const isOpen = views.now;
    drop();
    root.classList.remove('is-boot', 'is-awake', 'is-ready', 'is-lifting');
    lampButton.hidden = true;
    const canvas = root.querySelector('canvas.rn-scene');
    canvas?.replaceWith(canvas.cloneNode());
    for (const section of sections) section.classList.toggle('is-open', section.dataset.view === isOpen);
    lay();
    root.classList.add('is-in');
    // El otro tema se funde: su foto se pide cuando ya no estorba.
    window.setTimeout(() => root.classList.add('is-rich'), 1200);
  }

  /** La tarjeta estaba ocupada: se vuelve a probar más tarde, sin que nadie lo espere. */
  function later(): void {
    isBeaten = true;
    window.clearTimeout(chance);
    if (misses === CHANCES.length) return;
    chance = window.setTimeout(() => void whenStill().then(again), CHANCES[misses]);
    misses += 1;
  }

  function again(): void {
    if (room || panel.mood.isCalm) return;
    // Con una vista abierta no: al prender el cuarto, la carta empezaría otra vez en la primera hoja.
    if (views.now) return void (chance = window.setTimeout(again, FADE * 10));
    isBeaten = false;
    void light();
  }

  async function light(): Promise<boolean> {
    if (room) {
      room.stir();
      return true;
    }
    if (!isWanted() || panel.mood.isCalm) {
      settle();
      return false;
    }
    const mine = (kit ??= pack());
    try {
      const [{ openRoom }, ready] = await Promise.all([import('./room'), mine.coming]);
      if (room) return true;
      // Mientras se alistaba pudo pausarse: el lienzo ya es otro, y si se reanudó, de ese se encarga quien lo pidió.
      if (kit !== mine || panel.mood.isCalm) return false;
      if (!ready) {
        settle();
        later();
        return false;
      }
      root.classList.add('is-awake');
      room = openRoom(root, ready, {
        theme: panel.mood.theme,
        start: host.where?.() ?? 'desk',
        sheets,
        term,
        reel,
        spots,
        open(view, piece) {
          picked = piece;
          views.open(view);
        },
        onLamp: (isOn) => lampButton.setAttribute('aria-pressed', String(isOn)),
        fold: () => host.fold?.() ?? FLAT,
        onCover: host.onCover,
        onFail: settle,
      });
      lampButton.hidden = false;
      if (views.now) void room.show(views.now, true);
      root.classList.add('is-ready');
      root.classList.remove('is-boot');
      return true;
    } catch (error: unknown) {
      if (kit !== mine) return false;
      // Sin WebGL, sin memoria o sin red para el cuarto: la foto tiene lo mismo.
      console.error('El cuarto 3D no se pudo prender', error);
      isBeaten = true;
      settle();
      return false;
    }
  }

  async function calm(isCalm: boolean): Promise<void> {
    term.hold(isCalm);
    if (!isCalm) {
      // Reanudar es pedirlo: se vuelve a intentar aunque antes no se haya podido.
      [isBeaten, misses] = [false, 0];
      return void light();
    }
    // Todo regresa a su lugar y se cambia por la foto: es la misma escena.
    await room?.rest();
    if (panel.mood.isCalm) settle();
  }

  function switchLegible(): void {
    const isOn = root.classList.toggle('is-legible');
    savePrefs({ ...loadPrefs(), legible: isOn });
    readLegible();
    room?.reread();
  }
  const readLegible = (): void =>
    root
      .querySelector('[data-act="legible"]')
      ?.setAttribute('aria-checked', String(root.classList.contains('is-legible')));

  const panel = bindPanel(
    root,
    start,
    {
      onTheme(theme) {
        room?.setTheme(theme);
        tintBrowser(theme, CLOTH);
        host.onMood?.(panel.mood);
      },
      onCalm(isCalm) {
        void calm(isCalm);
        host.onMood?.(panel.mood);
      },
      onWords() {
        sheets.reread();
        reel.reread();
        term.reread();
        views.reread();
        readLegible();
        room?.reread();
        lay();
        like.reread();
      },
      onAct(act, e) {
        if (act === 'back') return back(e);
        if (act === 'heart') like.press(!panel.mood.isCalm);
        if (act === 'write') return host.onWrite?.(e);
        if (act === 'lamp') room?.flipLamp();
        if (act === 'legible') switchLegible();
        if (act === 'sheet-prev' || act === 'sheet-next') sheets.turn(act === 'sheet-next' ? 1 : -1);
        if (act === 'art-prev' || act === 'art-next') reel.turn(act === 'art-next' ? 1 : -1);
        if (act === 'swap') reel.swap(Number((e.target as Element).closest<HTMLElement>('[data-to]')?.dataset.to));
      },
    },
    '.rn-page',
  );

  /** Con una vista abierta, la etiqueta regresa al escritorio; frente al escritorio, a la home. */
  function back(e: MouseEvent): void {
    if (!views.now) return host.onBack(e);
    e.preventDefault();
    views.close();
  }

  root.addEventListener('click', (e) => {
    const spot = (e.target as Element).closest<HTMLElement>('.rn-spot[data-open]');
    if (!spot || e.defaultPrevented) return;
    e.preventDefault();
    views.open(spot.dataset.open as ViewKey);
  });
  // En el documento: el foco puede estar fuera de aquí. Quien también escuche Escape (trip.ts) ve que ya se usó.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !views.now) return;
    e.preventDefault();
    views.close();
  });
  window.addEventListener('resize', lay);

  term.hold(panel.mood.isCalm);
  readLegible();
  lay();
  root.classList.add('is-in');

  return {
    get mood() {
      return panel.mood;
    },
    get isLive() {
      return room !== null;
    },
    get depth() {
      return views.depth;
    },
    light,
    fly: async (to) => (await room?.fly(to)) || isGone(),
    place: (at) => room?.place(at),
    wear(mood) {
      panel.wear(mood);
      term.hold(mood.isCalm);
      readLegible();
      room?.setTheme(mood.theme, true);
      if (mood.isCalm) settle();
    },
    tint: () => tintBrowser(panel.mood.theme, CLOTH),
    sync: (isInstant) => views.sync(isInstant),
  };
}
