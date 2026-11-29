// Animación propia de cada sticker al pasar el cursor o al tocarlo.
// Cada una es una línea de tiempo de GSAP que termina exactamente como empezó (todo lo que mueve se
// limpia con clearProps al final). home.ts no deja empezar otra mientras esta corre.
// Las piezas se buscan por clase (a-…) en las dos copias del dibujo (troquel y arte, Sticker.astro),
// así el borde blanco se mueve con su pieza. Las partículas (migas, chispas, notas…) son nodos sueltos
// dentro de .stk-art que se borran al terminar.
import gsap from 'gsap';

type TL = gsap.core.Timeline;
type Target = Element | Element[];

interface Ctx {
	tl: TL;
	svg: SVGSVGElement;
	art: HTMLElement;
	/** Ancho del sticker en px (para pasar % a px). */
	w: number;
	/** Todas las piezas con esa clase (troquel + arte). */
	q: (cls: string) => SVGElement[];
	/** Capa de partículas (se crea al usarla). */
	layer: () => HTMLElement;
}

// ---------------------------------------------------------------- Partículas
const INK = '#1B1A18';
const SHAPES = {
	spark: `<svg viewBox="-10 -10 20 20"><path d="M0-9L2.2-2.2 9 0 2.2 2.2 0 9-2.2 2.2-9 0-2.2-2.2Z" fill="#F0C32E" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
	crumb: `<svg viewBox="-6 -4 12 8"><ellipse rx="4.6" ry="2.8" fill="#F4EFE2" stroke="${INK}" stroke-width="1.3"/></svg>`,
	salmon: `<svg viewBox="-6 -4 12 8"><ellipse rx="4.4" ry="2.6" fill="#E58A5C" stroke="${INK}" stroke-width="1.3"/></svg>`,
	drop: `<svg viewBox="-6 -8 12 16"><path d="M0-7C-3-2-5 1-5 3A5 5 0 0 0 5 3C5 1 3-2 0-7Z" fill="#8EB5D6" stroke="${INK}" stroke-width="1.5"/></svg>`,
	note: `<svg viewBox="-8 -12 16 24"><path d="M2.5 6V-10L8-8" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="-1.4" cy="6.4" rx="4.2" ry="3.1" fill="${INK}"/></svg>`,
	zap: `<svg viewBox="-8 -12 16 24"><path d="M2-11L-5 1H1L-2 11 6-2H0Z" fill="#F0C32E" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
	bit: `<svg viewBox="-5 -3 10 6"><rect x="-4" y="-2" width="8" height="4" rx="1.6" fill="#E9A88A" stroke="${INK}" stroke-width="1.2"/></svg>`,
	wind: `<svg viewBox="0 -2 30 14"><path d="M1 3H19C25 3 25-3 20-1M1 9H13" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/></svg>`,
	swish: `<svg viewBox="-12 -12 24 24"><path d="M-9 4C-5-6 5-8 10-3" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/></svg>`,
} as const;
type Shape = keyof typeof SHAPES;

interface Bit {
	/** Origen, en % de la caja del sticker. */
	x: number;
	y: number;
	/** Hacia dónde sale, en % del ancho del sticker. */
	dx: number;
	dy: number;
	/** Momento dentro de la línea de tiempo (s). */
	at: number;
	/** Tamaño en % del ancho del sticker (mínimo 9 px). */
	size?: number;
	dur?: number;
	rot?: number;
	/** Caída al final, en % del ancho. */
	fall?: number;
}

/** Partículas que salen de un punto y se desvanecen cayendo un poco. */
function bits(c: Ctx, shape: Shape, list: Bit[]) {
	const px = (v: number) => (v / 100) * c.w;
	for (const b of list) {
		const node = document.createElement('span');
		node.className = 'sfx-p';
		node.innerHTML = SHAPES[shape];
		const size = Math.max(9, px(b.size ?? 13));
		node.style.cssText = `left:${b.x}%;top:${b.y}%;width:${size.toFixed(1)}px;opacity:0`;
		c.layer().append(node);
		const dur = b.dur ?? 0.7;
		gsap.set(node, { xPercent: -50, yPercent: -50 });
		// immediateRender: false → la partícula no aparece antes de su momento.
		c.tl.fromTo(node, { x: 0, y: 0, scale: 0.6, rotation: 0, opacity: 1 }, {
			x: px(b.dx), y: px(b.dy), scale: 1, rotation: b.rot ?? gsap.utils.random(-50, 50), duration: dur * 0.55, ease: 'power3.out', immediateRender: false,
		}, b.at)
			.to(node, { y: `+=${px(b.fall ?? 10)}`, opacity: 0, scale: 0.7, duration: dur * 0.45, ease: 'power1.in' }, b.at + dur * 0.5);
	}
}

/** Corona de partículas alrededor de un punto. */
function ring(c: Ctx, shape: Shape, n: number, o: { x: number; y: number; r: number; at: number; size?: number; from?: number; spread?: number; fall?: number }) {
	const from = o.from ?? -90;
	const spread = o.spread ?? 360;
	const list: Bit[] = [];
	for (let i = 0; i < n; i++) {
		const a = ((from + (spread === 360 ? (i * 360) / n : -spread / 2 + (i * spread) / Math.max(1, n - 1))) * Math.PI) / 180;
		const r = o.r * gsap.utils.random(0.8, 1.15);
		list.push({ x: o.x, y: o.y, dx: Math.cos(a) * r, dy: Math.sin(a) * r, at: o.at + i * 0.02, size: o.size, fall: o.fall ?? 6 });
	}
	bits(c, shape, list);
}

// ---------------------------------------------------------------- Ayudas
/** Fotogramas clave por propiedad, con su curva entre cada uno. */
const kf = (props: Record<string, number[]>, easeEach = 'sine.inOut') => ({ keyframes: { ...props, easeEach }, ease: 'none' });

/** Trazo que se va (de su inicio hacia su final) y vuelve a dibujarse desde el inicio. */
function redraw(c: Ctx, t: Target, at: number, out = 0.3, back = 0.6) {
	c.tl.set(t, { strokeDasharray: '1 1', strokeDashoffset: 0 }, at)
		.to(t, { strokeDashoffset: -1, duration: out, ease: 'power1.in' }, at)
		.set(t, { strokeDashoffset: 1 }, at + out + 0.02)
		.to(t, { strokeDashoffset: 0, duration: back, ease: 'power2.out' }, at + out + 0.05);
}

/** Humo: sube y se deshace; luego vuelve a salir de la taza o del plato. */
function steam(c: Ctx, wisps: SVGElement[][], at: number) {
	wisps.forEach((w, i) => {
		const t0 = at + i * 0.12;
		c.tl.set(w, { strokeDasharray: '1 1', strokeDashoffset: 0 }, t0)
			.to(w, { strokeDashoffset: -1, y: -9, duration: 0.6, ease: 'sine.in' }, t0)
			.set(w, { strokeDashoffset: 1, y: 0 }, t0 + 0.62)
			.to(w, { strokeDashoffset: 0, duration: 0.55, ease: 'power2.out' }, t0 + 0.8)
			.to(w, { ...kf({ skewX: [0, 10, -7, 0] }), duration: 0.9, transformOrigin: '50% 100%' }, t0 + 0.8);
	});
}

/** Al final todo vuelve a su estado original. Ojo: en piezas SVG, un fromTo lleva el mismo transformOrigin en
 * sus dos estados; si no, GSAP «suaviza» el cambio de origen con un desplazamiento y la pieza se corre. */
const done = (c: Ctx, t: Target, props = 'transform') => c.tl.set(t, { clearProps: props });

// ---------------------------------------------------------------- Una por sticker
const FX: Record<string, (c: Ctx) => void> = {
	/** Café: la taza se mece, el humo sube, se deshace y vuelve a salir. */
	cafe(c) {
		const wisps = ['a-s1', 'a-s2', 'a-s3'].map(c.q);
		c.tl.to(c.svg, { ...kf({ rotation: [0, -4, 3, -1, 0] }), duration: 0.7, transformOrigin: '50% 88%' }, 0);
		steam(c, wisps, 0.05);
		done(c, wisps.flat(), 'transform,strokeDasharray,strokeDashoffset');
		done(c, c.svg);
	},

	/** Nube con lluvia: se exprime, las gotas caen y salen otras nuevas. */
	nubeLluvia(c) {
		const cloud = c.q('a-cloud');
		const drops = ['a-d1', 'a-d2', 'a-d3'].map(c.q);
		c.tl.to(cloud, { scaleX: 1.07, scaleY: 0.88, transformOrigin: '50% 100%', duration: 0.16, ease: 'power2.out' }, 0)
			.to(cloud, { scaleX: 1, scaleY: 1, transformOrigin: '50% 100%', duration: 0.8, ease: 'elastic.out(1, 0.4)' }, 0.16);
		drops.forEach((d, i) => {
			const t0 = 0.12 + i * 0.1;
			c.tl.to(d, { y: 36, scaleY: 1.3, opacity: 0, transformOrigin: '50% 0%', duration: 0.42, ease: 'power2.in' }, t0)
				.set(d, { y: -8, scaleX: 0.3, scaleY: 0.3 }, t0 + 0.44)
				.to(d, { y: 0, scaleX: 1, scaleY: 1, opacity: 1, transformOrigin: '50% 0%', duration: 0.5, ease: 'back.out(3)' }, 0.9 + i * 0.13);
		});
		ring(c, 'drop', 4, { x: 50, y: 96, r: 16, at: 0.5, size: 7, from: -90, spread: 150, fall: 4 });
		done(c, [...cloud, ...drops.flat()], 'transform,opacity');
	},

	/** Sushi: se lo comen a mordidas hasta que no queda nada y vuelve a aparecer. */
	sushi(c) {
		// Cada mordida son tres círculos (borde festoneado, como dientes) que cubren también el troquel.
		const bites = [
			[[90, 36, 13], [92, 52, 14], [89, 68, 13]],
			[[75, 35, 14], [77, 52, 15], [74, 69, 14]],
			[[59, 35, 14], [61, 52, 15], [58, 69, 14]],
			[[43, 35, 14], [45, 52, 15], [42, 69, 14]],
			[[24, 36, 15], [22, 52, 16], [25, 68, 15]],
		];
		const size = bites.map((b) => b.map(() => ({ r: 0 })));
		const style = c.svg.style;
		const render = () => {
			const layers: string[] = [];
			bites.forEach((b, i) => b.forEach(([x, y, rr], j) => {
				const R = (size[i][j].r / 100) * (rr / 100) * c.w;
				if (R > 0.2) layers.push(`radial-gradient(circle ${R.toFixed(1)}px at ${x}% ${y}%, #0000 ${(R - 0.6).toFixed(1)}px, #000 ${R.toFixed(1)}px)`);
			}));
			const m = layers.join(', ') || 'none';
			style.setProperty('-webkit-mask-image', m);
			style.setProperty('mask-image', m);
		};
		c.tl.call(() => {
			style.setProperty('-webkit-mask-composite', 'source-in');
			style.setProperty('mask-composite', 'intersect');
		}, [], 0);
		bites.forEach((b, i) => {
			const t0 = 0.12 + i * 0.3;
			// Mordida: el sticker da un brinquito, la mordida aparece y saltan granos de arroz.
			c.tl.to(c.svg, { x: -3, scale: 0.96, duration: 0.06, ease: 'power2.out' }, t0)
				.to(c.svg, { x: 0, scale: 1, duration: 0.24, ease: 'back.out(3)' }, t0 + 0.06);
			b.forEach((_, j) => c.tl.to(size[i][j], { r: 100, duration: 0.12, ease: 'back.out(2)', onUpdate: render }, t0 + j * 0.02));
			bits(c, i % 2 ? 'salmon' : 'crumb', [
				{ x: b[1][0], y: 46, dx: 14, dy: -16, at: t0 + 0.04, size: 9, fall: 14 },
				{ x: b[1][0], y: 58, dx: 18, dy: 4, at: t0 + 0.06, size: 8, fall: 16 },
			]);
		});
		// Último bocado: lo que queda se va y, ya sin nada, vuelve a aparecer entero con un «plop».
		const end = 0.12 + bites.length * 0.3;
		c.tl.to(c.svg, { scale: 0.55, opacity: 0, duration: 0.18, ease: 'power2.in' }, end)
			.call(() => {
				['-webkit-mask-image', 'mask-image', '-webkit-mask-composite', 'mask-composite'].forEach((p) => style.removeProperty(p));
			}, [], end + 0.2)
			.fromTo(c.svg, { scale: 0.4, y: -22, rotation: -14, opacity: 0 }, { scale: 1, y: 0, rotation: 0, opacity: 1, duration: 0.62, ease: 'back.out(2.2)', immediateRender: false }, end + 0.42);
		ring(c, 'spark', 4, { x: 50, y: 50, r: 46, at: end + 0.62, size: 11 });
		done(c, c.svg, 'transform,opacity');
	},

	/** Ramen: los palillos sacan fideos dos veces, el huevo brinca y el humo se renueva. */
	ramen(c) {
		const chop = c.q('a-chop');
		const egg = c.q('a-egg');
		c.tl.to(c.svg, { ...kf({ rotation: [0, -3, 2.5, -1, 0] }), duration: 1.1, transformOrigin: '50% 82%' }, 0);
		[0, 0.55].forEach((t0) => {
			c.tl.to(chop, { y: -13, x: -2, rotation: -7, transformOrigin: '19% 7%', duration: 0.22, ease: 'power2.out' }, t0)
				.to(chop, { y: 0, x: 0, rotation: 0, transformOrigin: '19% 7%', duration: 0.3, ease: 'power2.in' }, t0 + 0.24);
			bits(c, 'drop', [{ x: 84, y: 46, dx: 10, dy: -12, at: t0 + 0.1, size: 7, fall: 12 }]);
		});
		c.tl.to(egg, { y: -7, duration: 0.2, ease: 'power2.out' }, 0.28)
			.to(egg, { y: 0, duration: 0.5, ease: 'bounce.out' }, 0.48);
		steam(c, ['a-s1', 'a-s2'].map(c.q), 0.1);
		done(c, [...chop, ...egg, ...c.q('a-s1'), ...c.q('a-s2')], 'transform,strokeDasharray,strokeDashoffset');
		done(c, c.svg);
	},

	/** Estrella: toma impulso, da una vuelta completa y suelta chispas. */
	estrella(c) {
		c.tl.to(c.svg, { rotation: -18, scale: 0.86, duration: 0.14, ease: 'power2.out' }, 0)
			.to(c.svg, { rotation: 360, scale: 1.14, duration: 0.72, ease: 'power3.out' }, 0.14)
			.to(c.svg, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.4)' }, 0.72);
		ring(c, 'spark', 6, { x: 50, y: 52, r: 58, at: 0.26, size: 12 });
		done(c, c.svg);
	},

	/** Estrellita: brinca y gira como moneda. */
	estrellita(c) {
		c.tl.to(c.svg, { y: -14, duration: 0.28, ease: 'power2.out' }, 0)
			.to(c.svg, { ...kf({ scaleX: [1, -1, 1, -1, 1] }), duration: 0.64 }, 0)
			.to(c.svg, { y: 0, duration: 0.5, ease: 'bounce.out' }, 0.3);
		ring(c, 'spark', 3, { x: 50, y: 30, r: 40, at: 0.55, size: 11, from: -90, spread: 120 });
		done(c, c.svg);
	},

	/** Foco: ¡idea! Se enciende, sus rayos crecen y parpadean dos veces, y se apaga. */
	foco(c) {
		const glass = c.q('a-glass');
		const rays = c.q('a-rays');
		c.tl.to(c.svg, { scale: 0.9, duration: 0.12, ease: 'power2.out', transformOrigin: '50% 90%' }, 0)
			.to(c.svg, { scale: 1.12, y: -6, duration: 0.28, ease: 'back.out(3)', transformOrigin: '50% 90%' }, 0.12)
			.to(glass, { attr: { fill: '#FFF6C4' }, duration: 0.08 }, 0.18)
			.fromTo(rays, { scale: 0.5, opacity: 0, transformOrigin: '50% 103%' }, { scale: 1.35, opacity: 1, transformOrigin: '50% 103%', duration: 0.3, ease: 'back.out(2.5)', immediateRender: false }, 0.18)
			// Dos parpadeos en 0,8 s: nunca más de 3 por segundo.
			.to(rays, { ...kf({ opacity: [1, 0.25, 1, 0.25, 1] }, 'none'), duration: 0.8 }, 0.5)
			.to(rays, { scale: 1, transformOrigin: '50% 103%', duration: 0.4, ease: 'power2.inOut' }, 1.3)
			.to(glass, { attr: { fill: '#EBDD5B' }, duration: 0.35 }, 1.35)
			.to(c.svg, { scale: 1, y: 0, duration: 0.55, ease: 'elastic.out(1, 0.5)' }, 1.3);
		ring(c, 'spark', 4, { x: 50, y: 34, r: 52, at: 0.3, size: 11, from: -90, spread: 200 });
		done(c, [...rays, c.svg], 'transform,opacity');
	},

	/** Cerebro: late como cuando piensas mucho, sus pliegues se redibujan y salen chispazos. */
	cerebro(c) {
		const lines = c.q('a-gyri');
		c.tl.to(c.svg, { ...kf({ scale: [1, 1.1, 0.96, 1.07, 1] }), duration: 1.05, transformOrigin: '50% 60%' }, 0);
		redraw(c, lines, 0.05, 0.22, 0.7);
		bits(c, 'zap', [
			{ x: 30, y: 18, dx: -14, dy: -18, at: 0.3, size: 12, rot: -20 },
			{ x: 52, y: 12, dx: 0, dy: -24, at: 0.38, size: 13, rot: 0 },
			{ x: 72, y: 18, dx: 14, dy: -18, at: 0.46, size: 12, rot: 20 },
		]);
		done(c, lines, 'strokeDasharray,strokeDashoffset');
		done(c, c.svg);
	},

	/** Laptop: la tapa gira sobre la bisagra y se cierra entera (se ve su parte de atrás), «clac», se abre y
	 * vuelve a escribir su código. La tapa pasa por el filo (scaleY 0) y del otro lado queda acostada sobre la base. */
	laptop(c) {
		const lid = c.q('a-lid');
		const face = [...c.q('a-face'), ...c.q('a-pad')];
		const back = c.q('a-back');
		const code = ['a-c1', 'a-c2', 'a-c3', 'a-c4'].map(c.q);
		const chev = c.q('a-chev');
		const o = { transformOrigin: '50% 100%' };
		c.tl.to(lid, { scaleY: 0, duration: 0.2, ease: 'power2.in', ...o }, 0)
			.set(face, { opacity: 0 }, 0.2)
			.set(back, { opacity: 1 }, 0.2)
			.to(lid, { scaleY: -0.33, duration: 0.12, ease: 'power2.out', ...o }, 0.2)
			// «Clac»: la compu entera se aplasta un poco y rebota.
			.to(c.svg, { ...kf({ scaleY: [1, 0.88, 1.05, 1], y: [0, 3, -2, 0] }), duration: 0.42, transformOrigin: '50% 90%' }, 0.3);
		bits(c, 'swish', [
			{ x: 8, y: 66, dx: -12, dy: -4, at: 0.32, size: 16, rot: -150, fall: 0, dur: 0.5 },
			{ x: 92, y: 66, dx: 12, dy: -4, at: 0.32, size: 16, rot: -30, fall: 0, dur: 0.5 },
		]);
		// Cerrada un momento y se abre.
		c.tl.to(lid, { scaleY: 0, duration: 0.12, ease: 'power2.in', ...o }, 1.0)
			.set(back, { opacity: 0 }, 1.12)
			.set(face, { opacity: 1 }, 1.12)
			.set(code.flat(), { strokeDasharray: '1 1', strokeDashoffset: 1 }, 1.12)
			.to(lid, { scaleY: 1.05, duration: 0.3, ease: 'power2.out', ...o }, 1.12)
			.to(lid, { scaleY: 1, duration: 0.25, ease: 'power2.inOut', ...o }, 1.42);
		code.forEach((l, i) => c.tl.to(l, { strokeDashoffset: 0, duration: 0.2, ease: 'steps(5)' }, 1.45 + i * 0.16));
		c.tl.to(chev, { ...kf({ opacity: [1, 0, 1, 0, 1] }, 'steps(1)'), duration: 0.9 }, 1.45);
		done(c, [...lid, ...face, ...back, ...code.flat()], 'transform,opacity,strokeDasharray,strokeDashoffset');
		done(c, c.svg);
	},

	/** Lápiz: toma impulso y da una vuelta en el aire, como baqueta. */
	lapiz(c) {
		const pen = c.q('a-pen');
		c.tl.to(pen, { rotation: -16, transformOrigin: '50% 50%', duration: 0.16, ease: 'power2.out' }, 0)
			.to(pen, { rotation: 360, transformOrigin: '50% 50%', duration: 0.78, ease: 'power3.out' }, 0.16)
			.to(c.svg, { ...kf({ y: [0, -10, 0] }), duration: 0.9 }, 0.1);
		bits(c, 'swish', [
			{ x: 22, y: 30, dx: -10, dy: -8, at: 0.3, size: 18, rot: -30, fall: 2 },
			{ x: 78, y: 70, dx: 10, dy: 8, at: 0.36, size: 18, rot: 150, fall: 2 },
		]);
		done(c, pen);
		done(c, c.svg);
	},

	/** Goma: borra de un lado a otro y suelta migajas. */
	goma(c) {
		c.tl.to(c.svg, { ...kf({ x: [0, -6, 6, -6, 6, -4, 0], rotation: [0, -4, 4, -4, 4, -2, 0] }), duration: 0.85, transformOrigin: '50% 70%' }, 0)
			.to(c.q('a-crumbs'), { ...kf({ x: [0, 3, -3, 3, 0] }), duration: 0.8 }, 0);
		bits(c, 'bit', [0.15, 0.3, 0.45, 0.6, 0.72].map((at, i) => ({ x: 30 + i * 9, y: 70, dx: (i % 2 ? 1 : -1) * (8 + i * 2), dy: 10, at, size: 8, fall: 18 })));
		done(c, c.q('a-crumbs'));
		done(c, c.svg);
	},

	/** Piano: las teclas negras suenan en escalera dos veces y la nota sale volando y regresa. */
	piano(c) {
		const keys = ['a-k1', 'a-k2', 'a-k3', 'a-k4', 'a-k5'].map(c.q);
		const note = c.q('a-note');
		[0, 0.45].forEach((t0) => keys.forEach((k, i) => {
			c.tl.to(k, { y: 2.6, duration: 0.07, ease: 'power2.out' }, t0 + i * 0.07)
				.to(k, { y: 0, duration: 0.14, ease: 'power2.out' }, t0 + i * 0.07 + 0.08);
		}));
		c.tl.to(note, { y: -16, x: 5, rotation: 14, opacity: 0, transformOrigin: '50% 50%', duration: 0.6, ease: 'power1.in' }, 0.1)
			.fromTo(note, { y: 5, x: 0, rotation: -10, scale: 0.5, opacity: 0, transformOrigin: '50% 50%' }, { y: 0, rotation: 0, scale: 1, opacity: 1, transformOrigin: '50% 50%', duration: 0.55, ease: 'back.out(2.5)', immediateRender: false }, 0.95);
		bits(c, 'note', [
			{ x: 28, y: 30, dx: -8, dy: -26, at: 0.12, size: 12, rot: -12, fall: -4 },
			{ x: 52, y: 26, dx: 4, dy: -30, at: 0.36, size: 13, rot: 8, fall: -4 },
			{ x: 40, y: 30, dx: -2, dy: -24, at: 0.6, size: 11, rot: -6, fall: -4 },
		]);
		done(c, [...keys.flat(), ...note], 'transform,opacity');
	},

	/** Paraguas: le cae lluvia, se cierra, se abre de golpe y se sacude las gotas. */
	paraguas(c) {
		const canopy = c.q('a-canopy');
		bits(c, 'drop', [20, 45, 70].map((x, i) => ({ x, y: -26, dx: 0, dy: 34, at: i * 0.1, size: 8, rot: 0, dur: 0.6, fall: 2 })));
		c.tl.to(c.svg, { y: 3, duration: 0.1, ease: 'power2.out' }, 0.42)
			.to(c.svg, { y: 0, duration: 0.3, ease: 'back.out(3)' }, 0.52)
			.to(canopy, { scaleX: 0.38, scaleY: 1.06, transformOrigin: '50% 0%', duration: 0.24, ease: 'power2.in' }, 0.68)
			.to(canopy, { scaleX: 1, scaleY: 1, transformOrigin: '50% 0%', duration: 0.75, ease: 'elastic.out(1, 0.45)' }, 0.94)
			.to(c.svg, { ...kf({ rotation: [0, -10, 8, -4, 0] }), duration: 0.75, transformOrigin: '50% 88%' }, 0.94);
		bits(c, 'drop', [
			{ x: 12, y: 50, dx: -20, dy: -8, at: 1.0, size: 7, fall: 14 },
			{ x: 88, y: 50, dx: 20, dy: -8, at: 1.04, size: 7, fall: 14 },
			{ x: 30, y: 30, dx: -12, dy: -18, at: 1.08, size: 6, fall: 14 },
		]);
		done(c, [...canopy, c.svg]);
	},

	/** Globo: se eleva, se mece con su hilo y regresa a su lugar. */
	globo(c) {
		const str = c.q('a-string');
		c.tl.to(c.svg, { y: -16, scaleY: 1.05, duration: 0.6, ease: 'sine.out', transformOrigin: '50% 76%' }, 0)
			.to(c.svg, { ...kf({ rotation: [0, -7, 6, -3, 0] }), duration: 1.4, transformOrigin: '50% 76%' }, 0)
			.to(str, { ...kf({ skewX: [0, 14, -12, 8, 0] }), duration: 1.2, transformOrigin: '50% 0%' }, 0.1)
			.to(c.svg, { y: 0, scaleY: 1, duration: 0.8, ease: 'elastic.out(1, 0.5)' }, 0.75);
		done(c, [...str, c.svg]);
	},

	/** Mano: saluda y sus rayitas de movimiento se redibujan. */
	mano(c) {
		const wave = c.q('a-wave');
		c.tl.to(c.svg, { ...kf({ rotation: [0, 18, -8, 16, -6, 0] }), duration: 1.15, transformOrigin: '40% 88%' }, 0);
		redraw(c, wave, 0.1, 0.2, 0.4);
		redraw(c, wave, 0.7, 0.15, 0.35);
		done(c, wave, 'strokeDasharray,strokeDashoffset');
		done(c, c.svg);
	},

	/** Lápices de colores: brincan uno tras otro y se abren en abanico. */
	lapices(c) {
		const pcs = ['a-pc1', 'a-pc2', 'a-pc3'].map(c.q);
		const tilt = [-8, 0, 8];
		pcs.forEach((p, i) => {
			c.tl.to(p, { y: -12, rotation: tilt[i], transformOrigin: '50% 100%', duration: 0.2, ease: 'power2.out' }, i * 0.12)
				.to(p, { y: 0, rotation: 0, transformOrigin: '50% 100%', duration: 0.45, ease: 'bounce.out' }, i * 0.12 + 0.2);
		});
		c.tl.to(pcs[0], { rotation: -13, transformOrigin: '50% 100%', duration: 0.22, ease: 'power2.out' }, 0.82)
			.to(pcs[2], { rotation: 13, transformOrigin: '50% 100%', duration: 0.22, ease: 'power2.out' }, 0.82)
			.to([...pcs[0], ...pcs[2]], { rotation: 0, transformOrigin: '50% 100%', duration: 0.55, ease: 'elastic.out(1, 0.5)' }, 1.04);
		done(c, pcs.flat());
	},

	/** Garabato: la tinta se borra y se vuelve a garabatear mientras la mancha se mueve. */
	garabato(c) {
		const sc = c.q('a-scrib');
		const patch = c.q('a-patch');
		redraw(c, sc, 0, 0.4, 0.85);
		c.tl.to(patch, { ...kf({ scale: [1, 0.9, 1.08, 1], rotation: [0, -10, 6, 0] }), duration: 1.15, transformOrigin: '50% 50%' }, 0.1);
		done(c, [...sc, ...patch], 'transform,strokeDasharray,strokeDashoffset');
	},

	/** Nube: se infla, se estira, sopla viento y vuelve. */
	nube(c) {
		c.tl.to(c.svg, { ...kf({ scaleX: [1, 1.1, 0.95, 1], scaleY: [1, 0.9, 1.06, 1] }), duration: 0.85, transformOrigin: '50% 70%' }, 0)
			.to(c.svg, { ...kf({ x: [0, -6, 7, 0] }), duration: 1.2 }, 0);
		bits(c, 'wind', [
			{ x: 96, y: 40, dx: 26, dy: -2, at: 0.25, size: 26, rot: 0, fall: 0 },
			{ x: 94, y: 60, dx: 30, dy: 2, at: 0.42, size: 22, rot: 0, fall: 0 },
		]);
		done(c, c.svg);
	},

	/** Cualquier otro: un meneo con brinco. */
	generic(c) {
		c.tl.to(c.svg, { ...kf({ rotation: [0, -10, 8, -4, 0], scale: [1, 1.08, 1.04, 1.02, 1] }), duration: 0.75, transformOrigin: '50% 60%' }, 0);
		done(c, c.svg);
	},
};

/** Arma y arranca la animación del sticker. Devuelve la línea de tiempo (o null si no hay arte). */
export function playSticker(el: HTMLElement, kind: string): TL | null {
	const art = el.querySelector<HTMLElement>('.stk-art');
	const svg = art?.querySelector<SVGSVGElement>('svg.sk');
	if (!art || !svg) return null;
	let layer: HTMLElement | null = null;
	const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
	const c: Ctx = {
		tl, svg, art, w: art.offsetWidth || 100,
		q: (cls) => [...svg.querySelectorAll<SVGElement>(`.${cls}`)],
		layer: () => {
			if (!layer) {
				layer = document.createElement('span');
				layer.className = 'sfx';
				art.append(layer);
			}
			return layer;
		},
	};
	(FX[kind] ?? FX.generic)(c);
	tl.call(() => layer?.remove());
	return tl;
}

/**
 * Choque de un sticker contra el borde de su sección: rayitas de impacto y dos estrellitas que salen del punto
 * del golpe hacia adentro (coordenadas de pantalla). Es una capa fija que se borra sola.
 */
export function impact(x: number, y: number, side: 'left' | 'right' | 'top' | 'bottom') {
	const inward = { left: 0, right: 180, top: 90, bottom: -90 }[side];
	const layer = document.createElement('span');
	layer.className = 'sfx-hit';
	layer.style.cssText = `left:${x.toFixed(0)}px;top:${y.toFixed(0)}px`;
	document.body.append(layer);
	const tl = gsap.timeline({ onComplete: () => layer.remove() });
	const ink = getComputedStyle(document.querySelector('.macb') ?? document.body).getPropertyValue('--line').trim() || INK;
	// Rayitas en abanico (de −70° a 70° alrededor de «hacia adentro»).
	for (let i = 0; i < 5; i++) {
		const a = inward - 70 + i * 35;
		const node = document.createElement('i');
		node.className = 'sfx-ray';
		node.style.background = ink;
		node.style.rotate = `${a}deg`;
		layer.append(node);
		tl.fromTo(node, { scaleX: 0.2, x: 6, opacity: 1 }, { scaleX: 1, x: 8, duration: 0.16, ease: 'power3.out' }, i * 0.015)
			.to(node, { x: 24, scaleX: 0.3, opacity: 0, duration: 0.3, ease: 'power2.in' }, 0.18);
	}
	[-38, 38].forEach((d, i) => {
		const a = ((inward + d) * Math.PI) / 180;
		const node = document.createElement('span');
		node.className = 'sfx-star';
		node.innerHTML = SHAPES.spark;
		layer.append(node);
		tl.fromTo(node, { x: 0, y: 0, scale: 0.4, rotation: 0, opacity: 1 }, {
			x: Math.cos(a) * 34, y: Math.sin(a) * 34, scale: 1, rotation: i ? 120 : -120, duration: 0.42, ease: 'power3.out',
		}, 0.02).to(node, { opacity: 0, scale: 0.6, duration: 0.25, ease: 'power1.in' }, 0.36);
	});
	return tl;
}
