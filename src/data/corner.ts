// Textos largos de Mi rincón (la carta, el arte del tendedero y lo que se ve en la pantalla de la laptop).
// BORRADOR: escritos con la voz de Mac a partir de lo que ya dice el sitio (Quién soy, Preguntas, Créditos). Mac los
// va a reescribir: aquí no se inventan fechas, métricas ni hechos. Lo que no sale del sitio está marcado con «(borrador)».
// Microcopy (botones, etiquetas, anuncios): i18n/ui.ts → corner.
import type { Lang } from '../i18n/ui';

type Both<T> = Record<Lang, T>;

/* ------------------------------------------------------------------ La carta
   Tres hojas, como una carta de verdad: se leen una por una (se pasan como papeles sobre la mesa). */
export interface LetterSheet {
  /** Párrafos de la hoja. */
  p: string[];
}

export const LETTER: Both<{
  place: string;
  hello: string;
  sheets: [LetterSheet, LetterSheet, LetterSheet];
  bye: string;
  ps: string;
  psLink: string;
  polaroid: string;
  photo: string;
  photoAlt: string;
}> = {
  es: {
    place: 'Puebla, diciembre de 2026',
    hello: 'Hola:',
    sheets: [
      {
        p: [
          'Si llegaste hasta aquí, ya viste el tablero, los trabajos y hasta los créditos. Esto es otra cosa: es mi rincón. Aquí no hay casos de estudio; hay lo que pienso cuando cierro la laptop.',
          'Este año cerré una etapa: terminé la ingeniería. Me siento emocionado y, para ser honesto, también con un poco de vértigo. Por primera vez el camino no lo marca un plan de estudios: lo marco yo. Hay días en que eso me da miedo y días en que me parece lo más bonito del mundo.',
        ],
      },
      {
        p: [
          'Lo que me mueve es simple: me gusta que las cosas se sientan bien. Que un botón responda, que una página respire, que alguien sonría sin saber bien por qué. Por eso planeo tanto y por eso pulo tanto.',
          'A lo que aspiro: a ser un diseñador que programa (o un programador que diseña; todavía no decido cuál suena mejor), en un equipo que cuide los detalles tanto como yo y donde haya espacio para proponer. Quiero aprender de gente que sabe más que yo y, algún día, enseñarle a alguien lo que hoy estoy aprendiendo.',
        ],
      },
      {
        p: [
          'Del futuro no sé mucho, y está bien. Hay una frase que me acompaña: «Every effort you make shapes the rewards of your future». Me gusta pensar que todos andamos buscando nuestra luz, y que la mía tiene que ver con hacer las cosas con cuidado.',
          'A mi familia, a mis amigos y a mi novia: gracias por aguantar mis desvelos. Y a ti, gracias por leer hasta aquí. De verdad.',
        ],
      },
    ],
    bye: 'Con cariño,',
    ps: 'Si algo de esto te hizo sentido,',
    psLink: 'escríbeme',
    polaroid: 'luz rosa',
    photo: 'yo, mirando hacia arriba',
    photoAlt: 'Brandon Martinez con saco rosa, mirando hacia arriba',
  },
  en: {
    place: 'Puebla, December 2026',
    hello: 'Hi there,',
    sheets: [
      {
        p: [
          'If you made it this far, you’ve already seen the board, the work and even the credits. This is something else: it’s my corner. There are no case studies here, just what I think about when I close my laptop.',
          'This year I closed a chapter: I finished my engineering degree. I feel excited and, to be honest, a little dizzy too. For the first time, the path isn’t set by a syllabus; I set it. Some days that scares me, and some days it feels like the most beautiful thing in the world.',
        ],
      },
      {
        p: [
          'What drives me is simple: I like things to feel right. A button that responds, a page that breathes, someone smiling without quite knowing why. That’s why I plan so much, and that’s why I polish so much.',
          'What I’m aiming for: to be a designer who codes (or a developer who designs; I still can’t decide which sounds better), on a team that cares about details as much as I do, with room to pitch ideas. I want to learn from people who know more than me and, someday, teach someone what I’m learning today.',
        ],
      },
      {
        p: [
          'I don’t know much about the future, and that’s okay. There’s a line that keeps me company: “Every effort you make shapes the rewards of your future.” I like to think we’re all out here looking for our light, and that mine has to do with making things with care.',
          'To my family, my friends and my girlfriend: thank you for putting up with my late nights. And to you: thank you for reading this far. Really.',
        ],
      },
    ],
    bye: 'With love,',
    ps: 'If any of this resonated with you,',
    psLink: 'write to me',
    polaroid: 'pink light',
    photo: 'me, looking up',
    photoAlt: 'Brandon Martinez in a pink jacket, looking up',
  },
};

/* ------------------------------------------------------------------ Mi arte (tendedero)
   El orden de este arreglo es el orden en que cuelgan en el hilo del escritorio Y el de la galería (una sola fuente).
   Al frente la pieza; atrás, su texto (palabras de Mac). Las piezas con `swap` tienen dos versiones que se cruzan. */
export type ArtImage = 'atardecer' | 'nubes' | 'raizRoja' | 'raizVerde' | 'luz' | 'espinas' | 'circles';

export interface ArtSwap {
  /** Segunda imagen de la misma pieza. */
  img: ArtImage;
  /** Texto alternativo de la segunda imagen. */
  desc: Both<string>;
  /** Nombre del grupo de botones (lo lee el lector de pantalla). */
  label: Both<string>;
  /** Nombre de cada versión, en el orden [primera, segunda]. */
  names: readonly [Both<string>, Both<string>];
  /** Color de cada versión (punto del botón y halo detrás de la pieza), en RGB «r g b». */
  colors: readonly [string, string];
}

export interface ArtPiece {
  id: string;
  img: ArtImage;
  title: Both<string>;
  /** Texto alternativo de la imagen. */
  desc: Both<string>;
  /** Nota corta sobre la pieza (p. ej. su inspiración), arriba del texto. */
  note?: Both<string>;
  /** El texto de la pieza: estrofas separadas por línea en blanco; cada salto de línea se respeta. Sin texto: «Próximamente». */
  story?: Both<string>;
  swap?: ArtSwap;
}

export const ART: readonly ArtPiece[] = [
  {
    id: 'nueva-vida',
    img: 'atardecer',
    title: { es: 'Nueva vida', en: 'New Life' },
    desc: {
      es: 'Un atardecer sobre el mar, cortado en franjas horizontales, con un círculo encima',
      en: 'A sunset over the sea, cut into horizontal stripes, with a circle on top',
    },
    story: {
      es: 'El día en que ya no existan los amaneceres —\ncuando solo vea al sol hundirse en la noche\ny a las nubes arder en colores vivos —\nsabré que mis días han llegado a su fin\n\n…y ahí, con calma, me permitiré disfrutar el último rayo de sol mientras se apaga. 🌅',
      en: 'The day when dawns no longer exist —\nwhen I see only the sun sinking into night\nand the clouds burning with vibrant colors —\nI will know my days have reached their end\n\n…and there, calmly, I will allow myself to enjoy the last ray of sunlight as it fades. 🌅',
    },
    swap: {
      img: 'nubes',
      desc: {
        es: 'Nubes rosas sobre el mar, cortadas en franjas horizontales, con un círculo encima',
        en: 'Pink clouds over the sea, cut into horizontal stripes, with a circle on top',
      },
      label: { es: 'Cielo', en: 'Sky' },
      names: [
        { es: 'ámbar', en: 'amber' },
        { es: 'rosa', en: 'rose' },
      ],
      colors: ['232 128 52', '226 138 172'],
    },
  },
  {
    id: 'circles',
    img: 'circles',
    title: { es: 'Circles', en: 'Circles' },
    desc: {
      es: 'Autorretrato en blanco y negro con doble exposición, dentro de un marco blanco',
      en: 'Black-and-white double-exposure self-portrait inside a white frame',
    },
    note: {
      es: 'Inspirada en el álbum Circles de Mac Miller',
      en: 'Inspired by Mac Miller’s album Circles',
    },
    story: {
      es: 'Feelin’ good, feelin’ free\nWhen I can finally get away',
      en: 'Feelin’ good, feelin’ free\nWhen I can finally get away',
    },
  },
  {
    id: 'detras',
    img: 'luz',
    title: { es: 'Detrás de mí mismo', en: 'Behind Myself' },
    desc: {
      es: 'Silueta de una persona frente a la luz, con el texto «Finding our light»',
      en: 'Silhouette of a person facing the light, with the words “Finding our light”',
    },
    story: {
      es: 'Una sombra se eleva hacia lo más alto del cielo…\nUn lugar donde ya no quedan ni el sol ni la luna, iluminado solo por el tenue brillo de la tristeza y de un arrepentimiento callado.\n\nAhí se alza el reflejo de una vida perdida en lo profundo de un abismo sin fin, atrapada en una búsqueda inquieta de esperanza…\n\nRodeada por el fuego carmesí, apagándose poco a poco…\nHasta que solo queda el último susurro de la ceniza. 🎇',
      en: 'A shadow rises toward the highest reaches of the sky…\nA place where neither sun nor moon remains, lit only by the faint glow of sorrow and quiet regret.\n\nThere stands the reflection of a life lost within the depths of an endless abyss, caught in a restless search for hope…\n\nSurrounded by crimson firelight, slowly fading away…\nUntil only the final whisper of ash remains. 🎇',
    },
  },
  {
    id: 'latido',
    img: 'raizRoja',
    title: { es: 'Latido', en: 'Heart Beat' },
    desc: { es: 'Un árbol dentro de un cuadrado, en luz carmesí', en: 'A tree inside a square, in crimson light' },
    story: {
      es: 'Siente el viento frío acariciarte la piel con suavidad, respira el silencio de la noche, mira cómo la luz se desvanece hasta volverse negra y deja que tu mente se llene de pensamientos profundos en el inmenso vacío.\n\nHasta que comprendas que estás completamente a solas contigo mismo.\n\nY de algún modo… te encanta… ¿verdad? 🌳',
      en: 'Feel the cold wind gently caressing your skin, breathe in the silence of the night, witness the light fade to black and let your mind be filled with profound thoughts in the vast emptiness.\n\nUntil you understand you are entirely alone with yourself.\n\nAnd somehow… you love it… don’t you? 🌳',
    },
    swap: {
      img: 'raizVerde',
      desc: { es: 'Un árbol dentro de un cuadrado, en luz abisal', en: 'A tree inside a square, in abyssal light' },
      label: { es: 'Luz', en: 'Light' },
      names: [
        { es: 'carmesí', en: 'crimson' },
        { es: 'abisal', en: 'abyssal' },
      ],
      colors: ['196 30 58', '18 98 92'],
    },
  },
  {
    id: 'corona',
    img: 'espinas',
    title: { es: 'Corona de lo desconocido', en: 'Crown of the Unknown' },
    desc: { es: 'Espinas en semitono, en blanco y negro', en: 'Thorns in black-and-white halftone' },
  },
];

/* ------------------------------------------------------------------ Lo que uso (pantalla de la laptop)
   Cada línea es una lista de fragmentos [tipo, texto] para colorear la sintaxis:
   c = comentario · k = palabra clave · n = nombre · p = propiedad · s = texto entre comillas · h = título · x = el resto.
   Herramientas: Preguntas (Figma; HTML, CSS, JavaScript, Tailwind, Astro; GSAP; Git y GitHub) y Créditos (Lenis, WebGL);
   TypeScript y Cloudflare son con lo que está hecho este sitio. Editores: (borrador). */
export type Tok = readonly [kind: 'c' | 'k' | 'n' | 'p' | 's' | 'h' | 'x', text: string];
export interface CodeFile {
  name: string;
  lang: string;
  lines: readonly (readonly Tok[])[];
}

const list = (items: string[]): Tok[] =>
  items.flatMap((s, i) => [['s', `'${s}'`] as Tok, ...(i < items.length - 1 ? [['x', ', '] as Tok] : [])]);
const entry = (key: string, items: string[], note?: string): Tok[] => [
  ['x', '  '],
  ['p', key],
  ['x', ': ['],
  ...list(items),
  ['x', '],'],
  ...(note ? [['c', ` // ${note}`] as Tok] : []),
];

export const STACK: Both<readonly CodeFile[]> = {
  es: [
    {
      name: 'stack.ts',
      lang: 'TypeScript',
      lines: [
        [['c', '// lo que uso para diseñar y construir (y lo que más disfruto)']],
        [
          ['k', 'export const '],
          ['n', 'stack'],
          ['x', ' = {'],
        ],
        entry('diseño', ['Figma']),
        entry('código', ['HTML', 'CSS', 'JavaScript', 'TypeScript']),
        entry('construir', ['Astro', 'Tailwind CSS']),
        entry('movimiento', ['GSAP', 'ScrollTrigger', 'Lenis'], 'mi parte favorita'),
        entry("'3d'", ['WebGL'], 'las nubes de Créditos'),
        entry('editor', ['WebStorm', 'VS Code']),
        entry('versiones', ['Git', 'GitHub']),
        entry('nube', ['Cloudflare']),
        [['x', '};']],
      ],
    },
    {
      name: 'proceso.md',
      lang: 'Markdown',
      lines: [
        [['h', '# cómo trabajo']],
        [],
        [['k', '1. '], ['p', 'planear    '], ['x', 'antes de mover un pixel']],
        [['k', '2. '], ['p', 'bocetar    '], ['x', 'muchas ideas pegadas con cinta']],
        [['k', '3. '], ['p', 'diseñar    '], ['x', 'en Figma']],
        [['k', '4. '], ['p', 'programar  '], ['x', 'y animar']],
        [['k', '5. '], ['p', 'pulir      '], ['x', 'esto nunca termina']],
      ],
    },
    {
      name: 'ahora.txt',
      lang: 'Texto',
      lines: [
        [['p', 'aprendiendo   '], ['x', 'inglés, todos los días']],
        [['p', 'buscando      '], ['x', 'un equipo de tiempo completo']],
        [['p', 'inspiración   '], ['x', 'Balloonerism, de Mac Miller']],
        [['p', 'tiempo libre  '], ['x', '3K Estudio, con amigos']],
      ],
    },
  ],
  en: [
    {
      name: 'stack.ts',
      lang: 'TypeScript',
      lines: [
        [['c', '// what I use to design and build (and what I enjoy the most)']],
        [
          ['k', 'export const '],
          ['n', 'stack'],
          ['x', ' = {'],
        ],
        entry('design', ['Figma']),
        entry('code', ['HTML', 'CSS', 'JavaScript', 'TypeScript']),
        entry('build', ['Astro', 'Tailwind CSS']),
        entry('motion', ['GSAP', 'ScrollTrigger', 'Lenis'], 'my favorite part'),
        entry("'3d'", ['WebGL'], 'the clouds in Credits'),
        entry('editor', ['WebStorm', 'VS Code']),
        entry('versions', ['Git', 'GitHub']),
        entry('cloud', ['Cloudflare']),
        [['x', '};']],
      ],
    },
    {
      name: 'process.md',
      lang: 'Markdown',
      lines: [
        [['h', '# how I work']],
        [],
        [['k', '1. '], ['p', 'plan     '], ['x', 'before moving a single pixel']],
        [['k', '2. '], ['p', 'sketch   '], ['x', 'lots of ideas taped together']],
        [['k', '3. '], ['p', 'design   '], ['x', 'in Figma']],
        [['k', '4. '], ['p', 'code     '], ['x', 'and animate']],
        [['k', '5. '], ['p', 'polish   '], ['x', 'this never ends']],
      ],
    },
    {
      name: 'now.txt',
      lang: 'Text',
      lines: [
        [['p', 'learning     '], ['x', 'English, every day']],
        [['p', 'looking for  '], ['x', 'a full-time team']],
        [['p', 'inspired by  '], ['x', 'Balloonerism, by Mac Miller']],
        [['p', 'free time    '], ['x', '3K Estudio, with friends']],
      ],
    },
  ],
};
