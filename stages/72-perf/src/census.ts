// Этап 72: перепись людей в провинциях сохранений человека (Nine Hills — провинция 19). Только чтение.
//   node stages/72-perf/src/census.ts [save01.tsg ...]
import { readFileSync } from 'node:fs';
import { loadGame } from '../../../port/src/core/state.ts';
import { menOf } from '../../../port/src/core/index.ts';

const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['save01.tsg', 'save02.tsg', 'save06.tsg', 'save07.tsg'];
for (const n of names) {
  const s = loadGame(new Uint8Array(readFileSync(`${HUMAN}/${n}`)));
  const g = s.save.game, provs = g.realm.provinces.items;
  const rows = provs.map((p, i) => {
    const byTribe: Record<number, number> = {};
    let tot = 0;
    p.men.forEach((l, t) => { if (!l) return; const k = menOf(l).length; if (k) { byTribe[t] = k; tot += k; } });
    let ent = 0; for (const e of p.enterPositions) ent += menOf(e.men).length;
    return { i, owner: p.owner, tot, ent, byTribe };
  }).sort((a, b) => b.tot - a.tot);
  console.log(`${n}: игрок ${g.playerTribe}, день ${JSON.stringify(g.realm.day)}, провинций ${provs.length}`);
  for (const r of rows.slice(0, 6)) console.log(`  пр. ${r.i} владелец ${r.owner}: людей ${r.tot} (точки входа ${r.ent}) по племенам ${JSON.stringify(r.byTribe)}`);
  const r19 = rows.find(r => r.i === 19)!;
  console.log(`  пр. 19: людей ${r19.tot}, точки входа ${r19.ent}, ${JSON.stringify(r19.byTribe)}`);
  const castes: Record<number, number> = {};
  provs[19].men.forEach(l => { if (l) for (const m of menOf(l)) castes[m.caste] = (castes[m.caste] ?? 0) + 1; });
  console.log(`  пр. 19 по кастам: ${JSON.stringify(castes)}`);
}
// отряды на карте мира и армии ИИ держав
for (const n of names) {
  const s = loadGame(new Uint8Array(readFileSync(`${HUMAN}/${n}`)));
  const g = s.save.game;
  const us = g.realm.realmUnits.items.map(u => { const m = menOf(u.men); return `${m[0]?.tribe ?? '-'}:${m.length}@${u.province}`; });
  const ai = g.empireAI.map((e, t) => e ? `${t}:${menOf(e.men).length}` : `${t}:-`);
  console.log(`${n}: отряды Realm (племя:людей@пров+1) ${us.join(' ')}; армии ИИ ${ai.join(' ')}`);
}
