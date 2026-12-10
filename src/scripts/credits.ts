// Créditos: mar de nubes (WebGL2), subida al cielo al llegar, tema, menú de accesibilidad, «pausar
// movimiento» y paralaje con el puntero (el globo y las nubes se mueven un poco; el texto nunca).
import gsap from 'gsap';
import dayUrl from '../assets/macb/clouds-day.webp?url';
import nightUrl from '../assets/macb/clouds-night.webp?url';
import { createClouds, paintBand, type Clouds } from './lib/clouds';
import { applyTheme, loadTheme, saveTheme, type Theme } from './lib/prefs';
import { hideSignature, writeSignature } from './lib/signature';
import { session } from './lib/storage';

const root = document.querySelector<HTMLElement>('.sky2');
if (root) initCredits(root);

function initCredits(root: HTMLElement) {
  const $ = <E extends Element = HTMLElement>(sel: string) => root.querySelector<E>(sel);
  let theme: Theme = loadTheme();
  const calm = () => root.classList.contains('no-anim');

  const syncTheme = () => $('[data-act="theme"]')?.setAttribute('aria-pressed', String(theme === 'soul'));
  const syncCalm = () => $('[data-act="calm"]')?.setAttribute('aria-checked', String(calm()));
  syncTheme();
  syncCalm();

  // ---------------------------------------------------------------- Mar de nubes
  // Se pinta una vez y se repinta al cambiar el tamaño o el tema. Sin WebGL2, o si se pierde el contexto, la
  // imagen de respaldo del tema (se descarga solo entonces).
  const sea = $('.sk-sea');
  const bandCanvas = $<HTMLCanvasElement>('#clouds-band');
  let clouds: Clouds | null = bandCanvas ? createClouds(bandCanvas) : null;
  let fallback: HTMLImageElement | null = null;
  let cancelBand = () => {};
  const showFallback = () => {
    cancelBand();
    clouds = null;
    if (bandCanvas) bandCanvas.hidden = true;
    if (!fallback) {
      fallback = document.createElement('img');
      fallback.className = 'sk-band-fallback';
      fallback.alt = '';
      fallback.decoding = 'async';
      sea?.prepend(fallback);
    }
    fallback.src = theme === 'soul' ? nightUrl : dayUrl;
  };
  bandCanvas?.addEventListener('webglcontextlost', showFallback);
  const bandView = () => ({ alt: 4.6, pitch: -0.16, time: 0, night: theme === 'soul', quality: 1, horizon: 0.3 });
  /** Lo último que se pintó: si el tamaño y el tema no cambian, no se repinta (en celular, la barra de la URL
   * lanza resize al hacer scroll sin cambiar la banda). */
  let painted = '';
  /** `first`: solo la primera pasada, sin esperar a la GPU (mientras corre la subida); las demás, con `rest`. */
  const paint = (first = false) => {
    if (!clouds || clouds.lost || !bandCanvas) return showFallback();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = bandCanvas.getBoundingClientRect();
    const key = `${Math.round(r.width * dpr)}x${Math.round(r.height * dpr)}:${theme}`;
    if (key === painted) return;
    painted = key;
    cancelBand();
    clouds.size(r.width * dpr, r.height * dpr);
    cancelBand = paintBand(
      clouds,
      bandView(),
      first ? 1 : 6,
      (ms) => {
        bandCanvas.dataset.ms = String(Math.round(ms));
      },
      0,
      !first,
    );
  };
  /** Termina de pintar la banda que quedó con una sola pasada. */
  const rest = () => {
    if (!clouds || clouds.lost) return;
    cancelBand = paintBand(clouds, bandView(), 6, undefined, 1, false);
  };
  let resizeT = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = window.setTimeout(paint, 200);
  });

  // ---------------------------------------------------------------- Subida
  // Al llegar se sube a través de las nubes hasta quedar arriba del mar de nubes; a los 1,8 s entra el contenido,
  // el globo sube desde la banda y la firma se escribe. Se salta con movimiento reducido y al cambiar de idioma
  // desde aquí (skyLang). Credits.astro esconde todo antes de pintar (.is-intro) para que no destelle.
  const intro = $<HTMLCanvasElement>('#clouds-intro');
  const sign = [...root.querySelectorAll<SVGPathElement>('.sk-sign .sg')];
  const fromLang = session.get('skyLang') === '1';
  session.remove('skyLang');
  root.querySelectorAll<HTMLAnchorElement>('.pg-seg a').forEach((a) =>
    a.addEventListener('click', (e) => {
      // Con ctrl/cmd/shift se abre en otra pestaña: esta no cambia de idioma.
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      session.set('skyLang', '1');
    }),
  );
  const climbs = !calm() && !fromLang && !!intro;
  // Con subida, la banda pinta una sola pasada ahora (queda tapada) y el resto al terminar la subida: así no le
  // roba cuadros a la subida.
  paint(climbs);
  if (climbs && intro) runIntro(intro, rest);
  else if (!calm() && sign.length) writeSignature(sign, 0.45, 1.6);
  root.classList.remove('is-signing', 'is-intro');

  function runIntro(canvas: HTMLCanvasElement, after: () => void) {
    const content = [...root.querySelectorAll<HTMLElement>('.sk-quote, .sk-title, .sk-row')];
    const bob = $('.sk-bob');
    const night = theme === 'soul';
    gsap.set(content, { autoAlpha: 0, y: 18 });
    if (bob) gsap.set(bob, { y: 140, autoAlpha: 0 });
    hideSignature(sign);
    let stop = () => {};
    let done = false;
    /** La subida ya no se ve: se suelta el lienzo y se termina de pintar la banda (una sola vez). */
    const finish = () => {
      if (done) return;
      done = true;
      stop();
      gsap.set(canvas, { clearProps: 'opacity,visibility' });
      canvas.classList.remove('is-veil');
      after();
    };
    const tl = gsap.timeline({ onComplete: finish });
    const enter = (at: number) => {
      tl.to(
        content,
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.7,
          stagger: 0.08,
          ease: 'power2.out',
          clearProps: 'opacity,visibility,transform',
        },
        at,
      );
      if (bob)
        tl.to(
          bob,
          { y: 0, autoAlpha: 1, duration: 1.4, ease: 'power2.out', clearProps: 'opacity,visibility,transform' },
          at + 0.1,
        );
      tl.add(() => void writeSignature(sign, 0, 1.6), at + 0.4);
    };
    gsap.set(canvas, { visibility: 'visible', opacity: 1 });
    const sky = createClouds(canvas);
    if (!sky) {
      // Sin WebGL2: un velo de niebla que se aclara.
      canvas.classList.add('is-veil');
      tl.to(canvas, { opacity: 0, duration: 1.2, ease: 'power1.inOut' }, 0.15).call(finish, [], 1.35);
      enter(0.6);
      return;
    }
    // Calidad: empieza en 0,6 de la resolución. Si un cuadro tarda más de 45 ms baja 0,15 (mínimo 0,3); si
    // aun así no alcanza, salta al final.
    let q = 0.6;
    const fit = () => sky.size(window.innerWidth * q, window.innerHeight * q);
    fit();
    const cam = { alt: 1.2, pitch: 0.35 };
    tl.to(cam, { alt: 4.6, pitch: -0.16, duration: 2.4, ease: 'power2.inOut' }, 0);
    enter(1.8);
    // A los 2,9 s ya no se ve: se deja de pintar aunque el contenido siga entrando.
    tl.to(canvas, { opacity: 0, duration: 0.5, ease: 'power1.out' }, 2.4).call(finish, [], 2.9);
    let last = 0;
    let frames = 0;
    const tick = () => {
      const now = performance.now();
      if (done) return;
      if (++frames > 3 && now - last > 45) {
        if (q > 0.3) {
          q = Math.max(0.3, q - 0.15);
          fit();
        } else return void tl.progress(1);
      }
      last = now;
      if (sky.lost) return void tl.progress(1);
      sky.render({ alt: cam.alt, pitch: cam.pitch, time: tl.time() * 0.4, night, quality: q }, 0, false);
    };
    gsap.ticker.add(tick);
    stop = () => {
      gsap.ticker.remove(tick);
      sky.dispose();
    };
  }

  // Paralaje: el globo sigue al puntero y la banda de nubes se va al lado contrario.
  // La banda (canvas o imagen de respaldo) se mueve con la variable --bx de .sk-sea.
  const balloon = $('#balloon');
  const bx = balloon && gsap.quickTo(balloon, 'x', { duration: 0.6, ease: 'power3.out' });
  const by = balloon && gsap.quickTo(balloon, 'y', { duration: 0.6, ease: 'power3.out' });
  const fx = sea && gsap.quickTo(sea, '--bx', { duration: 0.9, ease: 'power3.out' });
  root.addEventListener('pointermove', (e) => {
    if (calm() || e.pointerType !== 'mouse') return;
    const r = root.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    bx?.(x * 18);
    by?.(y * 12);
    fx?.(x * -10);
  });

  const pop = $('#a11y-pop');
  const popBtn = $('[data-act="pop"]');
  root.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-act]');
    switch (btn?.dataset.act) {
      case 'theme':
        theme = theme === 'soul' ? 'mind' : 'soul';
        applyTheme(root, theme);
        saveTheme(theme);
        paint();
        return syncTheme();
      case 'pop':
        if (!pop) return;
        pop.hidden = !pop.hidden;
        return btn.setAttribute('aria-expanded', String(!pop.hidden));
      case 'calm':
        root.classList.toggle('no-anim');
        if (calm()) {
          gsap.to(balloon, { x: 0, y: 0, duration: 0.4 });
          if (sea) gsap.to(sea, { '--bx': 0, duration: 0.4 });
        }
        return syncCalm();
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pop && !pop.hidden) {
      pop.hidden = true;
      popBtn?.setAttribute('aria-expanded', 'false');
      popBtn?.focus();
    }
  });
}
