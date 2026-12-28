// Medición anónima del sitio, sin cookies (lo que se mide y por qué está en /privacidad/).
//
// - Los eventos se juntan en memoria y salen en lotes con navigator.sendBeacon a /api/e (worker/index.ts),
//   que les agrega país, región y red, y los guarda 3 meses en Workers Analytics Engine.
// - Nada se guarda en el equipo para rastrear: el id de cada página cargada vive solo en memoria.
// - No mide si el navegador manda Global Privacy Control o Do Not Track, si la persona lo apagó en
//   /privacidad/ (`macb:noTrack`), en navegadores automatizados ni fuera del sitio publicado.
//   `?yo=1` apaga la medición en el navegador de Mac; `?yo=0` la vuelve a encender.
// - `localStorage['macb:trackDebug']=true` imprime los lotes en la consola en vez de mandarlos (sirve en local).
import { loadPrefs, loadTheme } from './prefs';
import { load, save } from './storage';

type Ev = [type: string, zone: string, target: string, detail: string, value: number, at: number];

const ENDPOINT = '/api/e';
const MAX_QUEUE = 25;
const FLUSH_MS = 15000;
const PROD = location.hostname === 'macb-portfolio.itsmacb-dev.workers.dev';

const nav = navigator as Navigator & { globalPrivacyControl?: boolean; webdriver?: boolean };

/** El navegador pidió no ser rastreado (GPC o DNT). */
export const browserOptOut = (): boolean => nav.globalPrivacyControl === true || nav.doNotTrack === '1';
/** La persona apagó la medición en /privacidad/ (o es Mac con `?yo=1`). */
export const trackingOptedOut = (): boolean => load<boolean>('noTrack', false) === true;
export function setTrackingOptOut(off: boolean): void {
  save('noTrack', off);
  if (off) queue = [];
  else start();
}

const q = new URLSearchParams(location.search);
if (q.get('yo') === '1') save('noTrack', true);
else if (q.get('yo') === '0') save('noTrack', false);

const debug = () => load<boolean>('trackDebug', false) === true;
const active = () => !browserOptOut() && !trackingOptedOut() && !nav.webdriver && (PROD || debug());

const t0 = performance.now();
const viewId = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
let queue: Ev[] = [];
let timer = 0;

const media = (s: string) => {
  try {
    return matchMedia(s).matches;
  } catch {
    return false;
  }
};
const clip = (s: string | null | undefined, n = 80) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const secs = () => Math.round((performance.now() - t0) / 100) / 10;

function push(type: string, zone = '', target = '', detail = '', value = 0) {
  if (!active()) return;
  queue.push([type, clip(zone, 40), clip(target, 80), clip(detail, 80), Number.isFinite(value) ? value : 0, secs()]);
  if (queue.length >= MAX_QUEUE) flushNow();
  else if (!timer) timer = window.setTimeout(flushNow, FLUSH_MS);
}

/** Otros módulos pueden registrar algo puntual: `track('splash', '', 'skip', '', ms)`. */
export const track = push;

// ------------------------------------------------------------------ Contexto de cada lote
function source(): string {
  const utm = q.get('utm_source') || q.get('ref') || q.get('src');
  if (utm) return 'utm:' + clip(utm, 40).toLowerCase();
  if (!document.referrer) return 'direct';
  try {
    const host = new URL(document.referrer).hostname.replace(/^www\./, '');
    if (host === location.hostname.replace(/^www\./, '')) return 'internal';
    return /(^|\.)google\./.test(host) ? 'google' : host;
  } catch {
    return 'other';
  }
}
const SOURCE = source();
const NAV_TYPE = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type ?? '';

function device(): string {
  const coarse = media('(pointer: coarse)');
  if (!coarse) return 'desktop';
  return Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'mobile';
}
function prefsSnap(): string {
  const p = loadPrefs();
  const custom = load<object | null>('prefs', null) ? 1 : 0;
  return `hc${+p.hc} m:${p.motion} k${p.scale} tx${+p.textures} sb${+p.classicSb} lg${+p.legible} fx${+p.cursorFx} snd${+p.sound} cu${custom}`;
}
function systemSnap(): string {
  const scheme = media('(prefers-color-scheme: dark)') ? 'dark' : 'light';
  const fc = media('(forced-colors: active)') ? ' fc1' : '';
  return `${scheme} rm${+media('(prefers-reduced-motion: reduce)')} pc${+media('(prefers-contrast: more)')}${fc} ${media('(pointer: coarse)') ? 'touch' : 'mouse'}`;
}
const theme = () => (document.querySelector('.t-soul') ? 'soul' : loadTheme());

function flushNow() {
  window.clearTimeout(timer);
  timer = 0;
  if (!queue.length) return;
  const e = queue;
  queue = [];
  if (!active()) return;
  const body = JSON.stringify({
    v: 1,
    id: viewId,
    p: location.pathname,
    l: document.documentElement.lang || '',
    t: theme(),
    s: SOURCE,
    n: NAV_TYPE,
    w: innerWidth,
    h: innerHeight,
    d: Math.round(devicePixelRatio * 100) / 100,
    dv: device(),
    bl: navigator.language || '',
    pf: prefsSnap(),
    sy: systemSnap(),
    e,
  });
  if (!PROD) {
    console.debug('[track]', JSON.parse(body));
    return;
  }
  const blob = new Blob([body], { type: 'text/plain' });
  if (!navigator.sendBeacon?.(ENDPOINT, blob)) {
    fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(
      () => {},
    );
  }
}

// ------------------------------------------------------------------ Zonas: en qué parte de la página pasó
/** Nombre estable (igual en ES y EN): data-zone, o la clase de la sección / nav / diálogo más cercano. */
function zoneOf(node: Node | null): string {
  let el = node instanceof Element ? node : (node?.parentElement ?? null);
  let section = '';
  while (el && el !== document.body) {
    if (el instanceof HTMLElement && el.dataset.zone) return el.dataset.zone;
    const tag = el.tagName;
    if (tag === 'NAV' || tag === 'DIALOG' || tag === 'HEADER') return el.classList[0] ?? tag.toLowerCase();
    if (tag === 'SECTION' || tag === 'FOOTER' || tag === 'ARTICLE') section = el.classList[0] ?? tag.toLowerCase();
    el = el.parentElement;
  }
  return section || 'page';
}

function targetOf(el: Element): string {
  if (el instanceof HTMLElement && el.dataset.track) return el.dataset.track;
  if (el instanceof HTMLAnchorElement && el.href) {
    const href = el.getAttribute('href') ?? '';
    if (href.startsWith('mailto:')) return 'mail';
    if (href.startsWith('tel:')) return 'tel';
    try {
      const u = new URL(el.href);
      if (u.hostname !== location.hostname) return 'out:' + u.hostname.replace(/^www\./, '');
      return (
        (u.pathname === location.pathname ? '' : u.pathname) +
        (u.hash || (u.pathname === location.pathname ? '#top' : ''))
      );
    } catch {
      return 'link';
    }
  }
  const h = el as HTMLElement;
  const key = h.dataset?.act || h.id || h.getAttribute('aria-controls') || '';
  const name = clip(h.getAttribute('aria-label') || h.textContent, 30);
  return [el.tagName.toLowerCase() + (h.classList?.[0] ? '.' + h.classList[0] : ''), key, name]
    .filter(Boolean)
    .join(' ');
}

// ------------------------------------------------------------------ Clics, clics de frustración y copias
const CLICKABLE = 'a,button,summary,input,select,[role="button"],[role="switch"],[role="tab"],[data-track]';
let rage: { x: number; y: number; t: number; n: number } | null = null;

function onClick(e: MouseEvent) {
  const el = (e.target as Element | null)?.closest?.(CLICKABLE);
  if (el) {
    const zone = zoneOf(el);
    const target = targetOf(el);
    // El estado nuevo (switch, toggle, acordeón) se lee después de que la página reaccione al clic.
    window.setTimeout(() => {
      const st =
        el.getAttribute('aria-checked') ?? el.getAttribute('aria-pressed') ?? el.getAttribute('aria-expanded') ?? '';
      push('click', zone, target, st);
    }, 0);
    return;
  }
  // Tres clics en el mismo punto en menos de 1 s sobre algo que no es interactivo: alguien espera que haga algo.
  const now = performance.now();
  if (rage && now - rage.t < 1000 && Math.hypot(e.clientX - rage.x, e.clientY - rage.y) < 30) {
    rage.n++;
    rage.t = now;
    if (rage.n === 3) {
      const t = e.target as Element;
      push(
        'rage',
        zoneOf(t),
        t.tagName.toLowerCase() + (t.classList?.[0] ? '.' + t.classList[0] : ''),
        clip(t.textContent, 40),
      );
    }
  } else rage = { x: e.clientX, y: e.clientY, t: now, n: 1 };
}

function onCopy() {
  const sel = document.getSelection();
  const text = clip(sel?.toString(), 60);
  if (text) push('copy', zoneOf(sel?.anchorNode ?? null), '', text);
}

// ------------------------------------------------------------------ Lo que se guarda (tema, ajustes, juegos)
let lastPrefs: Record<string, unknown> = { ...loadPrefs() };
const once = new Set<string>();
function onSave(e: Event) {
  const { key, value } = (e as CustomEvent<{ key: string; value: unknown }>).detail ?? {};
  if (key === 'theme') return push('theme', '', String(value));
  if (key === 'prefs' && value && typeof value === 'object') {
    const next = value as Record<string, unknown>;
    for (const k of Object.keys(next)) if (next[k] !== lastPrefs[k]) push('pref', '', k, String(next[k]));
    lastPrefs = { ...next };
    return;
  }
  if (key === 'heart1') return push('heart');
  if (key === 'noTrack' || key === 'trackDebug') return;
  // Stickers movidos, lámpara, borrador…: una vez por página basta para saber que se usó.
  const name = /stk/.test(key) ? 'sticker' : key.replace(/\d+$/, '');
  if (!once.has(name)) {
    once.add(name);
    push('play', '', name);
  }
}

// ------------------------------------------------------------------ Secciones vistas y tiempo, profundidad
/** Por sección: ms acumulados, desde cuándo se ve (0 = no se está contando) y si el observador la ve. */
const seen = new Map<Element, { ms: number; since: number; on: boolean }>();
let maxDepth = 0;
const milestones = [25, 50, 75, 90, 100];
let sentDepth = 0;

function watchSections() {
  const els = document.querySelectorAll(
    '#main > section, #main > article, #main section[data-zone], footer, [data-zone]',
  );
  if (!els.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      const now = performance.now();
      for (const en of entries) {
        const rec = seen.get(en.target) ?? { ms: 0, since: 0, on: false };
        // Cuenta como vista si ocupa media pantalla o se ve la mitad de ella (las secciones cortas).
        const vis = en.intersectionRect.height;
        const on = en.isIntersecting && vis >= Math.min(innerHeight * 0.5, en.boundingClientRect.height * 0.5);
        rec.on = on;
        if (on && !rec.since && !document.hidden) rec.since = now;
        if (!on && rec.since) {
          rec.ms += now - rec.since;
          rec.since = 0;
        }
        seen.set(en.target, rec);
      }
    },
    { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
  );
  // Las secciones anidadas con data-zone (p. ej. las de /privacidad/) cuentan aparte de su contenedor.
  els.forEach((el) => io.observe(el));
  watching = true;
}

function onScroll(e: Event) {
  const el = e.target === document ? document.scrollingElement : (e.target as Element);
  if (!el || el.clientHeight < innerHeight * 0.6) return;
  const max = el.scrollHeight - el.clientHeight;
  if (max <= 0) return;
  maxDepth = Math.max(maxDepth, Math.round(((el.scrollTop + el.clientHeight) / el.scrollHeight) * 100));
}

let engaged = 0;
let visibleSince = performance.now();

function reportVisit() {
  const now = performance.now();
  for (const [el, rec] of seen) {
    let ms = rec.ms;
    if (rec.since) {
      ms += now - rec.since;
      rec.since = document.hidden ? 0 : now;
    }
    rec.ms = 0;
    if (ms >= 400) push('section', zoneOf(el), '', '', Math.round(ms));
  }
  for (const m of milestones) {
    if (maxDepth >= m && sentDepth < m) {
      push('depth', '', String(m), '', m);
      sentDepth = m;
    }
  }
  if (visibleSince) {
    engaged += now - visibleSince;
    visibleSince = 0;
  }
  if (engaged >= 500) push('engaged', '', '', '', Math.round(engaged));
  engaged = 0;
}

// ------------------------------------------------------------------ Rendimiento y errores
const vitals: Record<string, number> = {};
function watchVitals() {
  const po = (type: string, cb: (list: PerformanceObserverEntryList) => void, extra: object = {}) => {
    try {
      new PerformanceObserver(cb).observe({ type, buffered: true, ...extra });
    } catch {
      /* el navegador no lo soporta */
    }
  };
  po('largest-contentful-paint', (l) => {
    const last = l.getEntries().at(-1);
    if (last) vitals.LCP = Math.round(last.startTime);
  });
  po('layout-shift', (l) => {
    for (const en of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[])
      if (!en.hadRecentInput) vitals.CLS = Math.round(((vitals.CLS ?? 0) + en.value) * 1000) / 1000;
  });
  po(
    'event',
    (l) => {
      for (const en of l.getEntries() as (PerformanceEntry & { interactionId?: number })[])
        if (en.interactionId) vitals.INP = Math.max(vitals.INP ?? 0, Math.round(en.duration));
    },
    { durationThreshold: 40 },
  );
  po('paint', (l) => {
    const fcp = l.getEntries().find((en) => en.name === 'first-contentful-paint');
    if (fcp) vitals.FCP = Math.round(fcp.startTime);
  });
  const navEntry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (navEntry) vitals.TTFB = Math.round(navEntry.responseStart);
}
let vitalsSent = false;
function reportVitals() {
  if (vitalsSent) return;
  vitalsSent = true;
  for (const [k, v] of Object.entries(vitals)) push('vital', '', k, '', v);
}

let errors = 0;
function onError(msg: string, file: string) {
  if (errors++ >= 5) return;
  push('error', '', clip(msg, 80), clip(file.split('/').pop(), 60));
}

// ------------------------------------------------------------------ Arranque
let started = false;
let watching = false;
function start() {
  if (started || !active()) return;
  started = true;
  push('view', '', '', NAV_TYPE);
  document.addEventListener('click', onClick, { capture: true, passive: true });
  document.addEventListener('copy', onCopy, { capture: true, passive: true });
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('macb:save', onSave);
  window.addEventListener('error', (e) => onError(e.message, `${e.filename}:${e.lineno}`));
  window.addEventListener('unhandledrejection', (e) =>
    onError(String((e.reason as Error)?.message ?? e.reason), 'promise'),
  );
  if (!watching) watchSections();
  watchVitals();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reportVitals();
      reportVisit();
      flushNow();
    } else {
      // De vuelta en la pestaña: el tiempo sigue contando en lo que estaba a la vista.
      const now = performance.now();
      if (!visibleSince) visibleSince = now;
      seen.forEach((rec) => {
        if (rec.on && !rec.since) rec.since = now;
      });
    }
  });
  window.addEventListener('pagehide', () => {
    reportVitals();
    reportVisit();
    flushNow();
  });
}

if (typeof requestIdleCallback === 'function') requestIdleCallback(start, { timeout: 3000 });
else setTimeout(start, 1200);
