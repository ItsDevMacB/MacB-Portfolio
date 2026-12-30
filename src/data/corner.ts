// Textos largos de Mi rincón (la carta, el arte que cuelga frente a la cortina y lo que dice la terminal de la laptop).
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
          'A lo que aspiro: a ser Creative Designer algún día. Hoy lo mío es el front-end, y todavía me falta mucho por aprender. Quiero estar en un equipo que cuide los detalles tanto como yo y donde haya espacio para proponer. Aprender de gente que sabe más que yo y, más adelante, liderar un equipo y enseñarle a alguien lo que hoy estoy aprendiendo.',
        ],
      },
      {
        p: [
          'Del futuro no sé mucho, y está bien; lo que sí sé es que en 2027 empiezo con ciberseguridad. Hay una frase que me acompaña: «Every effort you make shapes the rewards of your future». Me gusta pensar que todos andamos buscando nuestra luz, y que la mía tiene que ver con hacer las cosas con cuidado.',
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
          'What I’m aiming for: to be a Creative Designer someday. Right now my thing is front-end, and I still have a lot to learn. I want to be on a team that cares about details as much as I do, with room to pitch ideas. To learn from people who know more than me and, later on, lead a team and teach someone what I’m learning today.',
        ],
      },
      {
        p: [
          'I don’t know much about the future, and that’s okay; what I do know is that I’m starting cybersecurity in 2027. There’s a line that keeps me company: “Every effort you make shapes the rewards of your future.” I like to think we’re all out here looking for our light, and that mine has to do with making things with care.',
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

/* ------------------------------------------------------------------ Mi arte
   El orden de este arreglo es el orden en que cuelgan del cordón Y el de la función del proyector (una sola fuente). La historia de
   cada pieza son palabras de Mac. Las piezas con `swap` tienen dos versiones que se cruzan. */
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
  /** Color de cada versión (el punto de su botón), en RGB «r g b». */
  colors: readonly [string, string];
}

export interface ArtPiece {
  id: string;
  img: ArtImage;
  title: Both<string>;
  /** Texto alternativo de la imagen. */
  desc: Both<string>;
  /** Nota corta sobre la pieza (p. ej. su inspiración), debajo del título. */
  note?: Both<string>;
  /** El texto de la pieza: estrofas separadas por línea en blanco; cada salto de línea se respeta. */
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

/* ------------------------------------------------------------------ Lo que uso (la laptop)
   La terminal tiene tres pestañas, cada una con su comando, y lo que imprime va por grupos. Cada renglón es [de qué se trata, qué es,
   qué tan lleno está]: lo último solo lo llevan los del hardware, que es inventado, como el nombre del equipo. Junto a la ventana hay una
   nota adhesiva. */
export type Row = readonly [key: string, value: string, full?: number];
export interface RowGroup {
  /** Su encabezado, en una píldora. */
  name?: string;
  rows: readonly Row[];
}
export interface TermTab {
  /** Lo que dice la pestaña y lo que se escribió para abrirla. */
  name: string;
  cmd: string;
  /** Encabezado de lo que imprime. */
  title: string;
  groups: readonly RowGroup[];
}

export const STICKY: Both<{ title: string; text: string }> = {
  es: { title: 'pendiente 2027:', text: 'ciberseguridad y AI Creative Technologist' },
  en: { title: 'to do in 2027:', text: 'cybersecurity and AI Creative Technologist' },
};

export const TERMINAL: Both<readonly [TermTab, TermTab, TermTab]> = {
  es: [
    {
      name: 'lo que uso',
      cmd: 'fastfetch',
      title: 'devmacb@sushitrashy',
      groups: [
        {
          name: 'Sistema',
          rows: [
            ['os', 'CachyOS (Arch)'],
            ['también', 'Windows 11'],
          ],
        },
        {
          name: 'Escritorio',
          rows: [
            ['ventanas', 'mango'],
            ['shell', 'fish'],
            ['terminal', 'kitty'],
          ],
        },
        {
          name: 'Creo con',
          rows: [
            ['diseño', 'Figma'],
            ['código', 'HTML, CSS, JavaScript, TypeScript, Bootstrap'],
            ['ia', 'Claude Code, skills, MCP, subagentes'],
          ],
        },
        {
          name: 'Hardware',
          rows: [
            ['cpu', 'mi cabeza a mil', 1],
            ['memoria', 'demasiadas ideas', 0.96],
            ['disco', 'lleno de referencias', 0.88],
          ],
        },
      ],
    },
    {
      name: 'proceso.md',
      cmd: 'cat proceso.md',
      title: 'cómo trabajo',
      groups: [
        {
          rows: [
            ['investigo', 'el producto, la gente y el mercado'],
            ['ideo', 'lluvia de ideas y moodboard, solo o en equipo'],
            ['diseño', 'se aprueba y se documenta'],
            ['construyo', 'con IA que dirijo y reviso'],
            ['pulo', 'hasta que se siente bien al usarlo'],
          ],
        },
      ],
    },
    {
      name: 'ahora.txt',
      cmd: 'cat ahora.txt',
      title: 'en qué ando',
      groups: [
        {
          rows: [
            ['aprendiendo', 'a orquestar agentes de IA'],
            ['buscando', 'equipo o proyecto de front-end y UI/UX'],
            ['después', 'en 2027: ciberseguridad y redes'],
            ['a futuro', 'AI Creative Technologist'],
            ['inspiración', 'Balloonerism, de Mac Miller'],
            ['tiempo libre', '3K Estudio, con amigos'],
          ],
        },
      ],
    },
  ],
  en: [
    {
      name: 'what I use',
      cmd: 'fastfetch',
      title: 'devmacb@sushitrashy',
      groups: [
        {
          name: 'System',
          rows: [
            ['os', 'CachyOS (Arch)'],
            ['also', 'Windows 11'],
          ],
        },
        {
          name: 'Desktop',
          rows: [
            ['wm', 'mango'],
            ['shell', 'fish'],
            ['terminal', 'kitty'],
          ],
        },
        {
          name: 'I build with',
          rows: [
            ['design', 'Figma'],
            ['code', 'HTML, CSS, JavaScript, TypeScript, Bootstrap'],
            ['ai', 'Claude Code, skills, MCP, subagents'],
          ],
        },
        {
          name: 'Hardware',
          rows: [
            ['cpu', 'my head at full speed', 1],
            ['memory', 'too many ideas', 0.96],
            ['disk', 'full of references', 0.88],
          ],
        },
      ],
    },
    {
      name: 'process.md',
      cmd: 'cat process.md',
      title: 'how I work',
      groups: [
        {
          rows: [
            ['research', 'the product, the people and the market'],
            ['ideate', 'brainstorming and a moodboard, solo or as a team'],
            ['design', 'approved and documented'],
            ['build', 'with AI I direct and review'],
            ['polish', 'until it feels right to use'],
          ],
        },
      ],
    },
    {
      name: 'now.txt',
      cmd: 'cat now.txt',
      title: 'what I’m up to',
      groups: [
        {
          rows: [
            ['learning', 'to orchestrate AI agents'],
            ['looking for', 'a front-end and UI/UX team or project'],
            ['up next', 'in 2027: cybersecurity and networking'],
            ['someday', 'AI Creative Technologist'],
            ['inspired by', 'Balloonerism, by Mac Miller'],
            ['free time', '3K Estudio, with friends'],
          ],
        },
      ],
    },
  ],
};
