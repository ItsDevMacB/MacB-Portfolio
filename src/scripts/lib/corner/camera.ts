// El viaje a Mi rincón en un solo número: 0 = la página sigue puesta encima, con su esquina doblada; 1 = frente al escritorio. Primero se va
// la hoja y, antes de que termine de salir, la cámara deja de ver la mesa desde arriba y se levanta.
import { part, type Span } from '../moment/ease';
import { between, type Layout, type Shot } from './rig';
import { glide } from './way';

/** Segundos de ida y de regreso. */
export const TRIP = { up: 2.1, down: 1.25 } as const;
const PEEL: Span = [0, 0.62];
const RISE: Span = [0.3, 1];
/** Desde aquí ya se ve el escritorio: entran la barra, el título y las etiquetas. */
export const ARRIVED = 0.86;
/** La esquina cuesta un poco al principio y luego la hoja sale de un jalón. */
const TUG = 1.35;

/** Qué tanto se ha despegado la hoja: 1 = ya no está. */
export const peeled = (trip: number): number => part(trip, PEEL) ** TUG;

export const tripShot = (trip: number, { top, desk }: Layout): Shot =>
  between(top, desk, glide(part(trip, RISE)), [0, -8, 16]);
