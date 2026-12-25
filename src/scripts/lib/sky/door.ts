// La puerta a Créditos: el globo del footer. El viaje (trip.ts: el cielo, sus estilos y la página de Créditos) pesa y se pide hasta que
// el footer se acerca; aquí va lo poquito que la home necesita desde el principio.
import { isPlainClick } from '../plain-click';
import type { Home, Trip } from './trip';

/** Si el viaje todavía viene en camino, el globo jala su hilo: se nota que sí sintió el toque. */
const TUG: readonly Keyframe[] = [
  { transform: 'none' },
  { transform: 'translateY(5px) scale(1.03, 0.96)', offset: 0.35 },
  { transform: 'translateY(-7px) scale(0.98, 1.03)', offset: 0.72 },
  { transform: 'none' },
];

/** Prepara el viaje para cuando haga falta y regresa cómo adelantarlo (al acercarse el footer). */
export function openDoor(home: Home): () => void {
  const { balloon } = home;
  let trip: Promise<Trip> | null = null;

  function pack(): Promise<Trip> {
    trip ??= import('./trip').then(({ createTrip }) => createTrip(home));
    // Si falló la red, el siguiente intento empieza de cero.
    trip.catch(() => (trip = null));
    return trip;
  }

  balloon.addEventListener('click', (e) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    const art = balloon.querySelector('.stk-art');
    const tug = home.mood().isCalm
      ? null
      : art?.animate([...TUG], { duration: 620, easing: 'ease-in-out', iterations: Infinity });
    pack()
      .then((ready) => ready.go())
      .catch((error: unknown) => {
        console.error('El viaje a Créditos no se pudo preparar: se abre su página', error);
        location.assign(balloon.href);
      })
      .finally(() => tug?.cancel());
  });
  // «Adelante» hacia Créditos con la home recién cargada: trip.ts sube en cuanto llega.
  window.addEventListener('popstate', () => {
    if (history.state?.sky) pack().catch(() => location.reload());
  });
  return () => void pack().catch((error: unknown) => console.error('El viaje a Créditos no se pudo adelantar', error));
}
