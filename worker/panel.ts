// GET /panel: tablero privado de la medición (solo Mac). Lee Workers Analytics Engine con su API SQL
// y pinta tablas con barras, sin JavaScript ni recursos externos.
//
// Secretos del Worker (`npx wrangler secret put NOMBRE`), sin ellos la ruta responde 404:
//   PANEL_PASS     contraseña del panel (usuario: cualquiera; el navegador la pide con Basic Auth)
//   CF_ACCOUNT_ID  id de la cuenta de Cloudflare
//   CF_API_TOKEN   token con el permiso «Account › Account Analytics › Read»
// ?d=1|7|30|90 cambia el rango de días (por omisión 7). Cada carga hace ~22 consultas (límite gratis: 10 000/día).

export interface PanelEnv {
  PANEL_PASS?: string;
  CF_ACCOUNT_ID?: string;
  CF_API_TOKEN?: string;
}

const DATASET = 'macb_events';
type Row = Record<string, string | number>;

const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const n = (v: unknown) => Number(v) || 0;
const fmt = (v: number, dec = 0) => v.toLocaleString('es-MX', { maximumFractionDigits: dec, minimumFractionDigits: 0 });

async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  return crypto.subtle.timingSafeEqual(x, y);
}

async function authorized(request: Request, pass: string): Promise<boolean> {
  const h = request.headers.get('Authorization') ?? '';
  if (!h.startsWith('Basic ')) return false;
  try {
    const decoded = atob(h.slice(6));
    return sameSecret(decoded.slice(decoded.indexOf(':') + 1), pass);
  } catch {
    return false;
  }
}

async function sql(env: PanelEnv, query: string): Promise<Row[]> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CF_API_TOKEN}` },
    body: `${query} FORMAT JSON`,
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { data?: Row[] }).data ?? [];
}

interface Block {
  title: string;
  note?: string;
  sql: string;
  /** Columnas a mostrar: [campo, encabezado, ¿numérica con barra?] */
  cols: [string, string, boolean?][];
  wide?: boolean;
}

function blocks(range: string): Block[] {
  const W = `FROM ${DATASET} WHERE ${range}`;
  const C = 'SUM(_sample_interval)';
  const AVG = (col: string) => `SUM(_sample_interval * ${col}) / SUM(_sample_interval)`;
  return [
    {
      title: 'Visitas por día',
      sql: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS dia, ${C} AS visitas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY dia ORDER BY dia`,
      cols: [['dia', 'Día'], ['visitas', 'Páginas vistas', true], ['personas', 'Personas']],
      wide: true,
    },
    {
      title: 'Páginas',
      sql: `SELECT blob2 AS pagina, ${C} AS vistas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY pagina ORDER BY vistas DESC LIMIT 15`,
      cols: [['pagina', 'Página'], ['vistas', 'Vistas', true], ['personas', 'Personas']],
    },
    {
      title: 'De dónde llegan',
      note: 'direct = sin referencia (enlace directo, app, CV en PDF). utm:… = parámetro ?ref= o utm_source.',
      sql: `SELECT blob10 AS origen, ${C} AS visitas ${W} AND blob1 = 'view' AND blob10 != 'internal' GROUP BY origen ORDER BY visitas DESC LIMIT 15`,
      cols: [['origen', 'Origen'], ['visitas', 'Entradas', true]],
    },
    {
      title: 'Países',
      sql: `SELECT blob5 AS pais, ${C} AS visitas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY pais ORDER BY visitas DESC LIMIT 20`,
      cols: [['pais', 'País'], ['visitas', 'Vistas', true], ['personas', 'Personas']],
    },
    {
      title: 'Estados / regiones',
      sql: `SELECT blob5 AS pais, blob6 AS region, ${C} AS visitas ${W} AND blob1 = 'view' GROUP BY pais, region ORDER BY visitas DESC LIMIT 20`,
      cols: [['pais', 'País'], ['region', 'Región'], ['visitas', 'Vistas', true]],
    },
    {
      title: 'Redes y proveedores',
      note: 'El nombre de la red (ASN). Una empresa o universidad aquí suele ser alguien navegando desde su oficina.',
      sql: `SELECT blob19 AS red, blob5 AS pais, COUNT(DISTINCT blob14) AS personas, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY red, pais ORDER BY personas DESC LIMIT 25`,
      cols: [['red', 'Red'], ['pais', 'País'], ['personas', 'Personas', true], ['vistas', 'Vistas']],
      wide: true,
    },
    {
      title: 'Dispositivo',
      sql: `SELECT blob7 AS dispositivo, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY dispositivo ORDER BY vistas DESC`,
      cols: [['dispositivo', 'Tipo'], ['vistas', 'Vistas', true]],
    },
    {
      title: 'Navegador y sistema',
      sql: `SELECT blob8 AS navegador, blob9 AS sistema, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY navegador, sistema ORDER BY vistas DESC LIMIT 12`,
      cols: [['navegador', 'Navegador'], ['sistema', 'Sistema'], ['vistas', 'Vistas', true]],
    },
    {
      title: 'Idioma del navegador vs. idioma del sitio',
      note: 'Si muchos navegadores en inglés ven la versión en español, conviene sugerir el cambio de idioma.',
      sql: `SELECT blob18 AS navegador, blob3 AS sitio, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY navegador, sitio ORDER BY vistas DESC LIMIT 15`,
      cols: [['navegador', 'Navegador'], ['sitio', 'Sitio'], ['vistas', 'Vistas', true]],
    },
    {
      title: 'Tema al entrar',
      note: 'mind = MENTE (claro) · soul = ALMA (oscuro).',
      sql: `SELECT blob4 AS tema, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY tema ORDER BY vistas DESC`,
      cols: [['tema', 'Tema'], ['vistas', 'Vistas', true]],
    },
    {
      title: 'Preferencias del sistema',
      note: 'dark/light = modo del sistema · rm1 = movimiento reducido · pc1 = más contraste · fc1 = colores forzados.',
      sql: `SELECT blob17 AS sistema, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY sistema ORDER BY vistas DESC LIMIT 12`,
      cols: [['sistema', 'Preferencias'], ['vistas', 'Vistas', true]],
    },
    {
      title: 'Cambios de tema',
      sql: `SELECT blob12 AS a, ${C} AS veces ${W} AND blob1 = 'theme' GROUP BY a ORDER BY veces DESC`,
      cols: [['a', 'Cambió a'], ['veces', 'Veces', true]],
    },
    {
      title: 'Accesibilidad: ajustes cambiados',
      sql: `SELECT blob12 AS ajuste, blob13 AS valor, ${C} AS veces, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'pref' GROUP BY ajuste, valor ORDER BY veces DESC LIMIT 20`,
      cols: [['ajuste', 'Ajuste'], ['valor', 'Valor'], ['veces', 'Veces', true], ['personas', 'Personas']],
    },
    {
      title: 'Accesibilidad: configuración al entrar',
      note: 'hc alto contraste · m movimiento · k tamaño de texto · tx texturas · sb barra clásica · lg legible · fx cursor · snd sonido · cu1 = la persona ya los había cambiado.',
      sql: `SELECT blob16 AS ajustes, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY ajustes ORDER BY vistas DESC LIMIT 12`,
      cols: [['ajustes', 'Ajustes'], ['vistas', 'Vistas', true]],
      wide: true,
    },
    {
      title: 'Secciones: alcance y tiempo',
      sql: `SELECT blob2 AS pagina, blob11 AS seccion, COUNT(DISTINCT blob15) AS visitas, ${AVG('double1')} / 1000 AS seg_medio, SUM(_sample_interval * double1) / 60000 AS min_total ${W} AND blob1 = 'section' GROUP BY pagina, seccion ORDER BY pagina, min_total DESC LIMIT 40`,
      cols: [['pagina', 'Página'], ['seccion', 'Sección'], ['visitas', 'Visitas que la vieron'], ['seg_medio', 'Seg. promedio', true], ['min_total', 'Min. totales']],
      wide: true,
    },
    {
      title: 'Hasta dónde bajan',
      sql: `SELECT blob2 AS pagina, blob12 AS profundidad, COUNT(DISTINCT blob15) AS visitas ${W} AND blob1 = 'depth' GROUP BY pagina, profundidad ORDER BY pagina, toUInt32(profundidad)`,
      cols: [['pagina', 'Página'], ['profundidad', '% alcanzado'], ['visitas', 'Visitas', true]],
    },
    {
      title: 'Tiempo activo por visita',
      sql: `SELECT blob2 AS pagina, COUNT(DISTINCT blob15) AS visitas, ${AVG('double1')} / 1000 AS seg_medio ${W} AND blob1 = 'engaged' GROUP BY pagina ORDER BY visitas DESC`,
      cols: [['pagina', 'Página'], ['visitas', 'Visitas'], ['seg_medio', 'Seg. promedio', true]],
    },
    {
      title: 'Clics por zona',
      note: 'nav-links = barra de navegación · menu = menú del celular · foot-tabs = pestañas del pie · panel = accesibilidad.',
      sql: `SELECT blob11 AS zona, ${C} AS clics, COUNT(DISTINCT blob15) AS visitas ${W} AND blob1 = 'click' GROUP BY zona ORDER BY clics DESC LIMIT 20`,
      cols: [['zona', 'Zona'], ['clics', 'Clics', true], ['visitas', 'Visitas distintas']],
    },
    {
      title: 'Lo más clickeado',
      sql: `SELECT blob11 AS zona, blob12 AS elemento, ${C} AS clics, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'click' GROUP BY zona, elemento ORDER BY clics DESC LIMIT 40`,
      cols: [['zona', 'Zona'], ['elemento', 'Elemento'], ['clics', 'Clics', true], ['personas', 'Personas']],
      wide: true,
    },
    {
      title: 'Redes sociales y contacto',
      sql: `SELECT blob12 AS destino, blob11 AS zona, ${C} AS clics, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'click' AND (startsWith(blob12, 'out:') OR blob12 = 'mail') GROUP BY destino, zona ORDER BY clics DESC LIMIT 20`,
      cols: [['destino', 'Destino'], ['zona', 'Desde'], ['clics', 'Clics', true], ['personas', 'Personas']],
    },
    {
      title: 'Textos copiados',
      sql: `SELECT blob13 AS texto, blob11 AS zona, ${C} AS veces ${W} AND blob1 = 'copy' GROUP BY texto, zona ORDER BY veces DESC LIMIT 25`,
      cols: [['texto', 'Texto (60 car.)'], ['zona', 'Sección'], ['veces', 'Veces', true]],
      wide: true,
    },
    {
      title: 'Clics de frustración',
      note: 'Tres clics seguidos en algo que no responde: candidatos a volverse botón o a dejar de parecerlo.',
      sql: `SELECT blob11 AS zona, blob12 AS elemento, blob13 AS texto, ${C} AS veces ${W} AND blob1 = 'rage' GROUP BY zona, elemento, texto ORDER BY veces DESC LIMIT 15`,
      cols: [['zona', 'Zona'], ['elemento', 'Elemento'], ['texto', 'Texto'], ['veces', 'Veces', true]],
      wide: true,
    },
    {
      title: 'Juegos y detalles',
      sql: `SELECT blob1 AS tipo, blob12 AS que, ${C} AS veces, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 IN ('play', 'heart') GROUP BY tipo, que ORDER BY veces DESC`,
      cols: [['tipo', 'Tipo'], ['que', 'Qué'], ['veces', 'Veces', true], ['personas', 'Personas']],
    },
    {
      title: 'Rendimiento (p75)',
      note: 'Buenos: LCP < 2500 ms · INP < 200 ms · CLS < 0.1 · FCP < 1800 ms · TTFB < 800 ms.',
      sql: `SELECT blob12 AS metrica, blob7 AS dispositivo, quantileExactWeighted(0.75)(double1, _sample_interval) AS p75, ${C} AS muestras ${W} AND blob1 = 'vital' GROUP BY metrica, dispositivo ORDER BY metrica, dispositivo`,
      cols: [['metrica', 'Métrica'], ['dispositivo', 'Dispositivo'], ['p75', 'p75', true], ['muestras', 'Muestras']],
    },
    {
      title: 'Errores de JavaScript',
      sql: `SELECT blob12 AS mensaje, blob13 AS archivo, blob8 AS navegador, ${C} AS veces ${W} AND blob1 = 'error' GROUP BY mensaje, archivo, navegador ORDER BY veces DESC LIMIT 15`,
      cols: [['mensaje', 'Mensaje'], ['archivo', 'Archivo'], ['navegador', 'Navegador'], ['veces', 'Veces', true]],
      wide: true,
    },
  ];
}

function table(b: Block, rows: Row[] | Error): string {
  const head = `<h2>${esc(b.title)}</h2>${b.note ? `<p class="note">${esc(b.note)}</p>` : ''}`;
  if (rows instanceof Error) return `<section class="card${b.wide ? ' wide' : ''}">${head}<p class="err">No se pudo consultar: ${esc(rows.message)}</p></section>`;
  if (!rows.length) return `<section class="card${b.wide ? ' wide' : ''}">${head}<p class="empty">Sin datos en este rango.</p></section>`;
  const barCol = b.cols.find((c) => c[2])?.[0];
  const max = barCol ? Math.max(...rows.map((r) => n(r[barCol])), 1) : 1;
  const th = b.cols.map(([, h, isBar]) => `<th${isBar ? ' class="num"' : ''}>${esc(h)}</th>`).join('');
  const tr = rows
    .map((r) => {
      const tds = b.cols
        .map(([k, , isBar]) => {
          const v = r[k];
          if (k === 'dia') return `<td>${esc(String(v).slice(0, 10))}</td>`;
          if (typeof v === 'number' || (/^-?\d+(\.\d+)?$/.test(String(v)) && k !== 'profundidad')) {
            const val = n(v);
            const cell = fmt(val, val < 10 && val % 1 ? 2 : val < 100 ? 1 : 0);
            return isBar
              ? `<td class="num bar"><span style="--w:${((val / max) * 100).toFixed(1)}%"></span>${cell}</td>`
              : `<td class="num">${cell}</td>`;
          }
          return `<td>${esc(v) || '<i>—</i>'}</td>`;
        })
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');
  return `<section class="card${b.wide ? ' wide' : ''}">${head}<div class="scroll"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div></section>`;
}

/** Indicadores de arriba: se calculan de unas cuantas consultas chicas. */
async function kpis(env: PanelEnv, range: string): Promise<string> {
  const W = `FROM ${DATASET} WHERE ${range}`;
  const one = async (q: string) => {
    try {
      return n(Object.values((await sql(env, q))[0] ?? {})[0]);
    } catch {
      return NaN;
    }
  };
  const [views, people, visits, navVisits, panelVisits, soul, darkSys, engaged, social] = await Promise.all([
    one(`SELECT SUM(_sample_interval) ${W} AND blob1 = 'view'`),
    one(`SELECT COUNT(DISTINCT blob14) ${W} AND blob1 = 'view'`),
    one(`SELECT COUNT(DISTINCT blob15) ${W} AND blob1 = 'view' AND blob2 IN ('/', '/en/')`),
    one(`SELECT COUNT(DISTINCT blob15) ${W} AND blob1 = 'click' AND blob11 IN ('nav-links', 'menu', 'foot-tabs')`),
    one(`SELECT COUNT(DISTINCT blob15) ${W} AND blob1 = 'click' AND blob11 = 'panel'`),
    one(`SELECT SUM(_sample_interval) ${W} AND blob1 = 'view' AND blob4 = 'soul'`),
    one(`SELECT SUM(_sample_interval) ${W} AND blob1 = 'view' AND startsWith(blob17, 'dark')`),
    one(`SELECT SUM(_sample_interval * double1) / SUM(_sample_interval) / 1000 ${W} AND blob1 = 'engaged'`),
    one(`SELECT COUNT(DISTINCT blob14) ${W} AND blob1 = 'click' AND (startsWith(blob12, 'out:') OR blob12 = 'mail')`),
  ]);
  const pct = (a: number, b: number) => (b > 0 && Number.isFinite(a) ? `${fmt((a / b) * 100)} %` : '—');
  const tile = (label: string, value: string, hint = '') =>
    `<div class="kpi"><b>${esc(value)}</b><span>${esc(label)}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</div>`;
  return [
    tile('Páginas vistas', Number.isFinite(views) ? fmt(views) : '—'),
    tile('Personas', Number.isFinite(people) ? fmt(people) : '—', 'únicas por día, sumadas'),
    tile('Tiempo activo', Number.isFinite(engaged) ? `${fmt(engaged)} s` : '—', 'promedio por página'),
    tile('Usan la navegación', pct(navVisits, visits), 'visitas a la home'),
    tile('Abren accesibilidad', pct(panelVisits, visits), 'visitas a la home'),
    tile('Entran en ALMA', pct(soul, views), `sistema oscuro: ${pct(darkSys, views)}`),
    tile('Van a redes o correo', pct(social, people), 'de las personas'),
  ].join('');
}

const CSS = `
:root{color-scheme:light dark;--bg:#efe9db;--card:#fbf8f1;--ink:#1b1a18;--mut:#6a6157;--bar:#2f5da8;--line:#ddd4c2}
@media (prefers-color-scheme:dark){:root{--bg:#1a1614;--card:#2a2524;--ink:#ede6d3;--mut:#b8ae9c;--bar:#e2b23c;--line:#3d3634}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif}
header{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:center;justify-content:space-between;padding:20px clamp(14px,3vw,32px)}
h1{margin:0;font-size:22px}nav a{display:inline-block;margin-left:6px;padding:6px 12px;border:1px solid var(--line);border-radius:999px;color:inherit;text-decoration:none}
nav a[aria-current]{background:var(--ink);color:var(--bg)}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;padding:0 clamp(14px,3vw,32px)}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}.kpi b{display:block;font-size:26px}
.kpi span{display:block;font-weight:600}.kpi small{color:var(--mut)}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:14px;padding:16px clamp(14px,3vw,32px) 40px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;min-width:0}.card.wide{grid-column:1/-1}
h2{margin:0 0 6px;font-size:16px}.note{margin:0 0 8px;color:var(--mut);font-size:13px}.err{color:#c0392b}.empty{color:var(--mut)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}th,td{padding:5px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--mut)}.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
td.bar{position:relative;min-width:120px}td.bar span{position:absolute;inset:4px auto 4px 0;width:var(--w);background:var(--bar);opacity:.22;border-radius:4px}
i{color:var(--mut)}footer{padding:0 clamp(14px,3vw,32px) 30px;color:var(--mut);font-size:13px}`;

export async function panel(request: Request, env: PanelEnv): Promise<Response> {
  if (!env.PANEL_PASS || !env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) return new Response('Not found', { status: 404 });
  if (!(await authorized(request, env.PANEL_PASS)))
    return new Response('Autenticación requerida', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="MacB panel", charset="UTF-8"', 'Cache-Control': 'no-store' },
    });

  const url = new URL(request.url);
  const days = [1, 7, 30, 90].includes(Number(url.searchParams.get('d'))) ? Number(url.searchParams.get('d')) : 7;
  const range = `timestamp > NOW() - INTERVAL '${days}' DAY`;
  const list = blocks(range);
  const [top, ...results] = await Promise.all([
    kpis(env, range),
    ...list.map((b) => sql(env, b.sql).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))),
  ]);
  const nav = [1, 7, 30, 90]
    .map((d) => `<a href="?d=${d}"${d === days ? ' aria-current="page"' : ''}>${d === 1 ? '24 h' : `${d} días`}</a>`)
    .join('');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Panel · MacB</title><style>${CSS}</style></head><body>
<header><h1>Panel de MacB</h1><nav aria-label="Rango">${nav}</nav></header>
<div class="kpis">${top}</div>
<main>${list.map((b, i) => table(b, results[i] as Row[] | Error)).join('')}</main>
<footer>Datos de Workers Analytics Engine (muestreados a gran volumen; se guardan 3 meses). Mac no se cuenta: abre el sitio con ?yo=1 en cada navegador tuyo.</footer>
</body></html>`;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      'Referrer-Policy': 'no-referrer',
    },
  });
}
