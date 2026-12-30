// La laptop en la versión viva: la cámara se acerca a la pantalla y la página «Lo que uso» va pegada al vidrio desde que arranca. Al llegar
// ya llena la ventana y se quita lo pegado. Lo que se ve de lejos es la misma página, pintada en la textura (desk-screen.ts).
import { part, smooth } from '../moment/ease';
import type { Act } from './act';
import { pinned } from './glass';
import { framedShot, screenShot } from './rig';
import type { Size } from './spots';
import { DESK, restingBox } from './zoom';

export interface LaptopAct extends Act {
  /** Qué tan sin revelar se pinta la pantalla en ese punto: tiene que verse igual que la página. */
  plainAt(at: number): number;
}

const SECONDS = { come: 1.25, back: 1.05 };

export function createLaptop(root: HTMLElement, size: () => Size): LaptopAct {
  const view = root.querySelector<HTMLElement>('.rn-stack');
  const desk = view?.querySelector<HTMLElement>('.tm-desk');
  if (!view || !desk) throw new Error('Falta la terminal de Mi rincón');
  const { style } = view;
  /** En celular y tablet lo que va pegado al vidrio es la pantalla con zoom, no la sección entera. */
  const isMini = (): boolean => view.classList.contains('is-mini');
  const rest = (): void => void view.dispatchEvent(new CustomEvent('tm:rest'));
  return {
    last: 1,
    arc: [0, -3, 5],
    seconds: (_, isBack) => (isBack ? SECONDS.back : SECONDS.come),
    shot: () => {
      const box = restingBox(view);
      return box ? framedShot(size(), box) : screenShot(size().w / size().h);
    },
    begin() {
      view.classList.add('is-open');
      style.opacity = '0';
      style.pointerEvents = 'none';
      view.scrollTop = 0;
    },
    ready: () => Promise.resolve(),
    lay(at, eye) {
      if (!isMini()) style.transform = at >= 1 ? 'none' : pinned(eye, size());
      else {
        style.transform = 'none';
        // El fondo y los botones de zoom llegan al final: durante el camino solo se ve la pantalla sobre la laptop.
        style.setProperty('--veil', smooth(part(at, [0.75, 1])).toFixed(3));
        if (at < 1) desk.style.transform = pinned(eye, size(), DESK);
      }
      style.opacity = smooth(part(at, [0.1, 0.3])).toFixed(3);
    },
    settle() {
      style.pointerEvents = '';
      rest();
    },
    leave() {
      style.pointerEvents = 'none';
      rest();
      return Promise.resolve();
    },
    end() {
      view.classList.remove('is-open');
      [style.transform, style.opacity, style.pointerEvents] = ['', '', ''];
      style.removeProperty('--veil');
    },
    plainAt: (at) => smooth(part(at, [0, 0.16])),
  };
}
