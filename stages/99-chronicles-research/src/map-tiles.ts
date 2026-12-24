// Наборы тайлов карт: максимум и наличие тайла 0x3d8 (круг выхода S1). Запуск: node map-tiles.ts <файл.map>...
import { readFileSync } from 'node:fs';
import { parseMap } from '../../2-resources/out/loaders/src/formats/map.ts';
const all = new Set<number>();
for (const f of process.argv.slice(2)) {
  const m: any = parseMap(new Uint8Array(readFileSync(f)));
  const s = new Set<number>(); for (const c of m.cells) s.add(c.tile & 0xfff);
  const mx = Math.max(...s); if (!f.includes('scenario')) s.forEach(x => all.add(x));
  console.log(f.replace(/.*data\//, ''), 'tiles', s.size, 'max', mx, 'has0x3d8', s.has(0x3d8), 'objtypes', [...new Set(m.objects.map((o: any) => o.type))].join(','));
}
