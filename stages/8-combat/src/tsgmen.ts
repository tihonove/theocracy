// Срез людей из .tsg эталона кодеком порта (port/src/core/save): node --import ./register.mjs tsgmen.ts <файл.tsg> [индексы,…]
// Печатает JSON: дата/заголовок и по провинции 25 (и всем провинциям, где есть люди с этими индексами) — поля людей.
import { readFileSync } from 'node:fs';
import { readSave } from '../../../port/src/core/save/index.ts';

const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const want = process.argv[3] ? new Set(process.argv[3].split(',').map(Number)) : null;
const out: any = { provinces: {} };
const pick = (m: any) => ({ index: m.index, caste: m.caste, tribe: m.tribe, x: m.x, y: m.y, hp: m.cur[0], st: m.cur[1], att: m.cur[2],
  def: m.cur[3], max: m.max, xp: m.xp, bonus: m.bonus, leadPct: m.leadPct, doing: m.doing, building: m.building, items: m.items });
out.title = String.fromCharCode(...d.title.slice(0, d.title.indexOf(0)));
out.day = d.game.realm.day;
d.game.realm.provinces.items.forEach((p: any, i: number) => {
  const men: any[] = [], groups: any[] = [];
  p.men.forEach((ml: any) => {
    for (const g of ml.groups) groups.push([g.leader.index, g.members.map((m: any) => m.index)]);
    for (const m of [...ml.groups.flatMap((g: any) => [g.leader, ...g.members]), ...ml.singles]) if (!want || want.has(m.index)) men.push(pick(m));
  });
  if (men.length) out.provinces[i] = { owner: p.owner, men, groups };
});
console.log(JSON.stringify(out));
