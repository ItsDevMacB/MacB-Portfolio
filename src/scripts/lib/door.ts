// Las puertas del footer que se abren sin cambiar de página: el globo (Créditos) y la esquina doblada (Mi rincón). El viaje (la escena, sus
// estilos y la otra página) pesa y se pide hasta que el footer se acerca; aquí va lo poquito que la home necesita desde el principio.
import { isPlainClick } from './plain-click';
import type { Mood } from './sky/panel';

/** Lo que la home le presta a un viaje. */
export interface Home {
  root: HTMLElement;
  mood(): Mood;
  /** Detiene el scroll suave, o lo suelta. */
  hold(isHeld: boolean): void;
  /** Se pone al día con lo que se haya cambiado en la otra página. */
  wear(mood: Mood): void;
  /** La ventana cambió con la hoja en el aire: hay que volver a medir las escenas. */
  refit(): void;
  /** Baja hasta el final, donde están las dos puertas. */
  toEnd(): Promise<void>;
  /** Va a esa sección (`#contact`), con su dirección y el foco. */
  goTo(hash: string): void;
}

export interface Trip {
  /** Tocaron la puerta. Si regresa una promesa, se cumple al despegar: hasta entonces la puerta se sigue moviendo. */
  go(): void | Promise<void>;
}

export interface Door {
  link: HTMLAnchorElement;
  /** Con qué nombre queda en el historial (history.state). */
  key: 'sky' | 'corner';
  load(): Promise<Trip>;
  /** Cómo se mueve mientras el viaje viene en camino: se nota que sí sintió el toque. */
  fidget(): Animation | null | undefined;
}

/** Prepara el viaje para cuando haga falta y regresa cómo adelantarlo (al acercarse el footer). */
export function openDoor({ link, key, load, fidget }: Door): () => void {
  let trip: Promise<Trip> | null = null;

  function pack(): Promise<Trip> {
    trip ??= load();
    // Si falló la red, el siguiente intento empieza de cero.
    trip.catch(() => (trip = null));
    return trip;
  }

  link.addEventListener('click', (e) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    const wait = fidget();
    pack()
      .then((ready) => ready.go())
      .catch((error: unknown) => {
        console.error('El viaje no se pudo preparar: se abre la página', error);
        location.assign(link.href);
      })
      .finally(() => wait?.cancel());
  });
  // «Adelante» con la home recién cargada: el viaje arranca en cuanto llega.
  window.addEventListener('popstate', () => {
    if (history.state?.[key]) pack().catch(() => location.reload());
  });
  return () => void pack().catch((error: unknown) => console.error('El viaje no se pudo adelantar', error));
}
