// Geometría del logo (globo dentro de un marco blanco), tomada de los vectores de Mac:
// src/assets/macb/Logo-SplashScreen.svg (marco y cuadro) y src/assets/macb/ballon.svg (globo).
// Un solo origen para el logo del splash (que se infla), el del navbar, el del menú y la
// máscara del anillo «¿Continuar?».

/** viewBox del logo: justo el marco exterior. */
export const LOGO_VIEWBOX = '8 4 468 468';

/** Marco: rectángulo exterior menos el interior (fill-rule evenodd). */
export const LOGO_FRAME = 'M476 472L476 4L8 4L8 472ZM460 20L460 456L24 456L22 18L460 20Z';

/** Cuadro blanco donde va recortado el globo. */
export const LOGO_SQUARE = { x: 54, y: 50, w: 376, h: 376 } as const;

/** El globo se dibuja en sus propias coordenadas (las de ballon.svg) y se desplaza aquí. */
export const BALLOON_OFFSET = { x: 106, y: 75 } as const;

/** Cuerpo del globo sin el nudo; el cuello se cierra con una recta que tapa el nudo. */
export const BALLOON_BODY =
	'M147.72 0C91.2163 -0.15418 23.0601 32.1592 3.16361 110.587C-5.32623 144.052 0.757458 231.102 52.8189 257.02L86.9154 270.065C145.81 291.166 252.645 252.058 268.93 162.501C288.318 55.8799 210.575 13.0444 184.24 5.12583C173.178 1.7996 160.76 0.0362878 147.72 0Z';

/** Nudo (no se infla). */
export const BALLOON_KNOT =
	'M52.8189 257.02C43.3617 277.011 12.0534 277.531 11.4258 288.115C10.9958 295.366 16.0225 301.785 42.5753 315.221C69.128 328.657 87.4135 329.438 90.7021 323.362C96.921 311.872 82.0626 306.475 86.9154 270.065Z';

/** Franja blanca del nudo. */
export const BALLOON_BAND =
	'M21.9393 286.037C30.5174 285.948 47.1835 291.871 55.2557 295.575C67.017 300.972 95.7241 314.804 84.1194 321.561C74.0152 327.444 20.3699 302.227 16.8233 290.656C15.8129 287.359 18.0402 286.077 21.9393 286.037Z';

/** Brillo del globo. */
export const BALLOON_SHINE =
	'M134.404 11.7358C139.427 11.5952 144.627 11.8351 150.125 12.4025C158.311 13.2473 156.702 23.4075 149.697 22.8134C124.936 20.7132 106.293 27.4669 95.9236 34.1385C87.2612 39.7119 82.4532 29.3872 90.5765 24.7402C105.842 16.0075 119.333 12.1576 134.404 11.7358Z';

/**
 * Segmentos del cuerpo para muestrearlo en el navegador (scripts/lib/balloon.ts).
 * Cada uno es [x0, y0, c1x, c1y, c2x, c2y, x1, y1]; la recta del cuello va con sus
 * controles sobre la propia recta.
 */
export const BALLOON_BODY_SEGMENTS: readonly (readonly number[])[] = [
	[147.72, 0, 91.2163, -0.15418, 23.0601, 32.1592, 3.16361, 110.587],
	[3.16361, 110.587, -5.32623, 144.052, 0.757458, 231.102, 52.8189, 257.02],
	[52.8189, 257.02, 64.18, 261.37, 75.55, 265.72, 86.9154, 270.065],
	[86.9154, 270.065, 145.81, 291.166, 252.645, 252.058, 268.93, 162.501],
	[268.93, 162.501, 288.318, 55.8799, 210.575, 13.0444, 184.24, 5.12583],
	[184.24, 5.12583, 173.178, 1.7996, 160.76, 0.0362878, 147.72, 0],
];

/** Punto del cuello (centro de la recta que une cuerpo y nudo), en coordenadas del globo. */
export const BALLOON_NECK = { x: 69.87, y: 263.54 } as const;

/** Desplaza un path que solo usa comandos absolutos con pares de coordenadas (M, L, C, Z). */
function shift(d: string, dx: number, dy: number): string {
	let i = 0;
	return d.replace(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi, (n) => {
		const v = Number(n) + (i++ % 2 === 0 ? dx : dy);
		return String(Math.round(v * 100) / 100);
	});
}

const at = (d: string) => shift(d, BALLOON_OFFSET.x, BALLOON_OFFSET.y);
const sq = LOGO_SQUARE;

/** Logo estático (globo lleno) en coordenadas del logo, para el navbar y el menú. */
export const LOGO_STATIC = {
	/** Cuadro con el globo y el nudo recortados: un solo <path> con fill-rule evenodd. */
	cutout: `M${sq.x} ${sq.y}H${sq.x + sq.w}V${sq.y + sq.h}H${sq.x}Z${at(BALLOON_BODY)}${at(BALLOON_KNOT)}`,
	shine: at(BALLOON_SHINE),
	band: at(BALLOON_BAND),
} as const;

/**
 * Máscara (data URL) con las zonas blancas del logo con el globo lleno: el anillo
 * «¿Continuar?» la usa para que sus letras cambien de color al pasar sobre el logo.
 */
export function logoMaskUrl(): string {
	const t = `translate(${BALLOON_OFFSET.x} ${BALLOON_OFFSET.y})`;
	const s = LOGO_SQUARE;
	const svg =
		`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${LOGO_VIEWBOX}'>` +
		`<mask id='m' maskUnits='userSpaceOnUse' x='0' y='0' width='484' height='488'>` +
		`<rect width='484' height='488' fill='white'/>` +
		`<g transform='${t}'><path d='${BALLOON_BODY}'/><path d='${BALLOON_KNOT}'/>` +
		`<path d='${BALLOON_SHINE}' fill='white'/><path d='${BALLOON_BAND}' fill='white'/></g></mask>` +
		`<rect x='${s.x}' y='${s.y}' width='${s.w}' height='${s.h}' mask='url(#m)'/>` +
		`<path fill-rule='evenodd' d='${LOGO_FRAME}'/></svg>`;
	return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
