// Этап 48, замечание 25: порт на фазе Realm записи эталона (oracle25.py) — от сохранения фазы, та же команда отряду, столько же
// суток (по одним суткам за такт, realm=original,economy=original — как tests/realm-oracle-routes.test.ts) → снимок по суткам
// в формате эталона (olib25.snap25) → port-<фаза>.jsonl рядом. Разведка без записи: <save> [<склад отряда 0 через запятую>].
//   cd port && node --import ../stages/48-feedback-10/src/register.mjs ../stages/48-feedback-10/src/port25.ts <каталог записи>
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BUILDING_TYPES, loadGame, type Command, type GameState, type Man } from '../../../port/src/core/index.ts';
import { unitTribe } from '../../../port/src/realm/model.ts';
import { recount } from '../../../port/src/economy/stock.ts';
import { runOracleDays } from '../../../port/tests/lib/realm-oracle.ts';
import { selap } from '../../../port/tests/lib/realm.ts';

const SPEC = process.env.SPEC ?? 'realm=original,economy=original';
const KEEP = new Set([28, 30]); // число: касты лама, погонщик

export function snap(s: GameState, home: number, watch: number[]): unknown {
  const g = s.save.game, p = g.realm.provinces.items[home]!;
  const men: Record<number, unknown> = {};
  p.men.forEach((l, tribe) => {
    if (!l) return;
    const put = (m: Man, leader: number) => {
      if (!KEEP.has(m.caste)) return;
      men[m.index] = { caste: m.caste, tribe, cargo: m.cargo.slice(), shape: m.unkB1, building: m.building, leader, reason: m.voidPosReason };
    };
    for (const m of l.singles) put(m, 0);
    for (const gr of l.groups) { put(gr.leader, 0); for (const m of gr.members) put(m, gr.leader.index); }
  });
  const blds: Record<number, unknown> = {};
  for (const b of p.buildings) if (watch.includes(b.index) || b.underConstruction || BUILDING_TYPES[b.type] === 'Tent')
    blds[b.index] = { stock: b.stock.slice(), need: b.needLeft.slice(), ticks: b.constructTicksLeft, cres: b.constructResource, uc: b.underConstruction, dem: b.unkB9 };
  const units = g.realm.realmUnits.items.map((u, k) => ({ k, tribe: unitTribe(u), store: [0, 1, 2, 3, 4, 5, 6].map(r => (u.unkA4[4 * r] | u.unkA4[4 * r + 1] << 8 | u.unkA4[4 * r + 2] << 16 | u.unkA4[4 * r + 3] << 24) >>> 0) }));
  return { d: g.realm.day, rng: [s.rng.main.count, s.rng.main.x], res: recount(g, p, selap()).total.slice(0, 7), men, blds, units };
}

const arg = process.argv[2]!;
if (arg.endsWith('.tsg')) {
  const s = loadGame(new Uint8Array(readFileSync(arg)));
  if (process.argv[3]) {
    const v = process.argv[3].split(',').map(Number), u = s.save.game.realm.realmUnits.items[0]!;
    v.forEach((x, r) => { for (let b = 0; b < 4; b++) u.unkA4[4 * r + b] = (x >>> (8 * b)) & 0xff; });
  }
  const days = Number(process.argv[4] ?? 3);
  runOracleDays(s, s.save.game.realm.day + days, [{ type: 'unitTent', tribe: 0, unit: 0, province: 25 } as Command], SPEC,
    () => console.log(JSON.stringify(snap(s, 25, [629, 466, 467, 468, 470]))));
} else {
  const meta = JSON.parse(readFileSync(join(arg, 'meta.json'), 'utf8')) as {
    home: number; watch: number[]; phases: { kind: string; save: string; from?: number; to?: number; cmds?: Command[] }[];
  };
  meta.phases.forEach((ph, k) => {
    if (ph.kind !== 'realm' || ph.from === undefined || ph.to === undefined) return;
    const f = join(arg, ph.save);
    if (!existsSync(f)) return;
    const s = loadGame(new Uint8Array(readFileSync(f)));
    if (s.save.game.realm.day !== ph.from) console.log(`фаза ${k}: день сохранения ${s.save.game.realm.day}, эталон пустил с ${ph.from}`);
    const out = [JSON.stringify(snap(s, meta.home, meta.watch))];
    runOracleDays(s, ph.to, ph.cmds ?? [], SPEC, () => out.push(JSON.stringify(snap(s, meta.home, meta.watch))));
    const o = join(arg, `port-${String(k).padStart(2, '0')}-realm.jsonl`);
    writeFileSync(o, out.join('\n') + '\n');
    console.log(`фаза ${k}: ${out.length} суток → ${o}`);
  });
}
