// Imágenes de Mi rincón en varios anchos (astro:assets → webp). Se calculan una sola vez por build: las piezas de la galería, las fotos
// de la carta y el fondo de la laptop. El cuarto 3D usa las chicas para colgarlas del cordón.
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
  /** La más chica: es la que se cuelga en el cuarto 3D. */
  small: string;
}

async function pic(src: ImageMetadata, widths: readonly number[], quality = 80): Promise<Pic> {
  const all = widths.filter((w) => w < src.width).concat(src.width);
  const { src: full, srcSet } = await getImage({ src, widths: all, format: 'webp', quality });
  return { src: full, srcset: srcSet.attribute, w: src.width, h: src.height, small: srcSet.values[0]?.url ?? full };
}

const ART: Readonly<Record<ArtImage, ImageMetadata>> = { atardecer, nubes, raizRoja, raizVerde, luz, espinas, circles };

async function build() {
  const keys = Object.keys(ART) as ArtImage[];
  const pieces = await Promise.all(keys.map((key) => pic(ART[key], [480, 800, 1200])));
  return {
    art: Object.fromEntries(keys.map((key, i) => [key, pieces[i]])) as Record<ArtImage, Pic>,
    screen: await pic(fondo, [960]),
    suit: await pic(traje, [360, 640]),
    polaroid: await pic(polaroid, [300, 520]),
  };
}

let memo: ReturnType<typeof build> | null = null;
export const cornerImages = () => (memo ??= build());
export type CornerImages = Awaited<ReturnType<typeof build>>;
