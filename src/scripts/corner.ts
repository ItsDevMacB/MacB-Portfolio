// Mi rincón: el escritorio de Mac y sus tres vistas (la carta, lo que uso, mi arte).
// Tocas un objeto y la cámara (.rn-cam) se acerca a él mientras la vista toma la pantalla; el hash de la URL dice
// qué vista está abierta (#carta, #lo-que-uso, #arte; en inglés #letter, #what-i-use, #art): «Atrás» del navegador
// la cierra y el enlace se puede compartir. En el escritorio: la barra de luz se apaga, el teclado responde a tus
// teclas, el mouse sigue al cursor y los stickers se arrastran. Llegada desde la home (la hoja despegada) y regreso
// (la barra y las pestañas se van y la home vuelve a acostar la hoja).
// Diseño: docs/superpowers/specs/2026-12-12-mi-rincon-design.md §5–§6. Estilos: styles/rincon.css.
import gsap from 'gsap';
import type { CornerStrings, ViewKey } from '../components/corner/view';
import { announcer } from './lib/announce';
import { guardViewTransitions, handoff } from './lib/corner-handoff';
import { initPageStickers } from './lib/page-stickers';
import { applyTheme, loadPrefs, loadTheme, moves, savePrefs, saveTheme, type Theme } from './lib/prefs';
import { hideSignature, writeSignature } from './lib/signature';

type View = Exclude<ViewKey, 'desk'>;
interface Cam {
  x: number;
  y: number;
  s: number;
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
type Tl = gsap.core.Timeline;

const VIEWS: View[] = ['letter', 'stack', 'art'];
/** Curvas del proyecto (macb.css): --ease-out y --ease-io. */
const EASE_OUT = 'expo.out';
const CAM_EASE = 'power3.inOut';
const clamp = gsap.utils.clamp;
const path = (u: string | null | undefined) => {
  try {
    return u ? new URL(u, location.href).pathname.replace(/\/+$/, '') || '/' : '';
  } catch {
    return '';
  }
};

const root = document.querySelector<HTMLElement>('.rincon');
if (root) initCorner(root);

function initCorner(root: HTMLElement) {
  const T = JSON.parse(root.dataset.t ?? '{}') as CornerStrings;
  const $ = <E extends Element = HTMLElement>(sel: string, from: ParentNode = root) => from.querySelector<E>(sel);
  const $$ = <E extends Element = HTMLElement>(sel: string, from: ParentNode = root) => [...from.querySelectorAll<E>(sel)];
  const say = announcer($('[aria-live]'));
  const prefs = loadPrefs();
  const motion = moves(prefs);
  let theme: Theme = loadTheme();

  const sceneQ = $('.rn-scene');
  const camQ = $('.rn-cam');
  const veilQ = $('.rn-veil');
  const viewEl = { letter: $('[data-view="letter"]'), stack: $('[data-view="stack"]'), art: $('[data-view="art"]') };
  if (!sceneQ || !camQ || !veilQ || !viewEl.letter || !viewEl.stack || !viewEl.art) return;
  const scene: HTMLElement = sceneQ;
  const cam: HTMLElement = camQ;
  const veil: HTMLElement = veilQ;
  const views = viewEl as Record<View, HTMLElement>;
  const env = $('.rn-env', scene);
  const openers: Record<View, HTMLElement | null> = { letter: env, stack: $('.rn-laptop', scene), art: $('.rn-line', scene) };
  const backText = $('.rn-back-t');
  const tabs = $$<HTMLAnchorElement>('.rn-tab');
  const langLinks = $$<HTMLAnchorElement>('[data-lang-link]');
  const langBase = new Map(langLinks.map((a) => [a, a.getAttribute('href') ?? '']));

  guardViewTransitions(T.home);

  // ================================================================ Barra: tema, accesibilidad, letra legible
  const syncTheme = () => $('.pg-tgl')?.setAttribute('aria-pressed', String(theme === 'soul'));
  syncTheme();
  const setLegible = (on: boolean) => {
    views.letter.classList.toggle('is-legible', on);
    $('[data-act="legible"]')?.setAttribute('aria-checked', String(on));
  };
  setLegible(prefs.legible);
  const pop = $('#a11y-pop');
  const popBtn = $('[data-act="pop"]');
  const closePop = () => {
    if (!pop || pop.hidden) return false;
    pop.hidden = true;
    popBtn?.setAttribute('aria-expanded', 'false');
    return true;
  };

  // Stickers: se arrastran siempre; su animación solo corre con movimiento.
  initPageStickers(root, { key: 'rnstk', canPlay: () => !root.classList.contains('no-anim') });

  // ================================================================ Cámara
  // .rn-cam tiene transform-origin 0 0: un punto p del escritorio queda en pantalla en t + s·p. Las medidas se toman
  // con la cámara donde esté y se llevan a «cámara en reposo» invirtiendo su transformación.
  const camNow = (): Cam => ({
    x: Number(gsap.getProperty(cam, 'x')) || 0,
    y: Number(gsap.getProperty(cam, 'y')) || 0,
    s: Number(gsap.getProperty(cam, 'scale')) || 1,
  });
  const box = () => scene.getBoundingClientRect();
  const band = (name: string) => parseFloat(getComputedStyle(scene).getPropertyValue(name)) || 0;
  function at0(el: Element): Box {
    const r = el.getBoundingClientRect();
    const o = box();
    const c = camNow();
    return { x: (r.left - o.left - c.x) / c.s, y: (r.top - o.top - c.y) / c.s, w: r.width / c.s, h: r.height / c.s };
  }
  const aim = (f: Box, s: number, cx: number, cy: number): Cam => ({ s, x: cx - s * (f.x + f.w / 2), y: cy - s * (f.y + f.h / 2) });
  const screenImg = $('.rn-screen-img', scene);
  function camFor(v: View): Cam {
    const o = box();
    const top = band('--rn-top');
    const h = o.height - top - band('--rn-bot');
    if (v === 'stack' && screenImg) {
      // Se acerca a la laptop; lo demás lo hace el fondo nítido que crece desde la pantalla (paintPanel).
      const f = at0(screenImg);
      return aim(f, clamp(1.15, 1.7, (o.width * 0.42) / f.w), o.width / 2, o.height / 2);
    }
    if (v === 'letter' && env) {
      const f = at0(env);
      return aim(f, clamp(1.1, 1.4, Math.min((h * 0.4) / f.h, (o.width * 0.5) / f.w)), o.width / 2, top + h * 0.62);
    }
    const line = openers.art;
    if (!line) return { x: 0, y: 0, s: 1 };
    const f = at0(line);
    return aim(f, clamp(1.1, 1.6, Math.min((o.width * 0.9) / f.w, (h * 0.6) / f.h)), o.width / 2, top + h * 0.4);
  }
  const camTo = (tl: Tl, c: Cam, at: number, duration = 0.72) =>
    tl.to(cam, { x: c.x, y: c.y, scale: c.s, duration, ease: CAM_EASE }, at);
  const HOME: Cam = { x: 0, y: 0, s: 1 };

  // ================================================================ La carta
  const L = views.letter;
  const papers = $('.rn-papers', L);
  const sheets = $$('.rn-sheet', L);
  const ltNav = $('.rn-lt-nav', L);
  const ltPrev = $<HTMLButtonElement>('[data-sheet-go="-1"]', L);
  const ltNext = $<HTMLButtonElement>('[data-sheet-go="1"]', L);
  const ltCount = $('.rn-lt-count', L);
  const sigPaths = $$<SVGPathElement>('.rn-sign path', L);
  const stamp = $('.nb-stamp', L);
  const envLetter = env ? $('.rn-env-letter', env) : null;
  /** Montón de hojas: la de arriba recta y las de abajo asomando. */
  const PILE = [
    { x: 0, y: 0, rotation: 0 },
    { x: 7, y: 9, rotation: 1.6 },
    { x: -7, y: 14, rotation: -1.4 },
  ];
  const pile = (p: number) => PILE[Math.min(p, PILE.length - 1)];
  let sheet = 0;
  let sheetTl: Tl | null = null;
  let unfolded = false;
  let signed = false;
  const posOf = (i: number) => (i - sheet + sheets.length) % sheets.length;
  const fill = (tpl: string | undefined, n: number, total: number) =>
    (tpl ?? '').replace('{n}', String(n)).replace('{t}', String(total));

  function layPile(place: boolean) {
    sheets.forEach((el, i) => {
      const p = posOf(i);
      el.dataset.pos = String(p);
      el.inert = p !== 0;
      if (place) gsap.set(el, pile(p));
    });
    if (ltPrev) ltPrev.disabled = sheet === 0;
    if (ltNext) ltNext.disabled = sheet === sheets.length - 1;
    if (ltCount) ltCount.textContent = fill(ltCount.dataset.of, sheet + 1, sheets.length);
  }
  if (motion) stamp?.classList.add('is-armed');

  function sign() {
    if (signed) return;
    signed = true;
    if (!motion || !sigPaths.length) return void stamp?.classList.add('is-inked');
    writeSignature(sigPaths, 0.4, 1.35).eventCallback('onComplete', () => stamp?.classList.add('is-inked'));
  }

  /** Pasa la hoja: la de arriba sale por la izquierda y se mete al fondo del montón (o al revés). */
  function turn(dir: 1 | -1) {
    const next = sheet + dir;
    if (next < 0 || next >= sheets.length || !papers) return;
    sheetTl?.progress(1);
    const moving = dir === 1 ? sheets[sheet] : sheets[next];
    sheet = next;
    const target = pile(posOf(sheets.indexOf(moving)));
    if (!motion) layPile(true);
    else {
      const out = { x: -papers.clientWidth * 0.66, y: -8, rotation: -7 };
      const tl = gsap.timeline({ onComplete: () => void (sheetTl = null) });
      tl.to(moving, { ...out, duration: 0.3, ease: dir === 1 ? 'power2.in' : 'power2.out' }, 0)
        .call(() => layPile(false), [], 0.3)
        .to(moving, { ...target, duration: 0.42, ease: EASE_OUT }, 0.3);
      sheets.forEach((el, i) => {
        if (el !== moving) tl.to(el, { ...pile(posOf(i)), duration: 0.46, ease: EASE_OUT }, dir === 1 ? 0.08 : 0.22);
      });
      sheetTl = tl;
    }
    if (ltCount) say(ltCount.textContent ?? '');
    if (sheet === sheets.length - 1) sign();
  }
  L.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-sheet-go]');
    if (b) turn(b.dataset.sheetGo === '-1' ? -1 : 1);
  });
  // Deslizar con el dedo pasa la hoja.
  if (papers) {
    let sw: { id: number; x: number; y: number } | null = null;
    papers.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') sw = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    papers.addEventListener('pointerup', (e) => {
      if (!sw || e.pointerId !== sw.id) return;
      const dx = e.clientX - sw.x;
      const dy = e.clientY - sw.y;
      sw = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) turn(dx < 0 ? 1 : -1);
    });
    papers.addEventListener('pointercancel', () => void (sw = null));
  }

  /**
   * La carta sale del sobre doblada en tres y se desdobla en el aire. Se arma con tres copias de la primera hoja, cada
   * una recortada a su tercio (rincon.css: .rn-fold); al terminar se quita y queda la hoja real, idéntica.
   */
  function unfold(): Tl | null {
    if (!papers || !envLetter || !sheets[0]) return null;
    const er = envLetter.getBoundingClientRect();
    env?.classList.add('is-empty');
    const rig = document.createElement('div');
    rig.className = 'rn-fold';
    rig.setAttribute('aria-hidden', 'true');
    const shade = document.createElement('div');
    shade.className = 'rn-fold-shade';
    rig.append(shade);
    const panels = [1, 2, 3].map((i) => {
      const panel = document.createElement('div');
      panel.className = `rn-fp rn-fp--${i}`;
      const face = document.createElement('div');
      face.className = 'rn-fp-face';
      const copy = sheets[0].cloneNode(true) as HTMLElement;
      copy.removeAttribute('style');
      copy.removeAttribute('data-sheet');
      // La copia es solo imagen (va dentro de un aria-hidden): sin región, nombre ni parada de tabulador.
      copy.querySelector('.rn-sheet-in')?.removeAttribute('role');
      copy.querySelector('.rn-sheet-in')?.removeAttribute('aria-label');
      copy.querySelector('.rn-sheet-in')?.removeAttribute('tabindex');
      copy.inert = true;
      face.append(copy);
      const back = document.createElement('div');
      back.className = 'rn-fp-face rn-fp-back';
      if (i === 1) {
        const t = document.createElement('span');
        t.textContent = T.forYou;
        back.append(t);
      }
      panel.append(face, back);
      rig.append(panel);
      return panel;
    });
    papers.append(rig);
    const pr = papers.getBoundingClientRect();
    const packet = { x: pr.left, y: pr.top + pr.height / 3, w: pr.width, h: pr.height / 3 };
    const s0 = (er.width / packet.w) * 1.08;
    gsap.set(rig, {
      x: er.left + er.width / 2 - (packet.x + packet.w / 2),
      y: er.top + er.height / 2 - (packet.y + packet.h / 2),
      scale: s0,
      rotation: -6,
      transformOrigin: '50% 50%',
    });
    gsap.set(shade, { scaleY: 1 / 3, transformOrigin: '50% 50%' });
    gsap.set(panels[0], { rotationX: -180, z: 2, transformOrigin: '50% 100%' });
    gsap.set(panels[2], { rotationX: 180, z: 1, transformOrigin: '50% 0%' });
    gsap.set(sheets, { autoAlpha: 0 });
    gsap.set(papers, { autoAlpha: 1, y: 0 });
    return gsap
      .timeline({
        onComplete: () => {
          rig.remove();
          gsap.set(sheets[0], { autoAlpha: 1 });
          gsap.to(sheets.slice(1), { autoAlpha: 1, duration: 0.3 });
          if (ltNav) gsap.to(ltNav, { autoAlpha: 1, duration: 0.3 });
          unfolded = true;
        },
      })
      .to(rig, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.66, ease: 'power2.inOut' }, 0)
      .to(panels[0], { rotationX: 0, z: 0, duration: 0.4, ease: 'power2.inOut' }, 0.32)
      .to(panels[2], { rotationX: 0, z: 0, duration: 0.4, ease: 'power2.inOut' }, 0.54)
      .to(shade, { scaleY: 1, duration: 0.62, ease: 'power2.inOut' }, 0.32);
  }

  function enterLetter(tl: Tl, prev: ViewKey) {
    L.classList.add('is-open');
    if (!papers) return;
    const fancy = prev === 'desk' && !unfolded && !!env && !!envLetter;
    gsap.set([papers, ltNav], { autoAlpha: 0, y: 0 });
    camTo(tl, camFor('letter'), 0, prev === 'desk' ? 0.66 : 0.6);
    if (fancy) {
      tl.call(() => env?.classList.add('is-open'), [], 0.12);
      tl.to(veil, { autoAlpha: 1, duration: 0.36, ease: 'power1.out' }, 0.66);
      tl.call(() => track(unfold()), [], 0.66);
      return;
    }
    tl.call(() => env?.classList.add('is-open', 'is-empty'), [], 0.08);
    tl.to(veil, { autoAlpha: 1, duration: 0.34, ease: 'power1.out' }, 0.12);
    tl.fromTo(papers, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: EASE_OUT }, 0.28);
    gsap.set(sheets, { autoAlpha: 1 });
    if (ltNav) tl.to(ltNav, { autoAlpha: 1, duration: 0.3 }, 0.5);
  }
  function leaveLetter(tl: Tl, next: ViewKey) {
    tl.to([papers, ltNav], { autoAlpha: 0, y: 22, duration: 0.24, ease: 'power2.in' }, 0);
    tl.call(() => L.classList.remove('is-open'), [], 0.25);
    if (next === 'desk' && env) {
      tl.call(
        () => {
          env.classList.remove('is-open', 'is-empty');
          env.classList.add('is-shut');
        },
        [],
        0.3,
      );
      tl.call(() => env.classList.remove('is-shut'), [], 1.05);
    }
  }

  // ================================================================ Lo que uso (la pantalla)
  const S = views.stack;
  const win = $('.rn-win', S);
  const sbg = $('.rn-screen-bg', S);
  const wTabs = $$<HTMLButtonElement>('[role="tab"]', S);
  const wPanels = $$('[role="tabpanel"]', S);
  const wLang = $('.rn-win-lang', S);
  let typed = false;
  function selectFile(i: number, focus = false) {
    wTabs.forEach((t, k) => {
      t.setAttribute('aria-selected', String(k === i));
      t.tabIndex = k === i ? 0 : -1;
    });
    wPanels.forEach((p, k) => (p.hidden = k !== i));
    if (wLang) wLang.textContent = wTabs[i]?.dataset.lang ?? '';
    if (focus) wTabs[i]?.focus();
  }
  S.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLButtonElement>('[role="tab"]');
    if (t) selectFile(wTabs.indexOf(t));
  });
  $('[role="tablist"]', S)?.addEventListener('keydown', (e) => {
    const i = wTabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const n = wTabs.length;
    const to =
      e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    selectFile(to, true);
  });
  // En celular la tira de archivos se desplaza de lado: se desvanece por la orilla que esconde más pestañas
  // (is-more-l / is-more-r). La ventana pinta detrás la misma banda oscura (--rn-strip) para que esa orilla no se aclare.
  const wStrip = $('[role="tablist"]', S);
  if (wStrip) {
    const edge = () => {
      const max = wStrip.scrollWidth - wStrip.clientWidth;
      wStrip.classList.toggle('is-more-l', max > 8 && wStrip.scrollLeft > 8);
      wStrip.classList.toggle('is-more-r', max > 8 && wStrip.scrollLeft < max - 8);
    };
    wStrip.addEventListener('scroll', edge, { passive: true });
    // También las pestañas: cambian de ancho al cargar la fuente o con «Texto más grande» sin que la tira cambie.
    const ro = new ResizeObserver(() => {
      edge();
      win?.style.setProperty('--rn-strip', `${wStrip.offsetHeight}px`);
    });
    [wStrip, ...wTabs].forEach((el) => ro.observe(el));
  }

  // El fondo nítido tiene la proporción de la imagen (16:9) y cubre la vista. Con e = 0 se encima exacto sobre la
  // pantalla de la laptop (y la sigue mientras la cámara se mueve); con e = 1 ocupa toda la ventana.
  let S0: Box | null = null;
  let PB = { w: 0, h: 0, l: 0, t: 0 };
  function sizePanel() {
    if (!sbg) return;
    const o = S.getBoundingClientRect();
    const w = Math.max(o.width, (o.height * 16) / 9);
    const h = (w * 9) / 16;
    const l = (o.width - w) / 2;
    const t = (o.height - h) / 2;
    PB = { w, h, l: o.left + l, t: o.top + t };
    Object.assign(sbg.style, { width: `${w}px`, height: `${h}px`, left: `${l}px`, top: `${t}px` });
  }
  function paintPanel(e: number) {
    if (!sbg || !S0) return;
    const c = camNow();
    const o = box();
    const sx = o.left + c.x + c.s * S0.x;
    const sy = o.top + c.y + c.s * S0.y;
    const sw = c.s * S0.w;
    const sh = c.s * S0.h;
    const k = Math.max(sw / PB.w, sh / PB.h);
    const dl = sx + (sw - PB.w * k) / 2;
    const dt = sy + (sh - PB.h * k) / 2;
    const u = 1 - e;
    sbg.style.transform = `translate(${(dl - PB.l) * u}px, ${(dt - PB.t) * u}px) scale(${k + (1 - k) * e})`;
    const cut = [(sy - dt) / k, PB.w - (sx + sw - dl) / k, PB.h - (sy + sh - dt) / k, (sx - dl) / k].map((v) => Math.max(0, v * u));
    sbg.style.clipPath = e >= 1 ? '' : `inset(${cut.map((v) => `${v}px`).join(' ')} round ${(4 / k) * u}px)`;
  }
  const resetPanel = () => {
    if (!sbg) return;
    sbg.style.transform = '';
    sbg.style.clipPath = '';
  };

  function enterStack(tl: Tl, prev: ViewKey) {
    S.classList.add('is-open');
    if (!win || !sbg || !screenImg) return;
    sizePanel();
    S0 = at0(screenImg);
    gsap.set(win, { autoAlpha: 0, scale: 0.94, y: 14 });
    gsap.set(sbg, { autoAlpha: 0 });
    if (prev !== 'desk') tl.to(veil, { autoAlpha: 0, duration: 0.3 }, 0);
    // La cámara se acerca a la laptop y, a medio camino, la pantalla se abre hasta llenar la ventana.
    camTo(tl, camFor('stack'), 0, 0.9);
    const pan = { e: 0 };
    tl.call(
      () => {
        paintPanel(0);
        gsap.set(sbg, { autoAlpha: 1 });
      },
      [],
      0.36,
    );
    tl.to(pan, { e: 1, duration: 0.68, ease: CAM_EASE, onUpdate: () => paintPanel(pan.e) }, 0.36);
    tl.call(() => scene.classList.add('is-hidden'), [], 1.05);
    tl.to(win, { autoAlpha: 1, scale: 1, y: 0, duration: 0.42, ease: EASE_OUT }, 0.92);
    if (!typed) {
      typed = true;
      const lines = $$('li', wPanels[0] ?? S);
      tl.from(lines, { autoAlpha: 0, x: -6, duration: 0.2, stagger: 0.03, ease: 'power2.out' }, 1.0);
    }
  }
  function leaveStack(tl: Tl) {
    if (!win || !sbg) return void tl.call(() => S.classList.remove('is-open'), [], 0.2);
    // La escena vuelve de una vez (el fondo nítido aún la tapa toda) para que el foco pueda regresar a la laptop.
    scene.classList.remove('is-hidden');
    if (screenImg) S0 = at0(screenImg);
    tl.to(win, { autoAlpha: 0, scale: 0.97, duration: 0.18, ease: 'power2.in' }, 0);
    // La pantalla se cierra de regreso a la laptop mientras la cámara se aleja (la sigue hasta encimarse).
    const pan = { e: 1 };
    tl.to(pan, { e: 0, duration: 0.62, ease: CAM_EASE, onUpdate: () => paintPanel(pan.e) }, 0.14);
    tl.set(sbg, { autoAlpha: 0 }, 0.77);
    tl.call(
      () => {
        S.classList.remove('is-open');
        resetPanel();
      },
      [],
      0.78,
    );
  }

  // ================================================================ Mi arte (el tendedero en grande)
  const G = views.art;
  const stage = $('.rn-gl-stage', G);
  const trackEl = $('.rn-gl-track', G);
  const items = $$('.rn-gl-item', G);
  const glNav = $('.rn-gl-nav', G);
  const glHint = $('.rn-gl-hint', G);
  const glLine = $('.rn-gl-line', G);
  const glCount = $('.rn-gl-count', G);
  const glPrev = $<HTMLButtonElement>('[data-go="-1"]', G);
  const glNext = $<HTMLButtonElement>('[data-go="1"]', G);
  const prints = $$('.rn-print', scene);
  let cur = 0;
  let snapTw: gsap.core.Tween | null = null;
  const printOf = (it: HTMLElement | undefined) => prints.find((p) => p.dataset.piece === it?.dataset.piece);
  // Piezas con dos versiones: la segunda imagen ya está en el documento; se cruza con la primera.
  $$<HTMLImageElement>('.rn-gl-alt', G).forEach((img) => {
    img.hidden = false;
    img.setAttribute('aria-hidden', 'true');
  });
  $$('.rn-gl-back', G).forEach((b) => (b.inert = true));

  const trackX = () => Number(gsap.getProperty(trackEl, 'x')) || 0;
  const centerX = (i: number) => {
    const it = items[i];
    return stage && it ? stage.clientWidth / 2 - (it.offsetLeft + it.offsetWidth / 2) : 0;
  };
  function syncArt(announce: boolean) {
    if (glPrev) glPrev.disabled = cur === 0;
    if (glNext) glNext.disabled = cur === items.length - 1;
    const text = fill(glCount?.dataset.of, cur + 1, items.length);
    if (glCount) glCount.textContent = text;
    items.forEach((it, i) => (i === cur ? it.setAttribute('aria-current', 'true') : it.removeAttribute('aria-current')));
    if (announce) say(items[cur]?.getAttribute('aria-label') ?? text);
  }
  function snapTo(i: number, o: { instant?: boolean; announce?: boolean } = {}) {
    if (!trackEl || !items.length) return;
    const changed = i !== cur;
    cur = clamp(0, items.length - 1, i);
    syncArt(!!o.announce && changed);
    const x = centerX(cur);
    snapTw?.kill();
    if (o.instant || !motion) return void gsap.set(trackEl, { x });
    const d = Math.abs(x - trackX());
    snapTw = gsap.to(trackEl, { x, duration: clamp(0.4, 0.85, 0.36 + d / 2400), ease: EASE_OUT });
  }
  /** Las piezas se mecen desde su pinza: se van hacia atrás al moverse y regresan oscilando. */
  function swing(lean: number) {
    if (!motion) return;
    gsap
      .timeline()
      .to(items, { rotation: lean, duration: 0.22, ease: 'power2.out', overwrite: 'auto' })
      .to(items, { rotation: 0, duration: 1.3, ease: 'elastic.out(1, 0.32)' });
  }
  function step(dir: 1 | -1) {
    const to = cur + dir;
    if (to < 0 || to >= items.length) return;
    snapTo(to, { announce: true });
    swing(-dir * 4.5);
  }
  function setFlip(it: HTMLElement, on: boolean) {
    it.classList.toggle('is-flipped', on);
    // La etiqueta visible (y el nombre accesible) cambia por CSS según aria-pressed: «Voltéala…» ↔ «Ver la pieza».
    $('[data-flip]', it)?.setAttribute('aria-pressed', String(on));
    const back = $('.rn-gl-back', it);
    if (back) back.inert = !on;
  }
  /** Piezas con dos versiones (Nueva vida, Latido): la segunda imagen se cruza con la primera. */
  function setLight(it: HTMLElement, alt: boolean) {
    it.classList.toggle('is-alt', alt);
    $$('[data-light]', it).forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.light === '1') === alt)));
    const [a, b] = $$<HTMLImageElement>('.rn-gl-img img', it);
    a?.setAttribute('aria-hidden', String(alt));
    b?.setAttribute('aria-hidden', String(!alt));
  }

  // Arrastre con inercia: el tendedero se jala de lado y se acomoda en la pieza más cercana.
  let justDragged = false;
  if (trackEl && stage) {
    let drag: { id: number; sx: number; sy: number; x0: number; moved: boolean; pts: [number, number][] } | null = null;
    let leanTo: ((v: number) => void)[] = [];
    const bounds = () => [centerX(items.length - 1), centerX(0)] as const;
    const rubber = (x: number) => {
      const [min, max] = bounds();
      return x > max ? max + (x - max) * 0.35 : x < min ? min + (x - min) * 0.35 : x;
    };
    /** px/ms en los últimos ~100 ms del arrastre. */
    const velocity = (pts: [number, number][]) => {
      if (pts.length < 2) return 0;
      const a = pts[0];
      const b = pts[pts.length - 1];
      return b[1] > a[1] ? (b[0] - a[0]) / (b[1] - a[1]) : 0;
    };
    trackEl.addEventListener('dragstart', (e) => e.preventDefault());
    trackEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target as Element).closest('button, a, .rn-gl-back')) return;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: trackX(), moved: false, pts: [] };
    });
    trackEl.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        if (Math.abs(e.clientY - drag.sy) > Math.abs(dx)) return void (drag = null);
        drag.moved = true;
        snapTw?.kill();
        trackEl.setPointerCapture(e.pointerId);
        trackEl.classList.add('is-dragging');
        glHint?.classList.add('is-done');
        leanTo = motion ? items.map((it) => gsap.quickTo(it, 'rotation', { duration: 0.4, ease: 'power3' })) : [];
      }
      gsap.set(trackEl, { x: rubber(drag.x0 + dx) });
      drag.pts.push([e.clientX, e.timeStamp]);
      while (drag.pts.length > 2 && e.timeStamp - drag.pts[0][1] > 100) drag.pts.shift();
      const lean = clamp(-7, 7, velocity(drag.pts) * 9);
      leanTo.forEach((f) => f(lean));
    });
    const release = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (!d.moved) return;
      justDragged = true;
      window.setTimeout(() => (justDragged = false), 0);
      trackEl.classList.remove('is-dragging');
      d.pts.push([e.clientX, e.timeStamp]);
      const proj = trackX() + velocity(d.pts) * 220;
      let best = cur;
      items.forEach((_, i) => {
        if (Math.abs(centerX(i) - proj) < Math.abs(centerX(best) - proj)) best = i;
      });
      snapTo(best, { announce: true });
      if (motion) gsap.to(items, { rotation: 0, duration: 1.4, ease: 'elastic.out(1, 0.3)' });
    };
    trackEl.addEventListener('pointerup', release);
    trackEl.addEventListener('pointercancel', release);
    // Un clic al final de un arrastre no voltea ni abre nada.
    trackEl.addEventListener(
      'click',
      (e) => {
        if (!justDragged) return;
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
    // Si el foco llega con Tab a una pieza fuera de cuadro, el tendedero la trae al centro.
    trackEl.addEventListener('focusin', (e) => {
      const it = (e.target as Element).closest<HTMLElement>('.rn-gl-item');
      const i = it ? items.indexOf(it) : -1;
      if (i >= 0 && i !== cur && view === 'art') snapTo(i, { announce: true });
    });
  }
  G.addEventListener('click', (e) => {
    const t = e.target as Element;
    const it = t.closest<HTMLElement>('.rn-gl-item');
    const go = t.closest<HTMLElement>('[data-go]');
    if (go) return step(go.dataset.go === '-1' ? -1 : 1);
    if (!it) return;
    if (t.closest('[data-flip]')) return setFlip(it, !it.classList.contains('is-flipped'));
    const light = t.closest<HTMLElement>('[data-light]');
    if (light) return setLight(it, light.dataset.light === '1');
    // Tocar una pieza: si no es la del centro, viene al centro; si lo es, se voltea.
    if (t.closest('.rn-gl-card') && !t.closest('.rn-gl-back')) {
      const i = items.indexOf(it);
      if (i !== cur) {
        snapTo(i, { announce: true });
        swing(i > cur ? -4.5 : 4.5);
      } else setFlip(it, !it.classList.contains('is-flipped'));
    }
  });

  /** Lleva la pieza `it` de donde está a la caja `p` (la miniatura del tendedero), o al revés. */
  function flipFrom(it: HTMLElement, p: DOMRect | Box, rotate: number) {
    const img = $('.rn-gl-img', it);
    if (!img) return null;
    const K = it.getBoundingClientRect();
    const C = img.getBoundingClientRect();
    const pw = 'width' in p ? p.width : p.w;
    const pl = 'left' in p ? p.left : p.x;
    const pt = 'top' in p ? p.top : p.y;
    const s = pw / C.width;
    const ox = K.left + K.width / 2;
    const oy = K.top;
    return { x: pl - ox - s * (C.left - ox), y: pt - oy - s * (C.top - oy), scale: s, rotation: rotate };
  }
  const tilt = (el: Element) => parseFloat(getComputedStyle(el).rotate) || 0;
  let artStart = 0;
  function enterArt(tl: Tl, prev: ViewKey) {
    G.classList.add('is-open', 'is-warm');
    snapTo(artStart, { instant: true });
    const it = items[cur];
    const others = items.filter((x) => x !== it);
    const tools = it ? $('.rn-gl-tools', it) : null;
    const pr = printOf(it);
    const prImg = pr ? $('img', pr) : null;
    camTo(tl, camFor('art'), 0, 0.74);
    tl.to(veil, { autoAlpha: 1, duration: 0.4, ease: 'power1.out' }, 0.1);
    const from = prev === 'desk' && it && prImg ? flipFrom(it, prImg.getBoundingClientRect(), pr ? tilt(pr) : 0) : null;
    if (it && from && pr) {
      // La pieza se descuelga del tendedero chico y se cuelga en el grande.
      tl.set(pr, { visibility: 'hidden' }, 0);
      tl.fromTo(it, { x: from.x, y: from.y, scale: from.scale }, { x: 0, y: 0, scale: 1, duration: 0.78, ease: CAM_EASE }, 0);
      tl.fromTo(it, { rotation: from.rotation }, { rotation: 0, duration: 1.2, ease: 'elastic.out(1, 0.42)' }, 0.42);
    } else if (it) {
      tl.fromTo(it, { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.5, ease: EASE_OUT }, 0.25);
    }
    if (tools) tl.fromTo(tools, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 0.72);
    others.forEach((o) => {
      const side = items.indexOf(o) < cur ? -1 : 1;
      tl.fromTo(o, { autoAlpha: 0, x: side * 60 }, { autoAlpha: 1, x: 0, duration: 0.5, ease: EASE_OUT }, 0.42);
    });
    if (glLine) tl.fromTo(glLine, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.3);
    tl.fromTo([glNav, glHint], { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 0.62);
    tl.set(items, { clearProps: 'x,y,scale,transform,visibility,opacity' }, 1.65);
  }
  function leaveArt(tl: Tl, next: ViewKey) {
    const it = items[cur];
    const pr = printOf(it);
    const prImg = pr ? $('img', pr) : null;
    tl.to([glNav, glHint, glLine, ...items.filter((x) => x !== it)], { autoAlpha: 0, duration: 0.2 }, 0);
    let end = 0.26;
    if (next === 'desk' && it && pr && prImg) {
      // De regreso, la pieza vuelve a su pinza: llega justo cuando la cámara termina de alejarse.
      const r = at0(prImg);
      const o = box();
      const to = flipFrom(it, { x: o.left + r.x, y: o.top + r.y, w: r.w, h: r.h }, tilt(pr));
      const tools = $('.rn-gl-tools', it);
      if (tools) tl.to(tools, { autoAlpha: 0, duration: 0.15 }, 0);
      if (to) {
        setFlip(it, false);
        tl.to(it, { x: to.x, y: to.y, scale: to.scale, rotation: to.rotation, duration: 0.66, ease: CAM_EASE }, 0.1);
        end = 0.76;
      }
    } else if (it) tl.to(it, { autoAlpha: 0, y: 24, duration: 0.24, ease: 'power2.in' }, 0);
    tl.call(
      () => {
        G.classList.remove('is-open');
        gsap.set(prints, { clearProps: 'visibility' });
        gsap.set(items, { clearProps: 'x,y,scale,rotation,transform,visibility,opacity' });
        gsap.set([glNav, glHint, glLine], { clearProps: 'visibility,opacity' });
        $$('.rn-gl-tools', G).forEach((t) => gsap.set(t, { clearProps: 'visibility,opacity' }));
      },
      [],
      end,
    );
  }
  /** Al tocar el tendedero del escritorio, la galería abre en la pieza más cercana al clic. */
  function pieceAt(e: MouseEvent) {
    if (e.detail === 0) return cur;
    const hit = (e.target as Element).closest<HTMLElement>('.rn-print');
    let pick = hit;
    if (!pick) {
      let best = Infinity;
      prints.forEach((p) => {
        const r = p.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - e.clientX);
        if (d < best) {
          best = d;
          pick = p;
        }
      });
    }
    const i = items.findIndex((it) => it.dataset.piece === pick?.dataset.piece);
    return i < 0 ? cur : i;
  }

  // ================================================================ Preparar cada vista (una vez, al «calentarla»)
  const prepped = new Set<View>();
  function prep(k: View) {
    views[k].classList.add('is-warm');
    if (prepped.has(k)) return;
    prepped.add(k);
    if (k === 'letter') {
      if (motion) hideSignature(sigPaths);
      layPile(true);
    }
  }

  // ================================================================ Vistas: router con el hash
  let view: ViewKey = 'desk';
  let tl: Tl | null = null;
  let subs: (Tl | null)[] = [];
  let pendingBack = false;
  /** ¿Se está navegando con Tab? (el mouse o el dedo lo apagan; Esc y las flechas no cuentan). */
  let keyNav = false;
  document.addEventListener('pointerdown', () => void (keyNav = false), { capture: true, passive: true });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Tab') {
        keyNav = true;
        $$('.is-quiet', root).forEach((q) => q.classList.remove('is-quiet'));
      }
    },
    { capture: true },
  );
  const track = (t: Tl | null) => void subs.push(t);
  const keyOf = (hash: string): ViewKey => {
    let id = hash.replace(/^#/, '');
    try {
      id = decodeURIComponent(id);
    } catch {
      /* hash mal formado: escritorio */
    }
    return VIEWS.find((k) => T.ids[k] === id) ?? 'desk';
  };
  /** Termina al instante la transición en curso (y lo que haya lanzado). */
  function finish() {
    tl?.progress(1);
    tl?.kill();
    tl = null;
    subs.forEach((s) => s?.progress(1));
    subs = [];
  }
  function syncChrome() {
    const open = view !== 'desk';
    scene.inert = open;
    root.classList.toggle('is-viewing', open);
    tabs.forEach((a) => (a.dataset.tab === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (backText) backText.textContent = open ? T.toDesk : T.back;
    langLinks.forEach((a) => {
      const code = a.dataset.langLink === 'en' ? 'en' : 'es';
      a.setAttribute('href', (langBase.get(a) ?? '') + (open ? `#${T.other[code][view as View]}` : ''));
    });
  }
  /** Sin animación: deja la cámara, el velo y la vista como quedarían al final. */
  function settle(prev: ViewKey, next: ViewKey) {
    if (prev !== 'desk') {
      views[prev].classList.remove('is-open');
      gsap.set(prints, { clearProps: 'visibility' });
      if (prev === 'stack') {
        resetPanel();
        gsap.set(sbg, { autoAlpha: 0 });
      }
    }
    scene.classList.toggle('is-hidden', next === 'stack');
    env?.classList.toggle('is-open', next === 'letter');
    env?.classList.toggle('is-empty', next === 'letter');
    if (next === 'desk') {
      gsap.set(cam, { x: 0, y: 0, scale: 1 });
      gsap.set(veil, { autoAlpha: 0 });
      return;
    }
    views[next].classList.add('is-open', 'is-warm');
    const c = camFor(next);
    gsap.set(cam, { x: c.x, y: c.y, scale: c.s });
    gsap.set(veil, { autoAlpha: next === 'stack' ? 0 : 1 });
    if (next === 'letter') {
      unfolded = true;
      gsap.set([papers, ltNav, ...sheets], { autoAlpha: 1, y: 0 });
      layPile(true);
    } else if (next === 'stack') {
      sizePanel();
      resetPanel();
      gsap.set(sbg, { autoAlpha: 1 });
      gsap.set(win, { autoAlpha: 1, scale: 1, y: 0 });
      typed = true;
    } else snapTo(artStart, { instant: true });
  }
  function go(next: ViewKey, o: { instant?: boolean } = {}) {
    pendingBack = false;
    if (next === view) return;
    finish();
    const prev = view;
    view = next;
    syncChrome();
    if (next !== 'desk') prep(next);
    if (o.instant || !motion) settle(prev, next);
    else {
      const t = gsap.timeline({ onComplete: () => void (tl = null) });
      if (prev === 'letter') leaveLetter(t, next);
      else if (prev === 'stack') leaveStack(t);
      else if (prev === 'art') leaveArt(t, next);
      if (next === 'letter') enterLetter(t, prev);
      else if (next === 'stack') enterStack(t, prev);
      else if (next === 'art') enterArt(t, prev);
      else {
        camTo(t, HOME, prev === 'stack' ? 0.2 : 0.1, prev === 'stack' ? 0.78 : 0.66);
        if (prev !== 'stack') t.to(veil, { autoAlpha: 0, duration: 0.34, ease: 'power1.inOut' }, 0.12);
      }
      tl = t;
    }
    // Foco: a la vista que se abre (lee su título) o, al cerrar, al objeto que la abrió.
    if (next !== 'desk') views[next].focus({ preventScroll: true });
    else if (prev !== 'desk') {
      const el = openers[prev];
      if (el) {
        // Quien navega con el mouse no necesita ver el anillo de foco al volver (p. ej. al cerrar con Esc, que es una
        // tecla y hace que el navegador lo pinte): el foco regresa igual al objeto, solo que sin anillo hasta que se
        // use Tab. Quien navega con Tab lo sigue viendo.
        if (!keyNav) {
          el.classList.add('is-quiet');
          el.addEventListener('blur', () => el.classList.remove('is-quiet'), { once: true });
        }
        el.focus({ preventScroll: true, focusVisible: keyNav } as FocusOptions);
      }
      say(T.closed);
    }
  }
  /** Abrir desde la página (objeto, etiqueta, pestaña): agrega una entrada al historial si se sale del escritorio. */
  function request(next: ViewKey) {
    if (next === view) return;
    if (next === 'desk') return close();
    const url = `#${T.ids[next]}`;
    if (view === 'desk') history.pushState({ rnDepth: 1 }, '', url);
    else history.replaceState(history.state, '', url);
    go(next);
  }
  function close() {
    if (view === 'desk' || pendingBack) return;
    if ((history.state as { rnDepth?: number } | null)?.rnDepth) {
      pendingBack = true;
      history.back();
    } else {
      history.replaceState(null, '', location.pathname + location.search);
      go('desk');
    }
  }
  const fromUrl = () => go(keyOf(location.hash));
  window.addEventListener('popstate', fromUrl);
  window.addEventListener('hashchange', fromUrl);

  // ================================================================ Clics y teclas
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    const act = t.closest<HTMLElement>('[data-act]');
    if (act) {
      switch (act.dataset.act) {
        case 'back':
          e.preventDefault();
          return view === 'desk' ? goHome() : close();
        case 'theme':
          theme = theme === 'soul' ? 'mind' : 'soul';
          applyTheme(root, theme);
          saveTheme(theme);
          return syncTheme();
        case 'pop':
          if (!pop) return;
          pop.hidden = !pop.hidden;
          return act.setAttribute('aria-expanded', String(!pop.hidden));
        case 'legible':
          prefs.legible = !prefs.legible;
          savePrefs(prefs);
          return setLegible(prefs.legible);
        case 'lamp': {
          const off = !scene.classList.contains('is-off');
          scene.classList.toggle('is-off', off);
          act.setAttribute('aria-pressed', String(!off));
          return say(off ? T.lampOff : T.lampOn);
        }
      }
      return;
    }
    const opener = t.closest<HTMLElement>('[data-open]');
    if (opener && view === 'desk') {
      e.preventDefault();
      const k = opener.dataset.open as View;
      if (k === 'art') artStart = pieceAt(e);
      return request(k);
    }
    const tab = t.closest<HTMLAnchorElement>('.rn-tab');
    if (tab) {
      e.preventDefault();
      if (tab.dataset.tab === 'art' && view !== 'art') artStart = cur;
      return request((tab.dataset.tab ?? 'desk') as ViewKey);
    }
    // Clic en lo vacío alrededor de una vista abierta: de vuelta al escritorio.
    if (view !== 'desk' && t === views[view]) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') {
      if (closePop()) return void popBtn?.focus();
      if (view !== 'desk') {
        e.preventDefault();
        close();
      }
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const arrow = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (arrow && view === 'letter') {
      e.preventDefault();
      return turn(arrow);
    }
    if (arrow && view === 'art' && !(e.target as Element).closest?.('[role="tablist"]')) {
      e.preventDefault();
      return step(arrow);
    }
    if (view === 'desk' && !e.repeat && !(e.target as Element).closest?.('input, textarea, select, [contenteditable]')) press(e.code);
  });

  // ================================================================ Juguetes del escritorio
  // Teclado: la tecla dibujada se hunde con la tuya (o al tocarla).
  const kb = $('.rn-kb', scene);
  function press(code: string) {
    if (!kb || !code) return;
    const keys = $$(`[data-k="${CSS.escape(code)}"]`, kb);
    if (!keys.length) return;
    keys.forEach((k) => k.classList.add('is-down'));
    window.setTimeout(() => keys.forEach((k) => k.classList.remove('is-down')), 130);
  }
  kb?.addEventListener('pointerdown', (e) => {
    const k = (e.target as Element).closest<SVGElement>('[data-k]');
    if (k?.dataset.k) press(k.dataset.k);
  });
  // Mouse: sigue un poco al cursor (solo con mouse de verdad y con movimiento).
  const mouseG = $('.rn-mouse', scene);
  const pad = $('.rn-pad', scene);
  if (mouseG && pad && motion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const mx = gsap.quickTo(mouseG, 'x', { duration: 0.5, ease: 'power3' });
    const my = gsap.quickTo(mouseG, 'y', { duration: 0.5, ease: 'power3' });
    let padBox: DOMRect | null = null;
    window.addEventListener('resize', () => (padBox = null), { passive: true });
    scene.addEventListener('pointermove', (e) => {
      if (view !== 'desk' || e.pointerType !== 'mouse') return;
      padBox ??= pad.getBoundingClientRect();
      mx(clamp(-1, 1, (e.clientX - padBox.left - padBox.width / 2) / (innerWidth / 2)) * 13);
      my(clamp(-1, 1, (e.clientY - padBox.top - padBox.height / 2) / (innerHeight / 2)) * 9);
    });
  }
  /** Una ráfaga: el tendedero y la planta se mecen una vez (al llegar, como si la hoja hubiera hecho aire). */
  function breeze() {
    if (!motion) return;
    scene.classList.add('is-breeze');
    window.setTimeout(() => scene.classList.remove('is-breeze'), 2600);
  }

  // ================================================================ Llegada y regreso a la home
  handoff.takeArrival();
  if (root.classList.contains('is-enter')) {
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        root.classList.remove('is-enter');
        breeze();
      }),
    );
  }
  /** «Volver» desde el escritorio: la barra y las pestañas se van y la home acuesta la hoja otra vez. */
  function goHome() {
    const steps = handoff.stepsBackToHome(T.home, (history.state as { rnDepth?: number } | null)?.rnDepth ?? 0);
    const leave = () => (steps > 0 ? history.go(-steps) : location.assign(T.home));
    if (!motion) return leave();
    root.classList.add('is-leaving');
    handoff.markBack();
    window.setTimeout(leave, 300);
  }
  // «Atrás» del navegador hasta la home (sin pasar por el botón): que la home igual acueste la hoja.
  window.addEventListener('pageswap', (e) => {
    const act = (e as Event & { activation?: { navigationType?: string; entry?: { url?: string } } }).activation;
    if (motion && act?.navigationType === 'traverse' && path(act.entry?.url) === path(T.home)) handoff.markBack();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) root.classList.remove('is-leaving', 'is-enter');
  });

  // Las vistas no se pintan (ni bajan sus imágenes) hasta que hace falta: al acercarse a un objeto o en reposo.
  VIEWS.forEach((k) => {
    const near = () => prep(k);
    openers[k]?.addEventListener('pointerenter', near, { once: true });
    openers[k]?.addEventListener('focus', near, { once: true });
    $(`.rn-tab--${k}`)?.addEventListener('pointerenter', near, { once: true });
  });
  const idle = (fn: () => void) => {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 4000 });
    else window.setTimeout(fn, 2500);
  };
  window.addEventListener('load', () => window.setTimeout(() => idle(() => VIEWS.forEach(prep)), 1500), { once: true });

  // Si cambia el tamaño con una vista abierta, la cámara y el tendedero se reacomodan.
  let resizeT = 0;
  window.addEventListener(
    'resize',
    () => {
      window.clearTimeout(resizeT);
      resizeT = window.setTimeout(() => {
        if (view === 'desk' || tl) return;
        const c = camFor(view);
        gsap.set(cam, { x: c.x, y: c.y, scale: c.s });
        if (view === 'art') snapTo(cur, { instant: true });
        if (view === 'stack') sizePanel();
      }, 160);
    },
    { passive: true },
  );
  void document.fonts?.ready.then(() => {
    if (view === 'art' && !tl) snapTo(cur, { instant: true });
  });

  // Enlace directo a una vista (#carta…): abre sin animación.
  const initial = keyOf(location.hash);
  if (initial !== 'desk') go(initial, { instant: true });
}
