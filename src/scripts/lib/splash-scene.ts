// Escena del splash (components/home/Splash.astro): el hombrecito de Balloonerism sostiene el hilo de tu
// globo. Mientras carga, el globo se infla y sube (el hilo se tensa), el hombrecito da un respingo con cada
// soplido. Lleno, el globo lo levanta un poco y flota. Al continuar lo suelta: el globo vuela en curva al
// navbar y se vuelve el ícono, tu nombre se escribe a su lado y el hombrecito dice adiós y se va con la mitad
// izquierda del papel.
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
import { bodyPath, creaseOpacity, creasePath, NECK_POINT, shineOpacity, shineTransform } from './balloon';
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

export interface LeaveTargets {
  /** <svg> del ícono del navbar (viewBox 8 4 468 468, globo en BALLOON_OFFSET). */
  icon: Element;
  /** Nombre del navbar (puede estar oculto en anchos donde no cabe). */
  name: Element | null;
  /** Movimiento de la mitad izquierda del papel (la misma del rasgado). */
  tear: { at: number; duration: number; ease: string };
}

export function createSplashScene(box: HTMLElement, host: HTMLElement, opts: { moves: () => boolean }) {
  const svg = box.querySelector<SVGSVGElement>('svg.sc')!;
  const q = <E extends Element>(sel: string) => svg.querySelector<E>(sel)!;
  const body = q<SVGPathElement>('.sc-body');
  const crease = q<SVGPathElement>('.sc-crease');
  const shine = q<SVGPathElement>('.sc-shine');
  const tieG = q<SVGGElement>('.sc-tie');
  const lift = q<SVGGElement>('.sc-lift');
  const string = q<SVGPathElement>('.sc-string');
  const man = q<SVGGElement>('.sc-man');
  const manIn = q<SVGGElement>('.sc-man-in');

  const s = { p: 0, wob: 0, tie: 0, up: 0, toe: 0, sway: 0, wave: 0 };
  let toeOn = false;
  let floatTl: gsap.core.Timeline | null = null;

  function draw() {
    body.setAttribute('d', bodyPath(s.p, s.wob));
    crease.setAttribute('d', creasePath(s.p, s.wob));
    crease.setAttribute('opacity', creaseOpacity(s.p).toFixed(3));
    shine.setAttribute('transform', shineTransform(s.p, s.wob));
    shine.setAttribute('opacity', shineOpacity(s.p).toFixed(3));
    if (s.tie) tieG.setAttribute('transform', `rotate(${s.tie.toFixed(2)} ${NECK_POINT.x} ${NECK_POINT.y})`);
    else tieG.removeAttribute('transform');
    lift.setAttribute('transform', liftTransform(s.p, s.sway));
    string.setAttribute('d', stringPath(tieAt(s.p, s.sway), handAt(s.up + s.toe), s.wave));
    gsap.set(manIn, { y: -(s.up + s.toe) / SCENE.man.s });
  }

  draw();

  return {
    /** Nivel de inflado `p` (0…≈1,05) y estirón `wob` del hule. */
    setFill(p: number, wob: number) {
      s.p = p;
      s.wob = wob;
      if (!toeOn && p >= TOE_AT) {
        toeOn = true;
        // De puntitas: el globo ya jala.
        gsap.to(s, { toe: 2, duration: 0.35, ease: 'power2.out', onUpdate: draw });
        gsap.to(manIn, { rotation: 2, duration: 0.35, ease: 'power2.out', transformOrigin: '50% 100%' });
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
      gsap.fromTo(
        manIn,
        { scaleY: 0.94 },
        { scaleY: 1, duration: 0.18, ease: 'power2.out', transformOrigin: '50% 100%' },
      );
    },
    /** Lleno: el globo levanta al hombrecito y quedan flotando (vaivén suave). Se apaga sin movimiento. */
    float(on: boolean) {
      floatTl?.kill();
      floatTl = null;
      if (!on || !opts.moves()) return;
      floatTl = gsap
        .timeline({ onUpdate: draw })
        .to(s, { up: FLOAT_UP, duration: 0.9, ease: 'power2.out' }, 0)
        .to(s, { sway: 3, wave: 0.6, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
        .to(s, { up: FLOAT_UP + 2.5, duration: 1.7, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0.9);
    },
    /**
     * Lo suelta. Arma todo dentro de `tl` (la línea de tiempo del rasgado) a partir de `at`:
     * el globo vuela en curva al globo del ícono y se oculta al llegar; el ícono hace un «sello» y el nombre
     * del navbar se escribe a su lado, letra por letra; el hombrecito baja, saluda y se va con el papel.
     * Todo se mide aquí, al dar clic (la ventana pudo cambiar de tamaño durante la carga).
     */
    leave(to: LeaveTargets, tl: gsap.core.Timeline, at = 0) {
      floatTl?.kill();
      floatTl = null;
      const sb = svg.getBoundingClientRect();
      const k = sb.width / SCENE.w;
      const b = SCENE.balloon;
      const W = window.innerWidth;
      const H = window.innerHeight;

      // ---- Globo volador: copia del globo de la escena, en la misma caja de pantalla.
      const start = {
        x: sb.left + (b.x + s.sway + BX0 * b.s) * k,
        y: sb.top + (b.y + liftAt(s.p) + BY0 * b.s) * k,
        w: BW * b.s * k,
      };
      const ir = to.icon.getBoundingClientRect();
      const ki = ir.width / 468;
      const end = {
        x: ir.left + (BALLOON_OFFSET.x + BX0 - 8) * ki,
        y: ir.top + (BALLOON_OFFSET.y + BY0 - 4) * ki,
        w: BW * ki,
      };
      const fly = document.createElement('div');
      fly.className = 'sp-fly';
      fly.setAttribute('aria-hidden', 'true');
      fly.innerHTML =
        `<svg viewBox="${BX0} ${BY0} ${BW} ${BH}" focusable="false">` +
        `<path class="fl-string" d="M${BALLOON_TIE.x} ${BALLOON_TIE.y}c-9 24 9 42-2 66s8 38-3 60"/>` +
        `<path class="fl-fill" d="${BALLOON_BODY}"/><path class="fl-fill" d="${BALLOON_KNOT}"/>` +
        `<path class="fl-hole" d="${BALLOON_SHINE}"/><path class="fl-hole" d="${BALLOON_BAND}"/></svg>`;
      fly.style.cssText = `left:${start.x.toFixed(1)}px;top:${start.y.toFixed(1)}px;width:${start.w.toFixed(1)}px;height:${((start.w * BH) / BW).toFixed(1)}px`;
      host.append(fly);
      const flyString = fly.querySelector<SVGPathElement>('.fl-string')!;
      // Curva: primero sube y se abre a la derecha (como un globo que se suelta), luego baja a su lugar.
      const P0 = { x: start.x, y: start.y };
      const P3 = { x: end.x, y: end.y };
      // (sin salirse por arriba de la pantalla: la curva nunca pasa de sus puntos de control)
      const P1 = { x: P0.x + W * 0.08, y: Math.max(P0.y - H * 0.2, 10) };
      const P2 = { x: P3.x + W * 0.22, y: P3.y + H * 0.1 };
      const ratio = end.w / start.w;
      const f = { t: 0 };
      tl.call(
        () => {
          svg.querySelector<SVGGElement>('.sc-lift')!.style.visibility = 'hidden';
          string.style.visibility = 'hidden';
        },
        [],
        at,
      ).to(
        f,
        {
          t: 1,
          duration: 1.0,
          ease: 'power2.inOut',
          onUpdate: () => {
            const t = f.t;
            const m = 1 - t;
            const x = m * m * m * P0.x + 3 * m * m * t * P1.x + 3 * m * t * t * P2.x + t * t * t * P3.x;
            const y = m * m * m * P0.y + 3 * m * m * t * P1.y + 3 * m * t * t * P2.y + t * t * t * P3.y;
            const sc = Math.pow(ratio, t);
            const rot = -9 * Math.sin(Math.PI * t);
            fly.style.transform = `translate(${(x - P0.x).toFixed(2)}px, ${(y - P0.y).toFixed(2)}px) scale(${sc.toFixed(4)}) rotate(${rot.toFixed(2)}deg)`;
            flyString.style.opacity = String(1 - Math.min(1, Math.max(0, (t - 0.6) / 0.35)));
            flyString.style.transform = `skewX(${(12 * Math.sin(t * Math.PI * 4)).toFixed(2)}deg)`;
          },
          onComplete: () => fly.remove(),
        },
        at + 0.04,
      );

      // ---- Ícono del navbar: aparece con un «sello» justo cuando llega el globo.
      tl.set(to.icon, { opacity: 0 }, at).fromTo(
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
        at + 1.04,
      );

      // ---- Nombre del navbar: vacío mientras vuela el globo; se escribe cuando llega (M, a, c, B).
      const nav = to.name && to.name.getClientRects().length ? to.name : null;
      if (nav) {
        const strokes = [...nav.querySelectorAll<SVGPathElement>('.nm')];
        tl.set(strokes, { drawSVG: '0% 0%' }, at)
          .to(strokes, { drawSVG: '0% 100%', duration: 0.26, stagger: 0.14, ease: 'power1.inOut' }, at + 0.96)
          .set(
            strokes,
            { clearProps: 'strokeDasharray,strokeDashoffset' },
            at + 0.96 + 0.26 + 0.14 * (strokes.length - 1) + 0.02,
          );
      }

      // ---- Hombrecito: copia suelta (el splash se oculta); baja, saluda y se va con el papel.
      const mb = man.getBoundingClientRect();
      const mf = document.createElement('div');
      mf.className = 'sp-fly-man';
      mf.setAttribute('aria-hidden', 'true');
      mf.innerHTML = `<svg viewBox="${MAN.vb}" focusable="false"><g class="fm-in"><path d="${MAN.d}"/></g></svg>`;
      mf.style.cssText = `left:${mb.left.toFixed(1)}px;top:${mb.top.toFixed(1)}px;width:${mb.width.toFixed(1)}px;height:${mb.height.toFixed(1)}px`;
      host.append(mf);
      const fmIn = mf.querySelector<SVGGElement>('.fm-in')!;
      const drop = (s.up + s.toe) * k;
      tl.set(man, { visibility: 'hidden' }, at)
        // Baja al suelo y se apachurra un poco.
        .to(mf, { y: drop, duration: 0.18, ease: 'power2.in' }, at)
        .fromTo(
          fmIn,
          { scaleY: 1 },
          { keyframes: { scaleY: [1, 0.9, 1] }, duration: 0.24, ease: 'none', transformOrigin: '50% 100%' },
          at + 0.16,
        )
        // Adiós: dos vaivenes desde los pies.
        .to(
          fmIn,
          { keyframes: { rotation: [0, -6, 6, -6, 6, 0] }, duration: 0.85, ease: 'none', transformOrigin: '50% 100%' },
          at + 0.32,
        )
        // Se va con la mitad izquierda del papel.
        .to(
          mf,
          { x: -W * 0.68, y: drop + H * 0.04, rotation: -6, duration: to.tear.duration, ease: to.tear.ease },
          to.tear.at,
        )
        .call(() => mf.remove(), [], to.tear.at + to.tear.duration + 0.05);
    },
  };
}

export type SplashScene = ReturnType<typeof createSplashScene>;
