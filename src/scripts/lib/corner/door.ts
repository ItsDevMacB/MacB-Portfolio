// La puerta a Mi rincón: la esquina doblada del footer.
import { openDoor, type Home } from '../door';

/** Mientras el viaje viene en camino, la esquina se levanta un poco más. */
const LIFT: readonly Keyframe[] = [{ transform: 'none' }, { transform: 'scale(1.1)' }, { transform: 'none' }];

/** Regresa cómo adelantar el viaje. */
export function openCornerDoor(home: Home, link: HTMLAnchorElement): () => void {
  return openDoor({
    link,
    key: 'corner',
    load: () => import('./trip').then(({ createTrip }) => createTrip(home, link)),
    fidget: () =>
      home.mood().isCalm
        ? null
        : link.animate([...LIFT], { duration: 700, easing: 'ease-in-out', iterations: Infinity }),
  });
}
