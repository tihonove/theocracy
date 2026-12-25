// Этап 101, замечание 61: бросок предмета кнопкой панели одного (dropItem → combat/drop.ts dropItem, FUN_080a83b0) против
// сохранений эталона (stages/101-artifact-drop/src/oracle101.py, сеанс e101; записи — work/101-artifact-drop/oracle, не в git,
// хеши — stages/101-artifact-drop/out/manifest-oracle.sha256). Нет записи — тесты пропускаются.
// Сохранение «до» (Realm) → порт: вход в 25, команда dropItem → сверка с сохранением «после» (эталон: вход, рамка, щелчок по
// кнопке предмета, Escape, сохранение): у человека — предметы (тип, надет, владелец), HP/ST/ATT/DEF текущие и максимум, прибавки,
// клетка; у предметов на земле (cMitemObj племени 9) — номер, клетка, предмет. Не сверяются живые поля нового cMitemObj
// (+0xfc, +0xf8, mitem.unk, patrol, сытость и направление — Rnd конструктора): у эталона между броском и сохранением идут
// кадры провинции (research.md §6, assumptions.md).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createRunner, loadGame, menOf, resolveModules, type GameState, type Man } from '../src/core/index.ts';
import { labWorld } from '../src/lab/world.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { selap } from './lib/economy.ts';

const DIR = join(workDir(), '101-artifact-drop/oracle/saves');
const NAMES = ['pre', 'post1', 'post2', 'pre3', 'post3', 'group', 'post4', 'pre5', 'post5'];
const has = NAMES.every(n => existsSync(join(DIR, `${n}.tsg`)));
const HOME = 25, ITEMS = 9, CASTE_MITEM = 5, ARCHER = 275, SWORDSMAN = 298, BOW = 35, AXE = 15; // число: провинция; cMitemObj; люди и предметы сеанса e101 (maninfo)

const ld = (n: string): GameState => loadGame(new Uint8Array(readFileSync(join(DIR, `${n}.tsg`))));
const p25 = (s: GameState) => s.save.game.realm.provinces.items[HOME]!;
const man = (s: GameState, i: number): Man => p25(s).men.flatMap(l => (l ? menOf(l) : [])).find(m => m.index === i) as Man;
const who = (m: Man) => ({ x: m.x, y: m.y, items: m.items, cur: m.cur, max: m.max, bonus: m.bonus });
const ground = (s: GameState) => (p25(s).men[ITEMS]?.singles ?? []).filter(o => o.caste === CASTE_MITEM && o.mitem?.item)
  .map(o => ({ index: o.index, x: o.x, y: o.y, item: o.mitem!.item }));

async function portDrop(pre: string, idx: number, slot: number): Promise<{ s: GameState; bad: unknown[] }> {
  const s = ld(pre);
  const w = labWorld(diskFiles(), s); await w.ready; await w.prepare(HOME);
  const r = createRunner(s, resolveModules(PLAY_MODULES, REGISTRY), selap(), undefined, w);
  r.send({ type: 'enterProvince', province: HOME }); r.stepBy();
  r.send({ type: 'dropItem', tribe: 0, province: HOME, man: idx, slot });
  const bad = r.stepBy().filter(e => e.type === 'unhandled');
  return { s, bad };
}

describe.skipIf(!has)('замечание 61: бросок кнопкой предмета против сохранений эталона e101', () => {
  const CASES: [string, string, number, number, string][] = [
    ['pre', 'post1', ARCHER, 1, 'лучник, слот 1 — топор (не по касте, не надет)'],
    ['post1', 'post2', ARCHER, 0, 'лучник, слот 0 — лук (надет: ATT 65 → 25)'],
    ['pre3', 'post3', ARCHER, 0, 'лучник, слот 0 при двух — топор сдвигается в слот 0'],
    ['group', 'post4', ARCHER, 1, 'лучник, слот 1 — лук, снятый в окне Character Info'],
    ['pre5', 'post5', SWORDSMAN, 0, 'мечник, слот 0 — надетый топор (HP 170 → 120, ATT 60 → 40)'],
  ];
  for (const [pre, post, idx, slot, what] of CASES) it(`${pre} → ${post}: ${what}`, async () => {
    const { s, bad } = await portDrop(pre, idx, slot), o = ld(post);
    expect(bad).toEqual([]);
    expect(who(man(s, idx))).toEqual(who(man(o, idx)));
    expect(ground(s)).toEqual(ground(o));
  }, 120_000);

  it('сохранения эталона: что подобрано и надето (владелец предмета — номер человека у надетого, 0 у ненадетого)', () => {
    expect(man(ld('pre'), ARCHER).items).toEqual([{ type: BOW, flag: 1, handle: ARCHER }, { type: AXE, flag: 0, handle: 0 }]);
    expect(man(ld('group'), ARCHER).items).toEqual([{ type: AXE, flag: 0, handle: 0 }, { type: BOW, flag: 0, handle: 0 }]); // окно — снять, не бросить
    expect(man(ld('pre5'), SWORDSMAN).items).toEqual([{ type: AXE, flag: 1, handle: SWORDSMAN }]);
  });

  it('группа: щелчки на месте кнопок предметов (панель группы) ничего не бросили — у лучника оба предмета, на земле — ни одного', () => {
    const s = ld('group');
    expect(man(s, ARCHER).items.map(i => i.type)).toEqual([AXE, BOW]);
    expect(ground(s)).toEqual([]);
  });
});
