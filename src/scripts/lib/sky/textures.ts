// Las imágenes del cielo: se bajan y se decodifican fuera del hilo principal, y suben a la tarjeta en rebanadas para no trabar el scroll
// de la home mientras se preparan. Salen de docs/tools/bench/sky-export.py.
import banksUrl from '../../../assets/macb/sky/banks.avif?url';
import banksSmallUrl from '../../../assets/macb/sky/banks-s.avif?url';
import domeUrl from '../../../assets/macb/sky/dome.webp?url';
import headUrl from '../../../assets/macb/sky/head.avif?url';
import looseUrl from '../../../assets/macb/sky/loose.avif?url';
import looseSmallUrl from '../../../assets/macb/sky/loose-s.avif?url';
import manUrl from '../../../assets/macb/sky/man.webp?url';
import moonUrl from '../../../assets/macb/sky/moon.webp?url';
import withinUrl from '../../../assets/macb/sky/within.avif?url';

type Piece = 'banks' | 'loose' | 'within' | 'head' | 'man' | 'dome' | 'moon';
/** Hacia dónde se repite la textura. */
type Repeat = 'none' | 'across' | 'both';
export type Art = Readonly<Record<Piece, ImageBitmap>>;
export type Maps = Readonly<Record<Piece, WebGLTexture>>;

/** Las nubes y el volumen son datos, no color: se leen tal cual vienen. */
const DATA: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const PAINT: ImageBitmapOptions = { premultiplyAlpha: 'premultiply' };
const SLICE = 256;
const SMALL_SCREEN = 600;

/** En pantallas chicas, con poca memoria o ahorro de datos bastan las nubes a la mitad. */
function wantsSmall(): boolean {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (
    Math.min(window.innerWidth, window.innerHeight) < SMALL_SCREEN ||
    (nav.deviceMemory ?? 8) < 4 ||
    Boolean(nav.connection?.saveData)
  );
}

async function decode(url: string, options: ImageBitmapOptions): Promise<ImageBitmap> {
  const file = await fetch(url);
  if (!file.ok) throw new Error(`No se pudo bajar ${url}: ${file.status}`);
  return createImageBitmap(await file.blob(), options);
}

export async function loadArt(): Promise<Art> {
  const small = wantsSmall();
  const [banks, loose, within, head, man, dome, moon] = await Promise.all([
    decode(small ? banksSmallUrl : banksUrl, DATA),
    decode(small ? looseSmallUrl : looseUrl, DATA),
    decode(withinUrl, DATA),
    decode(headUrl, PAINT),
    decode(manUrl, PAINT),
    decode(domeUrl, DATA),
    decode(moonUrl, PAINT),
  ]);
  return { banks, loose, within, head, man, dome, moon };
}

/** Espera a que el navegador tenga un rato libre (o a lo mucho 60 ms). */
export const breathe = (): Promise<void> =>
  new Promise((next) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => next(), { timeout: 60 });
    else setTimeout(next, 16);
  });

function blank(gl: WebGL2RenderingContext, img: ImageBitmap, repeat: Repeat): WebGLTexture {
  const map = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.texStorage2D(
    gl.TEXTURE_2D,
    Math.floor(Math.log2(Math.max(img.width, img.height))) + 1,
    gl.RGBA8,
    img.width,
    img.height,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat === 'none' ? gl.CLAMP_TO_EDGE : gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat === 'both' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  return map;
}

async function send(
  gl: WebGL2RenderingContext,
  img: ImageBitmap,
  options: ImageBitmapOptions,
  repeat: Repeat = 'none',
): Promise<WebGLTexture> {
  const map = blank(gl, img, repeat);
  for (let y = 0; y < img.height; y += SLICE) {
    const slice = await createImageBitmap(img, 0, y, img.width, Math.min(SLICE, img.height - y), options);
    await breathe();
    gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, slice);
    slice.close();
  }
  gl.bindTexture(gl.TEXTURE_2D, map);
  gl.generateMipmap(gl.TEXTURE_2D);
  img.close();
  return map;
}

/** Sube todo, una pieza tras otra. Las imágenes se sueltan al terminar. */
export async function sendArt(gl: WebGL2RenderingContext, art: Art): Promise<Maps> {
  const banks = await send(gl, art.banks, DATA, 'across');
  const loose = await send(gl, art.loose, DATA);
  const within = await send(gl, art.within, DATA, 'both');
  const head = await send(gl, art.head, PAINT);
  const man = await send(gl, art.man, PAINT);
  const dome = await send(gl, art.dome, DATA);
  const moon = await send(gl, art.moon, PAINT);
  return { banks, loose, within, head, man, dome, moon };
}
