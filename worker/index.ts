// Worker del sitio: sirve `dist/` tal cual y responde tres rutas propias:
// /api/hearts (el contador universal de corazones del footer), /api/e (la medición anónima, ver
// analytics.ts) y /panel (el tablero privado de esa medición, ver panel.ts).
//
// GET  /api/hearts → { count }           (el navegador lo pide una vez al acercarse al footer)
// POST /api/hearts → { count, counted }  (un corazón; `counted` es false si ya se contó)
//
// Antispam, en capas:
// 1. El navegador manda un corazón una sola vez (lo recuerda en localStorage) y no reintenta.
// 2. Solo se aceptan POST del propio sitio (cabecera Origin) con el cuerpo esperado.
// 3. Cada conexión cuenta un corazón por día: se guarda una huella SHA-256 de IP + navegador +
//    fecha + sal. Cambia cada día, no se puede revertir a la IP y se borra a las 24 horas.
// 4. Más de 6 intentos por minuto desde la misma huella responden 429 sin tocar el contador.
// Todo vive en un Durable Object con SQLite: una sola instancia, escrituras en orden, sin
// carreras entre peticiones simultáneas.
import { DurableObject } from 'cloudflare:workers';
import { collect } from './analytics';
import { panel, type PanelEnv } from './panel';

interface Env extends PanelEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  HEARTS: DurableObjectNamespace<Hearts>;
  /** Opcional (secreto de Cloudflare). Sin él se usa una sal fija. */
  HEART_SALT?: string;
  /** Workers Analytics Engine (dataset `macb_events`). Sin él la medición se descarta en silencio. */
  EVENTS?: AnalyticsEngineDataset;
}

const DAY = 24 * 60 * 60 * 1000;
const BURST_WINDOW = 60 * 1000;
const BURST_MAX = 6;
const ALLOWED_ORIGINS = new Set(['https://itsmacb.dev', 'https://www.itsmacb.dev']);
/** En `wrangler dev` el propio Worker corre en localhost: solo ahí se acepta un origen local. */
const allowedOrigin = (origin: string, self: URL) =>
  ALLOWED_ORIGINS.has(origin) || (self.hostname === 'localhost' && origin === self.origin);

export class Hearts extends DurableObject<Env> {
  /** Intentos recientes por huella (en memoria: si el objeto se duerme, el límite se reinicia). */
  private recent = new Map<string, number[]>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(
        'CREATE TABLE IF NOT EXISTS total (id INTEGER PRIMARY KEY CHECK (id = 1), n INTEGER NOT NULL)',
      );
      this.ctx.storage.sql.exec('INSERT OR IGNORE INTO total (id, n) VALUES (1, 0)');
      this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS seen (k TEXT PRIMARY KEY, at INTEGER NOT NULL)');
      this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS salt (day TEXT PRIMARY KEY, v TEXT NOT NULL)');
    });
  }

  /** Clave aleatoria del día para el identificador de la medición. La de ayer se borra: no se puede rehacer. */
  salt(day: string): string {
    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM salt WHERE day != ?', day);
    const row = sql.exec<{ v: string }>('SELECT v FROM salt WHERE day = ?', day).toArray()[0];
    if (row) return row.v;
    const v = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    sql.exec('INSERT INTO salt (day, v) VALUES (?, ?)', day, v);
    return v;
  }

  count(): number {
    return this.ctx.storage.sql.exec<{ n: number }>('SELECT n FROM total WHERE id = 1').one().n;
  }

  /** Suma un corazón si la huella no se contó hoy. `limited` si superó el límite por minuto. */
  like(key: string): { count: number; counted: boolean; limited: boolean } {
    const now = Date.now();
    const hits = (this.recent.get(key) ?? []).filter((t) => now - t < BURST_WINDOW);
    hits.push(now);
    this.recent.set(key, hits);
    if (this.recent.size > 5000) this.recent.clear();
    if (hits.length > BURST_MAX) return { count: this.count(), counted: false, limited: true };

    const sql = this.ctx.storage.sql;
    sql.exec('DELETE FROM seen WHERE at < ?', now - DAY);
    const already = sql.exec('SELECT 1 FROM seen WHERE k = ?', key).toArray().length > 0;
    if (already) return { count: this.count(), counted: false, limited: false };
    sql.exec('INSERT INTO seen (k, at) VALUES (?, ?)', key, now);
    sql.exec('UPDATE total SET n = n + 1 WHERE id = 1');
    return { count: this.count(), counted: true, limited: false };
  }
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });

async function fingerprint(request: Request, salt: string): Promise<string> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const ua = (request.headers.get('User-Agent') ?? '').slice(0, 200);
  const day = new Date().toISOString().slice(0, 10);
  const data = new TextEncoder().encode(`${ip}|${ua}|${day}|${salt}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hearts(request: Request, env: Env): Promise<Response> {
  const stub = env.HEARTS.get(env.HEARTS.idFromName('global'));
  if (request.method === 'GET') return json({ count: await stub.count() });
  if (request.method !== 'POST') return json({ error: 'method' }, 405, { Allow: 'GET, POST' });

  const origin = request.headers.get('Origin');
  if (!origin || !allowedOrigin(origin, new URL(request.url))) return json({ error: 'origin' }, 403);
  if (!(request.headers.get('Content-Type') ?? '').includes('application/json')) return json({ error: 'type' }, 415);
  const body = await request.text();
  if (body.length > 64) return json({ error: 'size' }, 413);
  try {
    if ((JSON.parse(body) as { heart?: unknown }).heart !== 1) return json({ error: 'body' }, 400);
  } catch {
    return json({ error: 'body' }, 400);
  }

  const key = await fingerprint(request, env.HEART_SALT ?? 'macb-hearts-v1');
  const r = await stub.like(key);
  if (r.limited) return json({ count: r.count, counted: false }, 429, { 'Retry-After': '60' });
  return json({ count: r.count, counted: r.counted });
}

/** La clave del día se pide al Durable Object una vez por día y por instancia del Worker. */
let saltCache = { day: '', v: '' };
async function dailySalt(env: Env): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  if (saltCache.day !== day) {
    const stub = env.HEARTS.get(env.HEARTS.idFromName('global'));
    saltCache = { day, v: await stub.salt(day) };
  }
  return saltCache.v;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/hearts') return hearts(request, env);
    if (url.pathname === '/api/e')
      return collect(request, env.EVENTS, {
        allowed: (origin) => allowedOrigin(origin, url),
        salt: () => dailySalt(env),
      });
    if (url.pathname === '/panel' || url.pathname === '/panel/') return panel(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
