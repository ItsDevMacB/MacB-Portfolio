// Créditos andando, se llegue como se llegue: por su propia página (scripts/credits.ts) o subiendo desde la home (trip.ts). Junta la
// barra (panel.ts) con el cielo vivo (show.ts); si no se puede prender, queda la versión quieta, que tiene lo mismo.
import { loadPrefs } from '../prefs';
import { createPet } from '../clawd/pet';
import { hearts } from '../hearts';
import { session } from '../storage';
import { createLike } from './like';
import { createMusic } from './music';
import { bindPanel, tintBrowser, type Mood } from './panel';
import { MOOD_RUSH, MOOD_SECONDS, openShow, prepareStage, type Ready, type Show, type ShowOptions } from './show';

export interface SkyHost extends Pick<ShowOptions, 'from' | 'onFrame'> {
  /** Tocaron «volver». */
  onBack(e: MouseEvent): void;
  /** Cambió el tema, o se pausó el movimiento. */
  onMood?(mood: Mood): void;
}

export interface Sky {
  readonly mood: Mood;
  readonly isLive: boolean;
  /** Prende el cielo vivo en ese punto del vuelo. `false` = no se pudo, y se queda la versión quieta. */
  light(at: number): Promise<boolean>;
  /** 0 = al footer, INSIDE = dentro de la nube, 1 = arriba. `false` = no llegó: otro vuelo lo interrumpió o falló la tarjeta. */
  fly(to: number): Promise<boolean>;
  place(at: number): void;
  wear(mood: Mood): void;
  /** Se va: que se calle la música. */
  hush(): void;
}

/** Lo que tarda en anochecer la versión quieta: es un fundido entre dos imágenes. */
const STILL_SECONDS = 0.6;

/** Cambia de página desde adentro de la nube: la home empieza con ese mismo color y se despeja (Home.astro, .is-landing). */
export function throughCloud(open: () => void): void {
  session.set('sky-down', '1');
  open();
}

export function mountSky(root: HTMLElement, start: Mood, host: SkyHost): Sky {
  let stage: Promise<Ready> | null = null;
  let show: Show | null = null;
  let tint = 0;
  const like = createLike(root, () => show?.reread());
  const pet = createPet(root, () => hearts.given);
  const music = createMusic(root);
  pet?.hear(music.beat);

  /** Con alto contraste (el del sitio o el del sistema) o los efectos 3D apagados se queda la versión quieta. */
  const isWanted = (): boolean =>
    !root.classList.contains('hc') && loadPrefs().fx3d && !window.matchMedia('(forced-colors: active)').matches;

  /** Se queda la versión quieta. El lienzo se cambia por uno limpio: uno que ya soltó la tarjeta no se puede volver a usar. */
  function settle(): void {
    show?.dispose();
    show = null;
    stage = null;
    root.classList.remove('is-boot', 'is-live', 'is-ready');
    const canvas = root.querySelector('canvas.sky-view');
    canvas?.replaceWith(canvas.cloneNode());
  }

  async function light(at: number): Promise<boolean> {
    if (!isWanted()) {
      settle();
      return false;
    }
    try {
      const ready = await (stage ??= prepareStage(root));
      if (show) return true;
      root.classList.toggle('is-up', at === 1);
      root.classList.add('is-live');
      show = openShow(root, ready, {
        theme: panel.mood.theme,
        start: at,
        from: host.from,
        onFrame: host.onFrame,
        onFail: settle,
      });
      // Pudo pausarse mientras se compilaba.
      show.hold(panel.mood.isCalm);
      root.classList.add('is-ready');
      return true;
    } catch (error: unknown) {
      // Sin WebGL, sin memoria o sin red para las nubes: la versión quieta tiene lo mismo.
      console.error('El cielo vivo no se pudo prender', error);
      settle();
      return false;
    }
  }

  /** Las letras de la página cambian de color a la par del cielo (sky.css), y a media tarde, la barra del navegador. */
  function pace(seconds: number): void {
    root.style.setProperty('--dusk', `${seconds}s`);
    window.clearTimeout(tint);
    tint = window.setTimeout(() => tintBrowser(panel.mood.theme), seconds * 500);
  }

  const panel = bindPanel(root, start, {
    onTheme(theme) {
      const live = panel.mood.isCalm ? MOOD_RUSH : MOOD_SECONDS;
      pace(show ? live : STILL_SECONDS);
      show?.setTheme(theme);
      pet?.wear(panel.mood);
      host.onMood?.(panel.mood);
    },
    onCalm(isCalm) {
      if (show) show.hold(isCalm);
      else if (!isCalm) void light(1);
      pet?.wear(panel.mood);
      host.onMood?.(panel.mood);
    },
    onWords() {
      like.reread();
      music.reread();
      show?.reread();
    },
    onAct(act, e) {
      if (act === 'back') return host.onBack(e);
      if (act === 'music') return music.toggle();
      if (act === 'heart' && like.press(show !== null && !panel.mood.isCalm)) pet?.love();
    },
  });

  pet?.wear(panel.mood);

  return {
    get mood() {
      return panel.mood;
    },
    get isLive() {
      return show !== null;
    },
    light,
    hush: music.stop,
    fly: async (to) => (show ? show.fly(to) : false),
    place: (at) => show?.place(at),
    wear(mood) {
      root.style.setProperty('--dusk', '0s');
      panel.wear(mood);
      show?.setTheme(mood.theme);
      show?.hold(mood.isCalm);
      pet?.wear(mood);
    },
  };
}
