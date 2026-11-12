// Браузер: PNG → RGBA через createImageBitmap без преобразования цвета (кадры эталона — PNG RGB без профиля).
import type { Rgba } from '../src/render.ts';

export async function decodePngBrowser(bytes: Uint8Array): Promise<Rgba> {
  const bmp = await createImageBitmap(new Blob([bytes.slice()], { type: 'image/png' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const g = c.getContext('2d')!;
  g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, bmp.width, bmp.height);
  return { width: d.width, height: d.height, rgba: new Uint8Array(d.data.buffer) };
}
