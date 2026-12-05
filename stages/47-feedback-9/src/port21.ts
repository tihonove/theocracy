// Этап 47, замечание 21: порт на тех же сценариях, что и запись эталона (oracle21.py) — start.tsg эталона → сутки Realm по
// одной (runDays тестов экономики: economy=original + заглушки) → снимок по суткам в формате trace.jsonl эталона.
//   cd port && node --import ../stages/47-feedback-9/src/register.mjs ../stages/47-feedback-9/src/port21.ts <каталог записи> [суток]
// → <каталог>/port.jsonl
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, type Building, type Man, type Province } from '../../../port/src/core/index.ts';
import { runDays, selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { recount } from '../../../port/src/economy/stock.ts';

const dir = process.argv[2]!;
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
const s = loadGame(new Uint8Array(readFileSync(join(dir, 'start.tsg'))));
const HOME = meta.province ?? 25; // число: Halls of Freedom
const LAIR = meta.lair as number;
const last = Number(process.argv[3] ?? meta.lastDay);

function snap(p: Province): unknown {
  const b = p.buildings.find(x => x.index === LAIR) as Building;
  const as: Record<number, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[c] = v; });
  const men: Record<number, unknown> = {};
  p.men.forEach((l, tribe) => {
    const put = (m: Man, leader: number) => {
      men[m.index] = { caste: m.caste, tribe, building: m.building, leader, work: m.workBuilding ?? null, reason: m.voidPosReason,
        u100: m.unk100, hp: m.cur[0], x: m.x, y: m.y };
    };
    for (const m of l.singles) put(m, 0);
    for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
    void menOf;
  });
  return {
    lair: { index: b.index, inside: b.menInside, slots: b.workers, as, learnTimer: b.school?.learnTimer, edu: b.school?.educatedCaste,
      birthTimer: b.birthTimer },
    res: recount(s.save.game, p, selapParams()).total.slice(0, 7), men,
  };
}

const out: string[] = [];
const P = () => s.save.game.realm.provinces.items[HOME]!;
out.push(JSON.stringify({ d: s.save.game.realm.day, ...(snap(P()) as object) }));
while (s.save.game.realm.day < last) {
  runDays(s, s.save.game.realm.day + 1);
  out.push(JSON.stringify({ d: s.save.game.realm.day, ...(snap(P()) as object) }));
}
writeFileSync(join(dir, 'port.jsonl'), out.join('\n') + '\n');
console.log(`порт: ${out.length} суток → ${join(dir, 'port.jsonl')}`);
