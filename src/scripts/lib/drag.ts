// Arrastre de stickers con puntero (mouse, lápiz o dedo) y con las flechas del teclado.
// La posición vive en la propiedad CSS `translate`, separada de la rotación del sticker.

export type Offset = [number, number];

interface DragOptions {
	/** Posición guardada actual. */
	current: () => Offset;
	/** Se llama al soltar (o al mover con teclado) con la nueva posición. */
	commit: (offset: Offset) => void;
	/** En pantallas táctiles, mantener presionado 250 ms antes de arrastrar (para no bloquear el scroll). */
	longPressTouch?: boolean;
	/** Clases para el sticker levantado y recién pegado. */
	liftClass?: string;
	stuckClass?: string;
}

export const setOffset = (el: HTMLElement, [x, y]: Offset) => {
	el.style.translate = `${x}px ${y}px`;
};

/** Convierte una flecha en un desplazamiento (12 px, o 48 px con Shift). */
export function arrowStep(e: KeyboardEvent): Offset | null {
	const step = e.shiftKey ? 48 : 12;
	const map: Record<string, Offset> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
	return map[e.key] ?? null;
}

/** Hace arrastrable un sticker. Devuelve si el último clic fue en realidad un arrastre. */
export function draggable(el: HTMLElement, opts: DragOptions) {
	let drag: { id: number; x0: number; y0: number; base: Offset; moved: boolean; active: boolean; timer: number } | null = null;
	let justDragged = false;

	el.addEventListener('pointerdown', (e) => {
		if (e.button !== 0) return;
		const touch = e.pointerType === 'touch';
		drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, base: opts.current(), moved: false, active: !(touch && opts.longPressTouch), timer: 0 };
		if (!drag.active) {
			const d = drag;
			d.timer = window.setTimeout(() => {
				d.active = true;
				if (opts.liftClass) el.classList.add(opts.liftClass);
			}, 250);
		}
		try {
			el.setPointerCapture(e.pointerId);
		} catch {
			/* sin captura */
		}
	});

	el.addEventListener('pointermove', (e) => {
		const d = drag;
		if (!d || d.id !== e.pointerId) return;
		const dx = e.clientX - d.x0;
		const dy = e.clientY - d.y0;
		if (!d.active) {
			if (Math.abs(dx) + Math.abs(dy) > 10) {
				window.clearTimeout(d.timer);
				drag = null;
			}
			return;
		}
		if (!d.moved) {
			if (Math.abs(dx) + Math.abs(dy) < 4) return;
			d.moved = true;
			if (opts.liftClass) el.classList.add(opts.liftClass);
		}
		setOffset(el, [d.base[0] + dx, d.base[1] + dy]);
	});

	const end = (e: PointerEvent, cancelled: boolean) => {
		const d = drag;
		if (!d || d.id !== e.pointerId) return;
		window.clearTimeout(d.timer);
		drag = null;
		if (opts.liftClass) el.classList.remove(opts.liftClass);
		try {
			el.releasePointerCapture(e.pointerId);
		} catch {
			/* sin captura */
		}
		if (!d.moved) return;
		if (cancelled) {
			setOffset(el, d.base);
			return;
		}
		justDragged = true;
		window.setTimeout(() => (justDragged = false), 0);
		if (opts.stuckClass) {
			const cls = opts.stuckClass;
			el.classList.add(cls);
			window.setTimeout(() => el.classList.remove(cls), 240);
		}
		opts.commit([Math.round(d.base[0] + e.clientX - d.x0), Math.round(d.base[1] + e.clientY - d.y0)]);
	};
	el.addEventListener('pointerup', (e) => end(e, false));
	el.addEventListener('pointercancel', (e) => end(e, true));

	// Mientras se arrastra con el dedo, la página no hace scroll.
	el.addEventListener('touchmove', (e) => {
		if (drag?.active) e.preventDefault();
	}, { passive: false });

	el.addEventListener('keydown', (e) => {
		const step = arrowStep(e);
		if (!step) return;
		e.preventDefault();
		const [x, y] = opts.current();
		opts.commit([x + step[0], y + step[1]]);
	});

	return { wasDrag: () => justDragged };
}
