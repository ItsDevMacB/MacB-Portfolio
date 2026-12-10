// Página de privacidad: tema, alto contraste, el menú de accesibilidad de la barra superior y stickers.
import { initPageStickers } from './lib/page-stickers';
import { applyTheme, loadPrefs, loadTheme, savePrefs, saveTheme, type Theme } from './lib/prefs';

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
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pop && !pop.hidden) {
      closePop();
      popBtn?.focus();
    }
  });
}
