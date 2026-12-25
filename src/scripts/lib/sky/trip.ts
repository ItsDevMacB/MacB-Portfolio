// De la home a Créditos y de regreso sin cambiar de página. Al tocar el globo del footer, la página se suelta y cae como una hoja, el
// globo sube entre las nubes y Créditos se abre encima; al volver, la hoja sube hasta quedar en su lugar. La home nunca se desarma:
// sigue debajo, detenida. El avance lo lleva show.ts y la cuenta está en flight.ts; aquí van la hoja, la dirección y el foco.
// Con menos movimiento, alto contraste o sin WebGL, Créditos aparece encima con un fundido.
import bye from '../../../styles/sky-bye.css?inline';
import clawd from '../../../styles/clawd.css?inline';
import layout from '../../../styles/sky.css?inline';
import scene from '../../../styles/sky-scene.css?inline';
import { isPlainClick } from '../plain-click';
import { INSIDE, type Pose } from './flight';
import { createPageSheet } from './page-sheet';
import { bring, tintBrowser, type Mood } from './panel';
import { MOOD_SECONDS } from './show';
import { mountSky, throughCloud, type Sky } from './sky';

export interface Home {
  root: HTMLElement;
  /** El globo del footer: su enlace dice qué Créditos abrir. */
  balloon: HTMLAnchorElement;
  mood(): Mood;
  /** Detiene el scroll suave, o lo suelta. */
  hold(isHeld: boolean): void;
  /** Se pone al día con lo que se haya cambiado allá arriba. */
  wear(mood: Mood): void;
  /** La ventana cambió con la hoja en el aire: hay que volver a medir las escenas. */
  refit(): void;
}

export interface Trip {
  /** Tocaron el globo. */
  go(): void;
}

/** Preferencias que cambian cómo se ve Créditos. */
const LOOKS = ['hc', 'k125', 'k150'] as const;
/** La pintura es más angosta que el globo de papel: un poco más alta, se ven del mismo tamaño. */
const PLUMP = 1.14;
/** Lo que tarda en aparecer o irse la capa (sky-scene.css, .sky-over). */
const FADE = 320;
/** Cambiar el tema de la home cuesta un tirón: se hace cuando acá arriba ya terminó de anochecer. */
const CHORES = MOOD_SECONDS * 1000 + 400;
/** Sin scroll por este rato, ya se puede alistar la tarjeta sin que se note. */
const STILL = 350;
/** Si el historial no contesta en este rato, se sigue sin él. */
const LOST = 600;

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Espera a que la persona deje de bajar. */
function whenStill(): Promise<void> {
  return new Promise((done) => {
    const off = new AbortController();
    const rest = (): number =>
      window.setTimeout(() => {
        off.abort();
        done();
      }, STILL);
    let timer = rest();
    window.addEventListener(
      'scroll',
      () => {
        window.clearTimeout(timer);
        timer = rest();
      },
      { passive: true, signal: off.signal },
    );
  });
}

/** Los estilos de Créditos llegan como texto, con este archivo: importados a secas, Astro los pondría en la home desde el principio. */
function addStyles(): void {
  const style = document.createElement('style');
  style.textContent = [scene, layout, bye, clawd].join('\n');
  document.head.append(style);
}

/** Trae la página de Créditos y la guarda en una capa encima de todo, sin mostrarla. */
async function bringLayer(href: string): Promise<{ over: HTMLElement; root: HTMLElement; title: string }> {
  const page = await bring(href);
  const found = page.querySelector<HTMLElement>('.sky');
  if (!found) throw new Error('La página de Créditos no trae el cielo');
  const root = document.importNode(found, true);
  root.querySelectorAll('script').forEach((script) => script.remove());
  const over = document.createElement('div');
  over.className = 'sky-over';
  over.append(root);
  // La estela del cursor es de la home: aquí arriba no tiene que dibujar.
  over.addEventListener('pointermove', (e) => e.stopPropagation(), { passive: true });
  addStyles();
  document.body.append(over);
  return { over, root, title: page.title };
}

/** Dónde está la cara del globo de papel, con todo y su vaivén. Si el footer no está a la vista, el globo entra y sale por abajo. */
function poseOf(balloon: HTMLElement): Pose {
  const face = balloon.querySelector<SVGPathElement>('.sk-art .a-head path');
  const float = balloon.querySelector<HTMLElement>('.fb-float');
  if (!face || !float) throw new Error('Falta la cara del globo del footer');
  const box = face.getBoundingClientRect();
  return {
    x: box.left + box.width / 2,
    y: Math.min(box.top + box.height / 2, window.innerHeight + box.height),
    h: box.height * PLUMP,
    turn: ((parseFloat(getComputedStyle(float).rotate) || 0) * Math.PI) / 180,
  };
}

/**
 * Mientras Créditos está encima, la home no existe para el teclado ni para el lector de pantalla: si el foco se mete ahí, regresa a la capa.
 * Con `inert` el navegador vuelve a pintar sus más de cuatro mil elementos, y se sentía un tirón al llegar y otro al irse.
 */
function createGuard(root: HTMLElement, over: HTMLElement): (isOn: boolean) => void {
  let isGuarding = false;
  root.addEventListener('focusin', ({ relatedTarget }) => {
    if (!isGuarding) return;
    const all = [...over.querySelectorAll<HTMLElement>('a[href], button, summary')];
    const stops = all.filter((stop) => stop.checkVisibility({ visibilityProperty: true }));
    // De regreso desde lo primero de la capa se sigue con lo último; si viene de fuera de la página, con lo primero.
    const isBackwards = relatedTarget instanceof Node && over.contains(relatedTarget);
    stops.at(isBackwards ? -1 : 0)?.focus();
  });
  return (isOn) => {
    isGuarding = isOn;
    root.ariaHidden = isOn ? 'true' : null;
  };
}

export async function createTrip(home: Home): Promise<Trip> {
  const { root, balloon } = home;
  const { over, root: page, title } = await bringLayer(balloon.href);
  const [back, heading, foot] = [
    page.querySelector<HTMLAnchorElement>('.sky-back'),
    page.querySelector<HTMLElement>('.sky-title'),
    balloon.closest<HTMLElement>('.foot'),
  ];
  if (!back || !heading || !foot) throw new Error('Al viaje le falta por dónde ir o por dónde volver');
  const sheet = createPageSheet(root, foot);
  const guard = createGuard(root, over);
  const [homeTitle, homeHref] = [document.title, back.href];
  let isUp = false;
  /** En el aire: la hoja va con el globo y el teclado no tiene a dónde ir. */
  let isFlying = false;
  /** Cada viaje tiene su número: el que se quedó a medias ya no acomoda nada. */
  let turn = 0;
  let fromEnd = 0;
  let chores = 0;
  /** Cambió la ventana en pleno vuelo: lo que la home haya medido entonces no sirve. */
  let isStale = false;
  /** La dirección ya es otra vez la de la home. */
  let stepped: (() => void) | null = null;

  const sky: Sky = mountSky(page, home.mood(), {
    from() {
      if (!isFlying) return poseOf(balloon);
      return sheet.tear(() => {
        keepPlace();
        return poseOf(balloon);
      });
    },
    onFrame(_, { sheet: leaf }) {
      if (!isFlying) return;
      // Entre las nubes ya no hay hoja: el lienzo tapa todo y la home se queda como iba.
      if (leaf) sheet.lay(leaf.css);
      over.classList.toggle('is-shut', !leaf);
    },
    onBack(e) {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      void land();
    },
    onMood() {
      window.clearTimeout(chores);
      chores = window.setTimeout(() => {
        home.wear(sky.mood);
        tintBrowser(sky.mood.theme);
      }, CHORES);
    },
  });

  /** El mismo lugar de la home, aunque allá arriba haya cambiado la ventana. Solo con la hoja en su sitio: al caer, alarga la página. */
  const keepPlace = (): void => window.scrollTo(0, document.documentElement.scrollHeight - fromEnd);

  function dress(mood: Mood): void {
    for (const look of LOOKS) page.classList.toggle(look, root.classList.contains(look));
    sky.wear(mood);
    tintBrowser(mood.theme);
    document.title = title;
  }

  async function rise(): Promise<void> {
    if (isUp) return;
    isUp = true;
    turn += 1;
    const mine = turn;
    const mood = home.mood();
    dress(mood);
    const flies = !mood.isCalm && (await sky.light(0));
    if (mine !== turn) return;
    // Si viene cayendo a medio camino, sigue desde ahí.
    const isMidway = flies && over.classList.contains('is-on');
    if (!isMidway) {
      fromEnd = document.documentElement.scrollHeight - window.scrollY;
      sky.place(flies ? 0 : 1);
    }
    home.hold(true);
    isFlying = flies;
    balloon.classList.add('is-aloft');
    over.classList.add('is-on');
    await (flies ? sky.fly(1) : wait(FADE));
    if (mine === turn) moveIn();
  }

  /** Ya arriba: el teclado pasa a Créditos. */
  function moveIn(): void {
    isFlying = false;
    // Con el texto más grande puede no caber: entonces la capa sí tiene scroll.
    over.toggleAttribute('data-lenis-prevent', over.scrollHeight > over.clientHeight);
    heading?.focus({ preventScroll: true });
    guard(true);
  }

  async function land(): Promise<void> {
    if (!isUp) return;
    isUp = false;
    turn += 1;
    const mine = turn;
    window.clearTimeout(chores);
    sky.hush();
    const flies = sky.isLive && !sky.mood.isCalm;
    if (back && back.href !== homeHref) return leave(back.href, flies);
    home.wear(sky.mood);
    document.title = homeTitle;
    over.scrollTop = 0;
    isFlying = flies;
    if (flies) await sky.fly(0);
    else sheet.mend();
    if (mine === turn) await stepBack();
    if (mine !== turn) return;
    keepPlace();
    isFlying = false;
    over.classList.remove('is-on', 'is-shut');
    balloon.classList.remove('is-aloft');
    guard(false);
    home.hold(false);
    balloon.focus({ preventScroll: true });
    // Pegar la hoja obliga a pintarla de nuevo: se hace cuando la capa ya se desvaneció.
    await wait(FADE * 2);
    if (mine !== turn) return;
    sheet.mend();
    if (isStale) home.refit();
    isStale = false;
  }

  /**
   * Volver es «atrás» en el historial. El navegador se detiene un instante al hacerlo y luego pone la página donde se acuerda que iba: por
   * eso se hace ya aterrizado, con todo quieto y la capa todavía encima.
   */
  async function stepBack(): Promise<void> {
    if (!history.state?.sky) return;
    const isThere = new Promise<void>((done) => (stepped = () => requestAnimationFrame(() => done())));
    history.back();
    await Promise.race([isThere, wait(LOST)]);
    stepped = null;
  }

  /** Cambió el idioma allá arriba: la home de abajo ya no es la suya. */
  async function leave(href: string, flies: boolean): Promise<void> {
    if (!flies) return location.replace(href);
    if (await sky.fly(INSIDE)) throughCloud(() => location.replace(href));
  }

  window.addEventListener('popstate', () => {
    if (history.state?.sky) void rise();
    else if (stepped) stepped();
    else void land();
  });
  window.addEventListener('resize', () => {
    if (isFlying) isStale = true;
    else if (isUp) sheet.mend();
  });
  document.addEventListener('keydown', (e) => {
    if (!over.classList.contains('is-on')) return;
    if (e.key === 'Escape') void land();
    // A medio vuelo no hay a dónde ir con el teclado.
    else if (e.key === 'Tab' && isFlying) e.preventDefault();
  });
  if (history.state?.sky) void rise();
  else void whenStill().then(() => !home.mood().isCalm && sky.light(0));

  return {
    go() {
      if (isUp) return;
      history.pushState({ sky: true }, '', balloon.href);
      void rise();
    },
  };
}
