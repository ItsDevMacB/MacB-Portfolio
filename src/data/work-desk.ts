// Escritorio alrededor de la agenda de Trabajos (components/home/Work.astro, scripts/lib/work-book.ts).
// Lo comparten el markup (estado inicial, la tapa) y la animación (los estados siguientes).

/**
 * Block de post-its: una hoja por estado, de arriba abajo. 0 tapa (un foco, «la idea»), 1 Sociograma (su grafo),
 * 2 NoteTify (Noty, la estrella con rayo de su asistente) y 3 3K (el monitor con «3K_»). En cada vuelta de hoja se
 * arranca la de arriba y en la de abajo se dibuja, a mano, la marca del proyecto que se abre. Lienzo de 100 × 100.
 * `ink` son los trazos de tinta (se trazan en orden); `fill` el color que se rellena al final, como con plumón;
 * `dots` los nodos que se pegan (cx, cy, r, color).
 */
export const NOTE_LOGOS: readonly {
  ink: readonly string[];
  fill?: readonly (readonly [string, string])[];
  dots?: readonly (readonly [number, number, number, string])[];
}[] = [
  {
    ink: [
      'M40 66C40 57 28 52 28 39C28 26 38 17 50 17C62 17 72 26 72 39C72 52 60 57 60 66Z',
      'M41 74H59',
      'M44 82H56',
      'M50 5V9',
      'M19 15L23 19',
      'M81 15L77 19',
    ],
    fill: [['M40 66C40 57 28 52 28 39C28 26 38 17 50 17C62 17 72 26 72 39C72 52 60 57 60 66Z', '#FFF6C8']],
  },
  {
    // Un nodo central (relleno) unido a cuatro. Cada línea va de orilla a orilla: ninguna cruza un nodo.
    ink: [
      'M40.8 43.5L29 32.5',
      'M60.1 44.6L71.5 36.2',
      'M53.7 63.9L57.2 74.9',
      'M39.4 58.6L24.4 68',
      'M31.5 26.7Q50.5 24.5 69.5 29.3',
    ],
    dots: [
      [50, 52, 11, '#2F7A5F'],
      [22, 26, 8, '#2F7A5F'],
      [80, 30, 9, '#2F7A5F'],
      [60, 84, 8, '#8E2F25'],
      [18, 72, 6, '#B9BCC2'],
    ],
  },
  {
    ink: [
      'M50 9C53 33 66 46 91 50C66 54 53 67 50 91C47 67 34 54 9 50C34 46 47 33 50 9Z',
      'M55 28L39 55H51L45 74L63 45H51Z',
    ],
    fill: [
      ['M50 9C53 33 66 46 91 50C66 54 53 67 50 91C47 67 34 54 9 50C34 46 47 33 50 9Z', '#7E57C2'],
      ['M55 28L39 55H51L45 74L63 45H51Z', '#FFFFFF'],
    ],
  },
  {
    ink: [
      'M12 16H88V66H12Z',
      'M42 66V77M58 66V77',
      'M30 79H70',
      'M24 31C27 27 35 27 36 32C37 37 31 39 29 39C33 39 38 41 37 47C36 52 27 53 23 49',
      'M45 28V52',
      'M58 28L46 41L59 52',
      'M65 52H75',
    ],
    fill: [['M12 16H88V66H12Z', '#F26B1D']],
  },
];

/** Largo del cuerpo del lápiz (escala): nuevo, y después de cada vez que se saca punta (una por hoja). */
export const PENCIL = [1, 0.84, 0.7, 0.56] as const;

/** Muestras del abanico, de abajo arriba: 3K, NoteTify, Sociograma y la tapa (cartón, papel y liga). */
export const FAN = [
  ['#F26B1D', '#C7FF32', '#1B1A18'],
  ['#D9CCF2', '#7E57C2', '#6D4BB8'],
  ['#CFE3D3', '#2F7A5F', '#8E2F25'],
  ['#B56B37', '#F4EFE2', '#2A2524'],
] as const;

/**
 * Recortes que sobran al pegar cada hoja: tres por hoja, en sus colores. `side` dice en qué montoncito caen
 * (izquierda o derecha de la agenda); x, y y ancho van en % del montoncito; `k` es la forma.
 */
export const SCRAPS = [
  { sheet: 1, side: 'l', k: 'a', c: '#CFE3D3', x: 46, y: 62, w: 44, r: -14 },
  { sheet: 1, side: 'l', k: 'b', c: '#8E2F25', x: 58, y: 84, w: 50, r: 18 },
  { sheet: 1, side: 'r', k: 'c', c: '#CFE3D3', x: 22, y: 70, w: 22, r: 40 },
  { sheet: 2, side: 'l', k: 'c', c: '#D9CCF2', x: 20, y: 40, w: 30, r: 24 },
  { sheet: 2, side: 'r', k: 'b', c: '#6D4BB8', x: 40, y: 48, w: 42, r: -8 },
  { sheet: 2, side: 'r', k: 'a', c: '#FBF8F1', x: 6, y: 18, w: 32, r: 12 },
  { sheet: 3, side: 'l', k: 'c', c: '#F26B1D', x: 70, y: 30, w: 32, r: -10 },
  { sheet: 3, side: 'r', k: 'a', c: '#C7FF32', x: 66, y: 76, w: 28, r: -20 },
  { sheet: 3, side: 'l', k: 'b', c: '#1B1A18', x: 74, y: 8, w: 36, r: -62 },
] as const;

/** Virutas del sacapuntas: tres por hoja, alrededor de él (está a la izquierda). x, y en % de la caja y su giro. */
export const SHAVINGS = [
  [4, 84, -20],
  [17, 92, 40],
  [27, 82, 10],
  [0, 64, 80],
  [11, 99, -50],
  [25, 97, 120],
  [6, 18, 30],
  [18, 10, -90],
  [29, 20, 60],
] as const;
