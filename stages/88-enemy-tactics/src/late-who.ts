// Этап 88: люди, разошедшиеся с записью на кадре: node --import ./register.mjs late-who.ts <сцена> <кадр> [кадр…]
import { join } from 'node:path';
import { enter88, loadScene88 } from '../../../port/tests/lib/enemy-88.ts';
import { menDiff, portFrame, portFrameNo, portMen } from '../../../port/tests/lib/rng-battles.ts';
import { CASTES } from '../../../port/src/core/index.ts';
const [n, ...fs] = process.argv.slice(2), rec = loadScene88(n), p = await enter88(join(rec.dir, 'start.tsg'), rec.prov, rec.auto);
console.log('вход', p.enterCount, 'эталон', rec.count.get(0)! - 1, 'кадр', portFrameNo(p.s));
for (const r of rec.rows() as any) { if (r.f < 1 || !fs.includes(String(r.f))) continue; while (portFrameNo(p.s) < r.f) portFrame(p);
  console.log('кадр', r.f, 'ГСЧ', p.s.rng.main.count + 1, rec.count.get(r.f));
  const men = portMen(p.s, rec.prov);
  for (const d of menDiff(p.s, rec.prov, r)) { const m = men.get(+d.split(':')[0]); console.log(' ', d, m && `| ${CASTES[m.caste]} т${m.tribe} cur ${m.cur} max ${m.max} xp ${m.xp} mode ${m.combat?.rt.mode} дом ${(m as any).building ?? ''} занят ${m.doing}`); } }
