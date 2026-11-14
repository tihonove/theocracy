// Атака по приказу и бег в атаку в порте против записей эталона A1/A2 (кусок В2, stages/8-combat/src/orders.py; сценарий
// в stages/8-combat/out/scenarios.md). Как запись ставится в порт — шапка tests/lib/orders-oracle.ts. Проверяется по кадрам
// до конца записи (гибель одного): свой (приказ manAttack — FUN_080a8be0 → Man_CmdAttackPerson, mode 4) — клетка,
// направление, mode/status/doing, HP, ST, скорость и бег (Man_UpdateSpeed 0x8099600: runBonus 50 при mode 4, status 4,
// ST ≥ RUN_STAMINA_PERCENT и расстоянии FUN_080add00 < 0xb), враг — то же без скорости; отдельно — кадр начала бега,
// первый удар и смены клетки своего от приказа до удара.
import { describe, expect, it } from 'vitest';
import { orderRecords, prepareO, refO, runO } from './lib/orders-oracle.ts';

const recs = orderRecords();
describe.skipIf(!recs.length)('атака по приказу и бег против эталона (A1, A2)', () => {
  it.each(recs.map(o => [`${o.meta.setup}/rep${o.meta.rep}`, o] as const))('%s', async (_n, o) => {
    const base = await prepareO(o);
    const r = runO(base, o, [-1, -1]);
    const ref = refO(o);
    console.log(`${o.meta.setup}/rep${o.meta.rep} ${o.meta.desc}: приказ ${o.meta.frameOrder}; бег эталон ${ref.runAt} / порт ${r.runAt}; ` +
      `первый удар эталон ${ref.hitAt} / порт ${r.hitAt}; клетки до удара ${JSON.stringify(r.cells) === JSON.stringify(ref.cells) ? 'совпали' : 'разные'} ` +
      `(${ref.cells.length - 1} шагов); первое расхождение до конца записи (${o.trace.at(-1)!.f}): ${JSON.stringify(r.first)}`);
    expect(r.runAt).toBe(ref.runAt);
    expect(r.hitAt).toBe(ref.hitAt);
    expect(r.cells).toEqual(ref.cells);
    expect(r.first[o.meta.own]?.f ?? Infinity).toBeGreaterThan(o.meta.frameFirstHit);
    expect(r.first[o.meta.foe[0]]?.f ?? Infinity).toBeGreaterThan(o.meta.frameFirstHit);
  }, 120_000);
});
