// Этап 88: рваные снимки записи (сняты посреди кадра): node --import ./register.mjs torn.ts <сцена>…
// Рваный — разошёлся с портом в кадре f, но ГСЧ кадра f равен (rnd.bin), и каждый человек равен порту в кадре f − 1 или f; один
// может быть застигнут посреди своего шага — тогда счётчик ГСЧ самого снимка обязан быть меньше конца кадра. Иначе — «НЕ рваный».
// Список пишется в meta.json записи (поле torn): node --import ./register.mjs torn.ts --write <сцена>…
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { enter88, giveOrder, loadScene88 } from '../../../port/tests/lib/enemy-88.ts';
import { menDiff, portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
const write = process.argv.includes('--write');
for (const n of process.argv.slice(2).filter(a => a !== '--write')) {
  const rec = loadScene88(n), p = await enter88(join(rec.dir, 'start.tsg'), rec.prov, rec.auto), torn: number[] = [], bad: number[] = [];
  const ids = (r: never) => new Set(menDiff(p.s, rec.prov, r).map(x => x.split(':')[0]));
  for (const r of rec.rows()) {
    if (r.f < 1 || r.f >= rec.last) continue;
    let prev: Set<string> | null = null;
    while (portFrameNo(p.s) < r.f) {
      const f = portFrameNo(p.s);
      if (f === r.f - 1) prev = ids(r as never);
      if (rec.order?.frame === f) giveOrder(p, rec.prov, rec.order);
      portFrame(p);
    }
    const now = ids(r as never), c = rec.count.get(r.f), own = (r as unknown as { rng?: number[] }).rng?.[0];
    if (!now.size) continue;
    const mid = prev ? [...now].filter(i => prev!.has(i)).length : Infinity; // не равны ни f − 1, ни f
    const ok = c !== undefined && c === p.s.rng.main.count + 1 && (mid === 0 || (mid === 1 && own !== undefined && own < c)); // число: один — чей шаг идёт
    (ok ? torn : bad).push(r.f);
  }
  if (write && !bad.length) { const f = join(rec.dir, 'meta.json'), m = JSON.parse(readFileSync(f, 'utf8')); if (torn.length) m.torn = torn; else delete m.torn; writeFileSync(f, JSON.stringify(m)); }
  console.log(n, 'рваные', JSON.stringify(torn), 'НЕ рваные', JSON.stringify(bad));
}
