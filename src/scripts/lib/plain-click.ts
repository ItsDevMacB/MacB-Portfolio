/** Un clic normal. Con ctrl, cmd, shift o el botón de en medio el enlace se abre en otra pestaña: ahí no hay que meterse. */
export const isPlainClick = (e: MouseEvent): boolean =>
  !(e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
