// Imágenes de Mi rincón en varios anchos (astro:assets → webp). Se calculan una vez por build y las comparten la
// escena (miniaturas del tendedero y el fondo de la laptop, también en la home) y las vistas (piezas grandes, fotos).
import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import atardecer from '../../assets/macb/corner/art-atardecer.webp';
import circles from '../../assets/macb/corner/art-circles.webp';
import espinas from '../../assets/macb/corner/art-espinas.webp';
import luz from '../../assets/macb/corner/art-luz.webp';
import nubes from '../../assets/macb/corner/art-nubes.webp';
import raizRoja from '../../assets/macb/corner/art-raiz-roja.webp';
import raizVerde from '../../assets/macb/corner/art-raiz-verde.webp';
import fondo from '../../assets/macb/corner/fondo-raiz.webp';
import traje from '../../assets/macb/corner/foto-traje.webp';
import polaroid from '../../assets/macb/corner-polaroid.webp';
import type { ArtImage } from '../../data/corner';

export interface Pic {
  src: string;
  srcset: string;
  w: number;
  h: number;
}

async function pic(src: ImageMetadata, widths: number[], quality = 80): Promise<Pic> {
  const r = await getImage({ src, widths: widths.filter((w) => w < src.width).concat(src.width), format: 'webp', quality });
  return { src: r.src, srcset: r.srcSet.attribute, w: src.width, h: src.height };
}

const ART_SRC: Record<ArtImage, ImageMetadata> = { atardecer, nubes, raizRoja, raizVerde, luz, espinas, circles };

async function build() {
  const keys = Object.keys(ART_SRC) as ArtImage[];
  const [thumbs, large] = await Promise.all([
    Promise.all(keys.map((k) => pic(ART_SRC[k], [180, 360], 76))),
    Promise.all(keys.map((k) => pic(ART_SRC[k], [480, 800, 1200]))),
  ]);
  return {
    thumb: Object.fromEntries(keys.map((k, i) => [k, thumbs[i]])) as Record<ArtImage, Pic>,
    large: Object.fromEntries(keys.map((k, i) => [k, large[i]])) as Record<ArtImage, Pic>,
    screen: await pic(fondo, [480, 960]),
    suit: await pic(traje, [360, 640]),
    polaroid: await pic(polaroid, [300, 520]),
  };
}

let memo: ReturnType<typeof build> | null = null;
/** Todas las variantes (se generan una sola vez). */
export const cornerImages = () => (memo ??= build());
export type CornerImages = Awaited<ReturnType<typeof build>>;
