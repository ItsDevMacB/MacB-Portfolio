// Cursos, con movimiento: la perforadora pica el mazo, tu scroll reparte los boletos y el gafete se columpia de verdad.
// Se carga al acercarse a la sección (home.ts). Sin esto, el CSS ya los muestra repartidos y el gafete cuelga derecho.
import { initDeal } from './deal';
import { initPass } from './pass';

export { unpack } from './pack';

/** Más baja que esto (px), el reparto no cabe en la pantalla: celular acostado. Es la misma medida que usa el corte del hero. */
const MIN_HEIGHT = 560;
/** Lo que la perforadora empuja al gafete al pasar por debajo (rad/s). */
const NUDGE = 0.3;

export function initCreds(creds: HTMLElement): () => void {
  const el = creds.querySelector<HTMLElement>('.pass');
  if (!el) throw new Error('Falta el gafete en la sección de cursos');
  const pass = initPass(el);
  let stopDeal: () => void = () => undefined;
  if (window.innerHeight >= MIN_HEIGHT) {
    try {
      stopDeal = initDeal(creds, { onBrush: (side) => pass.kick(-side * NUDGE) });
    } catch (error) {
      // El gafete no depende del reparto: se queda.
      console.error('Los boletos no se pudieron repartir', error);
    }
  }
  return () => {
    stopDeal();
    pass.destroy();
  };
}
