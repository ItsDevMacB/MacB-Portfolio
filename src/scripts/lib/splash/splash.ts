// Splash: el globo se infla a soplidos mientras carga y con cada soplido se abre otra capa del teatro de papel. Al
// continuar, el hombrecito suelta el globo, todo se rasga y debajo ya está el hero.
// Piezas: el globo y el hombrecito (../splash-scene.ts), el teatro en WebGL (theatre.ts, se carga aparte), los adornos
// que cuelgan (rigs.ts) y el anillo del puntero (ring.ts). Con .th-live en la raíz manda el lienzo; sin ella (movimiento
// reducido, alto contraste, «Efectos 3D» apagado o un equipo sin WebGL2) splash.css muestra la misma escena, fija.
import gsap from 'gsap';
import type { HomeStrings } from '../../../lib/home-view';
import { moves, type Prefs, type Theme } from '../prefs';
import { createSplashScene } from '../splash-scene';
import { session } from '../storage';
import { createRigs } from './rigs';
import { createRing } from './ring';
import type { Theatre } from './theatre';

export interface SplashHost {
  root: HTMLElement;
  strings: Pick<HomeStrings, 'ready' | 'readyShort'>;
  prefs: () => Prefs;
  theme: () => Theme;
  say: (message: string) => void;
  /** El papel empieza a rasgarse: el hero se prepara debajo. */
  onLeave: () => void;
  /** Ya no queda nada del splash. */
  onGone: () => void;
}

export interface Splash {
  load: () => void;
  leave: () => void;
  /** Cambiaron las preferencias: puede entrar o salir el teatro. */
  refresh: () => void;
  /** Cambia de tema dentro del teatro. Devuelve false si no hay teatro y lo tiene que hacer el barrido de siempre. */
  turn: (to: Theme, commit: () => void) => boolean;
}

/** Hasta dónde llega el globo con cada soplido; con el último (`lastPuff`) se llena. */
const PUFFS = [0.22, 0.43, 0.62, 0.8, 0.93];
/** Con qué soplido baja el adorno del tema activo; el otro baja con el siguiente. La luz se prende con el último. */
const HANG_AT = 3;
/** Lo más que se espera a las fuentes y al teatro, en ms: después se sigue con lo que haya. */
const PATIENCE = 3200;
/** Salida con teatro (s): empieza la rasgadura, el suelo del hombrecito se abre y ya se ve todo el hero. */
const RIP_AT = 0.2;
const FALL_AT = 0.74;
const GONE_AT = 1.32;
/** Salida sin teatro: las dos mitades del papel. */
const HALVES = { at: 0.14, duration: 1.05, ease: 'power2.inOut' };

export function initSplash({ root, strings, prefs, theme, say, onLeave, onGone }: SplashHost): Splash {
  const need = <E extends Element = HTMLElement>(sel: string) => {
    const el = root.querySelector<E>(sel);
    if (!el) throw new Error(`Falta ${sel} en el splash`);
    return el;
  };
  const splash = need('#splash');
  const button = need<HTMLButtonElement>('#splash-continue');
  const percent = need('.sp-pct');
  const scene = createSplashScene(need('#splash-logo'), root, { moves: () => moves(prefs()) });
  const rigs = createRigs(splash, () => moves(prefs()));
  const ring = createRing(splash, () => loaded && !gone && moves(prefs()));

  let loaded = false;
  let gone = false;
  let moving = moves(prefs());
  /** Soplidos que ya se dieron: el teatro abre hasta ahí, aunque llegue tarde. */
  let step = 0;
  let theatre: Theatre | null = null;
  let mounting: Promise<void> | null = null;
  let blocked = false;
  let turning: gsap.core.Timeline | null = null;

  const wantsTheatre = () => !blocked && !gone && moves(prefs()) && prefs().fx3d && !prefs().hc;

  function standStill() {
    blocked = true;
    theatre = null;
    root.classList.remove('th-live');
  }

  async function build() {
    try {
      const { createTheatre } = await import('./theatre');
      const made = await createTheatre(splash, {
        cast: scene,
        night: theme() === 'soul',
        textures: prefs().textures,
        onLost: standStill,
      });
      if (!made) return standStill();
      if (!wantsTheatre()) return made.destroy();
      theatre = made;
      theatre.open(step);
      hang();
    } catch (error: unknown) {
      // Sin red o con un controlador que rechaza el sombreador: la escena fija dice lo mismo.
      console.error('El teatro del splash no se pudo dibujar', error);
      standStill();
    }
  }
  function mount(): Promise<void> {
    if (theatre || !wantsTheatre()) return Promise.resolve();
    mounting ??= build().finally(() => (mounting = null));
    return mounting;
  }

  /** Baja los adornos que ya tocan (los que ya colgaban ni se enteran). */
  function hang() {
    if (!theatre) return;
    if (step >= HANG_AT) rigs.hang(theme());
    if (step > HANG_AT) rigs.hang(theme() === 'soul' ? 'mind' : 'soul');
  }
  function puff(n: number) {
    step = n;
    scene.hop();
    theatre?.open(n);
    hang();
  }

  /**
   * Carga: cada soplido estira el hule, lo deja asentarse y sube el globo, hasta el 99 %. Con las fuentes y el teatro
   * listos, el último lo llena de más, rebota y se amarra el nudo; el globo levanta al hombrecito y quedan flotando.
   * Con movimiento reducido el CSS muestra la escena quieta y completa, y aquí solo avanza el porcentaje.
   */
  function load() {
    const b = { p: 0, wob: 0, tie: 0 };
    const draw = () => {
      scene.setFill(b.p, b.wob);
      scene.tie(b.tie);
    };
    const show = (n: number) => {
      percent.textContent = `${n}%`;
      percent.setAttribute('aria-valuenow', String(n));
    };
    const patience = new Promise((r) => setTimeout(r, PATIENCE));
    const ready = Promise.race([Promise.all([document.fonts?.ready, mount()]), patience]);
    const tl = gsap.timeline({
      onUpdate: () => {
        draw();
        show(Math.round(tl.progress() * 99));
      },
      onComplete: () => void ready.then(lastPuff),
    });
    let at = 0.18;
    PUFFS.forEach((to, i) => {
      const blow = 0.26 + i * 0.015;
      tl.call(() => puff(i + 1), [], at)
        .to(b, { p: to, duration: blow, ease: 'power2.out' }, at)
        .to(b, { wob: 1, duration: blow * 0.5, ease: 'power1.out' }, at)
        .to(b, { wob: 0, duration: 0.42, ease: 'elastic.out(1, 0.5)' }, at + blow * 0.5)
        .to(b, { p: to - 0.018, duration: 0.14, ease: 'sine.inOut' }, at + blow);
      at += blow + 0.14;
    });

    function lastPuff() {
      gsap
        .timeline({ onUpdate: draw })
        .to(b, { p: 1.045, duration: 0.24, ease: 'power2.out' })
        .to(b, { wob: 1.35, duration: 0.12, ease: 'power1.out' }, 0)
        .to(b, { p: 1, duration: 0.7, ease: 'elastic.out(1, 0.38)' }, 0.24)
        .to(b, { wob: 0, duration: 0.8, ease: 'elastic.out(1, 0.32)' }, 0.12)
        .to(b, { keyframes: { tie: [0, -14, 10, -5, 2, 0] }, duration: 0.6, ease: 'sine.inOut' }, 0.22)
        .call(finish, [], 0.3);
    }
    function finish() {
      show(100);
      percent.textContent = strings.readyShort;
      percent.setAttribute('aria-valuetext', strings.ready);
      loaded = true;
      splash.classList.add('is-loaded');
      button.disabled = false;
      say(strings.ready);
      scene.float(true);
    }
  }

  function leave() {
    if (!loaded || gone) return;
    turning?.progress(1);
    gone = true;
    session.set('splash', '1');
    ring.off();
    if (!moves(prefs())) {
      gsap.to(splash, { autoAlpha: 0, duration: 0.2, onComplete: onGone });
      return;
    }
    onLeave();
    splash.classList.add('is-leaving');
    const stage = theatre;
    const tl = gsap.timeline();
    scene.leave(
      {
        icon: need('#nav-logo .logo-svg'),
        name: root.querySelector('#nav-logo .nav-name'),
        exit: stage ? { how: 'falls', at: FALL_AT } : { how: 'half', ...HALVES },
      },
      tl,
    );
    if (stage) stage.rip(tl, RIP_AT);
    else {
      const { at, ...move } = HALVES;
      tl.to('#tear-l', { xPercent: -64, yPercent: 4, rotation: -6, ...move }, at).to(
        '#tear-r',
        { xPercent: 64, yPercent: 5, rotation: 7, ...move },
        at,
      );
    }
    tl.call(
      () => {
        stage?.destroy();
        rigs.destroy();
        onGone();
      },
      [],
      GONE_AT,
    );
  }

  return {
    load,
    leave,
    refresh() {
      if (gone) return;
      if (moving !== moves(prefs())) {
        moving = moves(prefs());
        ring.off();
        if (loaded) scene.float(moving);
      }
      const live = wantsTheatre();
      root.classList.toggle('th-live', live);
      if (live) {
        theatre?.textures(prefs().textures);
        void mount();
        return;
      }
      theatre?.destroy();
      theatre = null;
    },
    turn(to, commit) {
      if (!theatre) return false;
      const night = to === 'soul';
      rigs.push('mind', night ? -2.6 : 3.4);
      rigs.push('soul', night ? -3.4 : 2.6);
      // Los textos del marco cambian a la mitad y toda la página al final: ese cambio recalcula miles de nodos y a media
      // animación se notaría.
      turning = theatre
        .turn(night)
        .call(() => splash.classList.add(night ? 'to-night' : 'to-day'), [], 'dusk')
        .call(() => {
          turning = null;
          commit();
          splash.classList.remove('to-night', 'to-day');
        });
      scene.travel(night ? 1 : -1, turning.duration());
      return true;
    },
  };
}
