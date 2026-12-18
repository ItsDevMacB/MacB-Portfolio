// Página de privacidad: tema, alto contraste, el menú de accesibilidad de la barra superior, stickers,
// progreso de lectura (llave → candado) y el interruptor de la medición anónima.
import { initPageStickers } from './lib/page-stickers';
import { applyTheme, loadPrefs, loadTheme, savePrefs, saveTheme, type Theme } from './lib/prefs';
import { privacyReturn } from './lib/privacy-return';
import { browserOptOut, setTrackingOptOut, trackingOptedOut } from './lib/track';

/** La llave avanza con el scroll del documento; al llegar al final el candado se cierra. */
function initProgress(root: HTMLElement) {
  const bar = root.querySelector<HTMLElement>('.pv-prog');
  if (!bar) return;
  let raf = 0;
  const paint = () => {
    raf = 0;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 4 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.hidden = max <= 4;
    bar.style.setProperty('--p', p.toFixed(4));
    bar.classList.toggle('has-p', p > 0.002);
    bar.classList.toggle('is-locked', p > 0.985);
  };
  const ask = () => {
    if (!raf) raf = requestAnimationFrame(paint);
  };
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask, { passive: true });
  paint();
}

const root = document.querySelector<HTMLElement>('.priv');
if (root) init(root);

function init(root: HTMLElement) {
  const prefs = loadPrefs();
  let theme: Theme = loadTheme();
  const tgl = root.querySelector('.pg-tgl');
  const pop = root.querySelector<HTMLElement>('#a11y-pop');
  const popBtn = root.querySelector<HTMLElement>('[data-act="pop"]');
  const hcBtn = root.querySelector('[data-act="hc"]');

  const sync = () => {
    tgl?.setAttribute('aria-pressed', String(theme === 'soul'));
    hcBtn?.setAttribute('aria-checked', String(prefs.hc));
    root.classList.toggle('hc', prefs.hc);
  };
  const closePop = () => {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    popBtn?.setAttribute('aria-expanded', 'false');
  };
  sync();
  // Sin movimiento (`no-anim`) se arrastran igual, pero no corre su animación.
  initPageStickers(root, { key: 'pvstk', canPlay: () => !root.classList.contains('no-anim') });
  initProgress(root);
  // «Volver»: la home regresa al punto del footer desde el que se entró (lib/privacy-return.ts).
  root.querySelector<HTMLElement>('.pg-back')?.addEventListener('click', (e) => privacyReturn.markBack(e));

  // Interruptor «Medir mis visitas»: lo apaga GPC/DNT sin opción (el navegador ya decidió).
  const sw = root.querySelector<HTMLButtonElement>('[data-act="track"]');
  const state = root.querySelector<HTMLElement>('.pv-track-state');
  const syncTrack = () => {
    if (!sw || !state) return;
    const blocked = browserOptOut();
    const on = !blocked && !trackingOptedOut();
    sw.setAttribute('aria-checked', String(on));
    sw.disabled = blocked;
    state.textContent = (blocked ? state.dataset.gpc : on ? state.dataset.on : state.dataset.off) ?? '';
  };
  syncTrack();

  root.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!btn) return closePop();
    switch (btn.dataset.act) {
      case 'theme':
        theme = theme === 'soul' ? 'mind' : 'soul';
        applyTheme(root, theme);
        saveTheme(theme);
        return sync();
      case 'pop':
        if (!pop) return;
        pop.hidden = !pop.hidden;
        return btn.setAttribute('aria-expanded', String(!pop.hidden));
      case 'hc':
        prefs.hc = !prefs.hc;
        savePrefs(prefs);
        return sync();
      case 'track':
        setTrackingOptOut(!trackingOptedOut());
        return syncTrack();
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pop && !pop.hidden) {
      closePop();
      popBtn?.focus();
    }
  });
}
