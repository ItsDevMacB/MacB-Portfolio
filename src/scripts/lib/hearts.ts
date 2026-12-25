// El corazón es uno solo: el del footer y el de Créditos dan y leen el mismo. El total vive en el Worker (/api/hearts) y no es en vivo: se
// pide una vez, cuando alguno de los dos está por verse, y al recargar se ve el más reciente. Cada navegador manda un corazón una sola vez
// y no se puede quitar; el servidor además cuenta una vez por conexión al día y limita los intentos por minuto.
import { load, save, session } from './storage';

/** Se dio el corazón (aquí, en otra pestaña o en la otra página), o cambió el total. */
export type HeartChange = 'given' | 'count';

const API = '/api/hearts';
/** «heart1» en este navegador: ya mandó su corazón. */
const KEY = 'heart1';

/**
 * En `astro dev` o `wrangler dev` el total se lee, pero nunca se suma de verdad. El corazón dura lo que la pestaña, así se comprueba que es
 * el mismo en las dos páginas, y al recargar se borra para poder probarlo cuantas veces haga falta.
 */
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.local');
const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
if (isLocal && visit?.type === 'reload') session.remove(KEY);

const isGiven = (): boolean => (isLocal ? session.get(KEY) !== null : load<unknown>(KEY, false) === true);

let given = isGiven();
let count: number | null = null;
let isAsked = false;
const watchers = new Set<(change: HeartChange) => void>();
const tell = (change: HeartChange): void => watchers.forEach((watch) => watch(change));

async function call(init?: RequestInit): Promise<number> {
  const answer = await fetch(API, init);
  const { count: total } = (await answer.json()) as { count?: unknown };
  if (typeof total !== 'number') throw new Error(`El contador contestó ${answer.status}`);
  return total;
}

/** Lo manda y toma el total de verdad. Sin red, el corazón queda guardado en este navegador. */
async function send(): Promise<void> {
  const total = await call({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ heart: 1 }),
  }).catch(() => count);
  if (total === count) return;
  count = total;
  tell('count');
}

/** Se dio en otra pestaña, o el navegador trajo esta página tal como se había quedado. */
function refresh(): void {
  if (given || !isGiven()) return;
  given = true;
  tell('given');
}
window.addEventListener('storage', refresh);
window.addEventListener('pageshow', refresh);

export const hearts = {
  /** Ya se dio desde este navegador. */
  get given(): boolean {
    return given;
  },
  /** `null` = todavía no se sabe. */
  get count(): number | null {
    return count;
  },
  /** Pide el total, una sola vez. */
  async ask(): Promise<void> {
    if (isAsked) return;
    isAsked = true;
    // Sin respuesta (sin red o el Worker caído) se muestra 0 antes que dejar el hueco vacío.
    const total = await call().catch(() => 0);
    // Si el toque llegó antes que la respuesta, ya trae el total bueno.
    count ??= total + Number(isLocal && given);
    tell('count');
  },
  /** Da el corazón. `false` = ya se había dado: es solo un cariño, no se cuenta otra vez. */
  give(): boolean {
    if (given) return false;
    given = true;
    if (isLocal) session.set(KEY, '1');
    else save(KEY, true);
    tell('given');
    // Se suma al momento; luego se toma el total del servidor.
    if (count !== null) {
      count += 1;
      tell('count');
    }
    if (!isLocal) void send();
    return true;
  },
  watch(fn: (change: HeartChange) => void): void {
    watchers.add(fn);
  },
};
