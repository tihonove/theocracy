// Этап 52, кусок 3: выходят ли кадры атласов земли за прямоугольник своей клетки (для кэша земли со сдвигом).
// node --import ../stages/52-smooth-scroll/src/loaders-alias.mjs ../stages/52-smooth-scroll/src/atlas-bounds.ts
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { Resources } from '../../../port/src/view/resources.ts';
import { TERRAIN_FAR, TERRAIN_NEAR } from '../../../port/src/view/province/terrain.ts';
import { FAR, NEAR } from '../../../port/src/view/province/geometry.ts';
const res = new Resources(diskFiles());
await res.load([TERRAIN_NEAR, TERRAIN_FAR]);
for (const [p, s] of [[TERRAIN_NEAR, NEAR], [TERRAIN_FAR, FAR]] as const) {
  const fr = res.sprite(p).sprite.frames;
  let out = 0, minX = 1e9, minY = 1e9, maxR = -1e9, maxB = -1e9;
  for (const f of fr) {
    if (!f.width) continue;
    minX = Math.min(minX, f.x); minY = Math.min(minY, f.y); maxR = Math.max(maxR, f.x + f.width); maxB = Math.max(maxB, f.y + f.height);
    if (f.x < 0 || f.y < 0 || f.x + f.width > s.cw || f.y + f.height > s.ch) out++;
  }
  console.log(p, 'кадров', fr.length, 'вне клетки', out, 'x', minX, 'y', minY, 'right', maxR, 'bottom', maxB, 'клетка', s.cw, s.ch);
}
// Маски края тумана (paintCell / blitLMask: маска — с левого верхнего угла кадра тайла): не меньше ли самого большого кадра?
// Если да — проверка «пиксель кадра за маской» (sx < mask.width, sy < mask.height) не срабатывает ни разу.
import { FOG_MASKS } from '../../../port/src/view/province/tables.gen.ts';
for (const [p, masks] of [[TERRAIN_NEAR, FOG_MASKS.near], [TERRAIN_FAR, FOG_MASKS.far]] as const) {
  await res.load(Object.values(masks));
  const fr = res.sprite(p).sprite.frames;
  const fw = Math.max(...fr.map(f => f.width)), fh = Math.max(...fr.map(f => f.height));
  const ims = Object.values(masks).map(m => res.image(m));
  const mw = Math.min(...ims.map(i => i.width)), mh = Math.min(...ims.map(i => i.height));
  console.log(p, 'масок', ims.length, 'наименьшая', mw, mh, 'наибольший кадр', fw, fh, fw <= mw && fh <= mh ? 'маска покрывает любой кадр' : 'ЕСТЬ КАДР БОЛЬШЕ МАСКИ');
}
// Узкие маски (ширина < кадра): что лежит в столбце 0 (туда попадает чтение «за правым краем» без проверки — следующая строка).
for (const [k, m] of Object.entries(FOG_MASKS.near)) {
  const im = res.image(m);
  if (im.width >= NEAR.cw) continue;
  const col0 = new Set<number>(); for (let y = 0; y < im.height; y++) col0.add(im.pixels[y * im.width]);
  console.log('узкая маска', k, m, im.width, im.height, 'значения столбца 0:', [...col0].join(','));
}
// Непрозрачные пиксели кадров ближнего вида за правым краем узкой маски (sx ≥ 95): есть ли такие вообще.
{
  const fr = res.sprite(TERRAIN_NEAR).sprite.frames, mw = Math.min(...Object.values(FOG_MASKS.near).map(m => res.image(m).width));
  let n = 0, frames = 0;
  for (const f of fr) { let any = false; for (let y = 0; y < f.height; y++) for (let x = mw; x < f.width; x++) if (f.pixels[y * f.width + x]) { n++; any = true; } if (any) frames++; }
  console.log('ближний вид: непрозрачных пикселей кадров в столбцах ≥', mw, '—', n, 'в', frames, 'кадрах');
}
