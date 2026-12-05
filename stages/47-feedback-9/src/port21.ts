// Этап 47, замечание 21: порт на фазах Realm записи эталона (oracle21.py). Каждая фаза Realm — от сохранения эталона в её начале
// (NN-realm.tsg) столько же суток Realm, по одним суткам за такт (runDays тестов экономики: economy=original + заглушки, как
// tests/economy-oracle.test.ts) → снимок по суткам в формате NN-realm.jsonl эталона → port-NN-realm.jsonl рядом.
//   cd port && node --import ../stages/47-feedback-9/src/register.mjs ../stages/47-feedback-9/src/port21.ts <каталог записи>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, type Building, type GameState, type Man, type Province } from '../../../port/src/core/index.ts';
import { runDays, selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { recount } from '../../../port/src/economy/stock.ts';
import { fromPatchedSelap } from '../../../port/tests/lib/economy.ts';

const dir = process.argv[2]!;
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as {
  province: number; lair: number; phases: { kind: string; save: string; from?: number; to?: number }[]; selap?: Record<string, number>;
};
// подмена selap.txt у эталона (б-сценарии: укороченные сроки) — те же параметры у порта
const params = meta.selap && Object.keys(meta.selap).length ? fromPatchedSelap(meta.selap as never) : selapParams();
const HOME = meta.province, LAIR = meta.lair;
const KEEP = new Set([28, 30]); // число: касты лама, погонщик — как snap() эталона

function snap(s: GameState, p: Province): unknown {
  const b = p.buildings.find(x => x.index === LAIR) as Building;
  const as: Record<number, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[c] = v; });
  const men: Record<number, unknown> = {};
  p.men.forEach((l, tribe) => {
    if (!l) return;
    const put = (m: Man, leader: number) => {
      if (!KEEP.has(m.caste) && m.building !== LAIR && m.workBuilding !== LAIR) return;
      men[m.index] = { caste: m.caste, tribe, building: m.building, leader, work: m.workBuilding ?? 0, reason: m.voidPosReason,
        u100: m.unk100, hp: m.cur[0], x: m.x, y: m.y };
    };
    for (const m of l.singles) put(m, 0);
    for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  });
  return {
    lair: { index: b.index, inside: b.menInside, slots: b.workers, as, learnTimer: b.school?.learnTimer, edu: b.school?.educatedCaste,
      birthTimer: b.birthTimer },
    res: recount(s.save.game, p, params).total.slice(0, 7), men, // число: 7 ресурсов resTotal
  };
}

meta.phases.forEach((ph, k) => {
  if (ph.kind !== 'realm' || ph.from === undefined || ph.to === undefined) return;
  const f = join(dir, ph.save);
  if (!existsSync(f)) return;
  const s = loadGame(new Uint8Array(readFileSync(f)));
  const P = () => s.save.game.realm.provinces.items[HOME]!;
  if (s.save.game.realm.day !== ph.from) console.log(`фаза ${k}: день сохранения ${s.save.game.realm.day}, эталон пустил с ${ph.from}`);
  const out: string[] = [JSON.stringify({ d: s.save.game.realm.day, ...(snap(s, P()) as object) })];
  while (s.save.game.realm.day < ph.to) {
    runDays(s, s.save.game.realm.day + 1, params);
    out.push(JSON.stringify({ d: s.save.game.realm.day, ...(snap(s, P()) as object) }));
  }
  const o = join(dir, `port-${String(k).padStart(2, '0')}-realm.jsonl`);
  writeFileSync(o, out.join('\n') + '\n');
  console.log(`фаза ${k}: ${out.length} суток → ${o}`);
});
