// Contacto, «Correo aéreo»: el recorrido va del sobre cerrado (lacre entero) al acomodo final que ya está en el CSS. Truena el
// lacre, la solapa gira sobre su bisagra con su medio sello, sale la carta, llegan los timbres, el matasellos, el aro de crayón y
// la firma, y un avión de papel aterriza en el sobre. Todo depende del avance, así que se deshace igual al subir.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import bitsUrl from '../../../assets/macb/bench/seal-bits.avif';
import turnUrl from '../../../assets/macb/bench/seal-turn.avif';
import { smooth } from '../smooth';

/** Vuelo en fracciones del ancho del escenario, medidas desde el lugar donde aterriza. */
const ROUTE: readonly (readonly [number, number])[] = [
  [0.38, -0.66],
  [-0.06, -0.58],
  [-0.66, -0.46],
  [-0.8, -0.2],
  [-0.56, 0.0],
  [-0.22, -0.16],
  [0.12, -0.14],
  [0, 0],
];
const LAND_TILT = -10;
const DASHES = 46;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const part = (p: number, a: number, b: number): number => clamp((p - a) / (b - a));
const smoothstep = (t: number): number => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Catmull-Rom por los puntos de la ruta. */
function at(t: number): [number, number] {
  const n = ROUTE.length - 1;
  const i = Math.min(n - 1, Math.floor(t * n));
  const u = t * n - i;
  const [p0, p1, p2, p3] = [i - 1, i, i + 1, i + 2].map((k) => ROUTE[Math.max(0, Math.min(n, k))]);
  const f = (d: 0 | 1): number =>
    0.5 *
    (2 * p1[d] +
      (p2[d] - p0[d]) * u +
      (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u * u +
      (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u * u * u);
  return [f(0), f(1)];
}

export function startMail(contact: HTMLElement): () => void {
  const q = <E extends Element = HTMLElement>(sel: string): E => contact.querySelector<E>(sel)!;
  const stage = q('.mail-stage');
  const letter = q('.letter');
  const env = q('.env');
  const flap = q('.env-flap');
  const inner = q('.env-in');
  const outer = q('.env-out');
  const whole = q('.env-seal.is-whole');
  const half = q('.env-seal.is-half');
  const bits = [...contact.querySelectorAll<HTMLElement>('.env-bit')];
  const plane = q('.mail-plane');
  const throwBtn = q<HTMLButtonElement>('.mail-throw');
  const trail = q<SVGSVGElement>('.mail-trail');
  const stamps = [...contact.querySelectorAll<HTMLElement>('.cc-socials li')];
  const mark = q<SVGSVGElement>('.lt-mark');
  const ring = q<SVGPathElement>('.lt-ring path');
  const sign = q('.lt-sign span');

  // El medio lacre de la solapa: un mosaico de 16 ángulos (0 a 90°) que sigue la punta.
  const wax = document.createElement('i');
  wax.className = 'env-wax';
  wax.style.backgroundImage = `url(${turnUrl.src})`;
  env.append(wax);
  bits.forEach((b) => (b.style.backgroundImage = `url(${bitsUrl.src})`));
  stage.prepend(trail);
  const dashes = Array.from({ length: DASHES }, () => {
    const d = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    trail.append(d);
    return d;
  });

  let size = { w: 0, ew: 0, eh: 0, ey: 0, inY: 0, inS: 0.4, zoom: 1, from: 0 };
  const base = (): number => Number(contact.dataset.fit || 1);

  /** Punto del vuelo en coordenadas del escenario. */
  const spot = (t: number): [number, number] => {
    const [x, y] = at(clamp(t));
    const cx = plane.offsetLeft + plane.offsetWidth / 2;
    const cy = plane.offsetTop + plane.offsetHeight / 2;
    return [cx + x * size.w, cy + y * size.w];
  };

  const measure = (): void => {
    const w = stage.offsetWidth;
    const eh = env.offsetHeight;
    const ey = env.offsetTop;
    size = {
      w,
      ew: env.offsetWidth,
      eh,
      ey,
      inY: ey + eh * 0.1 - letter.offsetTop,
      inS: Math.min(0.4, (eh * 0.82) / letter.offsetHeight),
      zoom: Math.max(1, Math.min(1.16, (window.innerWidth * 0.94) / w)),
      from: stage.offsetHeight / 2 - (ey + eh / 2),
    };
    dashes.forEach((d, i) => {
      const t = (i + 0.2) / DASHES;
      const [ax, ay] = spot(t);
      const [bx, by] = spot(t + 0.42 / DASHES);
      d.setAttribute('d', `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`);
    });
  };

  const fly = (t: number): void => {
    const [x, y] = at(t);
    const [nx, ny] = at(Math.min(1, t + 0.01));
    const [px, py] = at(Math.max(0, t - 0.01));
    // El dibujo mira a la izquierda (180°).
    let heading = (Math.atan2(ny - py, nx - px) * 180) / Math.PI - 180;
    while (heading < -180) heading += 360;
    while (heading > 180) heading -= 360;
    const tilt = mix(heading, LAND_TILT, smoothstep(part(t, 0.86, 1)));
    // Al ir de cabeza se refleja, para que la quilla siga abajo.
    const flip = Math.cos((tilt * Math.PI) / 180) < -0.15 ? -1 : 1;
    const lift = Math.sin(t * Math.PI);
    const grow = 1 + 0.24 * lift;
    // Al virar, el ala se escorza.
    const bank = 1 - Math.min(0.4, Math.abs(nx + px - 2 * x) * 90) * (1 - part(t, 0.86, 0.98));
    plane.style.transform = `translate3d(${(x * size.w).toFixed(1)}px, ${(y * size.w).toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg) scale(${grow.toFixed(3)}, ${(flip * grow * bank).toFixed(3)})`;
  };

  const state = { p: 0 };
  let flying: gsap.core.Tween | null = null;

  const draw = (p: number): void => {
    const { w, ew, eh, ey, from, inY, inS, zoom } = size;
    // La cámara: empieza cerca del sobre cerrado y se aleja hasta el acomodo final.
    const cam = smoothstep(part(p, 0.22, 0.72));
    stage.style.transformOrigin = `50% ${(ey + eh / 2).toFixed(1)}px`;
    // Al reducir para que quepa, se sube lo que el escalado desde el sobre baja la orilla de arriba.
    const up = (1 - base()) * (ey + eh / 2);
    stage.style.transform = `translate3d(0, ${(from * (1 - cam) - up * cam).toFixed(1)}px, 0) scale(${(base() * mix(zoom, 1, cam)).toFixed(4)})`;

    const broke = p >= 0.035;
    whole.style.display = broke ? 'none' : 'block';
    half.style.visibility = broke ? 'visible' : 'hidden';

    const alpha = 180 * smoothstep(part(p, 0.06, 0.34));
    flap.style.transform = `perspective(1400px) rotateX(${(180 - alpha).toFixed(2)}deg)`;
    flap.style.zIndex = alpha < 100 ? '4' : '1';
    outer.style.display = alpha < 90 ? 'block' : 'none';
    inner.style.visibility = alpha < 90 ? 'hidden' : 'visible';

    const cw = ew * 0.11547;
    const ch = (cw * 205) / 300;
    const k = Math.round(Math.min(alpha, 90) / 6);
    const s = eh * 0.673 * Math.cos((alpha * Math.PI) / 180);
    wax.style.width = `${cw.toFixed(1)}px`;
    wax.style.height = `${ch.toFixed(1)}px`;
    wax.style.backgroundPosition = `${((k % 4) * 100) / 3}% ${(Math.floor(k / 4) * 100) / 3}%`;
    wax.style.transform = `translate(-50%, ${(s - ew * 0.0183 - ch / 2).toFixed(1)}px)`;
    wax.style.display = broke && alpha < 96 ? 'block' : 'none';

    const burst = part(p, 0.035, 0.2);
    bits.forEach((b, i) => {
      const dir = (i - 2.5) / 2.5;
      const x = dir * (40 + (i % 3) * 26) * burst;
      const y = -46 * burst + (150 + (i % 2) * 60) * burst * burst;
      b.style.display = broke && burst < 1 ? 'block' : 'none';
      b.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${(dir * 260 * burst).toFixed(0)}deg)`;
      b.style.opacity = String(1 - part(burst, 0.6, 1));
    });

    const out = smoothstep(part(p, 0.28, 0.7));
    letter.style.transformOrigin = '50% 0';
    letter.style.transform = `perspective(1600px) translate3d(0, ${(inY * (1 - out)).toFixed(1)}px, 0) rotateX(${(11 * Math.sin(out * Math.PI)).toFixed(2)}deg) scale(${mix(inS, 1, out).toFixed(4)})`;

    stamps.forEach((li, i) => {
      const t = part(p, 0.66 + i * 0.028, 0.73 + i * 0.028);
      const slap = t * t;
      li.style.opacity = String(clamp(t * 3));
      li.style.transform = `translate3d(0, ${(-26 * (1 - slap)).toFixed(1)}px, 0) scale(${mix(1.55, 1, slap).toFixed(3)}) rotate(${((i % 2 ? 12 : -12) * (1 - slap)).toFixed(1)}deg)`;
    });
    const hit = part(p, 0.8, 0.83);
    mark.style.opacity = String(0.82 * clamp(hit * 2));
    mark.style.transform = `scale(${mix(1.45, 1, hit * hit).toFixed(3)})`;
    ring.style.strokeDashoffset = String(1 - smoothstep(part(p, 0.82, 0.91)));
    sign.style.clipPath = `inset(-40% ${(100 * (1 - part(p, 0.87, 0.95))).toFixed(1)}% -40% -10%)`;

    if (flying || !w) return;
    const t = part(p, 0.36, 0.94);
    plane.style.visibility = t > 0 ? 'visible' : 'hidden';
    fly(t);
    const head = t * DASHES;
    dashes.forEach((d, i) => {
      const age = head - i;
      const on = age > 2 && t < 0.999;
      d.style.visibility = on ? 'visible' : 'hidden';
      d.style.opacity = String(on ? 0.62 * clamp(1 - (age - 2) / 22) : 0);
    });
    throwBtn.hidden = t < 0.999;
  };

  /* ---------- Lanzar el avión otra vez ---------- */
  const launch = (): void => {
    if (flying || state.p < 0.94) return;
    const run = { t: 0 };
    flying = gsap.to(run, {
      t: 1,
      duration: 2.6,
      ease: 'power1.inOut',
      onUpdate: () => fly(run.t),
      onComplete: () => {
        flying = null;
        draw(state.p);
      },
    });
  };
  throwBtn.addEventListener('click', launch);
  contact.addEventListener('mail:sent', launch);

  const tween = gsap.to(state, {
    p: 1,
    ease: 'none',
    onUpdate: () => draw(state.p),
    scrollTrigger: {
      trigger: contact,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 0.6,
      onRefreshInit: () => {
        stage.style.transform = letter.style.transform = plane.style.transform = '';
      },
      onRefresh: () => {
        measure();
        draw(state.p);
      },
    },
  });
  measure();
  draw(0);
  ScrollTrigger.refresh();

  // Con el teclado se llega a los botones aunque la carta siga en el sobre: entonces se saca completa.
  const onFocus = (): void => {
    const st = tween.scrollTrigger;
    if (st && st.progress < 0.9) smooth.scrollTo(st.end, true);
  };
  letter.addEventListener('focusin', onFocus);

  return () => {
    flying?.kill();
    tween.scrollTrigger?.kill();
    tween.kill();
    letter.removeEventListener('focusin', onFocus);
    throwBtn.removeEventListener('click', launch);
    contact.removeEventListener('mail:sent', launch);
    throwBtn.hidden = true;
    wax.remove();
    dashes.forEach((d) => d.remove());
    stage.parentElement?.prepend(trail);
    [stage, letter, flap, inner, outer, whole, half, plane, mark, ring, sign, ...stamps, ...bits].forEach((el) =>
      el.removeAttribute('style'),
    );
  };
}
