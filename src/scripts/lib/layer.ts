// Lo que comparten los viajes de la home a otra página (Créditos y Mi rincón): traer la página en una capa encima de todo y cuidar que el
// teclado y el lector de pantalla no se metan a la home mientras esa capa está puesta.
import { bring } from './sky/panel';

/** Sin scroll por este rato, ya se puede alistar la tarjeta sin que se note. */
const STILL = 350;
/** Si el historial no contesta en este rato, se sigue sin él. */
const LOST = 600;

export const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Sigue en el próximo cuadro, después de lo que ya estaba formado para pintarse en él. */
export const nextFrame = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => done()));

/** Espera a que la persona deje de bajar. */
export function whenStill(): Promise<void> {
  return new Promise((done) => {
    const off = new AbortController();
    const rest = (): number =>
      window.setTimeout(() => {
        off.abort();
        done();
      }, STILL);
    let timer = rest();
    window.addEventListener(
      'scroll',
      () => {
        window.clearTimeout(timer);
        timer = rest();
      },
      { passive: true, signal: off.signal },
    );
  });
}

/**
 * Trae otra página del sitio y la guarda en una capa, sin mostrarla. Los estilos llegan como texto, con el viaje: importados a secas, Astro
 * los pondría en la home desde el principio.
 */
export async function bringLayer(
  href: string,
  sel: string,
  name: string,
  styles: readonly string[],
): Promise<{ over: HTMLElement; page: HTMLElement; title: string }> {
  const file = await bring(href);
  const found = file.querySelector<HTMLElement>(sel);
  if (!found) throw new Error(`${href} no trae ${sel}`);
  const page = document.importNode(found, true);
  page.querySelectorAll('script').forEach((script) => script.remove());
  const over = document.createElement('div');
  over.className = name;
  over.append(page);
  // La estela del cursor es de la home: aquí arriba no tiene que dibujar.
  over.addEventListener('pointermove', (e) => e.stopPropagation(), { passive: true });
  const style = document.createElement('style');
  style.textContent = styles.join('\n');
  document.head.append(style);
  document.body.append(over);
  return { over, page, title: file.title };
}

/**
 * Mientras la capa está encima, la home no existe para el teclado ni para el lector de pantalla: si el foco se mete ahí, regresa a la capa.
 * Con `inert` el navegador vuelve a pintar sus más de cuatro mil elementos, y se sentía un tirón al llegar y otro al irse.
 */
export function createGuard(root: HTMLElement, over: HTMLElement): (isOn: boolean) => void {
  let isGuarding = false;
  root.addEventListener('focusin', ({ relatedTarget }) => {
    if (!isGuarding) return;
    const all = [...over.querySelectorAll<HTMLElement>('a[href], button, summary')];
    const stops = all.filter((stop) => stop.checkVisibility({ visibilityProperty: true }));
    // De regreso desde lo primero de la capa se sigue con lo último; si viene de fuera de la página, con lo primero.
    const isBackwards = relatedTarget instanceof Node && over.contains(relatedTarget);
    stops.at(isBackwards ? -1 : 0)?.focus();
  });
  return (isOn) => {
    isGuarding = isOn;
    root.ariaHidden = isOn ? 'true' : null;
  };
}

/** «Atrás» en el historial, y avisa cuando la dirección ya cambió. */
export interface Steps {
  /** `many` = cuántas entradas (una, si no se dice). */
  back(many?: number): Promise<void>;
  /** El `popstate` que acaba de llegar lo pidió `back`. */
  isMine(): boolean;
}

export function createSteps(): Steps {
  let stepped: (() => void) | null = null;
  return {
    async back(many = 1) {
      const isThere = new Promise<void>((done) => (stepped = () => requestAnimationFrame(() => done())));
      history.go(-many);
      await Promise.race([isThere, wait(LOST)]);
      stepped = null;
    },
    isMine() {
      if (!stepped) return false;
      stepped();
      return true;
    },
  };
}
