// De la home a Mi rincón y de regreso sin cambiar de página. La home es la hoja que estaba sobre el escritorio de Mac: al tocar su esquina
// doblada se enrolla, sale de la mesa y la cámara se levanta; al volver, cae otra vez en su lugar. La home nunca se mueve: sigue debajo y
// se ve donde el lienzo es transparente, o sea donde la hoja está plana (leaf.ts). Aquí van la capa, la dirección y el foco.
// Con menos movimiento, alto contraste o sin WebGL, Mi rincón aparece encima con un fundido.
import letter from '../../../styles/corner-letter.css?inline';
import live from '../../../styles/corner-live.css?inline';
import screen from '../../../styles/corner-screen.css?inline';
import show from '../../../styles/corner-show.css?inline';
import desk from '../../../styles/corner.css?inline';
import bar from '../../../styles/page-bar.css?inline';
import type { Home, Trip } from '../door';
import { bringLayer, createGuard, createSteps, nextFrame, wait, whenStill } from '../layer';
import { isPlainClick } from '../plain-click';
import { loadPrefs } from '../prefs';
import type { Mood } from '../sky/panel';
import { session } from '../storage';
import { FLAT, type Fold } from './leaf';
import { mountCorner, type Corner } from './mount';

/** Preferencias de la home que también cambian cómo se ve Mi rincón. */
const LOOKS = ['hc', 'k125', 'k150', 'no-tex'] as const;
/** Lo que tarda en aparecer o irse la capa cuando no hay hoja (corner-live.css, .rn-over). */
const FADE = 320;
/** Cambiar el tema de la home cuesta un tirón: se hace cuando en el cuarto ya terminó de anochecer. */
const CHORES = 4600;
/** Créditos se alista primero: los dos a la vez se sentirían al bajar. */
const AFTER_SKY = 900;
/** Lo que puede traer más de lo que cabe: la carta, la terminal y la historia de cada obra. */
const SCROLLERS = '.rn-letter, .tm-body, .sh-card';

/**
 * Debajo sigue la home: la rueda y el dedo solo mueven lo que aquí tiene más que enseñar. A eso se le pone la marca con la que el scroll
 * suave de la home, que está detenido, lo deja en paz.
 */
function keepScroll(over: HTMLElement): void {
  const guard = (e: WheelEvent | TouchEvent): void => {
    const box = (e.target as Element).closest<HTMLElement>(SCROLLERS);
    const hasMore = box !== null && box.scrollHeight > box.clientHeight + 1;
    box?.toggleAttribute('data-lenis-prevent', hasMore);
    // Con dos dedos o con Ctrl es la lupa del navegador.
    const isZoom = 'touches' in e ? e.touches.length > 1 : e.ctrlKey;
    if (!hasMore && !isZoom && e.cancelable) e.preventDefault();
  };
  over.addEventListener('wheel', guard, { passive: false });
  over.addEventListener('touchmove', guard, { passive: false });
}

export async function createTrip(home: Home, link: HTMLAnchorElement): Promise<Trip> {
  const { root } = home;
  const { over, page, title } = await bringLayer(link.href, '.corner', 'rn-over', [
    bar,
    desk,
    letter,
    screen,
    show,
    live,
  ]);
  const back = page.querySelector<HTMLAnchorElement>('.sky-back');
  const heading = page.querySelector<HTMLElement>('.rn-title');
  if (!back || !heading) throw new Error('A Mi rincón le falta por dónde volver');
  const [homeTitle, homeHref] = [document.title, back.href];
  keepScroll(over);
  const guard = createGuard(root, over);
  const steps = createSteps();
  let isUp = false;
  /** La hoja va en el aire y el teclado no tiene a dónde ir. */
  let isFlying = false;
  /** Cada viaje tiene su número: el que se quedó a medias ya no acomoda nada. */
  let turn = 0;
  let chores = 0;

  // El script que se los pone venía en la página y no corre al traerla.
  page.classList.add('is-js');
  const corner: Corner = mountCorner(page, home.mood(), {
    where: () => (isUp && over.classList.contains('is-on') ? 'desk' : 'leaf'),
    fold: dogEar,
    onBack(e) {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      void land();
    },
    onWrite(e) {
      if (!isPlainClick(e)) return;
      e.preventDefault();
      void land((e.target as Element).closest('a')?.hash);
    },
    onMood() {
      window.clearTimeout(chores);
      chores = window.setTimeout(() => {
        home.wear(corner.mood);
        corner.tint();
      }, CHORES);
    },
  });

  /** La esquina de la home, tal como está: de ahí sale la hoja y ahí cae. La hoja en blanco no es la de la home: no tiene. */
  function dogEar(): Fold {
    const word = link.querySelector('span');
    if (!word || over.classList.contains('is-blank')) return FLAT;
    const { font, textDecorationLine } = getComputedStyle(word);
    return {
      size: link.offsetWidth,
      text: word.textContent.trim(),
      font,
      isMarked: textDecorationLine.includes('underline'),
    };
  }

  function dress(mood: Mood): void {
    for (const look of LOOKS) page.classList.toggle(look, root.classList.contains(look));
    page.classList.toggle('is-legible', loadPrefs().legible);
    corner.wear(mood);
  }

  /** La esquina doblada está hasta abajo: ahí tiene que seguir la home para que la hoja salga y caiga en su lugar. */
  const keepPlace = (): void => window.scrollTo(0, document.documentElement.scrollHeight);

  /** Sale, y avisa en cuanto despegó. */
  async function rise(): Promise<void> {
    if (isUp) return;
    isUp = true;
    turn += 1;
    const mine = turn;
    const mood = home.mood();
    dress(mood);
    const flies = !mood.isCalm && (await corner.light());
    if (mine !== turn) return;
    home.hold(true);
    // Si la hoja venía cayendo, se vuelve a levantar desde ahí.
    if (!over.classList.contains('is-on')) {
      await home.toEnd();
      if (mine !== turn) return;
      corner.place(flies ? 'leaf' : 'desk');
    }
    isFlying = flies;
    over.classList.toggle('is-leaf', flies);
    const flight = flies ? corner.fly('desk') : wait(FADE);
    // El primer cuadro ya es la esquina doblada, del mismo tamaño y en el mismo lugar: ahí se cambia una por la otra.
    await nextFrame();
    over.classList.add('is-on');
    link.classList.add('is-lifted');
    document.title = title;
    corner.tint();
    void Promise.resolve(flight).then(() => mine === turn && moveIn());
  }

  /** Frente al escritorio: el teclado pasa a Mi rincón. */
  function moveIn(): void {
    isFlying = false;
    heading?.focus({ preventScroll: true });
    guard(true);
    // Con «adelante» se puede llegar a una vista abierta.
    corner.sync();
  }

  /** De regreso; `then` = a qué sección de la home va después («escríbeme»). */
  async function land(then = ''): Promise<void> {
    if (!isUp) return;
    isUp = false;
    turn += 1;
    const mine = turn;
    window.clearTimeout(chores);
    const flies = corner.isLive && !corner.mood.isCalm;
    if (back && back.href !== homeHref) return leave(back.href + then, flies);
    home.wear(corner.mood);
    document.title = homeTitle;
    keepPlace();
    isFlying = flies;
    over.classList.toggle('is-leaf', flies);
    if (flies && !(await corner.fly('leaf'))) return;
    // Volver es «atrás» en el historial. El navegador se detiene un instante al hacerlo y luego pone la página donde se acuerda que iba: por
    // eso se hace ya con la hoja en su lugar, con todo quieto y la capa todavía encima.
    if (mine === turn && history.state?.corner) await steps.back(corner.depth);
    if (mine !== turn) return;
    keepPlace();
    isFlying = false;
    over.classList.remove('is-on');
    link.classList.remove('is-lifted');
    guard(false);
    home.hold(false);
    link.focus({ preventScroll: true });
    // Para la próxima, el escritorio sin nada abierto.
    corner.sync(true);
    if (then) home.goTo(then);
  }

  /** Cambió el idioma allá: la home de abajo ya no es la suya. Cae una hoja en blanco y del otro lado se abre la que sí es. */
  async function leave(href: string, flies: boolean): Promise<void> {
    if (flies) {
      over.classList.add('is-blank');
      if (!(await corner.fly('leaf'))) return;
      session.set('corner-down', '1');
    }
    location.replace(href);
  }

  window.addEventListener('popstate', () => {
    if (steps.isMine()) return;
    if (!history.state?.corner) void land();
    else if (isUp) corner.sync();
    else void rise();
  });
  document.addEventListener('keydown', (e) => {
    if (!over.classList.contains('is-on')) return;
    // La vista abierta se cierra primero (mount.ts).
    if (e.key === 'Escape' && !e.defaultPrevented) void land();
    // A medio vuelo no hay a dónde ir con el teclado.
    else if (e.key === 'Tab' && isFlying) e.preventDefault();
  });
  if (history.state?.corner) void rise();
  else
    void whenStill()
      .then(() => wait(AFTER_SKY))
      .then(() => {
        if (isUp || home.mood().isCalm) return;
        dress(home.mood());
        void corner.light();
      });

  return {
    async go() {
      if (isUp) return;
      history.pushState({ corner: true }, '', link.href);
      await rise();
    },
  };
}
