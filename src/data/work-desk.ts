// Escritorio alrededor de la libreta de Trabajos (components/home/Work.astro, scripts/lib/work-book.ts).
// Lo comparten el markup (estado inicial, la tapa) y la animación (los estados siguientes).

/**
 * Garabato del post-it por estado: 0 tapa (un foco, «la idea») · 1 Sociograma (grafo) · 2 NoteTify (casilla con
 * palomita) · 3 3K (control de píxeles). Tres trazos A·B·C de UN subtrazo cada uno, en un lienzo de 100 × 100:
 * MorphSVG no tiene que partir ni inventar subtrazos, y los cuadros intermedios se leen como redibujo a mano.
 */
export const DESK_IDEA = [
	['M40 68C40 58 28 53 28 39C28 26 38 17 50 17C62 17 72 26 72 39C72 53 60 58 60 68Z', 'M41 76H59', 'M44 84H56'],
	['M62 50C62 57 57 62 50 62C43 62 38 57 38 50C38 43 43 38 50 38C57 38 62 43 62 50Z', 'M58 41L74 25', 'M42 59L25 76'],
	['M31 30C44 29 57 29 70 31C71 44 71 57 69 70C56 71 43 71 30 69C29 56 29 43 31 30Z', 'M38 50L48 61L76 22', 'M30 83H64'],
	['M22 38H78V44H84V64H78V70H22V64H16V44H22Z', 'M30 48H36V42H42V48H48V54H42V60H36V54H30Z', 'M62 48H70V56H62Z'],
] as const;

/** Largo del cuerpo del lápiz (escala) antes del primer boceto y después de cada uno. */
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
 * (izquierda o derecha de la libreta); x, y y ancho van en % del montoncito; `k` es la forma.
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

/** Virutas del sacapuntas: tres por boceto. x, y en % de la caja de herramientas y su giro. */
export const SHAVINGS = [
	[60, 62, -20], [67, 76, 40], [53, 78, 10],
	[70, 56, 80], [61, 86, -50], [47, 67, 120],
	[76, 88, 30], [56, 50, -90], [42, 82, 60],
] as const;
