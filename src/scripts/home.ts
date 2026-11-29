// Interacción y animación de la página principal.
// GSAP orquesta el splash, el papel rasgado, los barridos de tema e idioma y los
// efectos de scroll (ScrollTrigger); Lenis suaviza el scroll. Con movimiento
// «Reducido» o «Pausado» todo eso se desmonta y el contenido queda quieto y completo.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { HomeStrings } from '../lib/home-view';
import { announcer } from './lib/announce';
import { bodyPath, creaseOpacity, creasePath, NECK_POINT, shineOpacity, shineTransform } from './lib/balloon';
import { draggable, setOffset, type Hit, type Offset } from './lib/drag';
import { applyPrefClasses, applyTheme, defaultPrefs, loadPrefs, loadTheme, moves, savePrefs, saveTheme, type Prefs, type Theme } from './lib/prefs';
import { bindAnchors, smooth } from './lib/smooth';
import { impact, playSticker } from './lib/sticker-fx';
import { load, save, session } from './lib/storage';

gsap.registerPlugin(ScrollTrigger);

const root = document.querySelector<HTMLElement>('.macb');
if (root) initHome(root);

function initHome(root: HTMLElement) {
	const T = JSON.parse(root.dataset.t ?? '{}') as HomeStrings;
	const $ = <E extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => scope.querySelector<E>(sel);
	const $$ = <E extends Element = HTMLElement>(sel: string, scope: ParentNode = root) => [...scope.querySelectorAll<E>(sel)];
	const must = <E extends Element = HTMLElement>(sel: string) => {
		const el = $<E>(sel);
		if (!el) throw new Error(`Falta ${sel} en la página principal`);
		return el;
	};
	const say = announcer($('[data-live]'));
	/** En `astro dev` o `wrangler dev`: el corazón se anima y el total se lee, pero nunca se suma de verdad. */
	const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.local');
	const finePointer = () => window.matchMedia('(pointer: fine)').matches;

	const state = {
		theme: loadTheme() as Theme,
		prefs: loadPrefs(),
		phase: (root.classList.contains('ph-splash') ? 'splash' : 'hero') as 'splash' | 'leaving' | 'hero',
		// «stk3»: el hero cambió de distribución, las posiciones guardadas con la anterior ya no sirven.
		offsets: load<Record<string, Offset>>('stk3', {}),
		lamp: Boolean(root.querySelector('.hero-lamp.is-on')),
		// «lamp1»: ya tocó la lámpara alguna vez; el garabato que invita a tocarla ya no aparece.
		lampTried: load('lamp1', false),
		// «heart1»: el corazón ya se mandó al contador universal desde este navegador (no se puede quitar).
		// En local siempre arranca sin corazón, para poder probarlo cuantas veces haga falta.
		liked: isLocal ? false : load('heart1', false),
		photoColor: false,
		hintDismissed: false,
		ri: 0,
		rotHold: false,
		wiping: false,
	};

	const nav = must('#nav');
	const scroller = must('.scroller');
	const menu = must<HTMLDialogElement>('#menu');
	const panel = must<HTMLDialogElement>('#a11y-panel');
	const menuBtn = must('#menu-btn');

	// ---------------------------------------------------------------- Fase (splash / hero)
	function setPhase(phase: typeof state.phase) {
		state.phase = phase;
		root.classList.remove('ph-splash', 'ph-leaving', 'ph-hero');
		root.classList.add(`ph-${phase}`);
		const blocked = phase !== 'hero';
		nav.inert = blocked;
		scroller.inert = blocked;
		if (blocked) smooth.stop();
		else smooth.start();
	}

	// ---------------------------------------------------------------- Movimiento, Lenis y ScrollTrigger
	let fx: gsap.Context | null = null;
	let revealSafety = false;

	function setupMotion() {
		fx?.revert();
		fx = null;
		const sig = must('#signature');
		const doodle = must('#faq-doodle');
		if (moves(state.prefs)) {
			smooth.enable();
			sig.classList.remove('is-full');
			doodle.classList.remove('is-full');
			fx = gsap.context(() => {
				const cleanMoment = initMoment();
				// Con «Texto más grande» Trabajos va en flujo normal (CSS .k125/.k150): sin escena fija ni recortes.
				const cleanWork = state.prefs.scale >= 125 ? () => undefined : initWork();
				initDraws();
				initReveals();
				return () => {
					cleanMoment();
					cleanWork();
				};
			}, root);
		} else {
			smooth.disable();
			sig.classList.add('is-full');
			doodle.classList.add('is-full');
		}
		if (state.phase !== 'hero') smooth.stop();
		renderRotators();
		ScrollTrigger.refresh();
	}

	// Línea de progreso y nav compacta: siempre activas (no son movimiento decorativo).
	// El plumón de la punta se inclina un poco al scrollear rápido, como si escribiera.
	const progress = must('.progress');
	const pen = $('.progress-pen');
	let penRest = 0;
	const setProgress = (p: number) => {
		progress.style.setProperty('--p', p.toFixed(4));
		progress.classList.toggle('has-p', p > 0.002);
	};
	ScrollTrigger.create({
		start: 0, end: 'max',
		onRefresh: (self) => setProgress(self.progress),
		onUpdate(self) {
			setProgress(self.progress);
			if (!pen || !moves(state.prefs)) return;
			const v = Math.min(1, Math.abs(self.getVelocity()) / 2600);
			pen.style.rotate = `${(-16 - v * 9 * self.direction).toFixed(1)}deg`;
			window.clearTimeout(penRest);
			penRest = window.setTimeout(() => pen.style.removeProperty('rotate'), 160);
		},
	});
	ScrollTrigger.create({ start: 40, end: 'max', onToggle: (self) => root.classList.toggle('nav-compact', self.isActive) });

	/**
	 * «Una persona, muchas ideas». Mientras la sección sube, la frase se ve completa y quieta.
	 * Cuando queda centrada (la caja es sticky), tras un respiro la letra larga se infla una
	 * por una con rebote y de algunas saltan ideas (stickers). Si la línea ya no cabe, se
	 * recorre a la izquierda dejando a la vista «…ooot of ideas»; la primera línea y las capas
	 * del tablero se desplazan en horizontal a distinta velocidad. Al final, «ideas» se marca
	 * con plumón. Todo va atado al scroll, así que al regresar se desarma igual.
	 */
	function initMoment() {
		const moment = must('#moment');
		const l1 = must('.mo-l1');
		const l2 = must('#moment-strip');
		const extra = $$('.mo-x', l2);
		const pops = $$('.mo-pop', l2);
		const layers = $$<HTMLElement>('.mo-layer', moment).map((el) => ({ el, depth: Number(el.dataset.depth) || 0 }));
		const st = { q: 0 };
		const place = () => {
			const vw = document.documentElement.clientWidth;
			const m = vw < 701 ? 20 : Math.min(64, vw * 0.04);
			const w1 = l1.offsetWidth;
			const w2 = l2.offsetWidth;
			const q = st.q;
			l1.style.transform = `translateX(${((vw - w1) / 2 - q * 0.24 * vw).toFixed(1)}px)`;
			l2.style.transform = `translateX(${Math.min((vw - w2) / 2, vw - m - w2).toFixed(1)}px)`;
			layers.forEach(({ el, depth }) => (el.style.transform = `translateX(${(-q * depth * vw).toFixed(1)}px)`));
		};
		const tl = gsap.timeline({
			defaults: { ease: 'none' },
			onUpdate: place,
			scrollTrigger: {
				trigger: moment, start: 'top top', end: 'bottom bottom', scrub: 0.6, invalidateOnRefresh: true,
				onRefresh: place,
			},
		});
		tl.to(st, { q: 1, duration: 1 }, 0);
		const from = 0.07;
		const gap = 0.7 / extra.length;
		extra.forEach((x, i) => tl.fromTo(x, { fontSize: '0em' }, { fontSize: '1em', duration: gap * 1.6, ease: 'back.out(2.2)' }, from + i * gap));
		pops.forEach((p) => {
			const i = extra.indexOf(p.parentElement as HTMLElement);
			const r = parseFloat(p.style.getPropertyValue('--r')) || 0;
			tl.fromTo(p, { scale: 0, rotation: r - 40 }, { scale: 1, rotation: r, duration: 0.05, ease: 'back.out(3)' }, from + i * gap + gap * 0.9);
		});
		tl.fromTo('.mo-ul', { scaleX: 0 }, { scaleX: 1, duration: 0.06, ease: 'power2.out' }, from)
			.fromTo('.mo-mark', { scaleX: 0 }, { scaleX: 1, duration: 0.07, ease: 'power3.out' }, 0.84)
			.set({}, {}, 1);
		place();
		return () => {
			[l1, l2, ...layers.map((l) => l.el)].forEach((el) => (el.style.transform = ''));
		};
	}

	/**
	 * Trabajos: cada proyecto entra con su propio recorte (hoja rasgada con fibra que sube,
	 * círculo, escalera de píxeles) mientras el mundo anterior se hunde un poco, como una
	 * página que queda debajo. Los recortes se arman en cada cuadro desde valores numéricos:
	 * GSAP no interpola un polygon() de 23 puntos y la hoja saltaba de oculta a completa,
	 * tanto al bajar como al regresar.
	 */
	function initWork() {
		const work = must('#work');
		const intro = must('#work-intro');
		const [socio, note, k3] = [must('#work-socio'), must('#work-note'), must('#work-3k')];
		const fiber = must('#work-fiber');
		const [socioIn, noteIn] = [$('.world-in', socio), $('.nt-grid', note)];
		const tabs = $$('.w-tabs button');
		const jag = [0, 1.4, -0.8, 2.1, -1.6, 0.6, -2.2, 1.1, -0.4, 1.9, -1.3, 0.9, -1.9, 2.3, -0.7, 1.2, -1.5, 0.3, 1.7, -1.1, 0.5];
		const jagF = jag.map((j, i) => j * 0.7 + (i % 2 ? 0.6 : -0.4));
		const tornUp = (t: number, lift = 0, jj = jag) => {
			const y = 105 - 112 * t - lift;
			const pts = jj.map((j, i) => `${i * 5}% ${(y + j).toFixed(2)}%`);
			return `polygon(${pts.join(', ')}, 100% 110%, 0% 110%)`;
		};
		const stairs = (t: number) => {
			const pts = ['0% 0%'];
			for (let k = 0; k < 10; k++) {
				const x = Math.max(0, Math.min(100, Math.round((t * 140 - k * 4) / 5) * 5));
				pts.push(`${x}% ${k * 10}%`, `${x}% ${(k + 1) * 10}%`);
			}
			return `polygon(${pts.join(', ')}, 0% 100%)`;
		};
		/** Hundir un mundo que va quedando debajo (t = 0…1). */
		const sink = (el: HTMLElement | null, t: number) => {
			if (!el) return;
			el.style.transform = t > 0.001 ? `translateY(${(-2.5 * t).toFixed(2)}%) scale(${(1 - 0.05 * t).toFixed(4)}) rotate(${(-1.1 * t).toFixed(2)}deg)` : '';
		};
		const s = { up: 0, circ: 0, step: 0 };
		const render = () => {
			socio.style.clipPath = tornUp(s.up);
			fiber.style.clipPath = tornUp(s.up, 1.5, jagF);
			note.style.clipPath = `circle(${(s.circ * 130).toFixed(2)}% at 50% 55%)`;
			k3.style.clipPath = stairs(s.step);
			intro.style.visibility = s.up >= 0.999 ? 'hidden' : '';
			sink(intro, s.up);
			sink(socioIn, s.circ);
			sink(noteIn, s.step);
		};

		const tl = gsap.timeline({
			defaults: { ease: 'none' },
			onUpdate: render,
			scrollTrigger: {
				trigger: work, start: 'top top', end: 'bottom bottom', scrub: 0.5,
				onUpdate(self) {
					const p = self.progress;
					const idx = p < 0.08 ? 0 : p < 0.44 ? 1 : p < 0.77 ? 2 : 3;
					tabs.forEach((b, i) => (i + 1 === idx ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
				},
			},
		});
		// Tres entradas y un respiro final (≈ 16 % del recorrido) para leer el último proyecto. No hay salida
		// «rasgada»: antes dejaba papel en blanco, con las pestañas aún a la vista, hasta llegar al FAQ.
		tl.to(s, { up: 1, duration: 0.14, ease: 'power1.inOut' }, 0.04)
			.to(s, { circ: 1, duration: 0.14, ease: 'power2.in' }, 0.37)
			.to(s, { step: 1, duration: 0.14 }, 0.7)
			.set({}, {}, 1);
		render();

		return () => {
			[socio, note, k3, fiber].forEach((el) => (el.style.clipPath = ''));
			[intro, socioIn, noteIn].forEach((el) => el && (el.style.transform = ''));
			intro.style.visibility = '';
			tabs.forEach((b) => b.removeAttribute('aria-current'));
		};
	}

	/**
	 * Lo que se pega en el tablero mientras bajas (fuera del hero):
	 * - stickers: se pegan en stop-motion (≈10 fps), de grande y girados a su lugar;
	 * - post-its y notas: caen con una palmada, girados, y se asientan;
	 * - parallax suave en los stickers y giro lento de los motivos de los costados (atados al scroll).
	 * Todo queda dentro de setupMotion: con movimiento reducido o pausado se desmonta y se ve todo quieto.
	 */
	function initReveals() {
		// Sin `once`: al dispararse durante un refresh, ScrollTrigger se borraba a sí mismo a medio recorrido y en
		// celular dejaba piezas ocultas. `toggleActions` solo la reproduce al entrar y la deja hecha.
		const once = (trigger: Element) => ({ trigger, start: 'top 88%', toggleActions: 'play none none none' });
		// Solo lo que se ve a este ancho (los stickers con display:none no llevan disparador).
		const shown = (el: HTMLElement) => el.getClientRects().length > 0;
		const pending = (sel: string) => $$(sel).filter(shown);
		pending('.about .stk-art, .faq .stk-art, .foot .stk-art').forEach((art) => {
			gsap.timeline({ scrollTrigger: once(art) })
				.fromTo(art, { scale: 1.5, rotation: gsap.utils.random(-24, 24), autoAlpha: 0 }, { scale: 0.9, rotation: 0, autoAlpha: 1, duration: 0.3, ease: 'steps(3)' })
				.to(art, { scale: 1, duration: 0.2, ease: 'steps(2)', clearProps: 'transform,opacity,visibility' });
		});
		pending('.ab-post1 .pi, .ab-post2 .pi, .ab-post3 .pi, .ab-note, .ab-stamp').forEach((el, i) => {
			const side = i % 2 ? 1 : -1;
			gsap.timeline({ scrollTrigger: once(el) })
				.fromTo(el, { y: -46, x: side * 18, rotation: side * 9, scale: 1.08, autoAlpha: 0 }, { autoAlpha: 1, duration: 0.06, ease: 'none' })
				.to(el, { y: 0, x: 0, rotation: 0, scale: 1, duration: 0.5, ease: 'back.out(2)', clearProps: 'transform,opacity,visibility' }, 0);
		});
		pending('.about .stk-drop, .faq .stk-drop').forEach((drop, i) => {
			const d = 22 + (i % 3) * 12;
			gsap.fromTo(drop, { y: d }, { y: -d, ease: 'none', scrollTrigger: { trigger: drop, start: 'top bottom', end: 'bottom top', scrub: 0.6 } });
		});
		// Seguro: si por lo que sea algo sigue oculto ya estando en pantalla, al terminar el scroll se muestra.
		if (!revealSafety) {
			revealSafety = true;
			ScrollTrigger.addEventListener('scrollEnd', () => {
				$$('.about .stk-art, .faq .stk-art, .foot .stk-art, .ab-post1 .pi, .ab-post2 .pi, .ab-post3 .pi, .ab-note, .ab-stamp').forEach((el) => {
					const r = el.getBoundingClientRect();
					if (r.bottom > 0 && r.top < window.innerHeight * 0.85 && getComputedStyle(el).visibility === 'hidden') {
						gsap.set(el, { clearProps: 'transform,opacity,visibility' });
					}
				});
			});
		}
		$$('.ab-rings, .ab-arc').forEach((m, i) => {
			gsap.fromTo(m, { rotation: i ? -16 : -20 }, { rotation: i ? 16 : 25, ease: 'none', scrollTrigger: { trigger: '#about', start: 'top bottom', end: 'bottom top', scrub: 0.8 } });
		});
	}

	/** Firma del footer y garabato de «¿Alguna pregunta?»: se dibujan al aparecer. */
	function initDraws() {
		const sigA = must('.sig-a');
		const sigB = must('.sig-b');
		ScrollTrigger.create({
			trigger: '#signature', start: 'top 80%', once: true,
			onEnter: () => {
				gsap.timeline()
					.fromTo(sigA, { clipPath: 'inset(0% 100% 53% 0%)' }, { clipPath: 'inset(0% 0% 53% 0%)', duration: 2.1, ease: 'sine.inOut' })
					.fromTo(sigB, { clipPath: 'inset(47% 100% 0% 0%)' }, { clipPath: 'inset(47% 0% 0% 0%)', duration: 1.1, ease: 'sine.inOut' }, 2.15);
			},
		});
		const paths = $$<SVGPathElement>('#faq-doodle path');
		paths.forEach((p) => {
			const len = p.getTotalLength();
			gsap.set(p, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len, transition: 'none' });
		});
		ScrollTrigger.create({
			trigger: '#faq-doodle', start: 'top 80%', once: true,
			onEnter: () => void gsap.to(paths, { strokeDashoffset: 0, duration: 1.3, ease: 'expo.out', stagger: 0.5 }),
		});
	}

	function goWork(i: number) {
		const target = must(['#work-intro', '#work-socio', '#work-note', '#work-3k'][i]);
		if (!moves(state.prefs)) {
			smooth.scrollTo(target);
			return;
		}
		const work = must('#work');
		const top = work.getBoundingClientRect().top + window.scrollY;
		smooth.scrollTo(top + (work.offsetHeight - window.innerHeight) * [0, 0.27, 0.6, 0.9][i]);
	}

	// ---------------------------------------------------------------- Splash
	const splash = must('#splash');
	const contBtn = must<HTMLButtonElement>('#splash-continue');
	const ring = must('#splash-ring');
	const logoBox = must('#splash-logo');
	let loaded = false;

	/**
	 * Carga: el globo del logo se infla a soplidos (cada uno estira el hule y lo deja
	 * asentarse) hasta el 99 %; con las fuentes listas, el último soplido lo llena de más,
	 * rebota, se amarra el nudo y cuelga el hilo. Con movimiento reducido el CSS muestra el
	 * globo lleno y quieto (.lg-full) y aquí solo avanza el porcentaje.
	 */
	function startLoader() {
		const pct = must('.sp-pct');
		const body = must<SVGPathElement>('.lg-body');
		const crease = must<SVGPathElement>('.lg-crease');
		const shine = must<SVGPathElement>('.lg-shine');
		const tie = must<SVGGElement>('.lg-tie');
		const b = { p: 0, wob: 0, tie: 0 };
		const draw = () => {
			body.setAttribute('d', bodyPath(b.p, b.wob));
			crease.setAttribute('d', creasePath(b.p, b.wob));
			crease.setAttribute('opacity', creaseOpacity(b.p).toFixed(3));
			shine.setAttribute('transform', shineTransform(b.p, b.wob));
			shine.setAttribute('opacity', shineOpacity(b.p).toFixed(3));
			if (b.tie) tie.setAttribute('transform', `rotate(${b.tie.toFixed(2)} ${NECK_POINT.x} ${NECK_POINT.y})`);
			else tie.removeAttribute('transform');
		};
		const show = (n: number) => {
			pct.textContent = `${n}%`;
			pct.setAttribute('aria-valuenow', String(n));
		};
		// Llega a 99 % y espera las fuentes (máximo 3,2 s) para no mostrar letras de respaldo.
		const fonts = Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 3200))]);
		const puffs = [0.22, 0.43, 0.62, 0.8, 0.93];
		const tl = gsap.timeline({
			onUpdate: () => {
				draw();
				show(Math.round(tl.progress() * 99));
			},
			onComplete: () => void fonts.then(lastPuff),
		});
		let at = 0.18;
		puffs.forEach((to, i) => {
			const blow = 0.26 + i * 0.015;
			tl.to(b, { p: to, duration: blow, ease: 'power2.out' }, at)
				.to(b, { wob: 1, duration: blow * 0.5, ease: 'power1.out' }, at)
				.to(b, { wob: 0, duration: 0.42, ease: 'elastic.out(1, 0.5)' }, at + blow * 0.5)
				.to(b, { p: to - 0.018, duration: 0.14, ease: 'sine.inOut' }, at + blow);
			at += blow + 0.14;
		});

		function lastPuff() {
			gsap.timeline({ onUpdate: draw })
				.to(b, { p: 1.045, duration: 0.24, ease: 'power2.out' })
				.to(b, { wob: 1.35, duration: 0.12, ease: 'power1.out' }, 0)
				.to(b, { p: 1, duration: 0.7, ease: 'elastic.out(1, 0.38)' }, 0.24)
				.to(b, { wob: 0, duration: 0.8, ease: 'elastic.out(1, 0.32)' }, 0.12)
				.to(b, { keyframes: { tie: [0, -14, 10, -5, 2, 0] }, duration: 0.6, ease: 'sine.inOut' }, 0.22)
				.call(ready, [], 0.3);
			if (moves(state.prefs)) gsap.fromTo(logoBox, { y: 0 }, { y: -10, duration: 0.22, ease: 'power2.out', yoyo: true, repeat: 1, delay: 0.2, clearProps: 'transform' });
		}

		function ready() {
			show(100);
			pct.textContent = T.readyShort;
			pct.setAttribute('aria-valuetext', T.ready);
			pct.classList.add('is-ready');
			loaded = true;
			splash.classList.add('is-loaded');
			contBtn.disabled = false;
			say(T.ready);
		}
	}

	function onContinue() {
		if (state.phase !== 'splash' || !loaded) return;
		session.set('splash', '1');
		ringOff();
		if (!moves(state.prefs)) {
			gsap.to(splash, { autoAlpha: 0, duration: 0.2, onComplete: () => heroShown(true) });
			return;
		}
		setPhase('leaving');
		splash.classList.add('is-leaving');
		runTear();
	}

	/** El splash se rasga en dos y el logo vuela a la barra de navegación. */
	function runTear() {
		const ease = 'power2.inOut';
		const tl = gsap.timeline();
		const from = must('#splash-logo').getBoundingClientRect();
		const logo = must('#nav-logo');
		const to = logo.getBoundingClientRect();
		if (from.width && to.width) {
			const dx = from.left + from.width / 2 - (to.left + to.width / 2);
			const dy = from.top + from.height / 2 - (to.top + to.height / 2);
			const s = from.width / to.width;
			tl.to(logo, {
				keyframes: {
					'0%': { x: dx, y: dy, scale: s, rotation: 0 },
					'50%': { x: dx * 0.5, y: dy * 0.5 - 46, scale: 1 + (s - 1) * 0.45, rotation: -7 },
					'100%': { x: 0, y: 0, scale: 1, rotation: 0 },
				},
				duration: 1.05, ease, clearProps: 'transform',
			}, 0);
			// Sale blanco como el del splash y llega con el color del navbar (naranja en MENTE).
			const navColor = getComputedStyle(logo).color;
			tl.fromTo(logo, { color: '#ffffff' }, { color: navColor, duration: 0.62, ease: 'power1.inOut', clearProps: 'color' }, 0.3);
		}
		tl.to('#tear-l', { xPercent: -64, yPercent: 4, rotation: -6, duration: 1.05, ease }, 0.14)
			.to('#tear-r', { xPercent: 64, yPercent: 5, rotation: 7, duration: 1.05, ease }, 0.14)
			.call(heroEntrance, [], 0.56)
			.call(() => heroShown(true), [], 1.22);
	}

	/** Las palabras del hero «golpean» y los stickers caen sobre la mesa. */
	function heroEntrance() {
		// Las palabras usan las propiedades CSS rotate/translate; el golpe va en `scale`
		// (no en el transform de GSAP, que las convertiría en «none»).
		$$('.phrase .w').forEach((w, i) => {
			w.style.scale = '1.16';
			gsap.timeline({ delay: i * 0.095 })
				.call(() => void (w.style.scale = '0.95'), [], 0.1)
				.call(() => void w.style.removeProperty('scale'), [], 0.2);
		});
		gsap.from($$('.stickers .stk-drop'), {
			y: -26, rotation: -4, autoAlpha: 0, duration: 0.42, ease: 'back.out(1.7)', stagger: 0.05, delay: 0.16, clearProps: 'all',
		});
		// La lámpara entra columpiándose desde su pinza, con su luz.
		const swing = $$('.hl-swing');
		if (swing.length) gsap.fromTo(swing, { rotation: -14 }, { rotation: 0, duration: 1.1, ease: 'elastic.out(1, 0.45)', transformOrigin: '100% 0%', delay: 0.2, clearProps: 'transform' });
	}

	function heroShown(fromSplash: boolean) {
		setPhase('hero');
		if (!state.lampTried) window.setTimeout(() => lamp?.classList.add('is-hinting'), fromSplash ? 1400 : 900);
		if (fromSplash) window.setTimeout(() => must('#hero-title').focus({ preventScroll: true }), 40);
		if (!state.hintDismissed && !Object.keys(state.offsets).length) {
			window.setTimeout(() => {
				if (!state.hintDismissed) showDragHint();
			}, 3000);
		}
		ScrollTrigger.refresh();
	}

	/**
	 * «arrastra los stickers»: sale donde no tape la frase, un sticker, la lámpara ni la barra de abajo.
	 * Primero en su lugar (CSS); si choca, debajo de la frase (a la izquierda, al borde o al centro).
	 * Si no cabe en ningún lado, no sale. Se mide sin transformaciones (la entrada la escala).
	 */
	function showDragHint() {
		const hint = must('.hint');
		const hero = must('.hero');
		hint.style.removeProperty('left');
		hint.style.removeProperty('top');
		hint.hidden = false;
		const box = hero.getBoundingClientRect();
		// Con la frase y la barra, 8 px de aire. Con los stickers se permite rozar 10 px: su caja (girada)
		// incluye el margen transparente del troquel.
		const rects = (sel: string, gap: number) => $$(sel)
			.map((e) => e.getBoundingClientRect())
			.filter((r) => r.width > 0 && r.height > 0)
			.map((o) => ({ left: o.left - gap, top: o.top - gap, right: o.right + gap, bottom: o.bottom + gap }));
		const blockers = [...rects('.phrase .w', 8), ...rects('.hero .rail > *', 8), ...rects('.hero .stk', -10), ...rects('.hero .hl-btn', -10)];
		const fits = () => {
			const l = box.left + hint.offsetLeft;
			const t = box.top + hint.offsetTop;
			const r = l + hint.offsetWidth;
			const b = t + hint.offsetHeight;
			if (l < box.left || r > box.right) return false;
			return !blockers.some((o) => l < o.right && r > o.left && t < o.bottom && b > o.top);
		};
		if (fits()) return;
		const ph = must('.phrase').getBoundingClientRect();
		hint.style.top = `${(ph.bottom - box.top + 14).toFixed(0)}px`;
		for (const x of [ph.left - box.left, 16, (box.width - hint.offsetWidth) / 2]) {
			hint.style.left = `${Math.max(8, x).toFixed(0)}px`;
			if (fits()) return;
		}
		hint.hidden = true;
	}

	// Anillo «¿Continuar?»: sigue al puntero con un poco de inercia. Vive dentro del logo, así
	// se mece con él; sus letras son blancas sobre el fondo y una segunda capa, recortada con
	// la silueta blanca del logo (máscara), las pinta del color del fondo al pasar por encima.
	const logoZone = must('.sp-logo-zone');
	const ringInk = must('.ring-ink');
	const ringAt = { x: 0, y: 0, tx: 0, ty: 0, live: false };
	const RING_R = 90;
	const ringTick = () => {
		ringAt.x += (ringAt.tx - ringAt.x) * 0.24;
		ringAt.y += (ringAt.ty - ringAt.y) * 0.24;
		ring.style.translate = `${ringAt.x.toFixed(1)}px ${ringAt.y.toFixed(1)}px`;
		ringInk.style.setProperty('--mx', `${(RING_R - ringAt.x).toFixed(1)}px`);
		ringInk.style.setProperty('--my', `${(RING_R - ringAt.y).toFixed(1)}px`);
	};
	const ringPoint = (e: PointerEvent): [number, number] => {
		const r = logoBox.getBoundingClientRect();
		return [e.clientX - r.left, e.clientY - r.top];
	};
	function ringOn(e: PointerEvent) {
		if (!loaded || state.phase !== 'splash' || !moves(state.prefs) || !finePointer()) return;
		const [x, y] = ringPoint(e);
		Object.assign(ringAt, { x, y, tx: x, ty: y });
		ringInk.style.setProperty('--lw', `${logoBox.offsetWidth}px`);
		ringTick();
		ring.classList.add('is-on');
		if (!ringAt.live) {
			ringAt.live = true;
			gsap.ticker.add(ringTick);
		}
	}
	function ringOff() {
		ring.classList.remove('is-on');
		if (!ringAt.live) return;
		ringAt.live = false;
		gsap.ticker.remove(ringTick);
	}
	logoZone.addEventListener('pointerenter', ringOn);
	logoZone.addEventListener('pointermove', (e) => {
		// Si la carga terminó con el puntero ya encima, el anillo aparece al primer movimiento.
		if (!ring.classList.contains('is-on')) return ringOn(e);
		[ringAt.tx, ringAt.ty] = ringPoint(e);
	});
	logoZone.addEventListener('pointerleave', ringOff);

	// ---------------------------------------------------------------- Tema (barrido de papel)
	function syncTheme() {
		const soul = state.theme === 'soul';
		$$('[data-act="setMind"]').forEach((b) => b.setAttribute('aria-pressed', String(!soul)));
		$$('[data-act="setSoul"]').forEach((b) => b.setAttribute('aria-pressed', String(soul)));
		$('[data-act="toggleTheme"]')?.setAttribute('aria-label', soul ? T.toMind : T.toSoul);
		syncPhotoLabel();
	}

	function switchTheme(to: Theme) {
		if (to === state.theme || state.wiping) return;
		const done = () => {
			saveTheme(to);
			say(to === 'soul' ? T.themeSoul : T.themeMind);
		};
		const commit = () => {
			state.theme = to;
			applyTheme(root, to);
			syncTheme();
		};
		if (!moves(state.prefs)) {
			commit();
			done();
			return;
		}
		state.wiping = true;
		const wipe = must('.wipe');
		const sheet = must('.wipe-sheet');
		wipe.classList.add('is-on', `to-${to}`);
		gsap.timeline({
			defaults: { duration: 0.56, ease: 'power2.inOut' },
			onComplete: () => {
				wipe.classList.remove('is-on', 'to-soul', 'to-mind');
				state.wiping = false;
				done();
			},
		})
			.fromTo(sheet, { skewX: -18, xPercent: 60 }, { xPercent: -30 })
			.call(commit)
			.to(sheet, { xPercent: -110 });
	}

	// ---------------------------------------------------------------- Idioma (vuelta de página)
	const turn = must('.turn');
	const turnSheet = must('.turn-sheet');

	function onLangLink(e: MouseEvent, link: HTMLAnchorElement) {
		if (link.getAttribute('aria-current') === 'page') {
			e.preventDefault();
			return;
		}
		if (e.metaKey || e.ctrlKey || e.shiftKey) return;
		session.set('turn', String(Math.round(window.scrollY)));
		if (!moves(state.prefs)) return;
		e.preventDefault();
		if (menu.open) menu.close();
		turn.classList.add('is-on');
		gsap.fromTo(turnSheet, { xPercent: 104, rotation: 3 }, {
			xPercent: 0, rotation: 0, duration: 0.48, ease: 'power2.inOut',
			onComplete: () => window.location.assign(link.href),
		});
	}

	/** Al llegar desde el otro idioma: misma posición y la hoja termina de pasar. */
	function arriveFromOtherLang() {
		const y = session.get('turn');
		if (y == null) return;
		session.remove('turn');
		window.scrollTo(0, Number(y) || 0);
		if (!root.classList.contains('is-turning')) return;
		turn.classList.add('is-on');
		gsap.fromTo(turnSheet, { xPercent: 0, rotation: 0 }, {
			xPercent: -104, rotation: -2, duration: 0.48, ease: 'power2.inOut', delay: 0.05,
			onComplete: () => {
				root.classList.remove('is-turning');
				turn.classList.remove('is-on');
				gsap.set(turnSheet, { clearProps: 'all' });
			},
		});
	}

	// ---------------------------------------------------------------- Menú y panel (dialog nativo)
	let a11yOpener: HTMLElement | null = null;

	function openMenu() {
		menu.showModal();
		menuBtn.setAttribute('aria-expanded', 'true');
		trailClear();
	}
	let menuTarget: HTMLElement | null = null;
	menu.addEventListener('close', () => {
		menuBtn.setAttribute('aria-expanded', 'false');
		if (menuTarget) {
			// Desde el menú se va a una sección: el foco pasa a ella, no al botón del menú.
			if (!menuTarget.hasAttribute('tabindex')) menuTarget.setAttribute('tabindex', '-1');
			menuTarget.focus({ preventScroll: true });
			menuTarget = null;
		} else if (!panel.open) {
			menuBtn.focus();
		}
	});

	function menuGo(e: Event, id: string) {
		e.preventDefault();
		menuTarget = $(`#${id}`);
		menu.close();
		if (menuTarget) {
			smooth.scrollTo(menuTarget);
			history.pushState(null, '', `#${id}`);
		}
	}

	function openA11y(btn: HTMLElement) {
		a11yOpener = btn.id === 'a11y-menu' ? menuBtn : btn;
		if (menu.open) menu.close();
		panel.showModal();
		must('#a11y-title').focus();
		trailClear();
	}
	panel.addEventListener('close', () => a11yOpener?.focus());
	// Clic en el fondo oscuro (fuera de la hoja) cierra el panel.
	panel.addEventListener('click', (e) => {
		if (e.target !== panel) return;
		const r = panel.getBoundingClientRect();
		if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) panel.close();
	});

	// ---------------------------------------------------------------- Preferencias
	function syncPrefs() {
		const p = state.prefs;
		$$('[data-act^="pref:motion:"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === `pref:motion:${p.motion}`)));
		$$('[data-act^="pref:scale:"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === `pref:scale:${p.scale}`)));
		$$('.switch[data-act^="toggle:"]').forEach((b) => {
			const on = Boolean(p[b.dataset.act!.slice(7) as keyof Prefs]);
			b.setAttribute('aria-checked', String(on));
			if (b.lastElementChild) b.lastElementChild.textContent = on ? T.on : T.off;
		});
		$$('[data-act="toggleSound"]').forEach((b) => b.setAttribute('aria-pressed', String(p.sound)));
		const pause = $('.pause-btn');
		pause?.setAttribute('aria-pressed', String(p.motion === 'paused'));
		const lbl = $('.pause-btn .lbl');
		if (lbl) lbl.textContent = p.motion === 'paused' ? T.resume : T.pause;
	}

	function setPrefs(patch: Partial<Prefs>) {
		const motionBefore = state.prefs.motion;
		state.prefs = { ...state.prefs, ...patch };
		savePrefs(state.prefs);
		applyPrefClasses(root, state.prefs);
		syncPrefs();
		if (state.prefs.motion !== motionBefore) {
			ringOff();
			trailClear();
			setupMotion();
		}
	}

	// ---------------------------------------------------------------- Stickers
	// Lámpara del hero: enciende y apaga el cono de luz.
	const lamp = $('.hero-lamp');
	const lampBtn = $('.hl-btn');

	function toggleLamp() {
		if (!lamp || !lampBtn) return;
		state.lamp = !state.lamp;
		lamp.classList.toggle('is-on', state.lamp);
		if (!state.lampTried) {
			state.lampTried = true;
			save('lamp1', true);
			// El garabato se borra (vuelve a trazo 0) y se desvanece; la lámpara deja de mecerse.
			lamp.classList.remove('is-hinting');
			lamp.classList.add('is-hint-out');
		}
		lampBtn.setAttribute('aria-pressed', String(state.lamp));
		say(state.lamp ? T.lampOn : T.lampOff);
	}

	// Cada sticker tiene su animación (lib/sticker-fx.ts): al pasar el mouse, al tocarlo o con Enter.
	// Siempre se ve completa y termina como empezó; mientras corre, otro hover o toque no hace nada.
	// Arrastrar no la dispara, y con movimiento reducido o pausado no hay animación.
	const stkRunning = new WeakSet<HTMLElement>();
	/** Sección de cada sticker (de la que no puede salir al arrastrarlo). */
	const STK_HOME = '.moment-sticky, .work-sticky, .hero, .about, .faq, .foot';
	const stkDrags = new WeakMap<HTMLElement, { wasDrag: () => boolean }>();
	function stickerPlay(el: HTMLElement) {
		if (stkRunning.has(el) || !moves(state.prefs) || el.classList.contains('is-lifted') || stkDrags.get(el)?.wasDrag()) return;
		const tl = playSticker(el, el.dataset.kind ?? '');
		if (!tl) return;
		stkRunning.add(el);
		tl.eventCallback('onComplete', () => stkRunning.delete(el));
	}

	$$('.stk[data-stk]').forEach((el) => {
		const id = el.dataset.stk!;
		if (state.offsets[id]) setOffset(el, state.offsets[id]);
		el.addEventListener('pointerenter', (e) => {
			if (e.pointerType === 'mouse') stickerPlay(el);
		});
		const commit = (offset: Offset) => {
			state.offsets = { ...state.offsets, [id]: offset };
			setOffset(el, offset);
			save('stk3', state.offsets);
			state.hintDismissed = true;
			must('.hint').hidden = true;
			say(T.moved);
		};
		// Cada sticker vive en su sección: al tocar el borde se suelta y rebota hacia adentro.
		const section = el.closest<HTMLElement>(STK_HOME);
		stkDrags.set(el, draggable(el, {
			longPressTouch: true, liftClass: 'is-lifted', stuckClass: 'is-stuck',
			current: () => state.offsets[id] ?? [0, 0],
			contain: () => section,
			onHit: (offset, hit) => bounceBack(el, offset, hit, commit),
			commit,
		}));
	});

	/**
	 * Rebote contra el borde de la sección: el sticker se aplasta del lado del golpe, salen rayitas de impacto y
	 * regresa adentro con resorte (un poco más allá del borde, para que no quede pegado). Al final se guarda.
	 */
	function bounceBack(el: HTMLElement, offset: Offset, hit: Hit, commit: (o: Offset) => void) {
		const n = { left: [1, 0], right: [-1, 0], top: [0, 1], bottom: [0, -1] }[hit.side];
		const target: Offset = [Math.round(offset[0] + hit.push[0] + n[0] * 26), Math.round(offset[1] + hit.push[1] + n[1] * 26)];
		if (!moves(state.prefs)) {
			commit(target);
			return;
		}
		const art = $('.stk-art', el);
		const horiz = n[0] !== 0;
		const origin = { left: '0% 50%', right: '100% 50%', top: '50% 0%', bottom: '50% 100%' }[hit.side];
		const pos = { x: offset[0], y: offset[1] };
		impact(hit.at[0], hit.at[1], hit.side);
		const tl = gsap.timeline({ onComplete: () => commit(target) });
		tl.to(pos, { x: target[0], y: target[1], duration: 0.62, ease: 'back.out(2.6)', onUpdate: () => setOffset(el, [pos.x, pos.y]) }, 0);
		if (art) {
			tl.fromTo(art, { scaleX: horiz ? 0.72 : 1.16, scaleY: horiz ? 1.16 : 0.72, rotation: (n[0] || n[1]) * -9, transformOrigin: origin }, {
				scaleX: 1, scaleY: 1, rotation: 0, duration: 0.75, ease: 'elastic.out(1, 0.32)', transformOrigin: origin, clearProps: 'transform',
			}, 0);
		}
	}

	function tidy() {
		const offsets = state.offsets;
		state.offsets = {};
		save('stk3', {});
		$$('.stk[data-stk]').forEach((el) => {
			const from = offsets[el.dataset.stk!];
			if (!from) return;
			if (!moves(state.prefs)) {
				setOffset(el, [0, 0]);
				return;
			}
			const pos = { x: from[0], y: from[1] };
			gsap.to(pos, { x: 0, y: 0, duration: 0.6, ease: 'back.out(1.4)', onUpdate: () => setOffset(el, [pos.x, pos.y]) });
		});
		say(T.tidied);
	}

	// ---------------------------------------------------------------- Quién soy
	const photoFig = must('.ab-photo');
	const photoBtn = must('.photo-btn');
	const phStack = must('.ph-stack');
	// La foto a color se colorea a crayón: un garabato blanco (máscara SVG con el filtro #crayon) se va
	// trazando sobre la fotocopia desde la esquina por donde entra el puntero; al final una capa lisa
	// tapa los huecos de la textura. Todo cuelga de un solo valor (ink.p, 0…1): entrar y salir rápido
	// solo cambia hacia dónde va, nunca se reinicia ni se traba.
	const scrib = must<SVGGElement>('.ph-scrib');
	const scribPath = must<SVGPathElement>('.ph-scrib path');
	const scribFill = must<SVGRectElement>('.ph-scrib-fill');
	const ink = { p: 0 };
	let inkTween: gsap.core.Tween | null = null;
	const drawInk = () => {
		scribPath.style.strokeDashoffset = (1 - ink.p).toFixed(4);
		scribFill.setAttribute('opacity', gsap.utils.clamp(0, 1, (ink.p - 0.74) / 0.26).toFixed(3));
	};
	drawInk();

	/** Punto del puntero dentro de la foto (0…1 en cada eje). */
	type PhotoPoint = { x: number; y: number };
	const photoPoint = (e: PointerEvent): PhotoPoint => {
		const r = phStack.getBoundingClientRect();
		return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
	};

	function colorTo(on: boolean, from: PhotoPoint = { x: 0.5, y: 0.5 }) {
		// El garabato arranca en la esquina más cercana al puntero (solo si aún no hay color).
		if (on && ink.p < 0.02) {
			const fx = from.x > 0.5;
			const fy = from.y > 0.55;
			scrib.setAttribute('transform', `translate(${fx ? 735 : 0} ${fy ? 818 : 0}) scale(${fx ? -1 : 1} ${fy ? -1 : 1})`);
		}
		inkTween?.kill();
		const to = on ? 1 : 0;
		if (!moves(state.prefs)) {
			ink.p = to;
			drawInk();
			return;
		}
		const dist = Math.abs(to - ink.p);
		inkTween = gsap.to(ink, {
			p: to, duration: on ? 0.2 + 0.7 * dist : 0.14 + 0.42 * dist, ease: on ? 'power1.inOut' : 'power2.out', onUpdate: drawInk,
		});
	}

	// En los dos temas: duotono por defecto y color al pasar el cursor o al tocar.
	// El botón dice lo que hará (ver a color / ver en fotocopia), sin aria-pressed.
	function syncPhotoLabel() {
		photoBtn.textContent = state.photoColor ? T.seeCopy : T.seeColor;
	}

	function togglePhoto(at?: PhotoPoint) {
		state.photoColor = !state.photoColor;
		photoFig.classList.toggle('is-color', state.photoColor);
		syncPhotoLabel();
		colorTo(state.photoColor, at);
	}

	// Con mouse, el color se pinta al entrar (también sobre el botón) y se borra al salir.
	// Con el dedo, tocar la foto alterna el color; si el toque acaba en scroll, llega pointercancel.
	const reveal = (e: PointerEvent, on: boolean) => {
		if (state.photoColor || e.pointerType === 'touch') return;
		colorTo(on, photoPoint(e));
	};
	photoFig.addEventListener('pointerenter', (e) => reveal(e, true));
	photoFig.addEventListener('pointerleave', (e) => reveal(e, false));
	phStack.addEventListener('pointerup', (e) => {
		if (e.pointerType === 'touch') togglePhoto(photoPoint(e));
	});

	// Frases que rotan: «Soy …», «Dicen que soy …», «… lover». Cada una es una pila: todas las variantes
	// ocupan la misma celda de una cuadrícula, así la caja mide lo de la más alta y al rotar nada se
	// mueve (antes la frase cambiaba de largo, partía en más o menos líneas y empujaba toda la página).
	// El relevo es un «sticker» que entra rebotando mientras el anterior sale hacia arriba.
	const rotSets = $$('.rot-set');
	function renderRotators(animate = false) {
		const all = !moves(state.prefs);
		rotSets.forEach((set, n) => {
			const items = $$('.rot', set);
			set.classList.toggle('is-all', all);
			if (all) {
				// Sin movimiento: se ven todas las variantes, quietas, una junto a otra.
				items.forEach((el) => {
					gsap.killTweensOf(el);
					el.classList.add('is-on');
					gsap.set(el, { clearProps: 'opacity,transform' });
				});
				return;
			}
			const next = items[state.ri % items.length];
			const prev = items.find((el) => el.classList.contains('is-on') && el !== next);
			if (!animate || !prev) {
				items.forEach((el) => {
					gsap.killTweensOf(el);
					gsap.set(el, { clearProps: 'opacity,transform' });
					el.classList.toggle('is-on', el === next);
				});
				return;
			}
			next.classList.add('is-on');
			gsap.fromTo(next, { opacity: 0, yPercent: 55, scale: 0.9 }, { opacity: 1, yPercent: 0, scale: 1, duration: 0.55, ease: 'back.out(2.2)', delay: n * 0.12 + 0.26, clearProps: 'opacity,transform' });
			gsap.to(prev, {
				opacity: 0, yPercent: -55, duration: 0.24, ease: 'power2.in', delay: n * 0.12,
				onComplete() {
					prev.classList.remove('is-on');
					gsap.set(prev, { clearProps: 'opacity,transform' });
				},
			});
		});
	}
	window.setInterval(() => {
		if (moves(state.prefs) && !state.rotHold && !state.wiping && state.phase === 'hero' && !document.hidden) {
			state.ri += 1;
			renderRotators(true);
		}
	}, 2600);
	const abRight = $('.ab-right');
	abRight?.addEventListener('pointerenter', () => (state.rotHold = true));
	abRight?.addEventListener('pointerleave', () => (state.rotHold = false));
	abRight?.addEventListener('focusin', () => (state.rotHold = true));
	abRight?.addEventListener('focusout', () => (state.rotHold = false));

	function toggleCerts(btn: HTMLElement) {
		const list = must('#certs-more');
		const open = list.hidden;
		list.hidden = !open;
		btn.setAttribute('aria-expanded', String(open));
		const label = $('[data-label]', btn);
		if (label) label.textContent = open ? T.less : T.more;
	}

	// ---------------------------------------------------------------- Preguntas, contacto y footer
	function toggleFaq(btn: HTMLElement) {
		const answer = $(`#${btn.getAttribute('aria-controls')}`);
		if (!answer) return;
		const open = answer.hidden;
		answer.hidden = !open;
		btn.setAttribute('aria-expanded', String(open));
	}

	let copyTimer = 0;
	function copyText(text: string, kind: 'email' | 'discord') {
		const label = $('[data-label]', must(kind === 'email' ? '[data-act="copyEmail"]' : '.soc2[data-act="copyDiscord"]'));
		const idle = kind === 'email' ? T.copy : T.discord;
		const show = (ok: boolean) => {
			if (label) label.textContent = ok ? (kind === 'email' ? T.copied : T.discordCopied) : T.fail;
			if (ok) say(kind === 'email' ? T.copiedSaid : T.discordSaid);
			window.clearTimeout(copyTimer);
			copyTimer = window.setTimeout(() => {
				if (label) label.textContent = idle;
			}, 2400);
		};
		if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(() => show(true), () => show(false));
		else show(false);
	}

	// ---------------------------------------------------------------- Corazón (contador universal)
	// El total vive en el Worker (/api/hearts). No es en vivo: se pide una sola vez, cuando el footer
	// se acerca, y al recargar se ve el valor más reciente. Cada navegador manda un corazón una sola
	// vez; el servidor además cuenta una vez por conexión al día y limita los intentos por minuto.
	const HEART_API = '/api/hearts';
	const heartBtn = must('.heart');
	const heartFx = must('.heart .heart-fx');
	const heartSvg = must<SVGSVGElement>('.heart svg');
	const heartCount = must('[data-heart-count]');
	const heartN = must('[data-heart-n]');
	const heartW = must('[data-heart-w]');
	const heartLabel = must('[data-heart-label]');
	const numFmt = new Intl.NumberFormat(document.documentElement.lang || 'es');
	const heart = { count: null as number | null, sending: false, requested: false };

	function renderCount(animate: boolean) {
		const n = heart.count;
		heartCount.classList.toggle('is-ready', n != null);
		if (n == null) return;
		const write = () => {
			heartN.textContent = numFmt.format(n);
			heartW.textContent = n === 1 ? T.one : T.many;
		};
		if (!animate || !moves(state.prefs)) return write();
		// Rueda de número: el anterior sube y se va, el nuevo llega desde abajo (con un poco de desenfoque).
		gsap.timeline()
			.to(heartN, { yPercent: -70, opacity: 0, filter: 'blur(3px)', duration: 0.16, ease: 'power2.in' })
			.call(write)
			.fromTo(heartN, { yPercent: 70, opacity: 0, filter: 'blur(3px)' }, { yPercent: 0, opacity: 1, filter: 'blur(0px)', duration: 0.42, ease: 'back.out(2.4)', clearProps: 'all' });
	}

	function syncLike(animate = false) {
		heartBtn.setAttribute('aria-pressed', String(state.liked));
		heartBtn.setAttribute('aria-label', state.liked ? T.loved : T.heartLabel);
		const text = state.liked ? T.loved : T.like;
		if (heartLabel.textContent === text) return;
		if (!animate || !moves(state.prefs)) {
			heartLabel.textContent = text;
			return;
		}
		gsap.timeline()
			.to(heartLabel, { opacity: 0, y: -6, filter: 'blur(4px)', duration: 0.14, ease: 'power2.in' })
			.call(() => { heartLabel.textContent = text; })
			.fromTo(heartLabel, { opacity: 0, y: 10, rotation: -5, filter: 'blur(4px)' }, { opacity: 1, y: 0, rotation: 0, filter: 'blur(0px)', duration: 0.5, ease: 'back.out(2)', clearProps: 'opacity,transform,filter' });
	}

	async function fetchHearts() {
		if (heart.requested) return;
		heart.requested = true;
		try {
			const r = await fetch(HEART_API, { headers: { Accept: 'application/json' } });
			if (!r.ok) throw new Error(String(r.status));
			const { count } = (await r.json()) as { count: number };
			// Si el clic llegó antes que la respuesta, no se pisa la suma local.
			if (heart.count == null) heart.count = count;
		} catch {
			// Sin respuesta (sin red o el Worker caído): se muestra 0 antes que dejar el hueco vacío.
			heart.count ??= 0;
		}
		renderCount(false);
	}

	// Pedir el total solo cuando el footer está por verse: nada de red al cargar la página.
	const heartIo = new IntersectionObserver((entries) => {
		if (entries.some((e) => e.isIntersecting)) {
			heartIo.disconnect();
			fetchHearts();
		}
	}, { rootMargin: '600px 0px' });
	heartIo.observe(heartBtn);

	/** Ráfaga: corazoncitos y papelitos que salen del corazón y caen. */
	const BURST_COLORS = ['#D6284A', '#F0C32E', '#F4EFE2', '#2F5DA8', '#E9A88A'];
	const MINI_HEART = 'M50 86C20 66 6 50 6 30 6 16 17 6 30 6 40 6 46 12 50 20 54 12 60 6 70 6 83 6 94 16 94 30 94 50 80 66 50 86Z';
	function heartBurst(count: number, reach: number) {
		for (let i = 0; i < count; i++) {
			const a = (-90 + (i - (count - 1) / 2) * (300 / count)) * (Math.PI / 180) + gsap.utils.random(-0.2, 0.2);
			const isHeart = i % 3 === 0;
			const el = document.createElement('i');
			el.className = isHeart ? 'hfx hfx-heart' : 'hfx hfx-bit';
			const color = BURST_COLORS[i % BURST_COLORS.length];
			if (isHeart) el.innerHTML = `<svg viewBox="0 0 100 92"><path d="${MINI_HEART}" fill="${color}" stroke="#1B1A18" stroke-width="7"/></svg>`;
			else el.style.background = color;
			heartFx.append(el);
			const dist = reach * gsap.utils.random(0.75, 1.15);
			gsap.timeline({ onComplete: () => el.remove() })
				.fromTo(el, { x: 0, y: 0, scale: 0.4, rotation: 0, opacity: 1 }, {
					x: Math.cos(a) * dist, y: Math.sin(a) * dist, scale: isHeart ? gsap.utils.random(0.8, 1.1) : 1,
					rotation: gsap.utils.random(-160, 160), duration: 0.55, ease: 'power3.out',
				})
				.to(el, { y: `+=${gsap.utils.random(18, 34)}`, opacity: 0, scale: 0.5, duration: 0.45, ease: 'power1.in' }, '-=0.08');
		}
	}

	function heartPop(first: boolean) {
		if (!moves(state.prefs)) return;
		const fill = $$('.h-fill, .h-scrib', heartSvg);
		const tl = gsap.timeline();
		// Anticipación (se encoge), golpe (se pasa) y asentado, como un latido.
		tl.to(heartSvg, { scale: 0.78, duration: 0.1, ease: 'power2.out', transformOrigin: '50% 60%' })
			.to(heartSvg, { scale: first ? 1.22 : 1.1, rotation: first ? -6 : 0, duration: 0.2, ease: 'back.out(3)' })
			.to(heartSvg, { scale: 1, rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.45)', clearProps: 'transform' });
		if (first) {
			tl.fromTo(fill, { scale: 0.3, opacity: 0, transformOrigin: '50% 60%' }, { scale: 1, opacity: 1, duration: 0.32, ease: 'back.out(2)', clearProps: 'all' }, 0.08);
			tl.call(() => heartBurst(12, 92), [], 0.12);
		} else {
			tl.call(() => heartBurst(5, 60), [], 0.1);
		}
	}

	async function sendHeart() {
		if (state.liked) {
			// Ya se contó: solo un latido de cariño, sin red.
			heartPop(false);
			return;
		}
		if (heart.sending) return;
		heart.sending = true;
		state.liked = true;
		if (!isLocal) save('heart1', true);
		heartPop(true);
		syncLike(true);
		say(T.lovedSaid);
		// Suma optimista; luego se toma el total real del servidor.
		if (heart.count != null) {
			heart.count += 1;
			renderCount(true);
		}
		if (isLocal) {
			// Solo se ve la suma en pantalla: el contador real no cambia y al recargar vuelve al total publicado.
			heart.sending = false;
			return;
		}
		try {
			const r = await fetch(HEART_API, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				body: JSON.stringify({ heart: 1 }),
			});
			const data = (await r.json().catch(() => null)) as { count?: number } | null;
			if (typeof data?.count === 'number' && data.count !== heart.count) {
				heart.count = data.count;
				renderCount(true);
			}
		} catch {
			/* sin red: el corazón queda guardado en este navegador */
		} finally {
			heart.sending = false;
		}
	}

	// ---------------------------------------------------------------- Clics (delegados)
	root.addEventListener('click', (e) => {
		const target = e.target as Element;
		const link = target.closest<HTMLAnchorElement>('a[data-lang-link]');
		if (link) {
			onLangLink(e, link);
			return;
		}
		const btn = target.closest<HTMLElement>('[data-act]');
		if (!btn) return;
		const act = btn.dataset.act!;
		const [name, arg, value] = act.split(':');
		switch (name) {
			case 'setMind': return switchTheme('mind');
			case 'setSoul': return switchTheme('soul');
			case 'toggleTheme': return switchTheme(state.theme === 'soul' ? 'mind' : 'soul');
			case 'toggleSound': return setPrefs({ sound: !state.prefs.sound });
			case 'openA11y': return openA11y(btn);
			case 'closeA11y': return panel.close();
			case 'resetA11y':
				setPrefs({ ...defaultPrefs(), hc: false });
				return say(T.resetSaid);
			case 'openMenu': return openMenu();
			case 'closeMenu': return menu.close();
			case 'go': return menuGo(e, arg);
			case 'continue': return onContinue();
			case 'tidy': return tidy();
			case 'togglePause': {
				const paused = state.prefs.motion === 'paused';
				setPrefs({ motion: paused ? 'full' : 'paused' });
				return say(paused ? T.resumed : T.paused);
			}
			case 'togglePhoto': return togglePhoto();
			case 'toggleCerts': return toggleCerts(btn);
			case 'work': return goWork(Number(arg));
			case 'faq': return toggleFaq(btn);
			case 'copyEmail': return copyText('itsmacb.dev@gmail.com', 'email');
			case 'copyDiscord': return copyText('devmacb', 'discord');
			case 'toggleLike':
				return void sendHeart();
			case 'pref':
				return setPrefs(arg === 'motion' ? { motion: value as Prefs['motion'] } : { scale: Number(value) as Prefs['scale'] });
			case 'toggle': {
				const key = arg as keyof Prefs;
				return setPrefs({ [key]: !state.prefs[key] } as Partial<Prefs>);
			}
			case 'lamp': return toggleLamp();
			case 'stk': return stickerPlay(btn);
		}
	});

	bindAnchors(root);

	// ---------------------------------------------------------------- Estela del cursor
	const trail = must<HTMLCanvasElement>('.trail');
	const ctx = trail.getContext('2d');
	let pts: { x: number; y: number; t: number; brk?: boolean }[] = [];
	let drawing = false;
	const dpr = () => Math.min(2, window.devicePixelRatio || 1);
	const sizeTrail = () => {
		trail.width = Math.round(window.innerWidth * dpr());
		trail.height = Math.round(window.innerHeight * dpr());
	};
	const trailOn = () => state.phase === 'hero' && state.prefs.cursorFx && moves(state.prefs) && !menu.open && !panel.open;
	function trailClear() {
		pts = [];
		ctx?.clearRect(0, 0, trail.width, trail.height);
	}
	function drawTrail() {
		if (!ctx) return;
		const now = performance.now();
		const life = 620;
		const d = dpr();
		pts = pts.filter((p) => now - p.t < life);
		ctx.clearRect(0, 0, trail.width, trail.height);
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		const soul = state.theme === 'soul';
		for (let i = 1; i < pts.length; i++) {
			const a = pts[i - 1];
			const b = pts[i];
			if (b.brk) continue;
			const k = Math.max(0, 1 - (now - b.t) / life);
			ctx.strokeStyle = soul ? `rgba(237,230,211,${(k * 0.7).toFixed(3)})` : `rgba(27,26,24,${(k * 0.62).toFixed(3)})`;
			ctx.lineWidth = (1.1 + 1.7 * k) * d;
			ctx.beginPath();
			ctx.moveTo(a.x * d, a.y * d);
			ctx.lineTo(b.x * d, b.y * d);
			ctx.stroke();
		}
		if (!pts.length) {
			gsap.ticker.remove(drawTrail);
			drawing = false;
		}
	}
	window.addEventListener('pointermove', (e) => {
		if (e.pointerType !== 'mouse' || !trailOn()) return;
		const now = performance.now();
		const last = pts[pts.length - 1];
		// Un salto (el puntero entró desde fuera de la ventana, o pasó tiempo sin moverse) empieza otro trazo:
		// si no, la estela unía el punto viejo con el nuevo con una raya larga que cruzaba la página.
		const brk = !last || Math.hypot(e.clientX - last.x, e.clientY - last.y) > 140 || now - last.t > 120;
		pts.push({ x: e.clientX, y: e.clientY, t: now, brk });
		if (pts.length > 80) pts.shift();
		if (!drawing) {
			drawing = true;
			gsap.ticker.add(drawTrail);
		}
	}, { passive: true });
	window.addEventListener('resize', sizeTrail);
	sizeTrail();

	// ---------------------------------------------------------------- Hora en Puebla
	const clock = () => {
		let time: string;
		try {
			time = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
		} catch {
			const d = new Date();
			time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
		}
		$$('[data-time]').forEach((el) => (el.textContent = time));
	};
	clock();
	window.setInterval(clock, 15000);

	// ---------------------------------------------------------------- Arranque
	syncTheme();
	syncPrefs();
	syncLike();
	setPhase(state.phase);
	arriveFromOtherLang();
	setupMotion();
	if (state.phase === 'splash') startLoader();
	else heroShown(false);
}
