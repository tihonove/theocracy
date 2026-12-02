// Этап 52: какое состояние каталога «тяжелее» всего для экрана провинции — люди и постройки по провинциям (Node, без браузера).
// Запуск из port/: node ../stages/52-smooth-scroll/src/rank-states.ts [фильтр-подстрока id]
import { readFileSync } from 'node:fs';
import { menOf } from '../../../port/src/core/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { buildCatalog } from '../../../port/src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';

const files = diskFiles();
const src = {
  files,
  async work(f: Parameters<typeof workFileStatus>[0]) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const filt = process.argv[2] ?? '';
const rows: { id: string; prov: number; men: number; bld: number }[] = [];
for (const e of cat) {
  if (filt && !e.id.includes(filt)) continue;
  try {
    const s = await e.load(src as never, undefined);
    const items = s.save.game.realm.provinces.items;
    // провинции, где у игрока (племя 0) есть люди или постройки — их можно открыть на /play.html без боя
    let best = { prov: -1, men: 0, bld: 0 };
    items.forEach((p, i) => {
      const own = (p.men[0] ? menOf(p.men[0]).length : 0) + p.buildings.filter(b => b.tribe === 0).length;
      if (!own) return;
      const men = p.men.flatMap(menOf).length, bld = p.buildings.length;
      if (men + 3 * bld > best.men + 3 * best.bld) best = { prov: i, men, bld };
    });
    rows.push({ id: e.id, ...best });
  } catch (err) { console.error(e.id, String(err).slice(0, 80)); }
}
rows.sort((a, b) => (b.men + 3 * b.bld) - (a.men + 3 * a.bld));
for (const r of rows.slice(0, 25)) console.log(`${r.id}\tпров ${r.prov}\tлюдей ${r.men}\tпостроек ${r.bld}`);
