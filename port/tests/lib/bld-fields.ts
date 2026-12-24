// Этап 95: сверка ВСЕХ полей построек порта с .tsg эталона (тип Building, src/core/save/types.ts) — по всем провинциям.
// До этапа 95 сверки сравнивали выборки полей: control() — тип, место, стройка, Σ запаса; economyView — только провинции игрока, без
// размера, флагов, «внутри», таймера приплода; ruin-93 — без capacity. Здесь — каждое поле, что лежит в потоке сохранения.
import { BUILDING_TYPES, type Building, type SaveData } from '../../src/core/index.ts';

/** Все поля постройки в сохранении (подклассов — тоже). Новое поле типа Building обязано попасть сюда — иначе
 *  не соберётся; `work` — ближайшие источники открытой провинции, в потоке не лежит. */
const FIELD: Readonly<Record<Exclude<keyof Building, 'work'>, true>> = {
  type: true, index: true, tribe: true, x: true, y: true, w: true, h: true, stage: true, unkC: true, unk19: true, stock: true, needLeft: true,
  assignedMen: true, capacity: true, constructTicksLeft: true, constructResource: true, menInside: true, workers: true, underConstruction: true,
  unkB9: true, progress: true, deposit: true, armoury: true, school: true, upgraded: true, birthTimer: true, pyramid: true,
};
export const BLD_FIELDS = Object.keys(FIELD) as (keyof typeof FIELD)[];

export interface BldDiff { prov: number; index: number; type: string; field: string; port: string; oracle: string }
export interface BldCount { buildings: number; types: Set<string> }

/** Постройки всех провинций: порт против эталона, поле за полем; лишняя/недостающая постройка — поле «есть». */
export function bldDiffs(port: SaveData, oracle: SaveData, count?: BldCount): BldDiff[] {
  const out: BldDiff[] = [], ps = port.game.realm.provinces.items;
  oracle.game.realm.provinces.items.forEach((o, prov) => {
    const mine = new Map(ps[prov].buildings.map(b => [b.index, b]));
    for (const b of o.buildings) {
      const type = BUILDING_TYPES[b.type], a = mine.get(b.index);
      mine.delete(b.index);
      if (count) { count.buildings++; count.types.add(type); }
      if (!a) { out.push({ prov, index: b.index, type, field: 'есть', port: 'нет', oracle: 'да' }); continue; }
      for (const f of BLD_FIELDS) {
        const x = JSON.stringify(a[f]) ?? '—', y = JSON.stringify(b[f]) ?? '—';
        if (x !== y) out.push({ prov, index: b.index, type, field: f, port: x, oracle: y });
      }
    }
    for (const a of mine.values()) out.push({ prov, index: a.index, type: BUILDING_TYPES[a.type], field: 'есть', port: 'да', oracle: 'нет' });
  });
  return out;
}
export const showBld = (d: BldDiff[], n = 12): string =>
  d.slice(0, n).map(x => `${x.prov}/${x.type} ${x.index} ${x.field}: порт ${x.port} / эталон ${x.oracle}`).join('\n') + (d.length > n ? `\n… ещё ${d.length - n}` : '');
