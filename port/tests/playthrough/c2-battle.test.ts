// Сквозная партия, кусок c2 (сценарии «в» — смена владельца к игроку, «г» — сохранение после боя и «призраки», «ж» — вход
// отрядом в провинцию ИИ и бой с боевым ИИ): Load c1/arr (подмостки: армия Axocopan в 32 = 6, иначе 91 против 45) → вход в 32
// (ИИ ставит армию людьми, Comm1, боевой ИИ) → бой без приказов игрока до конца (эталон: «Enemy surrenders», «Battle situation
// end», окно итогов → Continue → Realm) → won.tsg; ещё 3 суток → won2.tsg.
// Кадры боя сверяет tests/combat-rng-exact.test.ts (этап 26: ГСЧ входа = эталону, бой кадр в кадр до ~1195). Здесь —
// исход и устойчивые числа.
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../src/core/index.ts';
import { control, diffPaths, isAlive, provinceMen } from './lib/control.ts';
import { apply, chunkRecord, firstDaily, frames, hasPlay, marks, playSave, playState, playWorld, runChunk } from './lib/play.ts';

const PROV = 32; // число: Mirror of Kauni (Axocopan)

async function battle() {
  const s = playState('c2', 'before.tsg');
  const w = await playWorld(s, [PROV]);
  const ev: GameEvent[] = apply(s, [{ type: 'enterProvince', province: PROV }], w);
  const p = s.save.game.realm.provinces.items[PROV];
  const enemyAtEnter = provinceMen(p).filter(m => m.tribe === 1 && isAlive(m)).length; // число: Axocopan
  const f = frames(s, 6000, w, undefined, (_s, e) => e.some(x => x.type === 'battleEnd')); // число: предел кадров (эталон ≈ 1394)
  ev.push(...f.ev);
  ev.push(...frames(s, 60, w).ev); // число: кадры окна итогов (эталон: «Frame Left To View Battlestat» 40 → 0) с запасом
  ev.push(...apply(s, [{ type: 'leaveProvince' }], w));
  return { s, ev, frames: f.n, enemyAtEnter };
}

describe.skipIf(!hasPlay('c2', 'before.tsg'))('c2: вход в 32, бой с боевым ИИ, смена владельца к игроку', () => {
  it('«ж», «в»: армия 6 + 2 Comm1, бой до сдачи врага, 32 → игроку (как эталон), длительность боя ±10 %', async () => {
    const { s, ev, frames: n, enemyAtEnter } = await battle();
    const x = chunkRecord('c2').extra;
    // эталон: люди Axocopan при входе (живые: копьё 2, лук 1, меч 1, Comm1 2) — память кадра 40
    const oracleEnemy = Object.entries(x.enter.by as Record<string, number>).filter(([k]) => k.startsWith('1:') && k.endsWith(':alive')).reduce((a, [, v]) => a + v, 0);
    expect([enemyAtEnter, oracleEnemy]).toEqual([6, 6]); // число: 4 бойца + 2 Comm1 (у эталона ещё 2 «мёртвых при появлении» — Д-В2-4)
    expect(ev.filter(e => e.type === 'surrender')).toEqual([{ type: 'surrender', province: PROV, from: 1, to: 0 }]);
    expect(x.battleLog).toContain('Enemy surrenders.');
    expect(ev.filter(e => e.type === 'provinceOwner')).toEqual([{ type: 'provinceOwner', province: PROV, from: 1, to: 0 }]);
    expect(x.ownersAfter[PROV]).toBe(0);
    const end = ev.find(e => e.type === 'battleEnd') as Extract<GameEvent, { type: 'battleEnd' }>;
    expect([end.victory, end.playerAlive, end.enemyAlive]).toEqual([true, true, false]);
    const oracleFrames = x.end.frame[0] - x.enter.frame[0]; // кадры провинции от снимка входа до конца боя
    expect(Math.abs(n - oracleFrames) / oracleFrames).toBeLessThan(0.1); // число: 10 % (порт 1451, эталон 1394)
  }, 600000);

  it('«г»: после боя — известные расхождения (этап 26: бой кадр в кадр до кадра ~1195 из ~1434, дальше — назначения боя строем): один сдавшийся другой, призраков 9 из 13', async () => {
    const { s } = await battle();
    const o = playSave('c2', 'won.tsg');
    // всё, кроме провинции 32, — побитово (казна, владельцы, ИИ, 25, отношения, миссии)
    const a = control(s.save), b = control(o);
    const alive = (c: typeof a) => c.player[PROV].indices;
    // живые номера: у порта сдавшийся №276, у эталона — №280 (остальные, в т. ч. №281 и погибший №760, — как у эталона)
    expect(alive(a).filter(i => !alive(b).includes(i))).toEqual([276]); // число: номер человека (порт)
    expect(alive(b).filter(i => !alive(a).includes(i))).toEqual([280]); // число: номер человека (won.tsg)
    a.player[PROV].indices = b.player[PROV].indices = [];
    expect(diffPaths(a, b)).toEqual([
      'player.32.records.0: 34 ≠ 38', // записи людей: эталон держит 13 призраков (HP 0, doing 10), порт — 9
    ]);
    const ghosts = (x: typeof o) => provinceMen(x.game.realm.provinces.items[PROV]).filter(m => m.doing === 10).map(m => m.index).sort((a, b) => a - b); // число: doing 10 — призрак
    expect(ghosts(o)).toEqual([275, 276, 284, 285, 286, 287, 298, 308, 311, 320, 321, 322, 760]); // число: won.tsg
    expect(ghosts(s.save)).toEqual([275, 280, 284, 285, 286, 287, 298, 311, 760]); // число: порт
  }, 600000);

  it('«г»: won → won2 (3 суток Realm): эталон убрал 5 призраков из 13, порт — все (ссылки manRefs эталона — в памяти, не в .tsg)', () => {
    const s = playState('c2', 'won.tsg');
    const r = runChunk('c2', s, marks('c2').at(-1)!.day, { from: 'won.tsg' });
    expect(firstDaily(r)).toBe('');
    expect(r.marks.map(m => [m.file, m.diff])).toEqual([['won2.tsg', ['player.32.records.0: 25 ≠ 33']]]); // число: эталон — 8 призраков остались
  });
});
