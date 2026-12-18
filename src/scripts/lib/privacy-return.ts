// Regreso de Privacidad a la home en el mismo punto del footer.
// El botón «atrás» del navegador ya vuelve a su lugar (bfcache o restauración del scroll), pero el enlace «Volver»
// de Privacidad es una navegación nueva y la home arrancaba arriba, en el hero. La home guarda a qué altura de la
// pantalla estaba el enlace al salir; el enlace «Volver» deja una marca; la home la consume al cargar.
// Se guarda la altura en pantalla, no `scrollY`: ES y EN miden distinto y se puede volver en el otro idioma.
import { session } from './storage';

const KEY_FROM = 'pv-from';
const KEY_BACK = 'pv-back';
/** La marca de «Volver» vale unos segundos: si esa navegación no terminó (cancelada), no se usa de más tarde. */
const BACK_TTL = 10_000;

/** Ctrl/Cmd/Shift/clic central abren otra pestaña o ventana: esta página no navega. */
const opensElsewhere = (e: MouseEvent) => e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey;

export const privacyReturn = {
  /** Home, al hacer clic en un enlace a Privacidad. */
  leave(link: HTMLElement, e: MouseEvent): void {
    if (opensElsewhere(e)) return;
    session.set(KEY_FROM, String(Math.round(link.getBoundingClientRect().top)));
  },
  /** Privacidad, al hacer clic en «Volver». */
  markBack(e: MouseEvent): void {
    if (opensElsewhere(e)) return;
    session.set(KEY_BACK, String(Date.now()));
  },
  /**
   * Home, al arrancar: la altura en pantalla que tenía el enlace, si se llega con «Volver» de Privacidad.
   * Cualquier otra llegada borra lo guardado, para que no se use de más tarde.
   */
  take(): number | null {
    const at = Number(session.get(KEY_BACK));
    const from = session.get(KEY_FROM);
    session.remove(KEY_BACK);
    session.remove(KEY_FROM);
    const fresh = Number.isFinite(at) && at > 0 && Date.now() - at < BACK_TTL;
    if (!fresh || from == null) return null;
    const top = Number(from);
    return Number.isFinite(top) ? top : null;
  },
};
