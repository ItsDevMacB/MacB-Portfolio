// Datos de la página principal: frase del hero, certificaciones y stickers.
import type { Lang } from '../i18n/ui';
import type { StickerKind } from './stickers';

/** Palabra del hero. c: color del papel, sc: forma del recorte, st: font-stretch %, wt: peso,
 * sz: tamaño (em), r: rotación (deg), dy: ajuste vertical (em), it: itálica. */
export interface HeroWord { t: string; c: string; sc: number; st: number; wt: number; sz: number; r: number; dy?: number; it?: number }

/** Frase del hero, un arreglo por línea. */
export const WORDS: Record<Lang, HeroWord[][]> = {
	es: [
		[{ t: "El", c: "b-paper", sc: 1, st: 116, wt: 900, sz: 1, r: -2.4 }, { t: "caos", c: "b-paper", sc: 2, st: 104, wt: 900, sz: 1, r: 2.8, it: 1 }],
		[{ t: "creativo", c: "b-pas", sc: 3, st: 80, wt: 900, sz: 1, r: -1.6 }, { t: "de", c: "b-ter", sc: 1, st: 132, wt: 900, sz: 1, r: 3 }],
		[{ t: "mi", c: "b-paper", sc: 2, st: 94, wt: 900, sz: 1, r: -2.8 }, { t: "mente", c: "b-mus", sc: 3, st: 122, wt: 900, sz: 1, r: 1.8 }],
	],
	en: [
		[{ t: "The", c: "b-paper", sc: 1, st: 116, wt: 900, sz: 1, r: -2.4 }, { t: "creative", c: "b-mus", sc: 3, st: 104, wt: 900, sz: 1, r: 2.8 }],
		[{ t: "chaos", c: "b-paper", sc: 2, st: 80, wt: 900, sz: 1, r: -1.6, it: 1 }, { t: "of", c: "b-ter", sc: 1, st: 132, wt: 900, sz: 1, r: 3 }],
		[{ t: "my", c: "b-paper", sc: 2, st: 94, wt: 900, sz: 1, r: -2.8 }, { t: "mind", c: "b-mus", sc: 3, st: 122, wt: 900, sz: 1, r: 1.8 }],
	],
};

/** Cursos y certificaciones: [nombre, emisor, etiqueta corta]. Los primeros cinco se ven de entrada. */
export const CERTS: [name: string, issuer: string, tag: string][] = [
	[
		"Diploma en Diseño Gráfico",
		"SEP · 2022",
		"SEP"
	],
	[
		"Programming with JavaScript",
		"Meta",
		"JS"
	],
	[
		"Introduction to Front-End Development",
		"Meta",
		"FE"
	],
	[
		"GSAP desde Cero",
		"midudev",
		"GSAP"
	],
	[
		"Intro to Astro",
		"Scrimba",
		"AST"
	],
	[
		"Introduction to Clean Code",
		"Scrimba",
		"CC"
	],
	[
		"Learn Git and GitHub",
		"Scrimba",
		"GIT"
	],
	[
		"Adaptación de marcos ágiles en proyectos de software",
		"Seminario TIC, UNAM",
		"UNAM"
	],
	[
		"PMBOK 8: hacia el valor y la sostenibilidad en la dirección de proyectos",
		"Seminario TIC, UNAM",
		"UNAM"
	],
	[
		"Datos limpios, bases sólidas: hacia la calidad de datos y buenas prácticas",
		"Seminario TIC, UNAM",
		"UNAM"
	],
	[
		"Integrando seguridad en tu desarrollo web",
		"Seminario TIC, UNAM",
		"UNAM"
	],
	[
		"Funciones avanzadas de Laravel",
		"UTP · 2023",
		"UTP"
	],
	[
		"Git e Introducción a Laravel",
		"UTP · 2023",
		"UTP"
	],
	[
		"CCNAv7",
		"Cisco · 2023",
		"NET"
	],
	[
		"Primer lugar en Desarrollo Móvil Integral (Notetify)",
		"UTP",
		"1º"
	]
];

export type StickerSection = 'hero' | 'about' | 'photo' | 'food' | 'moment' | 'intro' | 'faq' | 'foot';

/** Stickers arrastrables: [sección, id, tipo, rotación en grados]. */
export const STICKERS: [section: StickerSection, id: string, kind: StickerKind, rotation: number][] = [
	// Hero: mismo orden y giro que el tablero de Figma Make (posiciones en macb.css, «Hero v6»).
	["hero", "cerebro", "cerebro", -8],
	["hero", "foco", "foco", 6],
	["hero", "laptop", "laptop", 6],
	["hero", "cafe", "cafe", -5],
	["hero", "estrella", "estrella", 10],
	["hero", "ramen", "ramen", -6],
	["hero", "sushi", "sushi", 4],
	["hero", "nubeLluvia", "nubeLluvia", 3],
	["hero", "lapiz", "lapiz", 0],
	["hero", "globo", "globo", -6],
	["hero", "paraguas", "paraguas", 8],
	["hero", "goma", "goma", -12],
	[
		"about",
		"ab-estrella",
		"estrellita",
		8
	],
	[
		"about",
		"ab-foco",
		"foco",
		-10
	],
	[
		"about",
		"ab-lapiz",
		"lapiz",
		-12
	],
	["about", "ab-gorra", "gorra", -6],
	[
		"photo",
		"ab-mano",
		"mano",
		6
	],
	[
		"food",
		"ab-ramen",
		"ramen",
		-6
	],
	[
		"food",
		"ab-sushi",
		"sushi",
		8
	],
	[
		"intro",
		"wk-estrella",
		"estrella",
		-8
	],
	[
		"intro",
		"wk-lapiz",
		"lapiz",
		10
	],
	["intro", "wk-lapices", "lapices", -8],
	["intro", "wk-piano", "piano", 6],
	["intro", "wk-vinil", "vinil", 8],
	// Momento «Una persona, muchas ideas» (capa que se desplaza en horizontal).
	["moment", "mo-cerebro", "cerebro", -7],
	["moment", "mo-nube", "nubeLluvia", 5],
	["moment", "mo-lapices", "lapices", 9],
	["moment", "mo-garabato", "garabato", -5],
	["moment", "mo-estrella", "estrella", 12],
	["moment", "mo-cafe", "cafe", -9],
	[
		"faq",
		"fq-cafe",
		"cafe",
		6
	],
	[
		"faq",
		"fq-estrellita",
		"estrella",
		-8
	],
	[
		"faq",
		"fq-paraguas",
		"paraguas",
		10
	],
	[
		"faq",
		"fq-goma",
		"goma",
		-14
	],
	[
		"faq",
		"fq-nube",
		"nube",
		4
	],
	["faq", "fq-reloj", "reloj", -5],
	// Los labios ocupan el lugar del globo dibujado: el globo del footer ahora es el acceso a Créditos.
	["foot", "ft-labios", "labios", 6],
	[
		"foot",
		"ft-estrella",
		"estrellita",
		-6
	],
	[
		"foot",
		"ft-sushi",
		"sushi",
		5
	]
];
