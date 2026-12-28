// De la home a Créditos y de regreso sin cambiar de página. Al tocar el globo del footer, la página se suelta y cae como una hoja, el
// globo sube entre las nubes y Créditos se abre encima; al volver, la hoja sube hasta quedar en su lugar. La home nunca se desarma:
// sigue debajo, detenida. El avance lo lleva show.ts y la cuenta está en flight.ts; aquí van la hoja, la dirección y el foco.
// Con menos movimiento, alto contraste o sin WebGL, Créditos aparece encima con un fundido.
import bar from '../../../styles/page-bar.css?inline';
import bye from '../../../styles/sky-bye.css?inline';
import clawd from '../../../styles/clawd.css?inline';
import layout from '../../../styles/sky.css?inline';
import scene from '../../../styles/sky-scene.css?inline';
import type { Home, Trip } from '../door';
import { bringLayer, createGuard, createSteps, wait, whenStill } from '../layer';
import { isPlainClick } from '../plain-click';
import { INSIDE, type Pose } from './flight';
import { createPageSheet } from './page-sheet';
import { tintBrowser, type Mood } from './panel';
import { MOOD_SECONDS } from './show';
import { mountSky, throughCloud, type Sky } from './sky';

export interface SkyHome extends Home {
  /** El globo del footer: su enlace dice qué Créditos abrir. */
  balloon: HTMLAnchorElement;
}

/** Preferencias que cambian cómo se ve Créditos. */
const LOOKS = ['hc', 'k125', 'k150'] as const;
/** La pintura es más angosta que el globo de papel: un poco más alta, se ven del mismo tamaño. */
const PLUMP = 1.14;
/** Lo que tarda en aparecer o irse la capa (sky-scene.css, .sky-over). */
const FADE = 320;
/** Cambiar el tema de la home cuesta un tirón: se hace cuando acá arriba ya terminó de anochecer. */
const CHORES = MOOD_SECONDS * 1000 + 400;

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

export async function createTrip(home: SkyHome): Promise<Trip> {
  const { root, balloon } = home;
  const { over, page, title } = await bringLayer(balloon.href, '.sky', 'sky-over', [bar, scene, layout, bye, clawd]);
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
  const steps = createSteps();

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
    // Volver es «atrás» en el historial. El navegador se detiene un instante al hacerlo y luego pone la página donde se acuerda que iba: por
    // eso se hace ya aterrizado, con todo quieto y la capa todavía encima.
    if (mine === turn && history.state?.sky) await steps.back();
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

  /** Cambió el idioma allá arriba: la home de abajo ya no es la suya. */
  async function leave(href: string, flies: boolean): Promise<void> {
    if (!flies) return location.replace(href);
    if (await sky.fly(INSIDE)) throughCloud(() => location.replace(href));
  }

  window.addEventListener('popstate', () => {
    if (history.state?.sky) void rise();
    else if (!steps.isMine()) void land();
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
