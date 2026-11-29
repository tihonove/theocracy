// Проба (этап 36, строка 15): по каждому типу постройки и стадии — сколько точек следа (клетки карты, FUN_081b4770) порт
// выбирает в ближнем виде по непрозрачному пикселю картинки стадии (hit.ts buildingAt до правки) и сколько точек картинки
// вне следа. cd port && node --import ../stages/36-feedback-6/src/alias.mjs ../stages/36-feedback-6/src/probe-hit.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { requireGameDir } from '../../../port/src/platform/node/gamedir.ts';
import { Resources } from '../../../port/src/view/index.ts';
import { buildingAt, buildingFile, buildingRect, BUILDING_GFX } from '../../../port/src/view/province/index.ts';
import { uvCell, buildingAtMapCell } from '../../../port/src/app/combat-orders.ts';
import { manToCell } from '../../../port/src/view/province/index.ts';
import { FOOTPRINTS } from '../../../port/src/economy/footprints.gen.ts';

const g = loadGame(new Uint8Array(readFileSync(join(requireGameDir(), 'data/campaign/init.dat'))));
const p = g.save.game.realm.provinces.items[25];
const res = new Resources(diskFiles());
const tmpl = p.buildings[0];
const rows: string[] = [];
for (const gx of BUILDING_GFX) {
  if (!gx) continue;
  for (let stage = 0; stage < 3; stage++) {
    const fp = FOOTPRINTS[gx.type]; if (!fp) continue;
    const b = { ...tmpl, type: gx.type, w: fp.w, h: fp.h, x: 40, y: 80, stage };
    const f = buildingFile(b as never);
    if (f) { try { await res.load([f]); } catch { /* нет файла */ } }
    if (!f || !res.has(f)) { rows.push(`${gx.type}\t${gx.name}\t${stage}\tнет картинки`); continue; }
    const prov = { ...p, buildings: [b] } as typeof p;
    const r = buildingRect(b);
    let inCell = 0, both = 0, pixOnly = 0;
    const big = { x: 0, y: 0, w: 1 << 14, h: 1 << 14 };
    for (let y = r.y - 200; y < r.y + r.h + 40; y++) for (let x = r.x - 40; x < r.x + r.w + 40; x++) {
      const pix = !!buildingAt({ x, y }, res, prov, { x: 0, y: 0 }, big);
      const u = uvCell(x, y), cell = !!buildingAtMapCell(prov, manToCell(u.x, u.y));
      if (cell) { inCell++; if (pix) both++; } else if (pix) pixOnly++;
    }
    rows.push(`${gx.type}\t${gx.name}\t${stage}\tслед ${inCell}\tиз них по картинке ${(100 * both / inCell).toFixed(0)}%\tкартинка вне следа ${pixOnly}`);
  }
}
console.log(rows.join('\n'));
