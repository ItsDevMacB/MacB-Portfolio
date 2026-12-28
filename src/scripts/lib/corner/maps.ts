// Lo que baja el cuarto: la malla y sus texturas. Todo sale de docs/tools/bench (room_bake.py, room_pack.py, room_prints.py, room_view.py y
// room_air.py). Se decodifica fuera del hilo principal, para no trabar la página de la que uno viene.
import airUrl from '../../../assets/macb/corner/room/air.avif?url';
import albedoUrl from '../../../assets/macb/corner/room/albedo.avif?url';
import clothUrl from '../../../assets/macb/corner/room/cloth.avif?url';
import dayUrl from '../../../assets/macb/corner/room/outside-day.avif?url';
import lightAUrl from '../../../assets/macb/corner/room/light-a.avif?url';
import lightBUrl from '../../../assets/macb/corner/room/light-b.avif?url';
import lightCUrl from '../../../assets/macb/corner/room/light-c.avif?url';
import nightUrl from '../../../assets/macb/corner/room/outside-night.avif?url';
import tops from '../../../assets/macb/corner/room/light.json';
import roomUrl from '../../../assets/macb/corner/room/room.bin?url';
import woodUrl from '../../../assets/macb/corner/room/wood.avif?url';
import type { RoomMaps } from './gl-room';
import { loadMesh, type RoomMesh } from './mesh';

/** Los pixeles tal cual: son datos, y el color ya viene como lo espera la tarjeta. */
const RAW: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

export async function decode(url: string, options: ImageBitmapOptions = RAW): Promise<ImageBitmap> {
  const file = await fetch(url);
  if (!file.ok) throw new Error(`No se pudo bajar ${url}: ${file.status}`);
  return createImageBitmap(await file.blob(), options);
}

export async function loadRoom(): Promise<{ mesh: RoomMesh; maps: RoomMaps }> {
  const urls = [albedoUrl, woodUrl, clothUrl, airUrl, dayUrl, nightUrl, lightAUrl, lightBUrl, lightCUrl];
  const [mesh, images] = await Promise.all([loadMesh(roomUrl), Promise.all(urls.map((url) => decode(url)))]);
  const [albedo, wood, cloth, air, day, night, a, b, c] = images;
  return { mesh, maps: { albedo, wood, cloth, air, day, night, lights: [a, b, c], tops } };
}
