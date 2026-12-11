// My corner: intro del escritorio (zoom a la libreta), trazos que se dibujan,
// stickers arrastrables, post-it, lámpara y letra legible.
import gsap from 'gsap';
import type { CornerStrings } from '../components/corner/view';
import { announcer } from './lib/announce';
import { initPageStickers } from './lib/page-stickers';
import { applyTheme, loadPrefs, loadTheme, moves, savePrefs, saveTheme, type Theme } from './lib/prefs';
import { smooth } from './lib/smooth';

const root = document.querySelector<HTMLElement>('.corner');
if (root) initCorner(root);

function initCorner(root: HTMLElement) {
  const T = JSON.parse(root.dataset.t ?? '{}') as CornerStrings;
  const $ = <E extends Element = HTMLElement>(sel: string) => root.querySelector<E>(sel);
  const $$ = <E extends Element = HTMLElement>(sel: string) => [...root.querySelectorAll<E>(sel)];
  const say = announcer($('[aria-live]'));
  const prefs = loadPrefs();
  let theme: Theme = loadTheme();
  let lamp = false;

  // ---------------------------------------------------------------- Tema
  const syncTheme = () => $('.pg-tgl')?.setAttribute('aria-pressed', String(theme === 'soul'));
  syncTheme();

  // ---------------------------------------------------------------- Letra legible (se comparte con el panel de accesibilidad)
  const setLegible = (on: boolean) => {
    $('.nb-body')?.classList.toggle('is-legible', on);
    $('[data-act="legible"]')?.setAttribute('aria-checked', String(on));
  };
  setLegible(prefs.legible);

  // ---------------------------------------------------------------- Stickers
  // Sin movimiento (`no-anim`) se arrastran igual, pero no corre su animación.
  initPageStickers(root, { key: 'mcstk', canPlay: () => !root.classList.contains('no-anim') });

  // ---------------------------------------------------------------- Clics
  const pop = $('#a11y-pop');
  const popBtn = $('[data-act="pop"]');
  const closePop = () => {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    popBtn?.setAttribute('aria-expanded', 'false');
  };
  root.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-act]');
    switch (btn?.dataset.act) {
      case 'theme':
        theme = theme === 'soul' ? 'mind' : 'soul';
        applyTheme(root, theme);
        saveTheme(theme);
        return syncTheme();
      case 'pop':
        if (!pop) return;
        pop.hidden = !pop.hidden;
        return btn.setAttribute('aria-expanded', String(!pop.hidden));
      case 'legible':
        prefs.legible = !prefs.legible;
        savePrefs(prefs);
        return setLegible(prefs.legible);
      case 'postit': {
        const open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        const label = btn.querySelector('.ps-l');
        if (label) label.textContent = open ? T.lifted : T.lift;
        return;
      }
      case 'lamp':
        lamp = !lamp;
        root.classList.toggle('is-lamp', lamp);
        btn.setAttribute('aria-pressed', String(lamp));
        return say(lamp ? T.lampOn : T.lampOff);
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pop && !pop.hidden) {
      closePop();
      popBtn?.focus();
    }
  });

  // ---------------------------------------------------------------- Sello
  // Con movimiento, el sello espera oculto y se estampa al llegar a pantalla (CSS: .nb-stamp.is-armed / .is-inked).
  const stamp = $('.nb-stamp');
  if (stamp && moves(prefs) && 'IntersectionObserver' in window) {
    stamp.classList.add('is-armed');
    const seen = new IntersectionObserver(
      (hits) => {
        if (!hits.some((h) => h.isIntersecting)) return;
        stamp.classList.add('is-inked');
        seen.disconnect();
      },
      { threshold: 0.4 },
    );
    seen.observe(stamp);
  }

  // ---------------------------------------------------------------- Intro y trazos
  const marks = $$<SVGGeometryElement>('.nb-d path, .nb-d circle');

  if (!moves(prefs) || !root.classList.contains('ph-intro')) {
    smooth.disable();
    return;
  }
  smooth.enable();
  smooth.stop();
  marks.forEach((m) => {
    const len = m.getTotalLength();
    gsap.set(m, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len, transition: 'none' });
  });

  const ease = 'power2.inOut';
  gsap
    .timeline()
    .fromTo('#desk-closed', { scale: 1 }, { scale: 2.6, duration: 1.3, ease }, 0)
    .fromTo(
      '#desk-open',
      { opacity: 0, scale: 1.5 },
      {
        keyframes: { '45%': { opacity: 1, scale: 1.9 }, '100%': { opacity: 1, scale: 3.1 } },
        duration: 1.5,
        ease,
      },
      0.75,
    )
    .to('#desk', { opacity: 0, duration: 0.52, ease: 'power1.out' }, 2.05)
    .call(() => {
      root.classList.replace('ph-intro', 'ph-page');
      smooth.start();
    })
    .call(
      () => {
        root.classList.add('is-writing');
        marks.forEach((m, i) =>
          gsap.to(m, { strokeDashoffset: 0, duration: 1.3, ease: 'expo.out', delay: 0.3 + i * 0.35 }),
        );
      },
      [],
      '+=0.25',
    );
}
