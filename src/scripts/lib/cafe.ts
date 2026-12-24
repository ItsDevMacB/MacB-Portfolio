// El café de la portadilla de Trabajos. Todo sale de un solo avance: el portavasos entra rodando de canto, en curva, y cae dando
// vueltas como moneda; la taza llega por la derecha y se asienta encima; el café se mece, hace ondas y, al calmarse, la espuma
// dibuja las llaves. Al subir, la taza se levanta y el portavasos se va rodando. En reposo queda lo que ya dibuja cafe.css.
import gsap from 'gsap';
import { clamp01, deg, mix, out3, part, px, smooth, type Point, type Span } from './moment/ease';

/** Tramos del avance, de 0 a 1. */
const ROLL: Span = [0, 0.4];
const FALL: Span = [0.4, 0.68];
const CARRY: Span = [0.5, 0.82];
const CALM: Span = [0.82, 1];
const WAVES: readonly Span[] = [
  [0.82, 0.92],
  [0.85, 0.96],
];
const ART: Span = [0.84, 0.99];
const STEAM: Span = [0.74, 0.96];

/** El render mide 14.4 cm de ancho y la cámara mira la mesa inclinada 20°. */
const FRAME_CM = 14.4;
const TILT = 20;
const COASTER_CM = 4.68;
const PERSPECTIVE = 1000;
/** Qué tan parado viene rodando el portavasos y cuántas vueltas da al caer. */
const ON_EDGE = 83;
const TURNS = 2;
/** De qué tan alto baja la taza, en cm. */
const LIFT = 7;
const RAD = Math.PI / 180;

export function initCafe(spot: HTMLElement): () => void {
  const get = (sel: string): HTMLElement => {
    const el = spot.querySelector<HTMLElement>(sel);
    if (!el) throw new Error(`Falta ${sel} en el café`);
    return el;
  };
  const [disc, cast, shadow, mug] = ['.cf-disc', '.cf-cast', '.cf-shadow', '.cf-mug'].map(get);
  const [pool, art, steam] = ['.cf-pool', '.cf-art', '.cf-steam'].map(get);
  const waves = Array.from(spot.querySelectorAll<HTMLElement>('.cf-wave'));

  let cm = 1;
  let away = 0;
  let trip: readonly (Point & { left: number })[] = [];

  /** El recorrido del portavasos: entra subiendo por la derecha, da la curva y llega de bajada. `left` es lo que le falta rodar. */
  function measure(): void {
    const box = spot.getBoundingClientRect();
    cm = spot.offsetWidth / FRAME_CM;
    away = document.documentElement.clientWidth - (box.left + box.width / 2);
    const r = COASTER_CM * cm;
    const [from, bend] = [
      { x: away + r * 1.2, y: r * 1.1 },
      { x: r * 0.35, y: r * -2.1 },
    ];
    const steps = 32;
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps;
      return {
        x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * bend.x,
        y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * bend.y,
      };
    });
    trip = path.map((at, i) => ({
      ...at,
      left: path
        .slice(i + 1)
        .reduce((sum, next, k) => sum + Math.hypot(next.x - path[i + k].x, next.y - path[i + k].y), 0),
    }));
  }

  function along(t: number): Point & { left: number; heading: number } {
    const at = clamp01(t) * (trip.length - 1);
    const i = Math.min(Math.floor(at), trip.length - 2);
    const [a, b] = [trip[i], trip[i + 1]];
    return {
      x: mix(a.x, b.x, at - i),
      y: mix(a.y, b.y, at - i),
      left: mix(a.left, b.left, at - i),
      heading: Math.atan2(b.y - a.y, b.x - a.x) / RAD,
    };
  }

  function coaster(p: number): void {
    const roll = part(p, ROLL);
    const { x, y, left, heading } = along(1 - (1 - roll) ** 1.6);
    const r = COASTER_CM * cm;
    const fall = part(p, FALL);
    const lean = ON_EDGE * (1 - fall) ** 2.3;
    // De canto mira hacia donde rueda; al caer, el punto de apoyo da vueltas cada vez más rápido.
    const facing = heading - 360 * TURNS * (0.3 * fall + 0.7 * fall ** 2.2);
    const spin = -facing + left / r / RAD;
    const high = Math.sin(lean * RAD) * r;
    disc.style.transform = `perspective(${PERSPECTIVE}px) rotateX(${TILT}deg) translate3d(${px(x)},${px(y)},${px(high)}) rotateZ(${deg(facing)}) rotateX(${deg(lean)}) rotateZ(${deg(spin)})`;
    const flat = Math.cos(lean * RAD);
    cast.style.transform = `translate(${px(x - 0.42 * cm - high * 0.5)},${px(y * 0.94 + 0.62 * cm + high * 0.42)}) rotate(${deg(facing)}) scaleY(${(0.94 * Math.max(0.1, flat)).toFixed(3)})`;
    cast.style.opacity = mix(0.55, 1, flat).toFixed(3);
  }

  function cup(p: number): void {
    const t = part(p, CARRY);
    const x = (away + 6 * cm) * (1 - smooth(clamp01(t / 0.82)));
    const high = LIFT * (1 - smooth(clamp01((t - 0.42) / 0.58)));
    const near = 45 / (45 - high);
    mug.style.transform = `translate3d(${px(x)},${px(-high * 0.342 * near * cm)},0) rotate(${deg(-5 * Math.sin(Math.PI * t))}) scale(${near.toFixed(4)})`;
    // La lámpara está arriba a la derecha: mientras más alta, más lejos cae la sombra.
    shadow.style.transform = `translate3d(${px(x - high * 0.59 * cm)},${px(high * 0.61 * cm)},0) scale(${(1 + high * 0.02).toFixed(3)})`;
    shadow.style.opacity = mix(1, 0.4, high / LIFT).toFixed(3);
  }

  function coffee(p: number): void {
    const t = part(p, CARRY);
    const calm = part(p, CALM);
    // En el viaje se carga hacia donde venía; al frenar, se mece y se va quieto.
    const lean = calm > 0 ? Math.exp(-3.1 * calm) * Math.sin(calm * Math.PI * 4.6) : -0.9 * Math.sin(Math.PI * t);
    pool.style.transform = `translate(${px(lean * 0.3 * cm)},${px(Math.abs(lean) * -0.07 * cm)}) rotate(${deg(lean * 2.4)}) scale(${(1 + Math.abs(lean) * 0.018).toFixed(4)},1)`;
    waves.forEach((wave, i) => {
      const u = part(p, WAVES[i]);
      wave.style.transform = `scale(${mix(0.1, 1, out3(u)).toFixed(3)})`;
      wave.style.opacity = (Math.sin(Math.PI * u) * 0.8).toFixed(3);
    });
    const bloom = part(p, ART);
    art.style.transform = `rotate(${deg(-95 * (1 - out3(bloom)))}) scale(${mix(0.25, 1, out3(bloom)).toFixed(3)})`;
    art.style.opacity = clamp01(bloom * 2.4).toFixed(3);
    steam.style.opacity = part(p, STEAM).toFixed(3);
  }

  const st = { p: 0 };
  const draw = (): void => {
    coaster(st.p);
    cup(st.p);
    coffee(st.p);
  };

  measure();
  spot.classList.add('is-live');
  draw();
  const tween = gsap.to(st, {
    p: 1,
    ease: 'none',
    onUpdate: draw,
    scrollTrigger: {
      trigger: spot,
      start: 'top 98%',
      end: 'center 36%',
      scrub: 0.5,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: draw,
    },
  });

  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
    spot.classList.remove('is-live');
    for (const el of [disc, cast, shadow, mug, pool, art, steam, ...waves]) el.removeAttribute('style');
  };
}
