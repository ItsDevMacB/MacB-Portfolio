// «Una persona, muuuchas ideas. Unas se tachan. Otras se pegan. Y las buenas se vuelven código.»
// Todo sale de un solo número, el momento («beat») de la escena:
//   0 a 1  la letra larga se infla y suelta ideas     1 a 2  viaje     2 a 3  unas se tachan
//   3 a 4  otras se pegan                             4 a 5  viaje     5 a 7  las buenas se vuelven código
// Con mouse y pantalla ancha la sección se fija y la cámara recorre el tablero; en celular el tablero baja con la página.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { back, clamp01, deg, mix, out3, part, px, smooth, spot, type Point, type Span } from './ease';
import { makeFlock, TAPED, type Flock, type Perch } from './flock';
import { makeTail, type Tail } from './tail';
import { makeThread, type Knot, type Thread } from './thread';

/** Dónde esperan los papelitos: caja, fracción de su ancho y de su alto, y giro. */
type Place = readonly [box: string, x: number, y: number, r: number];
const PLACES: Record<'wide' | 'tall', { first: readonly Place[]; second: readonly Place[] }> = {
  wide: {
    first: [
      ['.mo-a', 0.6, 0.158, -9],
      ['.mo-a', 0.722, 0.19, 7],
      ['.mo-a', 0.952, 0.182, 10],
      ['.mo-a', 0.84, 0.15, -5],
      ['.mo-a', 0.075, 0.8, -8],
      ['.mo-a', 0.188, 0.75, 6],
      ['.mo-a', 0.302, 0.87, -11],
      ['.mo-a', 0.832, 0.775, 8],
      ['.mo-a', 0.936, 0.74, -7],
      ['.mo-a', 0.585, 0.905, 5],
    ],
    second: [
      ['.mo-b', 0.235, 0.44, -7],
      ['.mo-b', 0.43, 0.425, 6],
      ['.mo-b', 0.36, 0.9, 8],
      ['.mo-b', 0.54, 0.915, -7],
      ['.mo-b', 0.725, 0.89, 6],
      ['.mo-b', 0.625, 0.445, -5],
    ],
  },
  // En vertical las buenas esperan en dos pilitas, junto a las que se tachan y a las que se pegan.
  tall: {
    first: [
      ['.mo-a', 0.13, 0.55, -9],
      ['.mo-a', 0.39, 0.52, 7],
      ['.mo-a', 0.65, 0.56, -5],
      ['.mo-a', 0.88, 0.53, 10],
      ['.mo-a', 0.12, 0.74, 8],
      ['.mo-a', 0.36, 0.72, -8],
      ['.mo-a', 0.62, 0.76, 6],
      ['.mo-a', 0.87, 0.73, -7],
      ['.mo-a', 0.25, 0.92, 5],
      ['.mo-a', 0.72, 0.93, -10],
    ],
    second: [
      ['.mo-out .mo-pair', 0.82, 0.46, -11],
      ['.mo-stay .mo-pair', 0.15, 0.48, 9],
      ['.mo-out .mo-pair', 0.86, 0.52, 7],
      ['.mo-stay .mo-pair', 0.19, 0.54, -8],
      ['.mo-out .mo-pair', 0.835, 0.58, -3],
      ['.mo-stay .mo-pair', 0.165, 0.6, 2],
    ],
  },
};

/** Cuándo se infla la primera letra, en cuánto rato lo hacen todas y cuánto tarda cada una. */
const SWELL = { from: 0.02, spread: 0.6, long: 0.22 } as const;
const TO_B: Span = [1, 2];
const TO_C: Span = [4, 5];
/** Tachones: los dos de la palabra y los de cada papelito. */
const STRIKES: Span[] = [
  [2.12, 2.36],
  [2.34, 2.54],
  [2.56, 2.68],
  [2.66, 2.78],
  [2.76, 2.88],
  [2.86, 2.98],
];
/** La palabra cuelga de una esquina hasta que le cae la segunda cinta. */
const SLAP = 3.08;
const DANGLE = 11;
/** Llaves: la que abre se borda antes de que caiga la última letra. */
const SEW: [Span, Span] = [
  [4.92, 5.58],
  [5.76, 6.42],
];
const END = 6.9;
/** Con la segunda llave cerrada, las letras dan un brinquito en ola. */
const HOP = 6.38;

/** Ancho: cuándo se suelta la sección (altos de pantalla) y a qué altura de la pantalla va cosiendo la aguja al bajar. */
const LOOSE_AT = 1.5;
const SEW_AT = 0.6;

type Mark = readonly [scroll: number, beat: number];

export function initMoment(moment: HTMLElement): () => void {
  const get = <T extends Element = HTMLElement>(sel: string, from: ParentNode = moment): T => {
    const el = from.querySelector<T>(sel);
    if (!el) throw new Error(`A la frase le falta ${sel}`);
    return el;
  };
  const all = <T extends Element = HTMLElement>(sel: string) => [...moment.querySelectorAll<T>(sel)];
  const [world, far, fragA, fragB, fragC] = ['.mo-world', '.mo-far', '.mo-a', '.mo-b', '.mo-c'].map((s) => get(s));
  const many = get('.mo-many');
  const rest = get('.mo-rest');
  const slip = get('.mo-slip');
  const needle = get('.mo-needle');
  const strikes = all('.mo-word .mo-strike, .mo-idea .mo-strike');
  const tapes = [get('.mo-slip .mo-tape + .mo-tape'), ...all('.mo-idea .mo-tape')];
  const slaps = [SLAP, ...TAPED];
  const ideas = all('.mo-idea');

  let wide = false;
  let flock: Flock | null = null;
  let thread: Thread | null = null;
  let tail: Tail | null = null;
  /** Dónde empieza cada parte dentro del mundo: se mide una vez, no en cada cuadro. */
  let stops = { b: 0, c: 0 };
  let extra: { el: HTMLElement; width: number; at: number }[] = [];
  let table: Mark[] = [
    [0, 0],
    [1, END],
  ];
  let view = { w: 0, h: 0 };

  const inFrag = (frag: HTMLElement, x: number, y: number): Point => {
    const at = spot(frag, world);
    return { x: at.x + frag.offsetWidth * x, y: at.y + frag.offsetHeight * y };
  };

  /** Por dónde va el hilo. Las llaves se bordan entre un camino y otro. */
  function route(letters: { left: number; right: number; y: number }, ends: Point[]): Knot[][] {
    const [openTop, openEnd, closeEnd, closeTop] = ends;
    const under: Knot[] = [
      { x: letters.left, y: letters.y, at: SWELL.from },
      { x: mix(letters.left, letters.right, 0.5), y: letters.y + 5 },
      { x: letters.right, y: letters.y - 1, at: 0.78, hold: TO_B[0] },
      // Un tramo derecho, para que la aguja descanse acostada bajo la palabra.
      { x: letters.right + needle.offsetWidth * 0.9, y: letters.y - 2 },
    ];
    const travel: Knot[] = wide
      ? [
          inFrag(fragA, 0.985, 0.6),
          inFrag(fragB, 0.05, 0.475),
          inFrag(fragB, 0.34, 0.455),
          inFrag(fragB, 0.6, 0.485),
          { ...inFrag(fragB, 0.79, 0.47), at: 2.05, hold: 3 },
          inFrag(fragB, 0.965, 0.6),
          { ...inFrag(fragB, 0.955, 0.8), at: 3.95, hold: TO_C[0] },
          inFrag(fragC, 0.005, 0.86),
          inFrag(fragC, 0.05, 0.6),
        ]
      : [
          inFrag(fragA, 1, 0.44),
          inFrag(fragA, 1.01, 0.76),
          inFrag(fragB, 1, 0.04),
          { ...inFrag(fragB, 1, 0.3), at: 2.1, hold: 3 },
          inFrag(fragB, 0.7, 0.5),
          inFrag(fragB, 0.16, 0.5),
          { ...inFrag(fragB, 0, 0.68), at: 3.7, hold: TO_C[0] },
          inFrag(fragB, -0.01, 0.97),
          inFrag(fragC, 0.01, 0.24),
        ];
    const low = (openEnd.x + closeEnd.x) / 2;
    const dip = (openEnd.y - openTop.y) * 0.05;
    return [
      [...under, ...travel, { ...openTop, at: SEW[0][0] }],
      [
        { ...openEnd, at: SEW[0][1] },
        { x: low, y: openEnd.y + dip },
        { ...closeEnd, at: SEW[1][0] },
      ],
      [{ ...closeTop, at: SEW[1][1] }, ...leave()],
    ];
  }

  /** Cómo se va el hilo: baja a la agenda; si no hay a dónde (celular, hojas sueltas), sale por la orilla. */
  function leave(): Knot[] {
    if (!wide) return [inFrag(fragC, 1, 0.62), { ...inFrag(fragC, 1.14, 1.12), at: END }];
    if (!tail) return [inFrag(fragC, 0.93, 0.5), { ...inFrag(fragC, 1.12, 0.78), at: END }];
    const x = tail.x / view.w;
    // Rodea la llave por la derecha, libra su punta y llega derecho al pie: ahí sigue el otro pedazo.
    return [
      inFrag(fragC, 0.918, 0.545),
      inFrag(fragC, 0.928, 0.68),
      inFrag(fragC, mix(x, 0.93, 0.68), 0.822),
      inFrag(fragC, mix(x, 0.93, 0.23), 0.892),
      inFrag(fragC, x + 0.004, 0.95),
      { ...inFrag(fragC, x, 1), at: END },
    ];
  }

  function measure(): void {
    wide = getComputedStyle(moment).getPropertyValue('--mode').trim() === 'wide';
    view = { w: document.documentElement.clientWidth, h: window.innerHeight };
    flock?.dispose();
    thread?.dispose();
    tail?.dispose();
    world.style.transform = far.style.transform = '';

    const shown = all('.mo-x').filter((el) => el.offsetWidth > 0);
    extra = shown.map((el, i) => ({ el, width: el.offsetWidth, at: SWELL.from + (i * SWELL.spread) / shown.length }));
    const line = spot(many, world);
    const letters = extra.map(({ el, width, at }) => ({
      x: spot(el, world).x + width / 2,
      y: line.y + many.offsetHeight * 0.55,
      at,
    }));
    const places = PLACES[wide ? 'wide' : 'tall'];
    const land = ([box, x, y, r]: Place): Perch => ({ ...inFrag(get(box), x, y), r });
    flock = makeFlock(ideas, world, {
      letters,
      first: places.first.map(land),
      second: places.second.map(land),
      size: wide ? get('.mo-pair .mo-idea').offsetWidth : fragA.offsetWidth * 0.24,
      tall: view.h,
      hop: HOP,
    });

    const origin = world.getBoundingClientRect();
    const seams = all<SVGSVGElement>('.mo-brace').map((svg, i) => {
      const box = svg.getBoundingClientRect();
      const place = (p: DOMPoint): Point => ({
        x: box.left - origin.left + (i ? 1 - p.x / 100 : p.x / 100) * box.width,
        y: box.top - origin.top + (p.y / 240) * box.height,
      });
      return { svg, axis: get<SVGPathElement>('.mo-brace-axis', svg), span: SEW[i], place, reverse: i === 1 };
    });
    const ends = seams.flatMap(({ axis, place }, i) => {
      const [top, low] = [axis.getPointAtLength(0), axis.getPointAtLength(axis.getTotalLength())].map(place);
      return i ? [low, top] : [top, low];
    });
    const first = get('.mo-u');
    const last = extra[extra.length - 1];
    const under = {
      left: spot(first, world).x + first.offsetWidth * 0.06,
      right: spot(last.el, world).x + last.width,
      y: line.y + many.offsetHeight * (wide ? 0.955 : 1.06),
    };
    const dash = Math.min(26, Math.max(13, view.w * 0.0175));
    const stitch = [dash, dash * 0.62] as const;
    tail = wide ? makeTail(moment.parentElement ?? document, needle, stitch) : null;
    thread = makeThread(get<SVGSVGElement>('.mo-thread'), needle, route(under, ends), seams, stitch);

    stops = { b: spot(fragB, world).x, c: spot(fragC, world).x };
    table = wide ? wideTable() : tallTable();
  }

  /** Altos de pantalla desde que la sección se fija → momento. Las mesetas de la cámara están en 2–4 y al final. */
  function wideTable(): Mark[] {
    const steps: Mark[] = [
      [-0.62, 0],
      [-0.05, 0.84],
      [0.14, 1],
      [0.42, 2],
      [0.62, 3],
      [0.8, 4],
      [1.09, 5],
      [1.46, END],
    ];
    return steps.map(([y, beat]) => [y * view.h, beat] as const);
  }

  /** En celular manda dónde va cada parte en la pantalla: `k` es su altura, 0 arriba y 1 abajo. */
  function tallTable(): Mark[] {
    const top = moment.getBoundingClientRect().top;
    const at = (sel: string, k: number) => {
      const r = get(sel).getBoundingClientRect();
      return r.top - top + r.height / 2 - k * view.h;
    };
    const steps: Mark[] = [
      [at('.mo-many', 0.86), 0],
      [at('.mo-many', 0.42), 1],
      [at('.mo-out .mo-line', 0.6), 2],
      [at('.mo-out .mo-line', 0.3), 3],
      [at('.mo-stay .mo-line', 0.3), 4],
      [at('.mo-code', 0.64), 5],
      [at('.mo-code', 0.36), END],
    ];
    return steps.reduce<Mark[]>((done, [y, beat]) => {
      const before = done.length ? done[done.length - 1][0] : -Infinity;
      return [...done, [Math.max(y, before + 1), beat] as const];
    }, []);
  }

  const beatAt = (y: number): number => {
    const next = table.findIndex(([at]) => at > y);
    if (next < 0) return table[table.length - 1][1];
    if (!next) return table[0][1];
    const [a, b] = [table[next - 1], table[next]];
    return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
  };

  function swell(beat: number): void {
    let missing = 0;
    for (const { el, width, at } of extra) {
      const t = part(beat, [at, at + SWELL.long]);
      const size = t < 1 ? back(t, 2.4) : 1;
      el.style.transform =
        t < 1
          ? `translate3d(${px(-missing)},0,0) scale(${Math.max(0, size).toFixed(3)}) rotate(${deg((1 - t) * -14)})`
          : '';
      missing += width * (1 - size);
    }
    rest.style.transform = missing ? `translate3d(${px(-missing)},0,0)` : '';
  }

  function camera(beat: number): void {
    if (!wide) return;
    const [b, c] = [smooth(part(beat, TO_B)), smooth(part(beat, TO_C))];
    const x = stops.b * b * (1 - c) + stops.c * c;
    // Se aleja un poco mientras viaja.
    const zoom = 1 - 0.075 * (Math.sin(Math.PI * b) + Math.sin(Math.PI * c));
    const [w, h] = [view.w / 2, view.h / 2];
    world.style.transform = `translate3d(${px(w - (w + x) * zoom)},${px(h - h * zoom)},0) scale(${zoom.toFixed(4)})`;
    far.style.transform = `translate3d(${px(-x * 0.42)},0,0)`;
  }

  function marks(beat: number): void {
    strikes.forEach((el, i) => {
      const t = part(beat, STRIKES[i]);
      el.style.clipPath = t < 1 ? `inset(-20% ${(100 - 102 * t).toFixed(1)}% -20% -2%)` : '';
    });
    tapes.forEach((el, i) => {
      const t = out3(part(beat, [slaps[i], slaps[i] + 0.1]));
      el.style.visibility = t ? 'visible' : 'hidden';
      el.style.scale = mix(1.7, 1, t).toFixed(3);
      el.style.translate = `0 ${px(-60 * (1 - t))}`;
    });
    const hold = clamp01((beat - SLAP - 0.05) / 0.2);
    const loose = DANGLE + 2.4 * Math.sin(beat * 5.2);
    slip.style.transform = hold < 1 ? `rotate(${deg(mix(loose, -2.4, back(hold, 2.2)))})` : '';
  }

  /** Tramo de scroll que mueve la escena, en px desde la orilla de la sección. */
  const reach = (): Span => [
    table[0][0],
    tail ? (LOOSE_AT + 1 - SEW_AT) * view.h + tail.length : table[table.length - 1][0],
  ];

  /** La aguja aparece al pie de la pantalla cuando la sección se suelta y sube hasta su altura mientras cose. */
  function follow(y: number): void {
    if (!tail) return;
    const past = y - LOOSE_AT * view.h;
    const at = mix(1, SEW_AT, out3(clamp01(past / (view.h * 1.3))));
    tail.render(past < 0 ? null : Math.max(0, past - (1 - at) * view.h));
    if (past >= 0) needle.style.visibility = 'hidden';
  }

  const st = { f: 0 };
  const draw = () => {
    const y = mix(...reach(), st.f);
    const beat = beatAt(y);
    swell(beat);
    camera(beat);
    marks(beat);
    flock?.render(beat);
    thread?.render(beat);
    follow(y);
  };
  const edge = (i: 0 | 1) => {
    const y = Math.round(reach()[i]);
    return `top${y < 0 ? '-' : '+'}=${Math.abs(y)} top`;
  };

  measure();
  const tween = gsap.to(st, {
    f: 1,
    ease: 'none',
    onUpdate: draw,
    scrollTrigger: {
      trigger: moment,
      start: () => edge(0),
      end: () => edge(1),
      scrub: wide ? 0.6 : 0.3,
      invalidateOnRefresh: true,
      onRefreshInit: measure,
      onRefresh: draw,
    },
  });
  draw();
  ScrollTrigger.refresh();

  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
    flock?.dispose();
    thread?.dispose();
    tail?.dispose();
    for (const el of [world, far, rest, slip, ...extra.map((x) => x.el), ...strikes, ...tapes])
      el.removeAttribute('style');
  };
}
