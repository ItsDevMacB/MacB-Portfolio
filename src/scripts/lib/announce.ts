/** Anuncia un mensaje en una región aria-live (se vacía antes para que se repita). */
export function announcer(region: HTMLElement | null) {
  let timer = 0;
  return (message: string) => {
    if (!region) return;
    region.textContent = '';
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      region.textContent = message;
    }, 60);
  };
}
