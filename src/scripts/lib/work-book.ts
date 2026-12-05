// Trabajos: la libreta de espiral (components/home/Work.astro, styles/work.css).
//
// Un solo timeline atado al recorrido fijo (#work-track) cuenta la historia completa:
//   tapa que se abre → hoja que se arma en capas → hoja que se voltea → la siguiente se arma…
// Cada hoja se arma como se diseña: primero el boceto a lápiz (se traza), luego los recortes de papel
// (se pegan a saltos, en stop-motion), los stickers y al final las notas a mano (se escriben).
// La hoja gira sobre la espiral (rotateX con bisagra arriba): se oscurece al levantarse y su sombra
// barre la hoja de abajo. Solo se animan transform, opacidad, clip-path y el trazo de los bocetos;
// nada lee el layout en cada cuadro.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { smooth } from './smooth';

/** Vueltas de hoja en el recorrido (0…1): tapa, Sociograma y NoteTify. La última hoja (3K) no se voltea. */
const FLIPS = [
	[0.03, 0.125],
	[0.335, 0.435],
	[0.635, 0.735],
] as const;
/** Dónde se queda quieta cada hoja ya armada: 0 la tapa, 1 a 3 los proyectos. Pestañas y foco llevan aquí. */
export const REST = [0, 0.275, 0.58, 0.93] as const;

/** Duraciones dentro del recorrido (fracción del total). Ver ui-motion-choreography: boceto, papel, stickers, notas. */
const T = { sketch: 0.05, paper: 0.032, paperGap: 0.011, ink: 0.034, stk: 0.026, stkGap: 0.01, note: 0.03, noteGap: 0.012 };

const all = <E extends Element = HTMLElement>(scope: ParentNode, sel: string) => [...scope.querySelectorAll<E>(sel)];
/**
 * Inclinación propia de cada pieza (su `rotate` de CSS). GSAP la absorbe en su transform al tocar la rotación:
 * si el tween terminara en 0 todas quedarían derechas. Se lee antes de crear los tweens.
 */
const tilts = (els: Element[]) => els.map((el) => parseFloat(getComputedStyle(el).rotate) || 0);

/**
 * Arma una hoja en capas dentro de `tl`, desde `t0`: boceto → recortes → puntos y tinta → stickers y sello → notas a
 * mano y marcas. `k` estira todas las duraciones (la libreta usa 1; las hojas sueltas, que tienen un timeline propio,
 * más). Devuelve cuándo termina y qué stickers pueden flotar después.
 */
function buildSheet(tl: gsap.core.Timeline, pg: HTMLElement, t0: number, k = 1) {
	const sketch = all<SVGPathElement>(pg, '.pg-sketch path');
	const paper = all(pg, '[data-l="2"]');
	const dots = all(pg, '[data-dot]');
	const ink = all<SVGPathElement>(pg, '.so-ink path');
	const stickers = all(pg, '[data-l="3"]');
	const stamps = all(pg, '[data-stamp]');
	const notes = all(pg, '[data-l="4"]');
	const marks = all<SVGPathElement>(pg, '.tick path, .nt-check .v, .nt-strike path, .nt-circle path, .kk-map .route');
	const [paperR, stkR] = [tilts(paper), tilts(stickers)];
	const tPaper = t0 + T.sketch * 0.55 * k;
	const tPaperEnd = tPaper + (T.paper + T.paperGap * Math.max(0, paper.length - 1)) * k;
	const tStk = tPaperEnd - 0.006 * k;
	const tNotes = tStk + T.stk * 0.6 * k;
	const tDots = tPaper + T.paper * 0.7 * k;

	// No todas las hojas tienen todas las capas (NoteTify no lleva nodos ni sello): sin piezas, no hay tween.
	const put = (targets: Element[], from: gsap.TweenVars, to: gsap.TweenVars, at: number) => {
		if (targets.length) tl.fromTo(targets, from, to, at);
	};

	// 1 · El boceto se traza (como un lápiz rápido).
	put(sketch, { drawSVG: '0%' }, { drawSVG: '100%', duration: T.sketch * k, stagger: { amount: T.sketch * 0.6 * k }, ease: 'power1.inOut' }, t0);
	// 2 · Los recortes se pegan a saltos: llegan grandes y girados, y se asientan en tres cuadros.
	put(paper,
		{ autoAlpha: 0, scale: 1.16, rotation: (i: number) => paperR[i] + (i % 2 ? 7 : -6), y: -12 },
		{ autoAlpha: 1, scale: 1, rotation: (i: number) => paperR[i], y: 0, duration: T.paper * k, ease: 'steps(3)', stagger: T.paperGap * k }, tPaper);
	// Los puntos del sociograma se pegan uno a uno sobre la hoja menta y luego la tinta los une.
	put(dots, { autoAlpha: 0, scale: 1.7 }, { autoAlpha: 1, scale: 1, duration: 0.012 * k, ease: 'steps(2)', stagger: 0.0035 * k }, tDots);
	put(ink, { drawSVG: '0%' }, { drawSVG: '100%', duration: T.ink * k, stagger: { amount: T.ink * 0.5 * k }, ease: 'power1.inOut' }, tDots + 0.019 * k);
	// 3 · Stickers: más brinco (vienen de más arriba).
	put(stickers,
		{ autoAlpha: 0, scale: 1.5, rotation: (i: number) => stkR[i] + (i % 2 ? 18 : -22) },
		{ autoAlpha: 1, scale: 1, rotation: (i: number) => stkR[i], duration: T.stk * k, ease: 'steps(3)', stagger: T.stkGap * k }, tStk);
	// El sello cae de golpe.
	put(stamps, { autoAlpha: 0, scale: 1.8 }, { autoAlpha: 1, scale: 1, duration: 0.014 * k, ease: 'power4.in' }, tStk + T.stk * 0.5 * k);
	// 4 · Las notas a mano se escriben de izquierda a derecha.
	put(notes, { clipPath: 'inset(-30% 102% -30% -4%)' }, { clipPath: 'inset(-30% -4% -30% -4%)', duration: T.note * k, stagger: T.noteGap * k, ease: 'power1.inOut' }, tNotes);
	put(marks, { drawSVG: '0%' }, { drawSVG: '100%', duration: 0.022 * k, stagger: 0.008 * k, ease: 'power2.out' }, tNotes + 0.004 * k);

	const done = tNotes + (T.note + T.noteGap * Math.max(0, notes.length - 1)) * k;
	return { done, floaty: stickers.filter((el) => !el.matches('.so-legend')) };
}

/**
 * Hojas sueltas (celular, texto grande): sin escena fija. Cada hoja se arma en capas mientras su dibujo cruza la
 * pantalla, y sus stickers flotan a otra velocidad que el papel. El texto no se mueve.
 */
export function initWorkSheets(work: HTMLElement): () => void {
	all(work, '.pg:not(.pg-cover)').forEach((pg) => {
		const canvas = pg.querySelector<HTMLElement>('.pg-canvas');
		if (!canvas) return;
		const tl = gsap.timeline({
			defaults: { ease: 'none' },
			scrollTrigger: { trigger: canvas, start: 'top 90%', end: 'bottom 62%', scrub: 0.6 },
		});
		const { done, floaty } = buildSheet(tl, pg, 0, 5);
		tl.set({}, {}, Math.max(done, 1));
		if (floaty.length) {
			gsap.fromTo(floaty, { y: (i: number) => 14 + (i % 3) * 6 }, {
				y: (i: number) => -14 - (i % 3) * 6, ease: 'none', immediateRender: false,
				scrollTrigger: { trigger: canvas, start: 'top bottom', end: 'bottom top', scrub: 0.8 },
			});
		}
	});
	return () => undefined;
}

/**
 * ¿La hoja cabe en la pantalla con la escena fija? Se mide con el CSS de la escena (sin .is-flow): la ficha no
 * debe salirse de su hoja y el collage no debe quedar diminuto. (No se usa el scrollHeight de la hoja: las notas
 * y sellos salen a propósito unos píxeles del lienzo.) Si no cabe (celulares), Trabajos usa las hojas sueltas.
 */
export function bookFits(work: HTMLElement): boolean {
	work.classList.remove('is-flow');
	return all(work, '.pg-in').every((inner) => {
		const txt = inner.querySelector<HTMLElement>('.pg-txt');
		const canvas = inner.querySelector<HTMLElement>('.pg-canvas');
		return (!txt || txt.offsetHeight <= inner.clientHeight + 1) && (!canvas || canvas.offsetWidth >= 470);
	});
}

/** Monta la libreta. Debe llamarse dentro de un gsap.context (setupMotion): al revertirlo se deshace todo. */
export function initWorkBook(work: HTMLElement): () => void {
	const track = work.querySelector<HTMLElement>('.wk-track');
	const pad = work.querySelector<HTMLElement>('.pad');
	if (!track || !pad) return () => undefined;
	const pages = all(pad, '.pg');
	const tabs = all(pad, '.w-tabs button');

	// ---------------------------------------------------------------- Pestañas
	let current = -1;
	const pageAt = (p: number) => (p < FLIPS[0][0] + 0.05 ? 0 : p < FLIPS[1][0] + 0.05 ? 1 : p < FLIPS[2][0] + 0.05 ? 2 : 3);
	const syncTabs = (p: number) => {
		const i = pageAt(p);
		if (i === current) return;
		current = i;
		tabs.forEach((b, k) => (k + 1 === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
	};

	const tl = gsap.timeline({
		defaults: { ease: 'none' },
		scrollTrigger: {
			// Sin invalidateOnRefresh: ningún valor depende del layout, y al invalidar, los tweens escalonados solo
			// regresaban a su estado inicial la primera pieza de cada grupo (las demás se veían antes de tiempo).
			trigger: track, start: 'top top', end: 'bottom bottom', scrub: 0.65,
			onUpdate: (self) => syncTabs(self.progress),
			onRefresh: (self) => syncTabs(self.progress),
		},
	});

	// ---------------------------------------------------------------- Vueltas de hoja
	FLIPS.forEach(([a, b], i) => {
		const pg = pages[i];
		const next = pages[i + 1];
		const d = b - a;
		tl.fromTo(pg, { rotationX: 0 }, { rotationX: 180, duration: d, ease: 'power2.inOut' }, a)
			// Al levantarse se oscurece (la luz viene de frente); de canto ya no se ve su cara.
			.fromTo(all(pg, ':scope > .pg-front > .pg-dim'), { opacity: 0 }, { opacity: 1, duration: d * 0.5, ease: 'power1.in' }, a)
			// Su sombra barre la hoja de abajo y se va conforme la hoja pasa del otro lado.
			.fromTo(all(next, ':scope > .pg-front > .pg-shade'), { opacity: 1 }, { opacity: 0, duration: d * 0.8, ease: 'power1.in' }, a)
			// Ya del otro lado, queda detrás del menú: se desvanece (sigue enfocable; el foco la regresa).
			.fromTo(pg, { opacity: 1 }, { opacity: 0, duration: d * 0.14 }, b - d * 0.14);
	});

	// ---------------------------------------------------------------- Cada hoja se arma en capas
	pages.slice(1).forEach((pg, k) => {
		const { done, floaty } = buildSheet(tl, pg, FLIPS[k][1] - 0.022);
		// Mientras la hoja está quieta, los stickers flotan un poco más que el papel (capas a distinta profundidad).
		const hold = (k < 2 ? FLIPS[k + 1][0] : 1) - done;
		if (floaty.length) tl.fromTo(floaty, { y: 0 }, { y: (i: number) => -10 - (i % 3) * 6, duration: hold, ease: 'none', immediateRender: false }, done);
	});
	tl.set({}, {}, 1);

	// ---------------------------------------------------------------- Llegada de la libreta y escritorio
	// Mientras sube al tablero, la libreta se endereza; el escritorio (lápiz, clip, aro de café) se mueve en otra capa.
	const [padR] = tilts([pad]);
	gsap.fromTo(pad, { rotation: padR - 2 }, { rotation: padR, ease: 'none', scrollTrigger: { trigger: track, start: 'top bottom', end: 'top top', scrub: 0.6 } });
	const desk = all(work, '.wk-desk > *');
	if (desk.length) {
		const deskR = tilts(desk);
		gsap.fromTo(desk, { y: (i: number) => [60, 120, 90, 40][i % 4], rotation: (i: number) => deskR[i] }, {
			y: (i: number) => -[50, 110, 80, 70][i % 4], rotation: (i: number) => deskR[i] + [0, 8, 0, -10][i % 4], ease: 'none',
			scrollTrigger: { trigger: track, start: 'top bottom', end: 'bottom top', scrub: 0.8 },
		});
	}

	// ---------------------------------------------------------------- Nunca a media vuelta
	// Si el scroll se detiene con una hoja a medio girar, termina el giro. Espera un respiro (un trackpad lento hace
	// pausas cortas) y sigue la intención: bajando basta con haber levantado un 30 % de la hoja para pasarla;
	// subiendo, con haberla regresado un 30 %.
	const st = tl.scrollTrigger;
	let settleT = 0;
	const cancelSettle = () => window.clearTimeout(settleT);
	const settle = () => {
		cancelSettle();
		settleT = window.setTimeout(() => {
			if (!st || !st.isActive) return;
			const p = st.progress;
			for (const [a, b] of FLIPS) {
				if (p > a + 0.004 && p < b - 0.004) {
					const f = (p - a) / (b - a);
					const forward = st.direction > 0 ? f > 0.3 : f > 0.7;
					smooth.scrollTo(st.start + (st.end - st.start) * (forward ? b : a));
					return;
				}
			}
		}, 380);
	};
	ScrollTrigger.addEventListener('scrollEnd', settle);
	ScrollTrigger.addEventListener('scrollStart', cancelSettle);

	// ---------------------------------------------------------------- Teclado
	// Si el foco llega a un enlace de otra hoja (Tab o Shift+Tab), la libreta va a esa hoja.
	const onFocus = (e: FocusEvent) => {
		const pg = (e.target as Element).closest<HTMLElement>('.pg');
		const i = Number(pg?.dataset.pg ?? 0);
		if (st && i > 0 && i !== current) smooth.scrollTo(st.start + (st.end - st.start) * REST[i], true);
	};
	pad.addEventListener('focusin', onFocus);

	return () => {
		cancelSettle();
		ScrollTrigger.removeEventListener('scrollEnd', settle);
		ScrollTrigger.removeEventListener('scrollStart', cancelSettle);
		pad.removeEventListener('focusin', onFocus);
		tabs.forEach((b) => b.removeAttribute('aria-current'));
	};
}
