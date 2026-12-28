// GET /panel: tablero privado de la medición (solo Mac). Lee Workers Analytics Engine con su API SQL y
// lo pinta en HTML del servidor, sin JavaScript ni recursos externos. Todo va traducido a lenguaje normal:
// países con nombre, zonas con su nombre en el sitio, ajustes descifrados y una nota de cómo leer cada tarjeta.
//
// Secretos del Worker (`npx wrangler secret put NOMBRE`), sin ellos la ruta responde 404:
//   PANEL_PASS     contraseña del panel (usuario: cualquiera; el navegador la pide con Basic Auth)
//   CF_ACCOUNT_ID  id de la cuenta de Cloudflare
//   CF_API_TOKEN   token con el permiso «Account › Account Analytics › Read»
// ?d=1|7|30|90 cambia el rango de días (por omisión 7). Cada carga hace ~34 consultas (límite gratis: 10 000/día;
// tope de subpeticiones por carga: 50).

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

// ------------------------------------------------------------------ Traductores (código → lenguaje normal)
const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' });
  } catch {
    return null;
  }
})();
const langNames = (() => {
  try {
    return new Intl.DisplayNames(['es'], { type: 'language' });
  } catch {
    return null;
  }
})();
const flag = (cc: string) =>
  /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🏳️';
const country = (cc: unknown) => {
  const c = String(cc ?? '').toUpperCase();
  if (!c || c === 'XX' || c === 'T1') return '🏳️ Desconocido';
  let name = c;
  try {
    name = regionNames?.of(c) ?? c;
  } catch {
    /* código raro */
  }
  return `${flag(c)} ${name}`;
};

const PRIV = ['Responsable', 'Qué datos', 'Para qué', 'Base legal', 'Quién más interviene', 'Cuánto tiempo', 'Tu navegador', 'Tus derechos', 'Tus opciones', 'Cambios'];
const ZONES: Record<string, string> = {
  hero: 'Inicio (portada)',
  about: 'Sobre mí',
  moment: 'Momento',
  work: 'Trabajos (agenda)',
  faq: 'Preguntas y contacto',
  foot: 'Pie de página',
  'nav-links': 'Barra de navegación',
  nav: 'Barra superior',
  menu: 'Menú del celular',
  'menu-links': 'Menú del celular',
  'foot-tabs': 'Pestañas del pie',
  panel: 'Panel de accesibilidad',
  'w-tabs': 'Pestañas de la agenda',
  'pv-summary': 'Privacidad · «En corto»',
  'pv-toc': 'Privacidad · índice',
  'pv-sheet': 'Privacidad (hoja completa)',
  page: 'Fuera de una sección',
};
const zone = (z: unknown) => {
  const s = String(z ?? '');
  const m = /^pv-(\d+)$/.exec(s);
  if (m) return `Privacidad · ${PRIV[Number(m[1]) - 1] ?? 'sección ' + m[1]}`;
  return ZONES[s] ?? (s || '—');
};

const DEVICES: Record<string, string> = { mobile: '📱 Celular', tablet: '📟 Tableta', desktop: '💻 Computadora' };
const THEMES: Record<string, string> = { mind: '☀️ MENTE (claro)', soul: '🌙 ALMA (oscuro)' };
const PAGES: Record<string, string> = {
  '/': 'Inicio (ES)',
  '/en/': 'Inicio (EN)',
  '/privacidad/': 'Privacidad (ES)',
  '/en/privacy/': 'Privacidad (EN)',
  '/my-corner/': 'My corner (ES)',
  '/en/my-corner/': 'My corner (EN)',
  '/creditos/': 'Créditos (ES)',
  '/en/credits/': 'Créditos (EN)',
};
const page = (p: unknown) => PAGES[String(p)] ?? String(p ?? '—');

const SITES: Record<string, string> = {
  'linkedin.com': 'LinkedIn',
  'lnkd.in': 'LinkedIn',
  'github.com': 'GitHub',
  'instagram.com': 'Instagram',
  'l.instagram.com': 'Instagram',
  'x.com': 'X (Twitter)',
  't.co': 'X (Twitter)',
  'facebook.com': 'Facebook',
  'bing.com': 'Bing',
  'duckduckgo.com': 'DuckDuckGo',
};
const source = (s: unknown) => {
  const v = String(s ?? '');
  if (v === 'direct') return 'Directo (sin referencia: enlace escrito, app, PDF del CV…)';
  if (v === 'google') return 'Google';
  if (v.startsWith('utm:')) return `Campaña o enlace marcado: «${v.slice(4)}»`;
  return SITES[v] ? `${SITES[v]} (${v})` : v || '—';
};

/** Lo que alguien tocó, legible: enlaces externos, saltos internos y botones. */
const target = (t: unknown) => {
  const v = String(t ?? '');
  if (v === 'mail') return '✉️ Correo (abrió su app de correo)';
  if (v.startsWith('out:')) {
    const host = v.slice(4);
    return `↗ ${SITES[host] ?? host}`;
  }
  if (v.startsWith('privacy:')) return 'Interruptor «Medir mis visitas»';
  if (v === '#top') return 'Volver arriba';
  if (v.startsWith('/') || v.startsWith('#')) {
    const [path, hash] = v.split('#');
    const where = path ? page(path) : '';
    return hash ? `Ir a #${hash}${where ? ' en ' + where : ''}` : `Ir a ${where}`;
  }
  // Botones: «button.clase clave Etiqueta» → la etiqueta es lo que la persona vio.
  const parts = v.split(' ');
  const label = parts.slice(1).join(' ').trim();
  return label ? `Botón: ${label}` : v || '—';
};

const PREF_NAMES: Record<string, string> = {
  motion: 'Movimiento',
  hc: 'Alto contraste',
  scale: 'Tamaño de texto',
  cursorFx: 'Efectos del cursor',
  textures: 'Texturas',
  legible: 'Letra más legible',
  classicSb: 'Barra de scroll clásica',
  sound: 'Sonido',
};
const prefValue = (k: unknown, v: unknown) => {
  const s = String(v);
  if (s === 'true') return 'activado';
  if (s === 'false') return 'desactivado';
  if (k === 'motion') return ({ full: 'completo', reduced: 'reducido', paused: 'pausado' } as Record<string, string>)[s] ?? s;
  if (k === 'scale') return `${s} %`;
  return s;
};

/** «hc0 m:full k100 tx1 sb0 lg0 fx1 snd1 cu0» → solo lo que difiere de lo normal. */
const prefsSnap = (p: unknown) => {
  const v = String(p ?? '');
  const has = (re: RegExp) => re.test(v);
  const out: string[] = [];
  if (has(/\bhc1\b/)) out.push('Alto contraste');
  const m = /m:(\w+)/.exec(v)?.[1];
  if (m === 'reduced') out.push('Movimiento reducido');
  if (m === 'paused') out.push('Movimiento pausado');
  const k = /\bk(\d+)\b/.exec(v)?.[1];
  if (k && k !== '100') out.push(`Texto al ${k} %`);
  if (has(/\btx0\b/)) out.push('Sin texturas');
  if (has(/\bsb1\b/)) out.push('Barra de scroll clásica');
  if (has(/\blg1\b/)) out.push('Letra legible');
  if (has(/\bfx0\b/)) out.push('Sin efectos de cursor');
  if (has(/\bsnd0\b/)) out.push('Sin sonido');
  const base = out.length ? out.join(' · ') : 'Todo por defecto';
  return has(/\bcu1\b/) ? `${base} (ya lo había ajustado antes)` : base;
};
/** «dark rm0 pc0 touch» → «Modo oscuro · táctil». */
const systemSnap = (s: unknown) => {
  const v = String(s ?? '');
  const out = [v.startsWith('dark') ? '🌙 Sistema en modo oscuro' : '☀️ Sistema en modo claro'];
  if (/\brm1\b/.test(v)) out.push('pide menos movimiento');
  if (/\bpc1\b/.test(v)) out.push('pide más contraste');
  if (/\bfc1\b/.test(v)) out.push('colores forzados');
  out.push(/touch/.test(v) ? 'pantalla táctil' : 'mouse');
  return out.join(' · ');
};
const lang = (l: unknown) => {
  const v = String(l ?? '');
  if (!v) return '—';
  try {
    return `${langNames?.of(v) ?? v} (${v})`;
  } catch {
    return v;
  }
};
const siteLang = (l: unknown) => (l === 'en' ? 'Inglés' : l === 'es' ? 'Español' : String(l ?? '—'));

const VITALS: Record<string, { name: string; unit: string; good: number; poor: number; what: string }> = {
  LCP: { name: 'LCP · carga de lo principal', unit: 'ms', good: 2500, poor: 4000, what: 'cuánto tarda en verse lo más grande' },
  INP: { name: 'INP · respuesta al tocar', unit: 'ms', good: 200, poor: 500, what: 'cuánto tarda en reaccionar a un clic' },
  CLS: { name: 'CLS · saltos del diseño', unit: '', good: 0.1, poor: 0.25, what: 'cuánto se mueve el contenido solo' },
  FCP: { name: 'FCP · primer contenido', unit: 'ms', good: 1800, poor: 3000, what: 'cuándo aparece lo primero' },
  TTFB: { name: 'TTFB · respuesta del servidor', unit: 'ms', good: 800, poor: 1800, what: 'cuánto tarda el servidor' },
};

// ------------------------------------------------------------------ Tarjetas
interface Col {
  key: string;
  head: string;
  /** Columna numérica con barra proporcional. */
  bar?: boolean;
  /** Columna numérica sin barra. */
  num?: boolean;
  dec?: number;
  suffix?: string;
  show?: (v: unknown, row: Row) => string;
}
interface Card {
  title: string;
  how: string;
  empty: string;
  sql: string;
  cols: Col[];
  wide?: boolean;
  chart?: 'days';
  vitals?: boolean;
}
interface Group {
  title: string;
  intro: string;
  cards: Card[];
}

function groups(range: string): Group[] {
  const W = `FROM ${DATASET} WHERE ${range}`;
  const C = 'SUM(_sample_interval)';
  const AVG = (col: string) => `SUM(_sample_interval * ${col}) / SUM(_sample_interval)`;
  const people = { key: 'personas', head: 'Personas', num: true };
  return [
    {
      title: '¿Cuánta gente viene?',
      intro: 'Una «página vista» es cada vez que se abre una página. Una «persona» es un visitante distinto en un mismo día.',
      cards: [
        {
          title: 'Visitas por día',
          how: 'Barras = páginas vistas; el número de abajo son las personas distintas de ese día. Los picos suelen coincidir con cuando compartes el sitio.',
          empty: 'Aparece en cuanto alguien entre al sitio (tarda ~1 minuto en llegar).',
          sql: `SELECT toStartOfInterval(timestamp, INTERVAL '1' DAY) AS dia, ${C} AS visitas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY dia ORDER BY dia`,
          cols: [],
          wide: true,
          chart: 'days',
        },
        {
          title: 'Qué páginas ven',
          how: 'Cuántas veces se abrió cada página y por cuántas personas.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob2 AS pagina, ${C} AS vistas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY pagina ORDER BY vistas DESC LIMIT 15`,
          cols: [{ key: 'pagina', head: 'Página', show: page }, { key: 'vistas', head: 'Vistas', bar: true }, people],
        },
      ],
    },
    {
      title: '¿Quiénes son y de dónde vienen?',
      intro: 'País, región y red salen de la conexión en el momento; la IP nunca se guarda.',
      cards: [
        {
          title: 'De dónde llegan',
          how: 'El sitio que tenían abierto antes de entrar. «Directo» = escribieron la dirección o venían de una app o PDF. Pon ?ref=cv en el enlace de tu CV para distinguirlo.',
          empty: 'Se llena con cada entrada desde fuera del sitio.',
          sql: `SELECT blob10 AS origen, ${C} AS visitas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' AND blob10 != 'internal' GROUP BY origen ORDER BY visitas DESC LIMIT 15`,
          cols: [{ key: 'origen', head: 'Origen', show: source }, { key: 'visitas', head: 'Entradas', bar: true }, people],
        },
        {
          title: 'Países',
          how: 'Desde qué país se conectan.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob5 AS pais, ${C} AS visitas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY pais ORDER BY visitas DESC LIMIT 20`,
          cols: [{ key: 'pais', head: 'País', show: country }, { key: 'visitas', head: 'Vistas', bar: true }, people],
        },
        {
          title: 'Estados y regiones',
          how: 'Estado o región aproximada (por ejemplo, PUE = Puebla, CMX = Ciudad de México).',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob5 AS pais, blob6 AS region, ${C} AS visitas ${W} AND blob1 = 'view' GROUP BY pais, region ORDER BY visitas DESC LIMIT 20`,
          cols: [
            { key: 'pais', head: 'País', show: country },
            { key: 'region', head: 'Región', show: (v) => String(v || '—') },
            { key: 'visitas', head: 'Vistas', bar: true },
          ],
        },
        {
          title: 'Redes y empresas',
          how: 'El nombre de la red desde la que se conectan. Casi siempre es una compañía de internet (Telmex, Totalplay…); si ves una empresa o universidad, es alguien navegando desde ahí: buena pista de reclutadores.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob19 AS red, blob5 AS pais, COUNT(DISTINCT blob14) AS personas, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY red, pais ORDER BY personas DESC LIMIT 25`,
          cols: [
            { key: 'red', head: 'Red', show: (v) => String(v || 'Desconocida') },
            { key: 'pais', head: 'País', show: country },
            { key: 'personas', head: 'Personas', bar: true },
            { key: 'vistas', head: 'Vistas', num: true },
          ],
          wide: true,
        },
        {
          title: 'Dispositivo',
          how: 'Con qué tipo de aparato entran. Si domina el celular, prioriza revisar el sitio en celular.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob7 AS dispositivo, ${C} AS vistas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY dispositivo ORDER BY vistas DESC`,
          cols: [{ key: 'dispositivo', head: 'Tipo', show: (v) => DEVICES[String(v)] ?? String(v) }, { key: 'vistas', head: 'Vistas', bar: true }, people],
        },
        {
          title: 'Navegador y sistema',
          how: 'Útil para saber en qué navegadores probar primero.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob8 AS navegador, blob9 AS sistema, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY navegador, sistema ORDER BY vistas DESC LIMIT 12`,
          cols: [{ key: 'navegador', head: 'Navegador' }, { key: 'sistema', head: 'Sistema' }, { key: 'vistas', head: 'Vistas', bar: true }],
        },
        {
          title: 'Idioma de su navegador vs. idioma que vieron',
          how: 'Si mucha gente con navegador en inglés ve la versión en español, conviene sugerirles el cambio de idioma.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob18 AS navegador, blob3 AS sitio, ${C} AS vistas ${W} AND blob1 = 'view' GROUP BY navegador, sitio ORDER BY vistas DESC LIMIT 15`,
          cols: [
            { key: 'navegador', head: 'Su navegador', show: lang },
            { key: 'sitio', head: 'Vio el sitio en', show: siteLang },
            { key: 'vistas', head: 'Vistas', bar: true },
          ],
          wide: true,
        },
      ],
    },
    {
      title: '¿Qué hacen dentro del sitio?',
      intro: '«Visita» aquí es una página abierta: lo que pasó desde que se abrió hasta que se cerró.',
      cards: [
        {
          title: 'Secciones que ven y cuánto tiempo',
          how: 'Una sección cuenta como vista si ocupó media pantalla. «Visitas que la vieron» dice hasta dónde llega la gente; los segundos dicen qué les interesa.',
          empty: 'Aparece cuando alguien recorre una página y la cierra o cambia de pestaña.',
          sql: `SELECT blob2 AS pagina, blob11 AS seccion, COUNT(DISTINCT blob15) AS visitas, ${AVG('double1')} / 1000 AS seg, SUM(_sample_interval * double1) / 60000 AS min ${W} AND blob1 = 'section' GROUP BY pagina, seccion ORDER BY pagina, min DESC LIMIT 40`,
          cols: [
            { key: 'pagina', head: 'Página', show: page },
            { key: 'seccion', head: 'Sección', show: zone },
            { key: 'visitas', head: 'Visitas que la vieron', num: true },
            { key: 'seg', head: 'Segundos promedio', bar: true, dec: 0, suffix: ' s' },
            { key: 'min', head: 'Minutos en total', num: true, dec: 1 },
          ],
          wide: true,
        },
        {
          title: 'Hasta dónde bajan',
          how: 'Cuántas visitas llegaron al 25, 50, 75, 90 y 100 % de cada página. Si cae fuerte en un punto, ahí pierdes a la gente.',
          empty: 'Aparece cuando alguien hace scroll y luego cierra la página.',
          sql: `SELECT blob2 AS pagina, blob12 AS hasta, COUNT(DISTINCT blob15) AS visitas ${W} AND blob1 = 'depth' GROUP BY pagina, hasta ORDER BY pagina, toUInt32(hasta)`,
          cols: [
            { key: 'pagina', head: 'Página', show: page },
            { key: 'hasta', head: 'Llegó al', show: (v) => `${v} %` },
            { key: 'visitas', head: 'Visitas', bar: true },
          ],
        },
        {
          title: 'Tiempo activo',
          how: 'Tiempo con la pestaña a la vista (no cuenta si estaba en otra pestaña).',
          empty: 'Aparece cuando alguien cierra la página.',
          sql: `SELECT blob2 AS pagina, COUNT(DISTINCT blob15) AS visitas, ${AVG('double1')} / 1000 AS seg ${W} AND blob1 = 'engaged' GROUP BY pagina ORDER BY visitas DESC`,
          cols: [
            { key: 'pagina', head: 'Página', show: page },
            { key: 'visitas', head: 'Visitas', num: true },
            { key: 'seg', head: 'Promedio', bar: true, suffix: ' s' },
          ],
        },
        {
          title: '¿Usan el menú y la navegación?',
          how: 'Clics agrupados por la parte del sitio donde ocurrieron.',
          empty: 'Aparece con el primer clic.',
          sql: `SELECT blob11 AS zona, ${C} AS clics, COUNT(DISTINCT blob15) AS visitas ${W} AND blob1 = 'click' GROUP BY zona ORDER BY clics DESC LIMIT 20`,
          cols: [{ key: 'zona', head: 'Dónde', show: zone }, { key: 'clics', head: 'Clics', bar: true }, { key: 'visitas', head: 'Visitas distintas', num: true }],
        },
        {
          title: 'Lo más clickeado',
          how: 'Cada enlace o botón tocado. «Personas» evita que una sola persona que da muchos clics infle la lista.',
          empty: 'Aparece con el primer clic.',
          sql: `SELECT blob11 AS zona, blob12 AS elemento, ${C} AS clics, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'click' GROUP BY zona, elemento ORDER BY clics DESC LIMIT 40`,
          cols: [
            { key: 'elemento', head: 'Qué tocaron', show: target },
            { key: 'zona', head: 'Dónde', show: zone },
            { key: 'clics', head: 'Clics', bar: true },
            people,
          ],
          wide: true,
        },
        {
          title: 'Redes sociales y contacto',
          how: 'Clics hacia LinkedIn, GitHub, Instagram y tu correo, y desde qué parte del sitio.',
          empty: 'Aparece cuando alguien abre una red o el correo.',
          sql: `SELECT blob12 AS destino, blob11 AS zona, ${C} AS clics, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'click' AND (startsWith(blob12, 'out:') OR blob12 = 'mail') GROUP BY destino, zona ORDER BY clics DESC LIMIT 20`,
          cols: [{ key: 'destino', head: 'Destino', show: target }, { key: 'zona', head: 'Desde', show: zone }, { key: 'clics', head: 'Clics', bar: true }, people],
          wide: true,
        },
        {
          title: 'Textos que copian',
          how: 'Los primeros 60 caracteres de lo que seleccionan y copian. Si copian tu correo, quizá conviene un botón de «copiar».',
          empty: 'Aparece cuando alguien copia texto.',
          sql: `SELECT blob13 AS texto, blob11 AS zona, ${C} AS veces ${W} AND blob1 = 'copy' GROUP BY texto, zona ORDER BY veces DESC LIMIT 25`,
          cols: [{ key: 'texto', head: 'Texto copiado', show: (v) => `«${v}»` }, { key: 'zona', head: 'Sección', show: zone }, { key: 'veces', head: 'Veces', bar: true }],
          wide: true,
        },
        {
          title: 'Detalles y juegos',
          how: 'Corazones dejados y uso de los detalles interactivos (stickers, lámpara, borrador…).',
          empty: 'Aparece cuando alguien deja un corazón o juega con un detalle.',
          sql: `SELECT blob1 AS tipo, blob12 AS que, ${C} AS veces, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 IN ('play', 'heart') GROUP BY tipo, que ORDER BY veces DESC`,
          cols: [
            {
              key: 'que',
              head: 'Qué',
              show: (v, r) =>
                r.tipo === 'heart' ? '❤️ Dejó un corazón' : ({ sticker: 'Movió stickers', lamp: 'Prendió la lámpara', erased: 'Usó el borrador' } as Record<string, string>)[String(v)] ?? String(v),
            },
            { key: 'veces', head: 'Veces', bar: true },
            people,
          ],
        },
      ],
    },
    {
      title: 'Tema y accesibilidad',
      intro: 'Qué modo prefieren y qué ajustes de accesibilidad usan de verdad.',
      cards: [
        {
          title: 'Tema con el que ven el sitio',
          how: 'El tema activo al abrir cada página.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob4 AS tema, ${C} AS vistas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY tema ORDER BY vistas DESC`,
          cols: [{ key: 'tema', head: 'Tema', show: (v) => THEMES[String(v)] ?? String(v) }, { key: 'vistas', head: 'Vistas', bar: true }, people],
        },
        {
          title: 'Cambios de tema',
          how: 'Cuántas veces alguien tocó el interruptor de tema, y hacia cuál.',
          empty: 'Aparece cuando alguien cambia el tema.',
          sql: `SELECT blob12 AS a, ${C} AS veces, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'theme' GROUP BY a ORDER BY veces DESC`,
          cols: [{ key: 'a', head: 'Cambió a', show: (v) => THEMES[String(v)] ?? String(v) }, { key: 'veces', head: 'Veces', bar: true }, people],
        },
        {
          title: 'Preferencias de su sistema',
          how: 'Lo que su teléfono o computadora pide a todas las páginas: modo oscuro, menos movimiento, más contraste.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob17 AS sistema, ${C} AS vistas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY sistema ORDER BY vistas DESC LIMIT 12`,
          cols: [{ key: 'sistema', head: 'Su sistema', show: systemSnap }, { key: 'vistas', head: 'Vistas', bar: true }, people],
          wide: true,
        },
        {
          title: 'Ajustes de accesibilidad que cambian',
          how: 'Cada cambio hecho en el panel de accesibilidad.',
          empty: 'Aparece cuando alguien cambia un ajuste del panel.',
          sql: `SELECT blob12 AS ajuste, blob13 AS valor, ${C} AS veces, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'pref' GROUP BY ajuste, valor ORDER BY veces DESC LIMIT 20`,
          cols: [
            { key: 'ajuste', head: 'Ajuste', show: (v) => PREF_NAMES[String(v)] ?? String(v) },
            { key: 'valor', head: 'Lo dejó en', show: (v, r) => prefValue(r.ajuste, v) },
            { key: 'veces', head: 'Veces', bar: true },
            people,
          ],
        },
        {
          title: 'Con qué ajustes navegan',
          how: 'Cómo estaban los ajustes al abrir cada página. «Todo por defecto» es lo normal.',
          empty: 'Se llena con cada visita.',
          sql: `SELECT blob16 AS ajustes, ${C} AS vistas, COUNT(DISTINCT blob14) AS personas ${W} AND blob1 = 'view' GROUP BY ajustes ORDER BY vistas DESC LIMIT 12`,
          cols: [{ key: 'ajustes', head: 'Ajustes', show: prefsSnap }, { key: 'vistas', head: 'Vistas', bar: true }, people],
          wide: true,
        },
      ],
    },
    {
      title: '¿Funciona bien?',
      intro: 'Velocidad real medida en los aparatos de la gente, errores y partes que confunden.',
      cards: [
        {
          title: 'Velocidad (Core Web Vitals)',
          how: 'p75 = el 75 % de las visitas fue igual o más rápido que esto. Verde = bueno, amarillo = mejorable, rojo = lento (umbrales de Google).',
          empty: 'Aparece cuando alguien cierra una página.',
          sql: `SELECT blob12 AS metrica, blob7 AS dispositivo, quantileExactWeighted(0.75)(double1, _sample_interval) AS p75, ${C} AS muestras ${W} AND blob1 = 'vital' GROUP BY metrica, dispositivo ORDER BY metrica, dispositivo`,
          cols: [],
          wide: true,
          vitals: true,
        },
        {
          title: 'Clics de frustración',
          how: 'Tres clics seguidos en algo que no responde. Si algo aparece aquí, la gente cree que es un botón: hazlo botón o que deje de parecerlo.',
          empty: 'Ojalá siga vacío.',
          sql: `SELECT blob11 AS zona, blob12 AS elemento, blob13 AS texto, ${C} AS veces ${W} AND blob1 = 'rage' GROUP BY zona, elemento, texto ORDER BY veces DESC LIMIT 15`,
          cols: [
            { key: 'texto', head: 'Texto del elemento', show: (v) => (v ? `«${v}»` : '—') },
            { key: 'elemento', head: 'Elemento' },
            { key: 'zona', head: 'Dónde', show: zone },
            { key: 'veces', head: 'Veces', bar: true },
          ],
          wide: true,
        },
        {
          title: 'Errores de JavaScript',
          how: 'Errores que ocurrieron en el navegador de alguien. Un error repetido en un navegador concreto es un bug que arreglar.',
          empty: 'Ojalá siga vacío.',
          sql: `SELECT blob12 AS mensaje, blob13 AS archivo, blob8 AS navegador, ${C} AS veces ${W} AND blob1 = 'error' GROUP BY mensaje, archivo, navegador ORDER BY veces DESC LIMIT 15`,
          cols: [{ key: 'mensaje', head: 'Mensaje' }, { key: 'archivo', head: 'Archivo' }, { key: 'navegador', head: 'Navegador' }, { key: 'veces', head: 'Veces', bar: true }],
          wide: true,
        },
      ],
    },
  ];
}

// ------------------------------------------------------------------ Pintar
const cellNum = (v: number, c: Col) => {
  const dec = c.dec ?? (v < 10 && v % 1 ? 1 : 0);
  return `${fmt(v, dec)}${c.suffix ?? ''}`;
};

function tableHtml(card: Card, rows: Row[]): string {
  const barCol = card.cols.find((c) => c.bar)?.key;
  const max = barCol ? Math.max(...rows.map((r) => n(r[barCol])), 1) : 1;
  const th = card.cols.map((c) => `<th${c.bar || c.num ? ' class="num"' : ''}>${esc(c.head)}</th>`).join('');
  const tr = rows
    .map((r) => {
      const tds = card.cols
        .map((c) => {
          const v = r[c.key];
          if (c.bar) {
            const val = n(v);
            return `<td class="num bar"><span style="--w:${((val / max) * 100).toFixed(1)}%"></span><b>${cellNum(val, c)}</b></td>`;
          }
          if (c.num) return `<td class="num">${cellNum(n(v), c)}</td>`;
          return `<td>${esc(c.show ? c.show(v, r) : v) || '<i>—</i>'}</td>`;
        })
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');
  return `<div class="scroll"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

function daysHtml(rows: Row[]): string {
  const max = Math.max(...rows.map((r) => n(r.visitas)), 1);
  const bars = rows
    .map((r) => {
      const d = new Date(String(r.dia).replace(' ', 'T') + 'Z');
      const label = Number.isNaN(d.getTime()) ? String(r.dia).slice(5, 10) : d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      const h = Math.max(3, (n(r.visitas) / max) * 100);
      return `<li title="${esc(label)}: ${fmt(n(r.visitas))} páginas vistas, ${fmt(n(r.personas))} personas"><b>${fmt(n(r.visitas))}</b><span style="--h:${h.toFixed(1)}%"></span><small>${esc(label)}</small><em>${fmt(n(r.personas))} 👤</em></li>`;
    })
    .join('');
  return `<ol class="days">${bars}</ol>`;
}

function vitalsHtml(rows: Row[]): string {
  const cards = rows
    .map((r) => {
      const meta = VITALS[String(r.metrica)];
      if (!meta) return '';
      const v = n(r.p75);
      const state = v <= meta.good ? 'good' : v <= meta.poor ? 'mid' : 'bad';
      const word = { good: 'Bueno', mid: 'Mejorable', bad: 'Lento' }[state];
      const shown = meta.unit ? `${fmt(v)} ${meta.unit}` : fmt(v, 3);
      return `<div class="vital ${state}"><span class="dot" aria-hidden="true"></span><div><b>${esc(meta.name)}</b><small>${esc(DEVICES[String(r.dispositivo)] ?? r.dispositivo)} · ${esc(meta.what)}</small></div><strong>${esc(shown)}</strong><em>${word} · meta ≤ ${meta.unit ? fmt(meta.good) + ' ' + meta.unit : meta.good} · ${fmt(n(r.muestras))} muestras</em></div>`;
    })
    .join('');
  return `<div class="vitals">${cards}</div>`;
}

function cardHtml(card: Card, rows: Row[] | Error): string {
  const head = `<h3>${esc(card.title)}</h3><p class="how">${esc(card.how)}</p>`;
  let body: string;
  if (rows instanceof Error) body = `<p class="err">No se pudo consultar: ${esc(rows.message)}</p>`;
  else if (!rows.length) body = `<p class="empty">Todavía sin datos. ${esc(card.empty)}</p>`;
  else if (card.chart === 'days') body = daysHtml(rows);
  else if (card.vitals) body = vitalsHtml(rows);
  else body = tableHtml(card, rows);
  return `<section class="card${card.wide ? ' wide' : ''}">${head}${body}</section>`;
}

/** Indicadores de arriba, cada uno con su explicación. */
async function kpis(env: PanelEnv, range: string): Promise<{ html: string; views: number }> {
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
    one(`SELECT COUNT(DISTINCT blob15) ${W} AND blob1 = 'click' AND blob11 IN ('nav-links', 'menu', 'menu-links', 'foot-tabs')`),
    one(`SELECT COUNT(DISTINCT blob15) ${W} AND blob1 = 'click' AND blob11 = 'panel'`),
    one(`SELECT SUM(_sample_interval) ${W} AND blob1 = 'view' AND blob4 = 'soul'`),
    one(`SELECT SUM(_sample_interval) ${W} AND blob1 = 'view' AND startsWith(blob17, 'dark')`),
    one(`SELECT SUM(_sample_interval * double1) / SUM(_sample_interval) / 1000 ${W} AND blob1 = 'engaged'`),
    one(`SELECT COUNT(DISTINCT blob14) ${W} AND blob1 = 'click' AND (startsWith(blob12, 'out:') OR blob12 = 'mail')`),
  ]);
  const ok = (v: number) => Number.isFinite(v);
  const pct = (a: number, b: number) => (b > 0 && ok(a) ? `${fmt((a / b) * 100)} %` : '—');
  const tile = (value: string, label: string, hint: string) =>
    `<div class="kpi"><b>${esc(value)}</b><span>${esc(label)}</span><small>${esc(hint)}</small></div>`;
  const html = [
    tile(ok(views) ? fmt(views) : '—', 'Páginas vistas', 'Cada vez que se abrió una página.'),
    tile(ok(people) ? fmt(people) : '—', 'Personas', 'Visitantes distintos por día, sumados (la misma persona en 2 días cuenta 2).'),
    tile(ok(engaged) && engaged > 0 ? `${fmt(engaged)} s` : '—', 'Tiempo activo', 'Promedio por página, solo con la pestaña a la vista.'),
    tile(pct(navVisits, visits), 'Usan la navegación', 'De las visitas a la portada, cuántas tocaron el menú o la barra.'),
    tile(pct(panelVisits, visits), 'Usan accesibilidad', 'De las visitas a la portada, cuántas tocaron algo del panel.'),
    tile(pct(soul, views), 'Ven en ALMA', `Tema oscuro del sitio. Su sistema en oscuro: ${pct(darkSys, views)}.`),
    tile(pct(social, people), 'Van a redes o correo', 'De las personas, cuántas abrieron LinkedIn, GitHub, Instagram o el correo.'),
  ].join('');
  return { html, views: ok(views) ? views : 0 };
}

const CSS = `
:root{color-scheme:light dark;--bg:#e9e3d3;--card:#f4efe2;--ink:#1b1a18;--mut:#5b544c;--acc:#2f5da8;--bar:#2f5da8;--line:#1b1a18;--soft:#d9d2c1;
--good:#2e7d4f;--mid:#b7791f;--bad:#c0392b;--shadow:4px 4px 0 #1b1a18}
@media (prefers-color-scheme:dark){:root{--bg:#1a1614;--card:#2a2524;--ink:#ede6d3;--mut:#b8ae9c;--acc:#e2b23c;--bar:#e2b23c;--line:#ede6d3;--soft:#3a3432;
--good:#5cc98a;--mid:#f0b54a;--bad:#ff7a6b;--shadow:4px 4px 0 #000}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 ui-rounded,"Segoe UI",system-ui,sans-serif}
.wrap{max-width:1280px;margin:0 auto;padding:clamp(16px,3vw,36px)}
header{display:flex;flex-wrap:wrap;gap:14px 24px;align-items:end;justify-content:space-between;margin-bottom:18px}
h1{margin:0;font-size:clamp(26px,4vw,38px);font-weight:900;letter-spacing:-.02em;line-height:1}
h1 small{display:block;margin-top:6px;font-size:15px;font-weight:500;letter-spacing:0;color:var(--mut)}
nav{display:flex;gap:6px;flex-wrap:wrap}nav a{padding:8px 14px;border:2px solid var(--line);border-radius:999px;color:inherit;text-decoration:none;font-weight:700;background:var(--card)}
nav a[aria-current]{background:var(--ink);color:var(--bg)}
.banner{margin:0 0 18px;padding:14px 18px;border:2px dashed var(--line);border-radius:14px;background:var(--card)}
.banner b{display:block;margin-bottom:2px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-bottom:34px}
.kpi{background:var(--card);border:2px solid var(--line);border-radius:16px;padding:14px 16px;box-shadow:var(--shadow)}
.kpi b{display:block;font-size:32px;font-weight:900;line-height:1.1;color:var(--acc)}.kpi span{display:block;font-weight:800;margin-top:2px}
.kpi small{display:block;margin-top:4px;color:var(--mut);font-size:13px;line-height:1.35}
.group{margin:0 0 36px}.group>h2{margin:0;font-size:clamp(21px,2.6vw,27px);font-weight:900;letter-spacing:-.01em}
.group>p{margin:4px 0 14px;color:var(--mut);max-width:75ch}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:16px}
.card{background:var(--card);border:2px solid var(--line);border-radius:16px;padding:16px 18px;min-width:0;box-shadow:var(--shadow)}.card.wide{grid-column:1/-1}
h3{margin:0 0 4px;font-size:18px;font-weight:800}.how{margin:0 0 12px;color:var(--mut);font-size:14px;line-height:1.45}
.empty{margin:0;padding:12px 14px;border-radius:10px;background:var(--soft);color:var(--mut);font-size:14px}.err{color:var(--bad)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:15px}
th,td{padding:7px 8px;border-bottom:1px solid var(--soft);text-align:left;vertical-align:top}
th{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--mut);border-bottom:2px solid var(--line)}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
td.bar{position:relative;min-width:130px}td.bar span{position:absolute;inset:5px auto 5px 0;width:var(--w);background:var(--bar);opacity:.28;border-radius:5px}
td.bar b{position:relative}i{color:var(--mut)}
.days{display:flex;gap:6px;align-items:stretch;height:230px;margin:0;padding:0;list-style:none;overflow-x:auto}
.days li{flex:1 0 34px;display:grid;grid-template-rows:auto 1fr auto auto;justify-items:center;gap:3px;min-width:34px}
.days li b{font-size:13px}.days li span{align-self:end;width:70%;height:var(--h);background:var(--bar);border:2px solid var(--line);border-radius:6px 6px 2px 2px}
.days small{font-size:12px;color:var(--mut);white-space:nowrap}.days em{font-style:normal;font-size:11px;color:var(--mut);white-space:nowrap}
.vitals{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:10px}
.vital{display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:center;padding:10px 12px;border-radius:12px;background:var(--soft)}
.vital .dot{width:14px;height:14px;border-radius:50%;border:2px solid var(--line)}.vital.good .dot{background:var(--good)}.vital.mid .dot{background:var(--mid)}.vital.bad .dot{background:var(--bad)}
.vital b{display:block;font-size:14px}.vital small{display:block;color:var(--mut);font-size:12px}.vital strong{font-size:20px}
.vital em{grid-column:2/-1;font-style:normal;font-size:12px;color:var(--mut)}
details{background:var(--card);border:2px solid var(--line);border-radius:16px;padding:14px 18px;box-shadow:var(--shadow)}
summary{cursor:pointer;font-weight:800;font-size:18px}details dl{display:grid;grid-template-columns:minmax(120px,max-content) 1fr;gap:6px 16px;margin:12px 0 0}
dt{font-weight:700}dd{margin:0;color:var(--mut)}footer{margin-top:22px;color:var(--mut);font-size:14px}
a{color:var(--acc)}`;

const GLOSSARY: [string, string][] = [
  ['Página vista', 'Cada vez que alguien abre una página del sitio (recargar también cuenta).'],
  ['Persona', 'Un visitante distinto en un mismo día. No se puede saber si regresa otro día: es a propósito, por privacidad.'],
  ['Visita', 'Todo lo que pasó en una página abierta, desde que se abre hasta que se cierra.'],
  ['Tiempo activo', 'Segundos con la pestaña a la vista. Si cambia de pestaña, deja de contar.'],
  ['Sección vista', 'Una parte de la página que ocupó al menos media pantalla.'],
  ['Origen «Directo»', 'Sin sitio previo: escribieron la dirección, venían de una app (WhatsApp, Discord) o de un PDF.'],
  ['?ref=', 'Agrega ?ref=cv (o ?ref=linkedin-perfil, etc.) a tus enlaces y aparecerán como «Campaña o enlace marcado».'],
  ['p75', 'El valor por debajo del cual queda el 75 % de las visitas. Es lo que Google usa para calificar la velocidad.'],
  ['Clic de frustración', 'Tres clics rápidos en el mismo punto sobre algo que no es un botón ni un enlace.'],
  ['Tus visitas', 'No cuentan en los navegadores donde abriste macb-portfolio.itsmacb-dev.workers.dev/?yo=1 (con ?yo=0 vuelven a contar).'],
  ['Retraso', 'Los datos tardan alrededor de un minuto en aparecer. Se borran solos a los 3 meses.'],
];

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
  const list = groups(range);
  const cards = list.flatMap((g) => g.cards);
  const [top, ...results] = await Promise.all([
    kpis(env, range),
    ...cards.map((c) => sql(env, c.sql).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))),
  ]);
  let i = 0;
  const body = list
    .map(
      (g) =>
        `<section class="group"><h2>${esc(g.title)}</h2><p>${esc(g.intro)}</p><div class="grid">${g.cards
          .map((c) => cardHtml(c, results[i++] as Row[] | Error))
          .join('')}</div></section>`,
    )
    .join('');
  const rangeName = days === 1 ? 'las últimas 24 horas' : `los últimos ${days} días`;
  const nav = [1, 7, 30, 90]
    .map((d) => `<a href="?d=${d}"${d === days ? ' aria-current="page"' : ''}>${d === 1 ? '24 h' : `${d} días`}</a>`)
    .join('');
  const banner =
    top.views === 0
      ? `<p class="banner"><b>Todavía no hay visitas en ${esc(rangeName)}.</b>Es normal justo después de desplegar: los datos tardan ~1 minuto en llegar y tus propias visitas no cuentan si abriste <code>?yo=1</code>. Para probar, abre el sitio desde otro navegador o en modo incógnito.</p>`
      : '';
  const now = new Date().toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' });
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Panel · MacB</title><style>${CSS}</style></head><body><div class="wrap">
<header><h1>Panel de MacB<small>Cómo usan macb-portfolio.itsmacb-dev.workers.dev en ${esc(rangeName)} · actualizado ${esc(now)}</small></h1><nav aria-label="Rango de días">${nav}</nav></header>
${banner}<div class="kpis">${top.html}</div>${body}
<details><summary>¿Qué significa cada término?</summary><dl>${GLOSSARY.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl></details>
<footer>Datos anónimos de Workers Analytics Engine, sin cookies. A mucho volumen Cloudflare muestrea (los números se vuelven estimaciones). Se guardan 3 meses.</footer>
</div></body></html>`;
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
