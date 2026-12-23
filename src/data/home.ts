// Datos de la página principal: frase del hero, certificaciones y stickers.
import type { Lang } from '../i18n/ui';
import type { CertLogo } from './cert-logos';
import type { StickerKind } from './stickers';

/** Palabra del hero. c: color del papel, sc: forma del recorte, st: font-stretch %, wt: peso,
 * sz: tamaño (em), r: rotación (deg), dy: ajuste vertical (em), it: itálica. */
export interface HeroWord {
  t: string;
  c: string;
  sc: number;
  st: number;
  wt: number;
  sz: number;
  r: number;
  dy?: number;
  it?: number;
}

/** Frase del hero, un arreglo por línea. */
export const WORDS: Record<Lang, HeroWord[][]> = {
  es: [
    [
      { t: 'El', c: 'b-paper', sc: 1, st: 116, wt: 900, sz: 1, r: -2.4 },
      { t: 'caos', c: 'b-paper', sc: 2, st: 104, wt: 900, sz: 1, r: 2.8, it: 1 },
    ],
    [
      { t: 'creativo', c: 'b-pas', sc: 3, st: 80, wt: 900, sz: 1, r: -1.6 },
      { t: 'de', c: 'b-ter', sc: 1, st: 132, wt: 900, sz: 1, r: 3 },
    ],
    [
      { t: 'mi', c: 'b-paper', sc: 2, st: 94, wt: 900, sz: 1, r: -2.8 },
      { t: 'mente', c: 'b-mus', sc: 3, st: 122, wt: 900, sz: 1, r: 1.8 },
    ],
  ],
  en: [
    [
      { t: 'The', c: 'b-paper', sc: 1, st: 116, wt: 900, sz: 1, r: -2.4 },
      { t: 'creative', c: 'b-mus', sc: 3, st: 104, wt: 900, sz: 1, r: 2.8 },
    ],
    [
      { t: 'chaos', c: 'b-paper', sc: 2, st: 80, wt: 900, sz: 1, r: -1.6, it: 1 },
      { t: 'of', c: 'b-ter', sc: 1, st: 132, wt: 900, sz: 1, r: 3 },
    ],
    [
      { t: 'my', c: 'b-paper', sc: 2, st: 94, wt: 900, sz: 1, r: -2.8 },
      { t: 'mind', c: 'b-mus', sc: 3, st: 122, wt: 900, sz: 1, r: 1.8 },
    ],
  ],
};

/** Texto en los dos idiomas. */
type L10n = Record<Lang, string>;
const l = (es: string, en: string = es): L10n => ({ es, en });

/** Tema de cada curso: decide el ícono del talón (dibujado en el mismo trazo que el resto del sitio). */
export type CertTopic = 'design' | 'code' | 'motion' | 'net' | 'mgmt';
/** Color del papel del boleto: c cobalto, p papel, m mantequilla, b azul pastel, t terracota. */
export type CertPaper = 'c' | 'p' | 'm' | 'b' | 't';

export interface Cert {
  name: L10n;
  /** Emisor, tal como se imprime en el boleto. */
  by: L10n;
  year?: string;
  kind?: 'course' | 'diploma';
  topic: CertTopic;
  paper: CertPaper;
  /** Nota a mano sobre el boleto: solo datos verificables del propio sitio. */
  note?: L10n;
}
/** Curso de la bolsita de stickers: lleva su logo. */
export interface PackCert extends Cert {
  logo: CertLogo;
}

/**
 * Cursos y certificaciones.
 * TOP: boleto principal (headliner) y cuatro boletos destacados, siempre a la vista.
 * MORE: dos tiras de boletos agrupadas por tema, detrás del carrete «ver todos».
 * El primer lugar (Notetify) no es un curso: vive aparte, como gafete colgante (textos en ui.ts, ab.award*).
 */
export const CERTS_TOP: Cert[] = [
  { name: l('Introduction to Front-End Development'), by: l('Meta'), kind: 'course', topic: 'code', paper: 'c' },
  { name: l('Programming with JavaScript'), by: l('Meta'), kind: 'course', topic: 'code', paper: 'm' },
  {
    name: l('Diploma en Diseño Gráfico', 'Graphic Design Diploma'),
    by: l('SEP'),
    year: '2022',
    kind: 'diploma',
    topic: 'design',
    paper: 'p',
  },
  { name: l('GSAP desde Cero', 'GSAP from Scratch'), by: l('midudev'), kind: 'course', topic: 'motion', paper: 't' },
  { name: l('CCNAv7'), by: l('Cisco'), year: '2023', kind: 'course', topic: 'net', paper: 'b' },
];

export const CERTS_MORE: { group: L10n; topic: CertTopic; items: PackCert[] }[] = [
  {
    group: l('Código y herramientas', 'Code and tools'),
    topic: 'code',
    items: [
      { name: l('Intro to Astro'), by: l('Scrimba'), topic: 'code', paper: 'p', logo: 'astro' },
      { name: l('Introduction to Clean Code'), by: l('Scrimba'), topic: 'code', paper: 'p', logo: 'clean' },
      { name: l('Learn Git and GitHub'), by: l('Scrimba'), topic: 'code', paper: 'p', logo: 'github' },
      {
        name: l('Funciones avanzadas de Laravel', 'Advanced Laravel Features'),
        by: l('UTP'),
        year: '2023',
        topic: 'code',
        paper: 'p',
        logo: 'laravel',
      },
      {
        name: l('Git e Introducción a Laravel', 'Git and Introduction to Laravel'),
        by: l('UTP'),
        year: '2023',
        topic: 'code',
        paper: 'p',
        logo: 'git',
      },
    ],
  },
  {
    group: l('Proceso, datos y seguridad', 'Process, data and security'),
    topic: 'mgmt',
    items: [
      {
        name: l(
          'Adaptación de marcos ágiles en proyectos de software',
          'Adapting Agile Frameworks to Software Projects',
        ),
        by: l('Seminario TIC, UNAM', 'UNAM ICT Seminar'),
        topic: 'mgmt',
        paper: 'p',
        logo: 'agile',
      },
      {
        name: l(
          'PMBOK 8: hacia el valor y la sostenibilidad en la dirección de proyectos',
          'PMBOK 8: Toward Value and Sustainability in Project Management',
        ),
        by: l('Seminario TIC, UNAM', 'UNAM ICT Seminar'),
        topic: 'mgmt',
        paper: 'p',
        logo: 'pmbok',
      },
      {
        name: l(
          'Datos limpios, bases sólidas: hacia la calidad de datos y buenas prácticas',
          'Clean Data, Solid Foundations: Toward Data Quality and Best Practices',
        ),
        by: l('Seminario TIC, UNAM', 'UNAM ICT Seminar'),
        topic: 'mgmt',
        paper: 'p',
        logo: 'data',
      },
      {
        name: l('Integrando seguridad en tu desarrollo web', 'Building Security into Your Web Development'),
        by: l('Seminario TIC, UNAM', 'UNAM ICT Seminar'),
        topic: 'mgmt',
        paper: 'p',
        logo: 'secure',
      },
    ],
  },
];

export type StickerSection = 'hero' | 'notes' | 'said' | 'photo' | 'food' | 'moment' | 'intro' | 'faq' | 'foot';

/** Stickers arrastrables: [sección, id, tipo, rotación en grados]. */
export const STICKERS: [section: StickerSection, id: string, kind: StickerKind, rotation: number][] = [
  // Hero: mismo orden y giro que el tablero de Figma Make (posiciones en macb.css, «Hero v6»).
  ['hero', 'cerebro', 'cerebro', -8],
  ['hero', 'foco', 'foco', 6],
  ['hero', 'laptop', 'laptop', 6],
  ['hero', 'cafe', 'cafe', -5],
  ['hero', 'estrella', 'estrella', 10],
  ['hero', 'ramen', 'ramen', -6],
  ['hero', 'sushi', 'sushi', 4],
  ['hero', 'nubeLluvia', 'nubeLluvia', 3],
  ['hero', 'lapiz', 'lapiz', 0],
  ['hero', 'globo', 'globo', -6],
  ['hero', 'paraguas', 'paraguas', 8],
  ['hero', 'goma', 'goma', -12],
  ['notes', 'ab-foco', 'foco', -10],
  ['said', 'ab-estrella', 'estrellita', 8],
  ['said', 'ab-lapiz', 'lapiz', -12],
  ['said', 'ab-gorra', 'gorra', -6],
  ['photo', 'ab-mano', 'mano', 6],
  ['food', 'ab-ramen', 'ramen', -6],
  ['food', 'ab-sushi', 'sushi', 8],
  ['intro', 'wk-estrella', 'estrella', -8],
  ['intro', 'wk-lapiz', 'lapiz', 10],
  ['intro', 'wk-lapices', 'lapices', -8],
  ['intro', 'wk-piano', 'piano', 6],
  ['intro', 'wk-vinil', 'vinil', 8],
  // Momento «Una persona, muchas ideas» (capa que se desplaza en horizontal).
  ['moment', 'mo-cerebro', 'cerebro', -7],
  ['moment', 'mo-nube', 'nubeLluvia', 5],
  ['moment', 'mo-lapices', 'lapices', 9],
  ['moment', 'mo-garabato', 'garabato', -5],
  ['moment', 'mo-estrella', 'estrella', 12],
  ['moment', 'mo-cafe', 'cafe', -9],
  ['faq', 'fq-cafe', 'cafe', 6],
  ['faq', 'fq-estrellita', 'estrella', -8],
  ['faq', 'fq-paraguas', 'paraguas', 10],
  ['faq', 'fq-goma', 'goma', -14],
  ['faq', 'fq-nube', 'nube', 4],
  ['faq', 'fq-reloj', 'reloj', -5],
  // Los labios ocupan el lugar del globo dibujado: el globo del footer ahora es el acceso a Créditos.
  ['foot', 'ft-labios', 'labios', 6],
  ['foot', 'ft-estrella', 'estrellita', -6],
  ['foot', 'ft-sushi', 'sushi', 5],
];
