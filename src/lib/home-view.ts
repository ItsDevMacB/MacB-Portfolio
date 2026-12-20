// Valores con los que se renderiza la página principal en el servidor.
// Es el estado inicial del sitio (MENTE, splash, movimiento completo); el script
// de la página (scripts/home.ts) aplica después las preferencias guardadas.
// Foto de Quién soy (tratamiento de Figma Make): duotono tinta/crema, a color y la silueta del troquel.
import photoColorImg from '../assets/macb/about-color.webp';
import photoEdgeImg from '../assets/macb/about-edge.webp';
import photoMonoImg from '../assets/macb/about-mono.webp';
import { CERTS_MORE, CERTS_TOP, STICKERS, WORDS, type Cert, type StickerSection } from '../data/home';
import { LIVE, PROJECT_LINKS } from '../data/features';
import { sceneMaskUrl } from '../data/logo';
import { bodyPath, creaseOpacity, creasePath, shineOpacity, shineTransform } from '../scripts/lib/balloon';
import { handAt, liftTransform, stringPath, tautString, tieAt } from '../scripts/lib/scene';
import type { Lang } from '../i18n/ui';
import { langLinks, routes, useTranslations } from '../i18n/utils';
import { stickerViews, type StickerView } from './sticker-view';

/** IDs del DOM. Son los anclas de la URL (#about, #work…), iguales en los dos idiomas. */
const ids = {
  nav: 'nav',
  logoNav: 'nav-logo',
  hero: 'top',
  h1: 'hero-title',
  archMask: 'arch-mask',
  about: 'about',
  aboutTitle: 'about-title',
  certs: 'certs-more',
  award: 'award-title',
  moment: 'moment',
  strip: 'moment-strip',
  grow: 'moment-grow',
  work: 'work',
  workTitle: 'work-title',
  workSticky: 'work-sticky',
  workTrack: 'work-track',
  workPad: 'work-pad',
  w0: 'work-intro',
  w1: 'work-socio',
  w2: 'work-note',
  w3: 'work-3k',
  t1: 'p-socio',
  t2: 'p-note',
  t3: 'p-3k',
  faq: 'faq',
  faqTitle: 'faq-title',
  qdoodle: 'faq-doodle',
  contact: 'contact',
  footer: 'footer',
  sig: 'signature',
  splash: 'splash',
  tearL: 'tear-l',
  tearR: 'tear-r',
  logoSplash: 'splash-logo',
  ring: 'splash-ring',
  contBtn: 'splash-continue',
  menu: 'menu',
  menuBtn: 'menu-btn',
  menuClose: 'menu-close',
  panel: 'a11y-panel',
  panelTitle: 'a11y-title',
  optMotion: 'opt-motion',
  optSize: 'opt-size',
  a11yBtnNav: 'a11y-nav',
  a11yBtnSplash: 'a11y-splash',
  a11yBtnMenu: 'a11y-menu',
} as const;

/** Acciones de los botones (atributo data-act); scripts/home.ts las atiende. */
const actions = {
  setMind: 'setMind',
  setSoul: 'setSoul',
  toggleTheme: 'toggleTheme',
  toggleSound: 'toggleSound',
  openA11y: 'openA11y',
  closeA11y: 'closeA11y',
  resetA11y: 'resetA11y',
  openMenu: 'openMenu',
  closeMenu: 'closeMenu',
  mAbout: 'go:about',
  mWork: 'go:work',
  mFaq: 'go:faq',
  mContact: 'go:contact',
  onContinue: 'continue',
  tidy: 'tidy',
  togglePause: 'togglePause',
  togglePhoto: 'togglePhoto',
  toggleCerts: 'toggleCerts',
  goW1: 'work:1',
  goW2: 'work:2',
  goW3: 'work:3',
  copyEmail: 'copyEmail',
  copyDiscord: 'copyDiscord',
  toggleLike: 'toggleLike',
} as const;

export function buildHomeView(lang: Lang) {
  const t = useTranslations(lang);

  const lines = WORDS[lang].map((line) => ({
    words: line.map((w) => ({
      text: w.t,
      cls: `${w.c} sc${w.sc}${w.it ? ' is-it' : ''}`,
      size: `${w.sz}em`,
      stretch: `${w.st}%`,
      weight: String(w.wt),
      fstyle: w.it ? 'italic' : 'normal',
      rot: `${w.r}deg`,
      dy: `0 ${w.dy ?? 0}em`,
      italic: Boolean(w.it),
    })),
  }));

  const stickers = (section: StickerSection) =>
    stickerViews(
      t,
      STICKERS.filter((s) => s[0] === section).map(([, id, kind, rot]) => [id, kind, rot] as const),
    );

  // Boletos: 5 destacados (1 headliner + 4 boletos) y 2 tiras enrollables con numeración continua.
  const hlTilts = [-1.1, 1.6, -1.5, 1.2, -0.9];
  const hlPapers = { c: 'hl--cobalt', m: 'hl--butter', p: 'hl--white', t: 'hl--terra', b: 'hl--blue' } as const;
  const fmtNo = (n: number) => `Nº ${String(n).padStart(2, '0')}`;
  const certsTop = CERTS_TOP.map((c, i) => ({
    n: c.name[lang],
    by: c.by[lang],
    year: c.year ?? '',
    kind: c.kind ?? 'course',
    // Tipo y año van en campos aparte del boleto (About.astro: .hl-meta / .hl-year); el sello, en dos renglones.
    meta: c.kind === 'diploma' ? t.ab.certDiploma : t.ab.certCourse,
    stamp: c.kind === 'diploma' && c.year ? [c.by[lang], c.year] : null,
    no: fmtNo(i + 1),
    cls: `hl ${hlPapers[c.paper]}${i === 0 ? ' hl--big' : ''}`,
    rot: `${hlTilts[i % hlTilts.length]}deg`,
    tape:
      i === 0
        ? { cls: 'hl-tape', w: 112, h: 30, r: -7 }
        : i === 3
          ? { cls: 'hl-tape hl-tape--r', w: 96, h: 28, r: 8 }
          : null,
  }));

  let stub = 0;
  const certsMore = CERTS_MORE.map((g, gi) => ({
    id: `strip-${gi}`,
    idx: gi,
    group: g.group[lang],
    count: g.items.length,
    items: g.items.map((c: Cert) => {
      const num = CERTS_TOP.length + ++stub;
      return {
        no: String(num).padStart(2, '0'),
        n: c.name[lang],
        meta: `${c.by[lang]}${c.year ? `, ${c.year}` : ''}`,
      };
    }),
  }));
  const certsStartNo = fmtNo(CERTS_TOP.length + 1);
  // Cinta impresa del gafete: el texto se repite con aire (espacios em, que no se colapsan), sin separador.
  const awardStrap = Array(4).fill(t.ab.awardStrap).join('\u2003\u2003');
  const moreLabel = t.ab.more.replace('{n}', String(stub));

  const faqCls = ['qc-p', 'qc-m fold', 'qc-b', 'qc-p', 'qc-g fold', 'qc-s', 'qc-p'];
  const faqRot = [-1, 1.2, -0.6, 0.8, -1.2, 0.6, -0.5];
  const faqs = t.faq.items.map(([q, a], i) => ({
    q,
    a,
    exp: false,
    hidden: true,
    bid: `faq-q${i}`,
    aid: `faq-a${i}`,
    cls: faqCls[i % faqCls.length],
    rot: `${faqRot[i % faqRot.length]}deg`,
    toggle: `faq:${i}`,
  }));

  const ringStr = `${t.contRing} • ${t.contRing} • `;
  const opt = (pressed: boolean, act: string, label: string) => ({ label, pressed, pick: act });
  const sw = (key: string, label: string, on: boolean, note = '', soon = false) => ({
    label,
    note,
    checked: on && !soon,
    state: soon ? t.p.soon : on ? t.p.on : t.p.off,
    toggle: `toggle:${key}`,
    disabled: soon,
  });

  return {
    t,
    lang,
    ids,
    ...actions,
    ...langLinks('home', lang),
    img: { photoMono: photoMonoImg.src, photoColor: photoColorImg.src, photoEdge: photoEdgeImg.src },
    href: {
      ...langLinks('home', lang).href,
      corner: routes.corner[lang],
      credits: routes.credits[lang],
      privacy: routes.privacy[lang],
    },
    lines,
    stHero: stickers('hero'),
    stAbout: stickers('about'),
    stPhoto: stickers('photo'),
    stFood: stickers('food'),
    stMoment: stickers('moment'),
    stIntro: stickers('intro'),
    stFaq: stickers('faq'),
    stFoot: stickers('foot'),
    // Splash: el globo arranca desinflado (mismo cálculo que la animación de scripts/lib/balloon.ts).
    splashClass: '',
    progress: 0,
    pctText: '0%',
    notLoaded: true,
    time: '--:--',
    balloon: {
      body: bodyPath(0),
      crease: creasePath(0),
      creaseOp: creaseOpacity(0).toFixed(2),
      shine: shineTransform(0),
      shineOp: shineOpacity(0).toFixed(2),
    },
    // Escena: el globo vacío abajo, junto a la mano, con el hilo flojo (scripts/lib/scene.ts).
    scene: { lift: liftTransform(0), string: stringPath(tieAt(0), handAt(0)), taut: tautString() },
    logoMask: sceneMaskUrl(),
    ringChars: ringStr.split('').map((ch, i) => ({ ch, rot: `${((i * 360) / ringStr.length).toFixed(2)}deg` })),
    // Lámpara del hero: encendida al llegar.
    lampOn: true,
    // Preferencias por defecto
    mindPressed: true,
    soulPressed: false,
    themeToggleLabel: t.toSoul,
    soundPressed: LIVE.sound,
    soundSoon: !LIVE.sound,
    soundLabel: LIVE.sound ? t.sound : t.soundSoon,
    cornerLive: LIVE.corner,
    creditsLive: LIVE.credits,
    projects: PROJECT_LINKS,
    menuExpanded: false,
    pausedPressed: false,
    pauseText: t.pause,
    motionOpts: [
      opt(true, 'pref:motion:full', t.p.mFull),
      opt(false, 'pref:motion:reduced', t.p.mReduced),
      opt(false, 'pref:motion:paused', t.p.mPaused),
    ],
    sizeOpts: [100, 125, 150].map((n) => opt(n === 100, `pref:scale:${n}`, `${n}%`)),
    // Arriba lo que ya funciona; al final lo que está en «próximamente» (deshabilitado).
    // «Letra legible» solo afecta a Mi rincón, así que se abre junto con él.
    switches: [
      sw('hc', t.p.hc, false),
      sw('cursorFx', t.p.cursor, true),
      sw('textures', t.p.tex, true),
      sw('classicSb', t.p.sb, false),
      sw('legible', t.p.legible, false, t.p.legibleNote, !LIVE.corner),
      sw('sound', t.p.sound, true, t.p.soundNote, !LIVE.sound),
    ],
    // Quién soy
    photoClass: '',
    photoBtn: t.ab.seeColor,
    certsTop,
    certsMore,
    certsStartNo,
    awardStrap,
    certsExp: false,
    certsBtn: moreLabel,
    // Momento, trabajos, preguntas
    extras: Array.from({ length: 8 }, (_, i) => ({ ch: t.mo.ch, cls: `x${i}` })),
    tab1: undefined as 'true' | undefined,
    tab2: undefined as 'true' | undefined,
    tab3: undefined as 'true' | undefined,
    faqs,
    qClass: '',
    copyEmailTxt: t.c.copy,
    discordTxt: t.c.discord,
    discordLabel: t.c.discordLabel,
    // Footer
    likedPressed: false,
    /** Textos que el script necesita en el navegador. */
    client: {
      ready: t.ready,
      readyShort: t.readyShort,
      themeMind: t.themeMind,
      themeSoul: t.themeSoul,
      toMind: t.toMind,
      toSoul: t.toSoul,
      moved: t.moved,
      tidied: t.tidied,
      lampOn: t.lampOn,
      lampOff: t.lampOff,
      paused: t.paused,
      resumed: t.resumed,
      pause: t.pause,
      resume: t.resume,
      on: t.p.on,
      off: t.p.off,
      resetSaid: t.p.resetSaid,
      seeColor: t.ab.seeColor,
      seeCopy: t.ab.seeCopy,
      more: moreLabel,
      less: t.ab.less,
      roles: t.ab.roles,
      traits: t.ab.traits,
      foods: t.ab.foods,
      copy: t.c.copy,
      copied: t.c.copied,
      fail: t.c.fail,
      discord: t.c.discord,
      discordCopied: t.c.discordCopied,
      copiedSaid: t.c.copiedSaid,
      discordSaid: t.c.discordSaid,
      one: t.f.one,
      many: t.f.many,
      like: t.f.like,
      heartLabel: t.f.heart,
      loved: t.f.loved,
      lovedSaid: t.f.lovedSaid,
    },
  };
}

export type HomeView = ReturnType<typeof buildHomeView>;
export type { StickerView };
export type HomeStrings = HomeView['client'];
