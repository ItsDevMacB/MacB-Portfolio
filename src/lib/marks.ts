/**
 * Marcas de énfasis dentro de los textos de `ui.ts`, sin HTML: ==resaltado==, __subrayado__ y **fuerte**.
 * Cada componente decide cómo se ve cada marca (la nota rascable encierra el **…** en un círculo; «Quién soy» lo pone
 * en negrita). Devuelve trozos de texto plano, así que Astro los escapa como cualquier otro texto.
 */
export type MarkKind = '' | 'hl' | 'ul' | 'ci';

export interface MarkPart {
  k: MarkKind;
  t: string;
}

const MARK_RE = /(==[^=]+==|__[^_]+__|\*\*[^*]+\*\*)/;

export function marks(text: string): MarkPart[] {
  return text
    .split(MARK_RE)
    .filter(Boolean)
    .map((t) => {
      const k: MarkKind = t.startsWith('==') ? 'hl' : t.startsWith('__') ? 'ul' : t.startsWith('**') ? 'ci' : '';
      return { k, t: k ? t.slice(2, -2) : t };
    });
}
