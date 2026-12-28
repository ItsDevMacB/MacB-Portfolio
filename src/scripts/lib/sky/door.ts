// La puerta a Créditos: el globo del footer.
import { openDoor, type Home } from '../door';

/** Mientras el viaje viene en camino, el globo jala su hilo. */
const TUG: readonly Keyframe[] = [
  { transform: 'none' },
  { transform: 'translateY(5px) scale(1.03, 0.96)', offset: 0.35 },
  { transform: 'translateY(-7px) scale(0.98, 1.03)', offset: 0.72 },
  { transform: 'none' },
];

/** Regresa cómo adelantar el viaje. */
export function openSkyDoor(home: Home, balloon: HTMLAnchorElement): () => void {
  return openDoor({
    link: balloon,
    key: 'sky',
    load: () => import('./trip').then(({ createTrip }) => createTrip({ ...home, balloon })),
    fidget: () =>
      home.mood().isCalm
        ? null
        : balloon
            .querySelector('.stk-art')
            ?.animate([...TUG], { duration: 620, easing: 'ease-in-out', iterations: Infinity }),
  });
}
