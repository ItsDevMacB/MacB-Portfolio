// «Dicen que soy…»: los tres papeles llegan por el aire y se asientan en el tapete con tu scroll; al regresar se vuelven a
// levantar. La sombra va aparte (sd-cast) y se junta con el papel conforme baja. Los detalles de cada uno son CSS (testimonials.css).
import gsap from 'gsap';

/** Desde dónde llega cada uno. */
const FLIGHT = [
  { xPercent: -22, y: -60, rotationX: 38, rotationY: -26, rotation: -10 },
  { xPercent: 3, y: -130, rotationX: 52, rotationY: 6, rotation: 5 },
  { xPercent: 24, y: -50, rotationX: 34, rotationY: 28, rotation: 11 },
];
const LANDED = { xPercent: 0, y: 0, z: 0, rotationX: 0, rotationY: 0, rotation: 0 };
/** Parte del vuelo en la que el papel ya toca la mesa y empiezan sus detalles. */
const TOUCH = 0.86;

export function initSaid(board: HTMLElement): () => void {
  const flights = [...board.querySelectorAll<HTMLElement>('.sd')].map((note, i) => {
    note.classList.add('is-air');
    return gsap
      .timeline({
        defaults: { ease: 'power1.inOut', duration: 1 },
        scrollTrigger: { trigger: note, start: 'top 102%', end: 'top 60%', scrub: 0.45 },
        onUpdate() {
          note.classList.toggle('is-in', this.progress() > TOUCH);
        },
      })
      .fromTo(note.querySelector('.sd-paper'), { ...FLIGHT[i], z: 250, transformPerspective: 1200 }, LANDED)
      .fromTo(
        note.querySelector('.sd-cast'),
        { x: -70, y: 110, scale: 0.86, opacity: 0.3 },
        { x: 0, y: 0, scale: 1, opacity: 1 },
        0,
      );
  });
  return () => {
    for (const flight of flights) {
      flight.scrollTrigger?.kill();
      flight.revert();
    }
    for (const note of board.querySelectorAll('.sd')) note.classList.remove('is-air', 'is-in');
  };
}
