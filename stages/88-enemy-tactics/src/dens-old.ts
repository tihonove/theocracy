// Мера плотности по записям этапа 26 (B1–B4: 24 воина игрока стоят у входа 31, армия Axocopan 20/60/158/…), порт сошёлся кадр в кадр.
import { readFileSync } from 'node:fs';
import { brief, density, rowOf, type Frame88 } from '../../../port/tests/lib/enemy-88.ts';
import { loadBattle, portEnter, portFrame, portFrameNo, rngDirs, menDiff } from '../../../port/tests/lib/rng-battles.ts';
for (const b of process.argv.slice(2)) {
  const o = loadBattle(rngDirs()[b], b === 'C5' || b === 'c2' ? 32 : 31), p = await portEnter(o);
  const O: Frame88[] = [], P: Frame88[] = []; let bad = 0;
  for (const r of o.trace.slice(0, -1)) { if (r.f < 1) continue; while (portFrameNo(p.s) >= 0 && portFrameNo(p.s) < r.f) portFrame(p); if (portFrameNo(p.s) !== r.f) break; O.push(r as never); P.push({ f: r.f, men: rowOf(p.s, o.prov) }); if (!bad && menDiff(p.s, o.prov, r).length) bad = r.f; }
  console.log(`== ${b} расхождение людей ${bad || 'нет'}\n  эталон: ${brief(density(O))}\n  порт:   ${brief(density(P))}`);
}
