# TASKS

Pendientes de la corrección de «Texto más grande» y del ajuste responsivo al 100 %.
El trabajo se interrumpió a medias; esto es lo que quedó hecho y lo que falta.

## Hecho (en este commit)

- «Texto más grande» (100/125/150 %): solo crece el texto pequeño (regla `--k` / `--kb`).
- FAQ al 100 % en celular: columnas con `minmax(0, 1fr)`, el «+» pasa a la esquina y las tarjetas
  caben en el tablero (probado a 328×732).
- Tres arreglos globales: enlaces del menú < 414 px, título del FAQ ≤ 359 px y título del panel.
- Con texto grande, el FAQ pasa a una columna antes y se oculta el sticker del reloj.

## Pendiente: defectos al 100 % que se vieron y NO se arreglaron

Salieron de una auditoría en lote del DOM (118 escenarios, 42 fallos distintos). Por zona:

- **FAQ**: palabras partidas entre 740 y 900 px (dos columnas muy angostas); la goma
  (`stk--fq-goma`) cae sobre el título; sujetadores encima de texto.
- **Contacto**: el aro rojo de «Escríbeme.» (`svg.lt-ring`) se corta ~15 px a 320/328 px; el correo se
  parte en dos líneas; «Abrir correo» choca con `p.env-from` entre 768 y 900 px.
- **Hero**: la goma queda tapada por `.rail` entre 740 y 900 px; el sticker `stk--cafe` queda bajo
  `p.who` a 740 px; la goma pisa letras de `h1.phrase`.
- **Quién soy**: «Meta» se encima con «Nº 01» a 320–340 px; el sello «SEP» choca con otro elemento;
  `svg.sk` se sale de su caja.
- **Páginas / pie**: el título de Privacidad se corta a ≤ 350 px (`.pv-title svg`); el sushi
  (`.foot .stk--ft-sushi`, `left: calc(var(--mg) + 610px)`) tapa la pestaña «Preguntas» entre 1700 y 1920 px.
- **Barra de navegación**: el botón de menú queda a 3 px del borde en ES a 320 px; las herramientas
  quedan alineadas a la izquierda en la barra compacta; «Quién soy» se parte en dos líneas entre 1101 y 1150 px.
- **Accesibilidad (axe)**: `aria-prohibited-attr` en `.foot-name`; tamaño de objetivo táctil de
  `.stk--wk-estrella` con movimiento reducido; enlace «Privacidad» del pie mide 131×42 px (< 44).

Intencional, no son defectos: post-it sobre «P.D.», polaroid sobre «magna», stickers apilados,
garabatos que sangran fuera de pantalla, controles flotantes fijos y la agenda anclada.

## Pendiente: verificación

1. Aplicar los arreglos de arriba por zona, de uno en uno, midiendo antes y después.
2. Re-auditar al 100 % y luego a 125 % y 150 % (`docs/tools/audit/run.mjs` + `report.mjs`).
   Meta: 0 graves. Hay que correr cada zona con `--scope` para que sea rápido.
3. `npx astro check` en 0 y revisión final con `revisor-responsivo` hasta APROBADO.
4. Probar 844×390 y 568×320 en horizontal.

## Pendiente: herramientas (local, fuera del repo)

Un agente de optimización se cortó a medias y no pasó verificación independiente:

- `Context.md` se redujo de 158 a 107 líneas y se creó `docs/LECCIONES.md`: revisar que no se perdiera
  ninguna regla. Hay respaldo en el scratchpad de la sesión (`orig/`).
- Agentes nuevos (`arquitecto-ui-ux`, `ingeniero-de-movimiento`, `investigador-web`,
  `revisor-seo-rendimiento`) y cambios en `revisor-responsivo` / `revisor-a11y-rendimiento`: sin probar.
- `docs/tools/audit/`: `compare.mjs` y `apply-patches.mjs` sin probar; `measure.next.js` (añade la
  categoría `tap44`) sin activar.
- Limpiar el worktree de referencia en `scratchpad/baseline` y el servidor de `:4322`.

## Qué salió mal (para no repetirlo)

La sesión consumió ~97 % de los tokens en 4 minutos y llevó el procesador de la laptop al 99 %:
se lanzaron en paralelo dos flujos de agentes, con decenas de auditorías de navegador (Chrome
headless) a la vez, además de dos servidores de desarrollo. Para la próxima:

- Máximo 2–3 escenarios de navegador a la vez (`--jobs 2`) y `--scope` en vez de barrer todo.
- Un dominio por turno, no todos en paralelo; nada de agentes pesados mientras corre una auditoría.
- Primero 100 %, 390 y 1440; ampliar solo lo que falle.
