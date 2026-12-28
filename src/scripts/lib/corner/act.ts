// Lo que cumple cada vista en la versión viva (la carta, la laptop y la función). Su avance va de 0 (el escritorio) a 1 (la cámara ya está
// con la cosa) y, si se abre, a 2. Todo es una cuenta de ese número: regresar es recorrerlo al revés.
import type { Vec3 } from './mat';
import type { Shot } from './rig';

export interface Act {
  /** Hasta dónde llega. */
  readonly last: 1 | 2;
  /** Hacia dónde se abre la curva del camino de la cámara. */
  readonly arc: Vec3;
  /** Lo que tarda en recorrer una unidad de su avance. */
  seconds(at: number, isBack: boolean): number;
  /** La cámara, ya ahí. */
  shot(): Shot;
  /** Se prepara para salir del escritorio. */
  begin(): void;
  /** Ya llegó con la cosa: espera lo que haga falta antes de abrirla. */
  ready(): Promise<void>;
  /** Acomoda la página en ese punto del avance, vista desde esa cámara. */
  lay(at: number, eye: Shot): void;
  /** Ya está abierta del todo. */
  settle(): void;
  /** Va a cerrar: deja todo como estaba al abrir. */
  leave(): Promise<void>;
  /** De vuelta en el escritorio. */
  end(): void;
}
