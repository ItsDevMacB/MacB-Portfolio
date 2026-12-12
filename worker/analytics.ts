// POST /api/e: recibe los lotes de src/scripts/lib/track.ts y los guarda en Workers Analytics Engine
// (dataset `macb_events`, 3 meses de retención, gratis hasta 100 000 puntos al día).
//
// Privacidad (lo mismo que dice /privacidad/):
// - La IP solo se usa en el momento: Cloudflare da país, región y red (request.cf) y se calcula un
//   identificador diario = SHA-256(clave del día + IP + navegador). La clave es aleatoria, vive en el
//   Durable Object y se destruye a las 24 h: el identificador no se puede revertir ni unir entre días.
// - Se ignora a quien manda Global Privacy Control o Do Not Track y a los bots conocidos.
//
// Columnas de cada punto (las consultas del panel dependen de este orden):
//  blob1 tipo · blob2 ruta · blob3 idioma del sitio · blob4 tema · blob5 país · blob6 región · blob7 dispositivo
//  blob8 navegador · blob9 sistema · blob10 origen · blob11 zona · blob12 objetivo · blob13 detalle
//  blob14 visitante del día · blob15 id de la página cargada · blob16 ajustes · blob17 preferencias del sistema
//  blob18 idioma del navegador · blob19 red / proveedor · blob20 tipo de navegación
//  double1 valor · double2 ancho · double3 alto · double4 densidad · double5 segundos desde la carga
//  index1 tipo

const TYPES = new Set([
  'view',
  'click',
  'rage',
  'copy',
  'theme',
  'pref',
  'heart',
  'play',
  'section',
  'depth',
  'engaged',
  'vital',
  'error',
]);
const BOT =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|python|curl|wget|playwright|puppeteer|phantom|httpclient|monitor|scan/i;
const MAX_BODY = 16 * 1024;
const MAX_EVENTS = 40;

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : 0;

/** Navegador, sistema y tipo de dispositivo en grueso (sin versión): suficiente para estadísticas. */
export function uaInfo(ua: string) {
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /CriOS|Chrome\//.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : 'Otro';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Android/.test(ua)
          ? 'Android'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'Otro';
  const device = /iPad|Tablet|Android(?!.*Mobile)/.test(ua) ? 'tablet' : /Mobi|iPhone/.test(ua) ? 'mobile' : 'desktop';
  return { browser, os, device };
}

async function visitorId(salt: string, ip: string, ua: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}|${ip}|${ua}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface Batch {
  id?: unknown;
  p?: unknown;
  l?: unknown;
  t?: unknown;
  s?: unknown;
  n?: unknown;
  w?: unknown;
  h?: unknown;
  d?: unknown;
  dv?: unknown;
  bl?: unknown;
  pf?: unknown;
  sy?: unknown;
  e?: unknown;
}

const noContent = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export async function collect(
  request: Request,
  dataset: AnalyticsEngineDataset | undefined,
  opts: { allowed: (origin: string) => boolean; salt: () => Promise<string> },
): Promise<Response> {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const origin = request.headers.get('Origin');
  if (!origin || !opts.allowed(origin)) return new Response(null, { status: 403 });
  const ua = request.headers.get('User-Agent') ?? '';
  // Sin medición: el navegador pidió no ser rastreado, es un bot o no hay dónde guardar.
  if (request.headers.get('Sec-GPC') === '1' || request.headers.get('DNT') === '1' || BOT.test(ua) || !dataset)
    return noContent();
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY) return new Response(null, { status: 413 });
  const text = await request.text();
  if (text.length > MAX_BODY) return new Response(null, { status: 413 });

  let b: Batch;
  try {
    b = JSON.parse(text) as Batch;
  } catch {
    return new Response(null, { status: 400 });
  }
  const path = str(b.p, 80);
  if (!path.startsWith('/') || !Array.isArray(b.e)) return new Response(null, { status: 400 });

  const cf = (request.cf ?? {}) as IncomingRequestCfProperties;
  const info = uaInfo(ua);
  const dv = str(b.dv, 10);
  const ip = request.headers.get('CF-Connecting-IP') ?? '';
  const visitor = await visitorId(await opts.salt(), ip, ua.slice(0, 300));

  const base = [
    path,
    str(b.l, 8),
    b.t === 'soul' ? 'soul' : 'mind',
    str(cf.country, 4) || 'XX',
    str(cf.regionCode, 12) || str(cf.region, 40),
    ['mobile', 'tablet', 'desktop'].includes(dv) ? dv : info.device,
    info.browser,
    info.os,
    str(b.s, 60) || 'direct',
  ];
  const tail = [
    visitor,
    str(b.id, 24),
    str(b.pf, 80),
    str(b.sy, 40),
    str(b.bl, 16),
    str(cf.asOrganization, 60),
    str(b.n, 16),
  ];
  const w = num(b.w, 0, 10000);
  const h = num(b.h, 0, 10000);
  const d = num(b.d, 0, 10);

  for (const raw of (b.e as unknown[]).slice(0, MAX_EVENTS)) {
    if (!Array.isArray(raw)) continue;
    const [type, zone, target, detail, value, at] = raw as unknown[];
    if (typeof type !== 'string' || !TYPES.has(type)) continue;
    dataset.writeDataPoint({
      indexes: [type],
      blobs: [type, ...base, str(zone, 40), str(target, 80), str(detail, 80), ...tail],
      doubles: [num(value, -1e7, 1e7), w, h, d, num(at, 0, 86400)],
    });
  }
  return noContent();
}
