// La mano que enseña a arrastrar: llega, agarra un sticker, lo pasea y lo deja donde estaba. Una sola vez.
import gsap from 'gsap';
import { setOffset, type Offset } from '../drag';

/** La yema del índice dentro del dibujo (px, con la mano a 62 px). */
const TIP = { x: 23, y: 9 };
const RIDE = { x: 82, y: -34 };

/** Devuelve cómo detenerla: deja el sticker en su lugar y esconde la mano. */
export function playHand(hand: HTMLElement, stk: HTMLElement, base: Offset, onDone: () => void): () => void {
  const x = stk.offsetLeft + stk.offsetWidth * 0.55 + base[0] - TIP.x;
  const y = stk.offsetTop + stk.offsetHeight * 0.5 + base[1] - TIP.y;
  const at = { x: 0, y: 0 };
  const drag = () => {
    setOffset(stk, [base[0] + at.x, base[1] + at.y]);
    gsap.set(hand, { x: x + at.x, y: y + at.y });
  };
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    tl.kill();
    stk.classList.remove('is-lifted');
    setOffset(stk, base);
    gsap.set(hand, { clearProps: 'all' });
    onDone();
  };
  const tl = gsap
    .timeline({ onComplete: end })
    .fromTo(
      hand,
      { x: x + 96, y: y + 128, rotation: 14, scale: 1, opacity: 0 },
      { x, y, rotation: 0, duration: 0.75, ease: 'power3.out' },
      0,
    )
    .to(hand, { opacity: 1, duration: 0.2, ease: 'none' }, 0)
    .to(hand, { scale: 0.88, duration: 0.12, ease: 'power2.out', transformOrigin: '37% 15%' })
    .call(() => stk.classList.add('is-lifted'))
    .to(at, { x: RIDE.x, y: RIDE.y, duration: 0.7, ease: 'power2.inOut', onUpdate: drag })
    .to(at, { x: 0, y: 0, duration: 0.62, ease: 'power2.inOut', onUpdate: drag }, '+=0.12')
    .call(() => stk.classList.remove('is-lifted'))
    .to(hand, { scale: 1, duration: 0.14, ease: 'back.out(2)' })
    .to(hand, { x: x + 70, y: y + 110, rotation: 12, opacity: 0, duration: 0.42, ease: 'power2.in' });
  return end;
}
