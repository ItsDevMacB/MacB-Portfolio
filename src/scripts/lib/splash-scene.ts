// Escena del splash (components/home/Splash.astro): el hombrecito de Balloonerism sostiene el hilo de tu
// globo. Mientras carga, el globo se infla y sube (el hilo se tensa), el hombrecito da un respingo con cada
// soplido. Lleno, el globo lo levanta un poco y flota. Al continuar lo suelta: el globo vuela en curva al
// navbar y se vuelve el ícono, tu nombre se escribe a su lado y el hombrecito dice adiós y se cae por la rasgadura (o,
// sin WebGL, se va con la mitad izquierda del papel).
// La geometría pura (cuánto sube el globo, por dónde pasa el hilo) está en scene.ts; el cuerpo, en balloon.ts.
import gsap from 'gsap';
import {
  BALLOON_BAND,
  BALLOON_BODY,
  BALLOON_KNOT,
  BALLOON_OFFSET,
  BALLOON_SHINE,
  BALLOON_TIE,
  MAN,
  SCENE,
} from '../../data/logo';
import { bodyPath, creaseOpacity, creasePath, NECK_POINT, rubber, shineOpacity, shineTransform } from './balloon';
import { handAt, liftAt, liftTransform, stringPath, tieAt } from './scene';

/** Caja del globo en sus propias coordenadas (cuerpo + nudo), con 2 de aire. */
const BX0 = -2;
const BY0 = -2;
const BW = 276;
const BH = 312;
/** Lo que sube el hombrecito cuando el globo lleno lo levanta (unidades de la escena). */
const FLOAT_UP = 8;
/** De puntitas a partir de este nivel de inflado. */
const TOE_AT = 0.6;
/** Centro y radio del globo lleno, en sus coordenadas. */
const MIDDLE = { x: 140, y: 135, r: 137 };
/** Dónde pisa el hombrecito, en la escena. */
const GROUND = { x: SCENE.man.x + MAN.feet.x * SCENE.man.s, y: SCENE.man.y + MAN.feet.y * SCENE.man.s };
/** El vaivén en reposo es lento: con 30 cuadros por segundo se ve igual y cuesta la mitad. */
const CALM = 1 / 30;
/** Vuelo al navbar: segundos y cuántas posiciones se calculan (el navegador une los puntos sin ocupar la página). */
const FLIGHT = 1;
const FLIGHT_STEPS = 40;

export interface LeaveTargets {
  /** <svg> del ícono del navbar (viewBox 8 4 468 468, globo en BALLOON_OFFSET). */
  icon: Element;
  /** Nombre del navbar (puede estar oculto en anchos donde no cabe). */
  name: Element | null;
  /** Cómo se va el hombrecito: se cae a los `at` segundos, o acompaña a la mitad izquierda del papel. */
  exit: { how: 'falls'; at: number } | { how: 'half'; at: number; duration: number; ease: string };
}

/** Dónde va el globo que ya voló `t` de su camino (0–1): esquina de su caja y tamaño respecto al original. */
type Flight = (t: number) => { x: number; y: number; scale: number };

const node = (cls: string, html: string, box: { x: number; y: number; w: number; h: number }) => {
  const el = document.createElement('div');
  el.className = cls;
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = html;
  const px = (v: number) => `${v.toFixed(1)}px`;
  el.style.cssText = `left:${px(box.x)};top:${px(box.y)};width:${px(box.w)};height:${px(box.h)}`;
  return el;
};

export function createSplashScene(box: HTMLElement, host: HTMLElement, opts: { moves: () => boolean }) {
  const svg = box.querySelector<SVGSVGElement>('svg.sc')!;
  const q = <E extends Element>(sel: string) => svg.querySelector<E>(sel)!;
  const body = q<SVGPathElement>('.sc-body');
  const crease = q<SVGPathElement>('.sc-crease');
  const shine = q<SVGPathElement>('.sc-shine');
  const tieG = q<SVGGElement>('.sc-tie');
  const lift = q<SVGGElement>('.sc-lift');
  /** El hilo son dos trazos encimados: el alma y la torcedura. */
  const strings = [...svg.querySelectorAll<SVGPathElement>('.sc-string')];
  const man = q<SVGGElement>('.sc-man');
  const manIn = q<SVGGElement>('.sc-man-in');

  const s = { p: 0, wob: 0, tie: 0, up: 0, toe: 0, sway: 0, wave: 0 };
  let toeOn = false;
  let floatTl: gsap.core.Timeline | null = null;
  let drawn = 0;
  /** Al soltarlo, la sombra se va con el globo y se borra conforme se aleja del papel. */
  const away: { t: number; from: { x: number; y: number }; path: Flight | null } = {
    t: 0,
    from: { x: 0, y: 0 },
    path: null,
  };
  // Lugar de la escena en la ventana. Se mide al cambiar de tamaño, no en cada cuadro.
  let at = svg.getBoundingClientRect();
  const sizes = new ResizeObserver(() => (at = svg.getBoundingClientRect()));
  sizes.observe(box);
  sizes.observe(host);

  function draw() {
    body.setAttribute('d', bodyPath(s.p, s.wob));
    crease.setAttribute('d', creasePath(s.p, s.wob));
    crease.setAttribute('opacity', creaseOpacity(s.p).toFixed(3));
    shine.setAttribute('transform', shineTransform(s.p, s.wob));
    shine.setAttribute('opacity', shineOpacity(s.p).toFixed(3));
    if (s.tie) tieG.setAttribute('transform', `rotate(${s.tie.toFixed(2)} ${NECK_POINT.x} ${NECK_POINT.y})`);
    else tieG.removeAttribute('transform');
    lift.setAttribute('transform', liftTransform(s.p, s.sway));
    const thread = stringPath(tieAt(s.p, s.sway), handAt(s.up + s.toe), s.wave);
    strings.forEach((path) => path.setAttribute('d', thread));
    gsap.set(manIn, { y: -(s.up + s.toe) / SCENE.man.s });
  }

  const drawCalm = () => {
    if (gsap.ticker.time - drawn < CALM - 0.004) return;
    drawn = gsap.ticker.time;
    draw();
  };

  // Todo lo que gira o se apachurra lo hace desde los pies. Se fija aquí, sin transformaciones puestas: si cada animación trae su
  // punto de giro, GSAP compensa el cambio y lo deja flotando más arriba de donde pisa.
  gsap.set(manIn, { transformOrigin: '50% 100%' });
  draw();

  /** Vaivén de los dos mientras flotan. */
  function float() {
    floatTl = gsap
      .timeline({ onUpdate: drawCalm })
      .to(s, { up: FLOAT_UP, duration: 0.9, ease: 'power2.out' }, 0)
      .to(s, { sway: 3, wave: 0.6, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
      .to(s, { up: FLOAT_UP + 2.5, duration: 1.7, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0.9);
  }

  return {
    /** Globo en px de la ventana, para que el teatro le ponga sombra: centro, radio y cuánto pesa. */
    ball(): [number, number, number, number] {
      const k = at.width / SCENE.w;
      const b = SCENE.balloon;
      const x = at.left + (b.x + s.sway + MIDDLE.x * b.s) * k;
      const y = at.top + (b.y + liftAt(s.p) + MIDDLE.y * b.s) * k;
      const r = Math.max(1, MIDDLE.r * b.s * k * s.p);
      if (!away.path) return [x, y, r, Math.min(1, s.p)];
      const now = away.path(away.t);
      return [
        now.x + (x - away.from.x) * now.scale,
        now.y + (y - away.from.y) * now.scale,
        Math.max(1, r * now.scale),
        Math.max(0, 1 - away.t * 2.4),
      ];
    },
    /** Suelo donde pisa el hombrecito y qué tan pegado está. */
    foot(): [number, number, number] {
      const k = at.width / SCENE.w;
      return [at.left + GROUND.x * k, at.top + GROUND.y * k, 1 - Math.min(1, (s.up + s.toe) / 15)];
    },
    /** Nivel de inflado `p` (0…≈1,05) y estirón `wob` del hule. */
    setFill(p: number, wob: number) {
      s.p = p;
      s.wob = wob;
      if (!toeOn && p >= TOE_AT) {
        toeOn = true;
        // De puntitas: el globo ya jala.
        gsap.to(s, { toe: 2, duration: 0.35, ease: 'power2.out', onUpdate: draw });
        gsap.to(manIn, { rotation: 2, duration: 0.35, ease: 'power2.out' });
      }
      draw();
    },
    /** Giro del nudo (se amarra al final). */
    tie(angle: number) {
      s.tie = angle;
      draw();
    },
    /** Respingo del hombrecito en cada soplido. */
    hop() {
      gsap.fromTo(manIn, { scaleY: 0.94 }, { scaleY: 1, duration: 0.18, ease: 'power2.out' });
    },
    /** Lleno: el globo levanta al hombrecito y quedan flotando (vaivén suave). Se apaga sin movimiento. */
    float(on: boolean) {
      floatTl?.kill();
      floatTl = null;
      if (on && opts.moves()) float();
    },
    /**
     * El panorama se recorre debajo de ellos: el globo jala hacia donde van (`dir`: 1 a la derecha) con el hilo tenso, el
     * hombrecito se queda un poco atrás y al llegar se columpian.
     */
    travel(dir: number, seconds: number) {
      if (!floatTl) return;
      floatTl.kill();
      const lean = (sway: number, tilt: number, duration: number, at: number, ease = 'sine.inOut') =>
        floatTl!.to(s, { sway, wave: 0, duration, ease }, at).to(manIn, { rotation: 2 + tilt, duration, ease }, at);
      floatTl = gsap.timeline({ onUpdate: draw, onComplete: float });
      lean(dir * 13, dir * 3.4, seconds * 0.5, 0);
      lean(dir * -6, dir * -2.2, seconds * 0.42, seconds * 0.5);
      lean(0, 0, 0.7, seconds * 0.92);
    },
    /**
     * Lo suelta. Arma todo dentro de `tl` a partir de `from`: el globo vuela en curva al globo del ícono y se oculta al
     * llegar; el ícono hace un «sello» y el nombre del navbar se escribe a su lado, letra por letra; el hombrecito
     * baja, saluda y se va. Todo se mide aquí, al dar clic (la ventana pudo cambiar de tamaño durante la carga).
     */
    leave(to: LeaveTargets, tl: gsap.core.Timeline, from = 0) {
      floatTl?.kill();
      floatTl = null;
      sizes.disconnect();
      const sb = svg.getBoundingClientRect();
      const k = sb.width / SCENE.w;
      const b = SCENE.balloon;
      const W = window.innerWidth;
      const H = window.innerHeight;

      // ---- Globo volador: copia del globo de la escena, en la misma caja de pantalla.
      const w = BW * b.s * k;
      const P0 = {
        x: sb.left + (b.x + s.sway + BX0 * b.s) * k,
        y: sb.top + (b.y + liftAt(s.p) + BY0 * b.s) * k,
      };
      const ir = to.icon.getBoundingClientRect();
      const ki = ir.width / 468;
      const P3 = {
        x: ir.left + (BALLOON_OFFSET.x + BX0 - 8) * ki,
        y: ir.top + (BALLOON_OFFSET.y + BY0 - 4) * ki,
      };
      const ratio = (BW * ki) / w;
      const layer = (cls: string, art: string) =>
        `<svg class="${cls}" viewBox="${BX0} ${BY0} ${BW} ${BH}" focusable="false">${art}</svg>`;
      const thread = `M${BALLOON_TIE.x} ${BALLOON_TIE.y}c-9 24 9 42-2 66s8 38-3 60`;
      const shape = `<path d="${BALLOON_BODY}"/><path d="${BALLOON_KNOT}"/>`;
      const fly = node(
        'sp-fly',
        layer('fl-string', `<path class="sc-thread" d="${thread}"/><path class="sc-ply" d="${thread}"/>`) +
          layer(
            'fl-rubber',
            `<defs>${rubber('fl-red')}</defs><g fill="url(#fl-red)">${shape}</g>` +
              `<path class="sc-shine" d="${BALLOON_SHINE}"/><path class="sc-band" d="${BALLOON_BAND}"/>`,
          ) +
          layer('fl-flat', shape),
        { ...P0, w, h: (w * BH) / BW },
      );
      host.append(fly);
      // Curva: primero sube y se abre a la derecha (como un globo que se suelta), luego baja a su lugar.
      // (sin salirse por arriba de la pantalla: la curva nunca pasa de sus puntos de control)
      const P1 = { x: P0.x + W * 0.08, y: Math.max(P0.y - H * 0.2, 10) };
      const P2 = { x: P3.x + W * 0.22, y: P3.y + H * 0.1 };
      const ease = gsap.parseEase('power2.inOut');
      const steps = Array.from({ length: FLIGHT_STEPS + 1 }, (_, i) => ease(i / FLIGHT_STEPS));
      const curve = (t: number, axis: 'x' | 'y') => {
        const m = 1 - t;
        return m * m * m * P0[axis] + 3 * m * m * t * P1[axis] + 3 * m * t * t * P2[axis] + t * t * t * P3[axis];
      };
      const path: Flight = (t) => ({ x: curve(t, 'x'), y: curve(t, 'y'), scale: Math.pow(ratio, t) });
      const flight = steps.map((t) => {
        const now = path(t);
        return {
          transform:
            `translate(${(now.x - P0.x).toFixed(2)}px, ${(now.y - P0.y).toFixed(2)}px) ` +
            `scale(${now.scale.toFixed(4)}) rotate(${(-9 * Math.sin(Math.PI * t)).toFixed(2)}deg)`,
        };
      });
      Object.assign(away, { from: P0, path });
      tl.to(away, { t: 1, duration: FLIGHT, ease }, from);
      const fade = (a: number, z: number) => steps.map((t) => ({ opacity: gsap.utils.clamp(0, 1, (t - a) / (z - a)) }));
      const timing = { duration: FLIGHT * 1000, fill: 'both' } as const;
      const part = (sel: string) => fly.querySelector<SVGSVGElement>(sel)!;
      tl.call(
        () => {
          box.style.visibility = 'hidden';
          fly.animate(flight, timing).finished.then(
            () => fly.remove(),
            () => fly.remove(),
          );
          // Al llegar es una silueta lisa: el hueco con forma de globo que trae el ícono.
          part('.fl-flat').animate(fade(0.72, 0.97), timing);
          part('.fl-string').animate(
            steps.map((t, i) => ({
              opacity: 1 - gsap.utils.clamp(0, 1, (t - 0.6) / 0.35),
              rotate: `${(15 * Math.sin((i / FLIGHT_STEPS) * Math.PI * 3.4) * (1 - 0.5 * t)).toFixed(2)}deg`,
            })),
            timing,
          );
        },
        [],
        from,
      );

      // ---- Ícono del navbar: aparece con un «sello» justo cuando llega el globo.
      const land = from + FLIGHT;
      tl.set(to.icon, { opacity: 0 }, from).fromTo(
        to.icon,
        { scale: 1.25, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.26,
          ease: 'back.out(2.2)',
          transformOrigin: '50% 50%',
          clearProps: 'transform,opacity',
          immediateRender: false,
        },
        land,
      );

      // ---- Nombre del navbar: vacío mientras vuela el globo; se escribe cuando llega (M, a, c, B).
      const nav = to.name && to.name.getClientRects().length ? to.name : null;
      if (nav) {
        const strokes = [...nav.querySelectorAll<SVGPathElement>('.nm')];
        const write = land - 0.08;
        tl.set(strokes, { drawSVG: '0% 0%' }, from)
          .to(strokes, { drawSVG: '0% 100%', duration: 0.26, stagger: 0.14, ease: 'power1.inOut' }, write)
          .set(
            strokes,
            { clearProps: 'strokeDasharray,strokeDashoffset' },
            write + 0.26 + 0.14 * (strokes.length - 1) + 0.02,
          );
      }

      // ---- Hombrecito: copia suelta (el splash se oculta). Baja al suelo, se apachurra un poco y dice adiós.
      const mb = man.getBoundingClientRect();
      const mf = node(
        'sp-fly-man',
        `<svg viewBox="${MAN.vb}" focusable="false"><g class="fm-in"><path d="${MAN.d}"/></g></svg>`,
        { x: mb.left, y: mb.top, w: mb.width, h: mb.height },
      );
      mf.hidden = true;
      host.append(mf);
      const fmIn = mf.querySelector<SVGGElement>('.fm-in')!;
      const feet = { transformOrigin: '50% 100%' };
      const drop = (s.up + s.toe) * k;
      const { exit } = to;
      tl.call(() => (mf.hidden = false), [], from)
        .to(mf, { y: drop, duration: 0.18, ease: 'power2.in' }, from)
        .fromTo(
          fmIn,
          { scaleY: 1 },
          { keyframes: { scaleY: [1, 0.9, 1] }, duration: 0.24, ease: 'none', ...feet },
          from + 0.16,
        );
      if (exit.how === 'falls') {
        // Alcanza a saludar una vez; el suelo se rasga, se queda un instante en el aire y se cae.
        tl.to(
          fmIn,
          { keyframes: { rotation: [0, -9, 8, -4, 0] }, duration: exit.at - from - 0.3, ease: 'none', ...feet },
          from + 0.3,
        )
          .to(mf, { y: drop - 14, duration: 0.13, ease: 'power2.out' }, exit.at)
          .to(mf, { y: H - mb.top + 40, rotation: 26, duration: 0.5, ease: 'power2.in' }, exit.at + 0.17)
          .call(() => mf.remove(), [], exit.at + 0.7);
        return;
      }
      tl.to(fmIn, { keyframes: { rotation: [0, -6, 6, -6, 6, 0] }, duration: 0.85, ease: 'none', ...feet }, from + 0.32)
        .to(mf, { x: -W * 0.68, y: drop + H * 0.04, rotation: -6, duration: exit.duration, ease: exit.ease }, exit.at)
        .call(() => mf.remove(), [], exit.at + exit.duration + 0.05);
    },
  };
}

export type SplashScene = ReturnType<typeof createSplashScene>;
