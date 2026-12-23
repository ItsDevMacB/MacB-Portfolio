// El sello de goma de «Quién soy»: se levanta de junto a la hoja, estampa el título y regresa a su lugar. En pantallas angostas,
// donde no cabe parado a un lado (about.css: --stay), entra, estampa y se va.
import gsap from 'gsap';

/** Centro de la base dentro del cuadro del render, de 0 a 1 (docs/tools/bench/bench.py). */
const BASE_X = 0.5;
const BASE_Y = 0.625;
/** Qué tan alto viaja y cuánto se separa y se ablanda su sombra (px): la lámpara está arriba a la derecha. */
const LIFT = 50;
const SHADOW_UP = { x: -25, y: 30, opacity: 0.52, filter: 'blur(10px)' };
const SHADOW_DOWN = { x: 0, y: 0, opacity: 0.8, filter: 'blur(0px)' };

/** Llamar dentro de un gsap.context: al revertirlo, la marca queda estampada y el sello en su lugar. */
export function initStamp(seal: HTMLElement): void {
  const mark = seal.querySelector<HTMLElement>('.ab-mark');
  const tool = seal.querySelector<HTMLElement>('.ab-stamp');
  const body = tool?.querySelector<HTMLElement>('.bn-body');
  const shadow = tool?.querySelector<HTMLElement>('.bn-shadow');
  if (!mark || !tool || !body || !shadow) return;

  const stays = getComputedStyle(tool).getPropertyValue('--stay').trim() === '1';
  /** De donde descansa el sello al centro de la marca. */
  const toMark = {
    x: () => mark.offsetLeft + mark.offsetWidth / 2 - tool.offsetLeft - tool.offsetWidth * BASE_X,
    y: () => mark.offsetTop + mark.offsetHeight / 2 - tool.offsetTop - tool.offsetHeight * BASE_Y,
  };
  const aside = { x: () => toMark.x() + 170, y: () => toMark.y() - 40 };

  gsap.set(mark, { autoAlpha: 0 });
  gsap.set(shadow, SHADOW_DOWN);
  if (!stays) gsap.set(tool, { ...aside, autoAlpha: 0 });

  const tl = gsap.timeline({
    defaults: { overwrite: 'auto' },
    scrollTrigger: { trigger: seal, start: 'top 72%', toggleActions: 'play none none none' },
  });
  if (!stays) tl.to(tool, { autoAlpha: 1, duration: 0.18, ease: 'none' }, 0);
  tl.to(tool, { ...toMark, duration: 0.6, ease: 'power2.inOut' }, 0)
    .to(body, { y: -LIFT, duration: 0.38, ease: 'power2.out' }, 0)
    .to(shadow, { ...SHADOW_UP, duration: 0.38, ease: 'power2.out' }, 0)
    // Golpe
    .to(body, { y: 0, duration: 0.13, ease: 'power3.in' }, 0.66)
    .to(shadow, { ...SHADOW_DOWN, duration: 0.13, ease: 'power3.in' }, 0.66)
    .set(mark, { autoAlpha: 1 }, 0.79)
    .to(body, { scaleY: 0.985, transformOrigin: '50% 80%', duration: 0.07, yoyo: true, repeat: 1 }, 0.79)
    .fromTo(seal, { y: 0 }, { y: 2.5, duration: 0.06, yoyo: true, repeat: 1, ease: 'power1.out' }, 0.79)
    // Se despega y vuelve
    .to(body, { y: -LIFT, duration: 0.3, ease: 'power3.out' }, 1.1)
    .to(shadow, { ...SHADOW_UP, duration: 0.3, ease: 'power3.out' }, 1.1);
  if (stays) {
    tl.to(tool, { x: 0, y: 0, duration: 0.62, ease: 'power2.inOut' }, 1.2)
      .to(body, { y: 0, duration: 0.24, ease: 'power2.in' }, 1.72)
      .to(shadow, { ...SHADOW_DOWN, duration: 0.24, ease: 'power2.in' }, 1.72);
  } else {
    tl.to(tool, { ...aside, duration: 0.42, ease: 'power2.in' }, 1.22).to(tool, { autoAlpha: 0, duration: 0.16 }, 1.48);
  }
}
