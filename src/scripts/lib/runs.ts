// El texto de la página, tal como quedó acomodado: así un lienzo puede escribir lo mismo y en el mismo lugar. Lo usan la tinta de Créditos
// (sky/ink.ts) y la pantalla de la laptop de Mi rincón (corner/desk-screen.ts).

/** Un pedazo de texto que cabe en un renglón. */
export interface Run {
  text: string;
  left: number;
  right: number;
  top: number;
  holder: Element;
}

/** Recorre las letras y las junta por renglón. Los espacios que la página no pinta no miden nada y se saltan. */
export function runsOf(el: Element): Run[] {
  const runs: Run[] = [];
  const range = document.createRange();
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode as Text;
    const holder = node.parentElement ?? el;
    let line: Run | null = null;
    for (let i = 0; i < node.length; i += 1) {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getClientRects()[0];
      if (!box?.width) continue;
      if (!line || Math.abs(line.top - box.top) > 2) {
        line = { text: '', left: box.left, right: box.right, top: box.top, holder };
        runs.push(line);
      }
      line.text += /\s/.test(node.data[i]) ? ' ' : node.data[i];
      line.right = box.right;
    }
  }
  return runs;
}

/** La letra de un elemento, como la pide un lienzo, y de qué tamaño es. */
export function fontOf(holder: Element): { font: string; size: number; color: string } {
  const { fontStyle, fontWeight, fontSize, fontFamily, color } = getComputedStyle(holder);
  return { font: `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`, size: parseFloat(fontSize), color };
}
