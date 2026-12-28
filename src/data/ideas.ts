// Las ideas de la frase: papelitos con un garabato (en 48 × 48). Unas se tachan, otras se pegan y las buenas traen una letra atrás.

export type IdeaPaper = 'mus' | 'rule' | 'grid' | 'kraft' | 'sky' | 'coral' | 'mint' | 'star';
/** Qué le pasa a cada una. */
export type Fate = 'cut' | 'stick' | 'code';

export interface Idea {
  paper: IdeaPaper;
  /** Con qué se dibujó: pluma, crayón azul o crayón rojo. */
  pen?: 'blue' | 'red';
  d: string;
}

export const IDEAS: Idea[] = [
  // foco
  {
    paper: 'mus',
    d: 'M17 31c-5-4-7-9-7-14a14 14 0 0 1 28 0c0 5-2 10-7 14v5H17zM18 41h12M21 45h6M24 31v-9l-4-4M24 22l4-4',
  },
  // plática
  { paper: 'rule', pen: 'blue', d: 'M6 9h36v23H23l-9 9v-9H6zM14 17h20M14 24h12' },
  // cohete
  {
    paper: 'sky',
    d: 'M24 4c7 6 9 14 8 24H16C15 18 17 10 24 4zM16 21l-7 8v8l8-5M32 21l7 8v8l-8-5M20 33l4 11 4-11M24 13a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  },
  // paleta de colores
  {
    paper: 'grid',
    pen: 'red',
    d: 'M24 6C12 6 4 14 4 24s8 17 17 17c4 0 4-3 3-5-2-4 1-7 5-7h7c5 0 8-3 8-8C44 12 35 6 24 6zM14 20v.1M21 13v.1M31 13v.1M37 20v.1',
  },
  // control
  {
    paper: 'coral',
    d: 'M14 14h20c8 0 11 9 11 17 0 7-7 8-10 1l-2-4H15l-2 4c-3 7-10 6-10-1 0-8 3-17 11-17zM14 18v7M10.5 21.5h7M33 19v.1M37 24v.1',
  },
  // planeta
  {
    paper: 'kraft',
    d: 'M24 13a11 11 0 1 0 0 22 11 11 0 0 0 0-22zM14 29C6 34 2 38 4 40c3 4 17-3 27-12S47 9 44 7c-2-2-7 1-12 5',
  },
  // rayo
  { paper: 'star', pen: 'red', d: 'M27 4L10 27h12l-3 17 19-25H25z' },
  // celular
  {
    paper: 'mint',
    d: 'M15 4h18a3 3 0 0 1 3 3v34a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM20 9h8M24 39v.1M18 20l6-4 6 4v9H18z',
  },
  // plato de ramen
  {
    paper: 'grid',
    pen: 'blue',
    d: 'M5 23h38c0 11-7 18-19 18S5 34 5 23zM12 23c0-5 5-7 8-4 3-4 9-3 9 1 4-2 7 0 7 3M27 16L41 4M31 18L44 8M17 45h14',
  },
  // gato
  {
    paper: 'mus',
    d: 'M10 20L8 6l9 7h14l9-7-2 14c3 12-4 22-14 22S7 32 10 20zM18 24v3M30 24v3M21 33c2 2 4 2 6 0M4 28l7 1M44 28l-7 1',
  },
];

/** Suerte de cada idea, en el orden en que salen: dos se tachan, dos se pegan y las demás se vuelven letras. */
export const fates = (letters: number): Fate[] =>
  Array.from({ length: letters + 4 }, (_, i) => (i === 1 || i === 6 ? 'cut' : i === 3 || i === 5 ? 'stick' : 'code'));
