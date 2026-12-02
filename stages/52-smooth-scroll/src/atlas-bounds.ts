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
