// Créditos: nubes procedurales en canvas, entrada del cielo y paralaje con el puntero.
import gsap from 'gsap';
import { applyTheme, loadTheme, type Theme } from './lib/prefs';
import { smooth } from './lib/smooth';

const root = document.querySelector<HTMLElement>('.sky2');
if (root) initCredits(root);

/** Ruido de valor fractal (fbm) con semilla fija: las nubes salen siempre iguales. */
function noise() {
	let seed = 1337;
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	const perm = Array.from({ length: 256 }, (_, i) => i);
	for (let i = 255; i > 0; i--) {
		const j = Math.floor(rnd() * (i + 1));
		[perm[i], perm[j]] = [perm[j], perm[i]];
	}
	const P = new Uint8Array(512).map((_, i) => perm[i & 255]);
	const V = new Float32Array(256).map(() => rnd());
	const smooth = (x: number) => x * x * (3 - 2 * x);
	const h = (ix: number, iy: number) => V[P[(P[ix & 255] + (iy & 255)) & 511]];
	const value = (x: number, y: number) => {
		const xi = Math.floor(x);
		const yi = Math.floor(y);
		const u = smooth(x - xi);
		const v = smooth(y - yi);
		const a = h(xi, yi);
		const b = h(xi + 1, yi);
		const c = h(xi, yi + 1);
		const d = h(xi + 1, yi + 1);
		return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
	};
	return (x: number, y: number) => {
		let f = 0;
		let amp = 0.5;
		let fr = 1;
		for (let o = 0; o < 5; o++) {
			f += amp * value(x * fr, y * fr);
			fr *= 2.03;
			amp *= 0.5;
		}
		return f;
	};
}

function initCredits(root: HTMLElement) {
	const $ = <E extends Element = HTMLElement>(sel: string) => root.querySelector<E>(sel);
	let theme: Theme = loadTheme();
	const calm = () => root.classList.contains('no-anim');
	const fbm = noise();

	function drawClouds() {
		const soul = theme === 'soul';
		const sm = (x: number) => {
			const c = Math.max(0, Math.min(1, x));
			return c * c * (3 - 2 * c);
		};
		([['#clouds-far', 360, 240, 0], ['#clouds-near', 360, 190, 1]] as const).forEach(([sel, W, H, layer]) => {
			const cv = $<HTMLCanvasElement>(sel);
			const ctx = cv?.getContext('2d');
			if (!cv || !ctx) return;
			cv.width = W;
			cv.height = H;
			const img = ctx.createImageData(W, H);
			const d = img.data;
			for (let y = 0; y < H; y++) {
				for (let x = 0; x < W; x++) {
					const u = x / W;
					const v = y / H;
					const n = fbm(u * 7 + layer * 11, (v * 7 * H) / W);
					const w = fbm(u * 3 + 5.2, v * 3 + 1.3) - 0.5;
					let shape: number;
					if (layer === 0) {
						const blob = (cx: number, cy: number, rx: number, ry: number) => {
							const dx = (u + w * 0.1 - cx) / rx;
							const dy = (v + w * 0.14 - cy) / ry;
							return 1 - dx * dx - dy * dy;
						};
						shape = Math.max(blob(0.22, 0.58, 0.2, 0.17), blob(0.83, 0.28, 0.18, 0.14));
					} else {
						shape = (v - 0.22 - (fbm(u * 2.4 + 9.1, 3.3) - 0.5) * 0.6) * 2.4;
					}
					const a = sm((shape + (n - 0.5) * 1.1) * 1.7);
					const lit = Math.max(0, Math.min(1, 0.55 + 0.45 * (1 - v) + (n - 0.5) * 0.6));
					const i4 = (y * W + x) * 4;
					if (soul) {
						d[i4] = 70 + 100 * lit;
						d[i4 + 1] = 84 + 98 * lit;
						d[i4 + 2] = 120 + 90 * lit;
					} else {
						d[i4] = 192 + 63 * lit;
						d[i4 + 1] = 208 + 47 * lit;
						d[i4 + 2] = 234 + 21 * lit;
					}
					d[i4 + 3] = a * 242;
				}
			}
			ctx.putImageData(img, 0, 0);
		});
	}

	const syncTheme = () => $('[data-act="theme"]')?.setAttribute('aria-pressed', String(theme === 'soul'));
	const syncCalm = () => $('[data-act="calm"]')?.setAttribute('aria-checked', String(calm()));
	drawClouds();
	syncTheme();
	syncCalm();

	// Paralaje: el globo sigue al puntero y las nubes lejanas se van al lado contrario.
	const balloon = $('#balloon');
	const far = $('#clouds-far-wrap');
	const bx = balloon && gsap.quickTo(balloon, 'x', { duration: 0.6, ease: 'power3.out' });
	const by = balloon && gsap.quickTo(balloon, 'y', { duration: 0.6, ease: 'power3.out' });
	const fx = far && gsap.quickTo(far, 'x', { duration: 0.9, ease: 'power3.out' });
	const fy = far && gsap.quickTo(far, 'y', { duration: 0.9, ease: 'power3.out' });
	root.addEventListener('pointermove', (e) => {
		if (calm() || e.pointerType !== 'mouse') return;
		const r = root.getBoundingClientRect();
		const x = (e.clientX - r.left) / r.width - 0.5;
		const y = (e.clientY - r.top) / r.height - 0.5;
		bx?.(x * 18);
		by?.(y * 12);
		fx?.(x * -14);
		fy?.(y * -8);
	});

	const pop = $('#a11y-pop');
	const popBtn = $('[data-act="pop"]');
	root.addEventListener('click', (e) => {
		const btn = (e.target as Element).closest<HTMLElement>('[data-act]');
		switch (btn?.dataset.act) {
			case 'theme':
				theme = theme === 'soul' ? 'mind' : 'soul';
				applyTheme(root, theme);
				try {
					localStorage.setItem('macb:theme', JSON.stringify(theme));
				} catch {
					/* almacenamiento no disponible */
				}
				syncTheme();
				return drawClouds();
			case 'pop':
				if (!pop) return;
				pop.hidden = !pop.hidden;
				return btn.setAttribute('aria-expanded', String(!pop.hidden));
			case 'calm':
				root.classList.toggle('no-anim');
				if (calm()) gsap.to([balloon, far], { x: 0, y: 0, duration: 0.4 });
				return syncCalm();
		}
	});
	root.addEventListener('keydown', (e) => {
		if (e.key === 'Escape' && pop && !pop.hidden) {
			pop.hidden = true;
			popBtn?.setAttribute('aria-expanded', 'false');
			popBtn?.focus();
		}
	});

	if (calm()) return;
	smooth.enable();
	// Entrada: destello blanco, las nubes cercanas suben y el texto aparece.
	gsap.timeline()
		.fromTo('.sk-flash', { autoAlpha: 1 }, { autoAlpha: 0, duration: 1.2, ease: 'power1.out' }, 0)
		.fromTo('#clouds-near', { yPercent: -95 }, { yPercent: 0, duration: 1.9, ease: 'expo.out' }, 0)
		.fromTo('.sk-main', { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 1, ease: 'expo.out', clearProps: 'all' }, 0.7);
}
