// Textos de la interfaz por idioma. `en` debe tener la misma forma que `es` (lo exige el tipo UI).
// En stkLabel, `{n}` se cambia por el nombre del sticker.

export const languages = { es: 'Español', en: 'English' } as const;
export type Lang = keyof typeof languages;
export const defaultLang: Lang = 'es';

const es = {
	"phrase": "El caos creativo de mi mente",
	"splashLabel": "Bienvenida: elige tema y accesibilidad y luego continúa",
	"place": "México, Pue.",
	"langGroup": "Idioma",
	"themeGroup": "Tema",
	"mind": "MENTE",
	"soul": "ALMA",
	"mindSub": "modo claro",
	"soulSub": "modo oscuro",
	"mindLabel": "MENTE, modo claro",
	"soulLabel": "ALMA, modo oscuro",
	"a11y": "Accesibilidad",
	"sound": "Sonido",
	"loading": "Cargando",
	"ready": "Listo, ya puedes continuar",
	"readyShort": "Listo",
	"cont": "Continuar",
	"contTap": "Toca para continuar",
	"contRing": "¿Continuar?",
	"contNote": "suelta el globo",
	"home": "Ir al inicio",
	"navLabel": "Secciones",
	"navAbout": "Quién soy",
	"navWork": "Trabajos",
	"navFaq": "Preguntas",
	"cta": "Conectemos",
	"ctaLabel": "Conectemos: disponible para trabajar",
	"menu": "Menú",
	"close": "Cerrar",
	"toSoul": "Cambiar a ALMA, modo oscuro",
	"toMind": "Cambiar a MENTE, modo claro",
	"dragHint": "arrastra los stickers",
	"tidy": "ordenar",
	"scroll": "baja",
	"pause": "pausar movimiento",
	"resume": "reanudar",
	"available": "Disponible para un puesto de tiempo completo",
	"heroWho": "Brandon Martinez · Front-end · UI/UX",
	"lamp": "Lámpara del escritorio",
	"replay": "ver el splash otra vez",
	"stkLabel": "Sticker de {n}. Arrástralo o muévelo con las flechas.",
	"stk": {
		"lampara": "lámpara, actívalo para prenderla",
		"foco": "foco",
		"cerebro": "cerebro",
		"estrella": "estrella",
		"estrellita": "estrellita",
		"cafe": "café",
		"nubeLluvia": "nube con lluvia",
		"ramen": "ramen",
		"sushi": "sushi",
		"lapiz": "lápiz",
		"goma": "goma",
		"piano": "piano",
		"paraguas": "paraguas",
		"globo": "globo",
		"nube": "nube",
		"mano": "manita saludando",
		"laptop": "laptop",
		"lapices": "lápices de colores",
		"garabato": "garabato"
	},
	"themeMind": "Tema MENTE activado",
	"themeSoul": "Tema ALMA activado",
	"langSaid": "Idioma: español",
	"moved": "Sticker movido",
	"tidied": "Stickers en su lugar",
	"lampOn": "Lámpara encendida",
	"lampOff": "Lámpara apagada",
	"paused": "Movimiento en pausa",
	"resumed": "Movimiento reanudado",
	"p": {
		"title": "Accesibilidad",
		"intro": "Ajusta cómo quieres ver el sitio. Se guarda para tu próxima visita.",
		"motion": "Movimiento",
		"mFull": "Completo",
		"mReduced": "Reducido",
		"mPaused": "Pausado",
		"text": "Texto más grande",
		"hc": "Alto contraste",
		"cursor": "Efectos de cursor",
		"tex": "Texturas",
		"legible": "Letra legible en My corner",
		"legibleNote": "Cambia la letra a mano por una más fácil de leer",
		"sb": "Barra de scroll clásica",
		"sound": "Sonido",
		"soundNote": "Los sonidos llegan en la v3",
		"reset": "Restablecer",
		"done": "Listo",
		"on": "Sí",
		"off": "No",
		"resetSaid": "Ajustes restablecidos"
	},
	"ab": {
		"hi": "¡Hola! Soy",
		"aka": "también me dicen MacB",
		"iam": "Soy",
		"roles": [
			"Front-end Developer",
			"Diseñador UI/UX",
			"Diseñador creativo"
		],
		"rolesSr": "Soy Front-end Developer, Diseñador UI/UX y Diseñador creativo.",
		"p1": "Ingeniero en Desarrollo y Gestión de Software. Diseño interfaces y las llevo a código, del primer boceto al último pixel.",
		"p2": "Me tomo el tiempo de planear antes de mover un pixel, y después pulo cada detalle hasta que queda impecable.",
		"p3": "Me gusta trabajar en equipo y con espacio para proponer ideas. Todo lo que tenga diseño me inspira.",
		"say": "Dicen que soy",
		"traits": [
			"perfeccionista",
			"creativo",
			"ordenado",
			"colaborativo",
			"buen líder"
		],
		"traitsSr": "Dicen que soy perfeccionista, creativo, ordenado, colaborativo y buen líder.",
		"foodPre": "Soy",
		"foods": [
			"ramen",
			"sushi",
			"mole de olla",
			"sopes",
			"lasaña",
			"tacos"
		],
		"foodSr": "Me encantan el ramen, el sushi, el mole de olla, los sopes, la lasaña y los tacos.",
		"photoAlt": "Recorte de Brandon Martinez con lentes",
		"seeColor": "ver a color",
		"seeDark": "ver en oscuro",
		"seeCopy": "ver en fotocopia",
		"q1": "Una persona capaz y que trabaja con profesionalidad, además de ser alguien muy creativo… y buen líder.",
		"q2": "Te tomas el tiempo suficiente para planear lo que realizarás, sueles tener ideas muy buenas y eres bueno con el diseño.",
		"q3": "Un gran amigo y excelente compañero; siempre cumple y es alguien en quien puedes confiar en cualquier proyecto.",
		"stamp": "Ing. en Desarrollo y Gestión de Software · UTP · 2026",
		"certsTitle": "Cursos y certificaciones",
		"more": "ver todas (+10)",
		"less": "ver menos"
	},
	"mo": {
		"a": "Una persona, m",
		"ch": "u",
		"b": "chas ideas",
		"sr": "Una persona, muchas ideas"
	},
	"w": {
		"title": "Trabajos",
		"hint": "baja para entrar a cada proyecto",
		"skip": "Saltar a preguntas",
		"tabs": "Proyectos",
		"role": "Mi rol:",
		"view": "Ver proyecto",
		"code": "Código",
		"apk": "Descargar APK",
		"site": "Ver sitio",
		"socio": {
			"name": "Sociograma UTP",
			"short": "Sociograma",
			"desc": "Plataforma para analizar las relaciones sociales de grupos universitarios.",
			"role": "Diseño UI/UX y front-end, en un equipo de 3"
		},
		"exe": "portafolio.exe",
		"app": {
			"day": "Miércoles 12",
			"h": "Mis tareas",
			"search": "Buscar en tus notas…",
			"pill1": "Todas",
			"pill2": "Hoy",
			"pill3": "Importantes",
			"t1": "Entregar prototipo final",
			"m1": "Hoy · 18:00",
			"t2": "Repasar para el examen",
			"m2": "Mañana · 9:00",
			"t3": "Comprar café en grano",
			"m3": "Viernes",
			"p1": "Alta",
			"p2": "Media",
			"p3": "Baja",
			"prog": "Progreso del mes",
			"w1": "L",
			"w2": "M",
			"w3": "M",
			"w4": "J",
			"w5": "V"
		},
		"note": {
			"kicker": "App móvil · IA",
			"desc": "App de tareas y notas con asistente de IA.",
			"role": "Concepto de diseño y front-end",
			"tag": "App móvil",
			"place": "1er lugar",
			"fair": "Feria de Prototipos UTP",
			"sr": "Primer lugar en la Feria de Prototipos UTP."
		},
		"k3": {
			"name": "3K Estudio",
			"word": "Estudio",
			"desc": "Estudio digital que estamos arrancando entre amigos, en nuestro tiempo libre. Sitios y sistemas a la medida.",
			"role": "Cofundador y líder de diseño",
			"tag": "Proyecto paralelo",
			"kicker": "[ PROYECTO PARALELO ]"
		},
		"progress": "Progreso",
		"lg1": "Aceptado",
		"lg2": "Rechazado",
		"lg3": "Neutro",
		"ch1": "Completado",
		"ch2": "No realizado",
		"ch3": "Vencido",
		"term1": "> deploy --puebla",
		"term2": "conectando...",
		"term3": "OK, en línea",
		"ticker": "EXPERIENCIAS DIGITALES  /  DESARROLLO WEB  /  SISTEMAS A MEDIDA  /  UI-UX  /  "
	},
	"faq": {
		"t1": "¿Alguna",
		"t2": "pregunta?",
		"items": [
			[
				"¿Qué es lo que mejor haces?",
				"Llevar un diseño de Figma a código sin perder ni un pixel. Diseño la interfaz y la construyo yo, así nada se pierde en el camino."
			],
			[
				"¿Cómo trabajas?",
				"Primero planeo y bocetos, luego diseño en Figma y después programo. Pulo cada detalle hasta que queda como se pidió."
			],
			[
				"Tienes un estudio. ¿Sigues disponible?",
				"Sí. 3K Estudio es un proyecto de tiempo libre con amigos. Lo que busco es sumarme a un equipo de tiempo completo."
			],
			[
				"¿Con qué herramientas trabajas?",
				"Figma para diseñar; HTML, CSS, JavaScript, Tailwind y Astro para construir; GSAP para animar; Git y GitHub para todo lo demás."
			],
			[
				"¿Dónde estás? ¿Trabajas a distancia?",
				"En Puebla, México (hora del centro, UTC−6). Puedo trabajar remoto, híbrido o presencial en Puebla."
			],
			[
				"¿En qué idioma trabajas?",
				"Español nativo. Mi inglés va en progreso: lo estudio y lo uso todos los días en documentación y código."
			],
			[
				"¿Por qué tu portafolio parece un cuaderno?",
				"Porque así se ve mi cabeza: muchas ideas pegadas con cinta. Mi trabajo es ordenarlas hasta que funcionen."
			]
		]
	},
	"c": {
		"t1": "¿Otra",
		"t2": "pregunta?",
		"t3": "Escríbeme.",
		"copy": "Copiar correo",
		"copied": "¡Copiado!",
		"fail": "Cópialo a mano",
		"open": "Abrir correo",
		"local": "Hora en Puebla",
		"langs": "Español nativo · inglés en progreso",
		"channels": "Canales",
		"forYou": "para ti",
		"discord": "devmacb",
		"discordCopied": "Usuario copiado",
		"discordLabel": "Discord: devmacb, copiar usuario",
		"copiedSaid": "Correo copiado",
		"discordSaid": "Usuario de Discord copiado"
	},
	"f": {
		"signAlt": "Firma de MacB",
		"thanks": "Gracias por llegar hasta el final.",
		"like": "¿Te gustó? Deja un corazón.",
		"heart": "Dejar un corazón",
		"loved": "¡Muchas gracias por tu corazón!",
		"lovedSaid": "Corazón enviado. ¡Gracias!",
		"one": "corazón",
		"many": "corazones",
		"top": "Inicio",
		"privacy": "Privacidad",
		"credits": "Créditos"
	},
	"privacy": {
		"title": "Privacidad · MacB",
		"description": "Cómo cuenta visitas este sitio: sin cookies, sin datos personales y sin grabar sesiones.",
		"back": "volver",
		"langGroup": "Idioma",
		"themeLabel": "Cambiar tema",
		"a11y": "Accesibilidad",
		"opt": "Alto contraste",
		"heading": "Privacidad",
		"stamp": "Sin cookies",
		"body": [
			"Este sitio no usa cookies ni guarda datos personales, y no graba sesiones.",
			"Solo cuento cosas en conjunto, sin saber quién eres: qué secciones se ven y cuánto tiempo, hasta dónde se baja, qué botones se tocan, qué se copia (la sección y los primeros 60 caracteres), si se usa el panel de accesibilidad, el tema y el idioma, cuánto tarda el splash y si dejas un corazón.",
			"Para que el contador de corazones no se infle, el servidor guarda 24 horas una huella cifrada de la conexión que cambia cada día; tu IP no se guarda.",
			"Tus ajustes (tema, idioma, accesibilidad, stickers y corazón) se guardan solo en tu navegador. Puedes borrarlos cuando quieras desde la configuración del navegador."
		]
	},
	"skip": "Saltar al contenido",
	"meta": {
		"title": "Brandon Martinez · MacB — El caos creativo de mi mente",
		"description": "Brandon Martinez (MacB): Front-end Developer y Diseñador UI/UX en Puebla, México."
	},
	"corner": {
		"title": "My corner · MacB",
		"back": "volver",
		"langGroup": "Idioma",
		"themeLabel": "Cambiar tema",
		"a11y": "Accesibilidad",
		"opt": "Letra legible",
		"date": "Jueves · noviembre",
		"photoAlt": "Brandon Martinez con luz rosa",
		"lift": "levanta el post-it",
		"lifted": "bájalo",
		"lamp": "LÁMPARA",
		"lampOn": "Lámpara encendida",
		"lampOff": "Lámpara apagada",
		"stk1": "Sticker de café. Arrástralo o muévelo con las flechas.",
		"stk2": "Sticker de estrellita. Arrástralo o muévelo con las flechas."
	},
	"credits": {
		"title": "Créditos · MacB",
		"back": "volver",
		"langGroup": "Idioma",
		"themeLabel": "Cambiar tema",
		"a11y": "Accesibilidad",
		"opt": "Pausar movimiento",
		"heading": "Créditos",
		"signAlt": "Firma de MacB",
		"balloonAlt": "Globo con el rostro de Mac Miller, pintura de Alim Smith",
		"a": [
			[
				"Diseño y código",
				"MacB"
			],
			[
				"Gracias a",
				"mi familia, mis amigos y mi novia"
			],
			[
				"Hecho con",
				"Astro, GSAP, Lenis y WebGL"
			],
			[
				"Inspirado en",
				"Balloonerism, de Mac Miller"
			]
		],
		"b": [
			[
				"Pintura del globo",
				"Alim Smith"
			],
			[
				"En memoria de",
				"Malcolm James McCormick (1992–2018)"
			],
			[
				"Y a ti",
				"por mirar mi trabajo"
			]
		]
	}
};

export type UI = typeof es;

const en: UI = {
	"phrase": "The creative chaos of my mind",
	"splashLabel": "Welcome: choose a theme and accessibility settings, then continue",
	"place": "Puebla, Mexico",
	"langGroup": "Language",
	"themeGroup": "Theme",
	"mind": "MIND",
	"soul": "SOUL",
	"mindSub": "light mode",
	"soulSub": "dark mode",
	"mindLabel": "MIND, light mode",
	"soulLabel": "SOUL, dark mode",
	"a11y": "Accessibility",
	"sound": "Sound",
	"loading": "Loading",
	"ready": "Ready, you can continue now",
	"readyShort": "Ready",
	"cont": "Continue",
	"contTap": "Tap to continue",
	"contRing": "Continue?",
	"contNote": "let the balloon go",
	"home": "Go to top",
	"navLabel": "Sections",
	"navAbout": "About",
	"navWork": "Work",
	"navFaq": "FAQ",
	"cta": "Let’s connect",
	"ctaLabel": "Let’s connect: open to work",
	"menu": "Menu",
	"close": "Close",
	"toSoul": "Switch to SOUL, dark mode",
	"toMind": "Switch to MIND, light mode",
	"dragHint": "drag the stickers",
	"tidy": "tidy up",
	"scroll": "scroll",
	"pause": "pause motion",
	"resume": "resume",
	"available": "Open to full-time roles",
	"heroWho": "Brandon Martinez · Front-end · UI/UX",
	"lamp": "Desk lamp",
	"replay": "see the splash again",
	"stkLabel": "{n} sticker. Drag it or move it with the arrow keys.",
	"stk": {
		"lampara": "Lamp, activate it to turn it on",
		"foco": "Light bulb",
		"cerebro": "Brain",
		"estrella": "Star",
		"estrellita": "Little star",
		"cafe": "Coffee",
		"nubeLluvia": "Rain cloud",
		"ramen": "Ramen",
		"sushi": "Sushi",
		"lapiz": "Pencil",
		"goma": "Eraser",
		"piano": "Piano",
		"paraguas": "Umbrella",
		"globo": "Balloon",
		"nube": "Cloud",
		"mano": "Waving hand",
		"laptop": "Laptop",
		"lapices": "Colored pencils",
		"garabato": "Scribble"
	},
	"themeMind": "MIND theme on",
	"themeSoul": "SOUL theme on",
	"langSaid": "Language: English",
	"moved": "Sticker moved",
	"tidied": "Stickers back in place",
	"lampOn": "Lamp on",
	"lampOff": "Lamp off",
	"paused": "Motion paused",
	"resumed": "Motion resumed",
	"p": {
		"title": "Accessibility",
		"intro": "Adjust how you want to see the site. It’s saved for your next visit.",
		"motion": "Motion",
		"mFull": "Full",
		"mReduced": "Reduced",
		"mPaused": "Paused",
		"text": "Larger text",
		"hc": "High contrast",
		"cursor": "Cursor effects",
		"tex": "Textures",
		"legible": "Readable font in My corner",
		"legibleNote": "Swaps the handwriting for an easier font",
		"sb": "Classic scrollbar",
		"sound": "Sound",
		"soundNote": "Sounds arrive in v3",
		"reset": "Reset",
		"done": "Done",
		"on": "On",
		"off": "Off",
		"resetSaid": "Settings reset"
	},
	"ab": {
		"hi": "Hi! I’m",
		"aka": "also known as MacB",
		"iam": "I’m a",
		"roles": [
			"Front-end Developer",
			"UI/UX Designer",
			"Creative Designer"
		],
		"rolesSr": "I’m a Front-end Developer, UI/UX Designer and Creative Designer.",
		"p1": "Software Development and Management Engineer. I design interfaces and build them, from the first sketch to the last pixel.",
		"p2": "I take time to plan before I move a single pixel, then I polish every detail until it’s spot on.",
		"p3": "I like working on a team, with room to pitch ideas. Anything with design in it inspires me.",
		"say": "People say I’m",
		"traits": [
			"a perfectionist",
			"creative",
			"organized",
			"a team player",
			"a good leader"
		],
		"traitsSr": "People say I’m a perfectionist, creative, organized, a team player and a good leader.",
		"foodPre": "",
		"foods": [
			"Ramen",
			"Sushi",
			"Mole de olla",
			"Sopes",
			"Lasagna",
			"Tacos"
		],
		"foodSr": "I love ramen, sushi, mole de olla, sopes, lasagna and tacos.",
		"photoAlt": "Cutout photo of Brandon Martinez wearing glasses",
		"seeColor": "see in color",
		"seeDark": "see in dark",
		"seeCopy": "see as photocopy",
		"q1": "A capable person who works professionally, and someone very creative… and a good leader.",
		"q2": "You take enough time to plan what you’ll do, you usually have great ideas, and you’re good at design.",
		"q3": "A great friend and an excellent teammate; he always delivers, and he’s someone you can trust on any project.",
		"stamp": "B.Eng. in Software Development and Management · UTP · 2026",
		"certsTitle": "Courses and certifications",
		"more": "see all (+10)",
		"less": "see less"
	},
	"mo": {
		"a": "One person, a l",
		"ch": "o",
		"b": "t of ideas",
		"sr": "One person, a lot of ideas"
	},
	"w": {
		"title": "Work",
		"hint": "scroll to step into each project",
		"skip": "Skip to FAQ",
		"tabs": "Projects",
		"role": "My role:",
		"view": "View project",
		"code": "Code",
		"apk": "Download APK",
		"site": "Visit site",
		"socio": {
			"name": "Sociogram UTP",
			"short": "Sociogram",
			"desc": "A platform to analyze social relationships in university groups.",
			"role": "UI/UX design and front-end, on a team of 3"
		},
		"exe": "portfolio.exe",
		"app": {
			"day": "Wednesday 12",
			"h": "My tasks",
			"search": "Search your notes…",
			"pill1": "All",
			"pill2": "Today",
			"pill3": "Important",
			"t1": "Submit the final prototype",
			"m1": "Today · 6:00 PM",
			"t2": "Review for the exam",
			"m2": "Tomorrow · 9:00 AM",
			"t3": "Buy coffee beans",
			"m3": "Friday",
			"p1": "High",
			"p2": "Medium",
			"p3": "Low",
			"prog": "Monthly progress",
			"w1": "M",
			"w2": "T",
			"w3": "W",
			"w4": "T",
			"w5": "F"
		},
		"note": {
			"kicker": "Mobile app · AI",
			"desc": "A to-do and notes app with an AI assistant.",
			"role": "Design concept and front-end",
			"tag": "Mobile app",
			"place": "1st place",
			"fair": "UTP Prototype Fair",
			"sr": "First place at the UTP Prototype Fair."
		},
		"k3": {
			"name": "3K Studio",
			"word": "Studio",
			"desc": "A digital studio we’re starting as friends, in our free time. Custom websites and systems.",
			"role": "Co-founder and design lead",
			"tag": "Side project",
			"kicker": "[ SIDE PROJECT ]"
		},
		"progress": "Progress",
		"lg1": "Accepted",
		"lg2": "Rejected",
		"lg3": "Neutral",
		"ch1": "Completed",
		"ch2": "Not done",
		"ch3": "Overdue",
		"term1": "> deploy --puebla",
		"term2": "connecting...",
		"term3": "OK, online",
		"ticker": "DIGITAL EXPERIENCES  /  WEB DEVELOPMENT  /  CUSTOM SYSTEMS  /  UI-UX  /  "
	},
	"faq": {
		"t1": "Have a",
		"t2": "question?",
		"items": [
			[
				"What do you do best?",
				"Taking a Figma design to code without losing a single pixel. I design the interface and build it myself, so nothing gets lost along the way."
			],
			[
				"How do you work?",
				"First I plan and sketch, then I design in Figma, then I code. I polish every detail until it matches what was asked."
			],
			[
				"You have a studio. Are you still available?",
				"Yes. 3K Studio is a free-time project with friends. What I’m looking for is a full-time role on a team."
			],
			[
				"What tools do you use?",
				"Figma to design; HTML, CSS, JavaScript, Tailwind and Astro to build; GSAP to animate; Git and GitHub for everything else."
			],
			[
				"Where are you based? Do you work remotely?",
				"Puebla, Mexico (Central Time, UTC−6). I can work remote, hybrid, or on-site in Puebla."
			],
			[
				"What language do you work in?",
				"Native Spanish. My English is a work in progress: I study it and use it every day in docs and code."
			],
			[
				"Why does your portfolio look like a sketchbook?",
				"Because that’s what my head looks like: lots of ideas taped together. My job is to sort them out until they work."
			]
		]
	},
	"c": {
		"t1": "Another",
		"t2": "question?",
		"t3": "Write to me.",
		"copy": "Copy email",
		"copied": "Copied!",
		"fail": "Copy it by hand",
		"open": "Open email",
		"local": "Puebla time",
		"langs": "Native Spanish · English in progress",
		"channels": "Channels",
		"forYou": "for you",
		"discord": "devmacb",
		"discordCopied": "Username copied",
		"discordLabel": "Discord: devmacb, copy username",
		"copiedSaid": "Email copied",
		"discordSaid": "Discord username copied"
	},
	"f": {
		"signAlt": "MacB’s signature",
		"thanks": "Thanks for making it to the end.",
		"like": "Liked it? Leave a heart.",
		"heart": "Leave a heart",
		"loved": "Thank you so much for the heart!",
		"lovedSaid": "Heart sent. Thank you!",
		"one": "heart",
		"many": "hearts",
		"top": "Top",
		"privacy": "Privacy",
		"credits": "Credits"
	},
	"privacy": {
		"title": "Privacy · MacB",
		"description": "How this site counts visits: no cookies, no personal data and no session recordings.",
		"back": "back",
		"langGroup": "Language",
		"themeLabel": "Switch theme",
		"a11y": "Accessibility",
		"opt": "High contrast",
		"heading": "Privacy",
		"stamp": "No cookies",
		"body": [
			"This site doesn’t use cookies, doesn’t store personal data and doesn’t record sessions.",
			"I only count things in aggregate, without knowing who you are: which sections get seen and for how long, how far people scroll, which buttons get pressed, what gets copied (the section and its first 60 characters), whether the accessibility panel is used, the theme and language, how long the splash takes and whether you leave a heart.",
			"To keep the heart counter honest, the server keeps an encrypted fingerprint of the connection for 24 hours, and it changes every day; your IP is never stored.",
			"Your settings (theme, language, accessibility, stickers and heart) live only in your browser. You can clear them anytime from your browser settings."
		]
	},
	"skip": "Skip to content",
	"meta": {
		"title": "Brandon Martinez · MacB — The creative chaos of my mind",
		"description": "Brandon Martinez (MacB): Front-end Developer and UI/UX Designer in Puebla, Mexico."
	},
	"corner": {
		"title": "My corner · MacB",
		"back": "back",
		"langGroup": "Language",
		"themeLabel": "Switch theme",
		"a11y": "Accessibility",
		"opt": "Readable font",
		"date": "Thursday · November",
		"photoAlt": "Brandon Martinez in pink light",
		"lift": "lift the post-it",
		"lifted": "put it back",
		"lamp": "LAMP",
		"lampOn": "Lamp on",
		"lampOff": "Lamp off",
		"stk1": "Coffee sticker. Drag it or move it with the arrow keys.",
		"stk2": "Little star sticker. Drag it or move it with the arrow keys."
	},
	"credits": {
		"title": "Credits · MacB",
		"back": "back",
		"langGroup": "Language",
		"themeLabel": "Switch theme",
		"a11y": "Accessibility",
		"opt": "Pause motion",
		"heading": "Credits",
		"signAlt": "MacB’s signature",
		"balloonAlt": "Balloon with Mac Miller’s face, painted by Alim Smith",
		"a": [
			[
				"Design & code",
				"MacB"
			],
			[
				"Thanks to",
				"my family, my friends and my girlfriend"
			],
			[
				"Built with",
				"Astro, GSAP, Lenis and WebGL"
			],
			[
				"Inspired by",
				"Mac Miller’s Balloonerism"
			]
		],
		"b": [
			[
				"Balloon painting",
				"Alim Smith"
			],
			[
				"In memory of",
				"Malcolm James McCormick (1992–2018)"
			],
			[
				"And you",
				"for looking at my work"
			]
		]
	}
};

export const ui: Record<Lang, UI> = { es, en };
