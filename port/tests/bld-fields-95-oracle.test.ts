// Этап 95, критерий 3: ВСЕ поля построек (lib/bld-fields.ts) порта = .tsg эталона — все провинции мира, все записи, которые порт умеет
// переиграть до сохранения: экономика (этапы 5, 7, 23, 70), ИИ и маршруты (10, 11), партии 13/30/49, миссии и хвосты (28, 41, 51).
// Известные расхождения — таблица KNOWN (поле в поле): новое — красный, исчезнувшее — тоже. Причины — stages/95-farm-capacity/out/research.md.
// Последний тест — скан: capacity в каждом сохранении эталона = selap по типу. Сцены разрушения — ruin-93-oracle.test.ts.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BUILDING_TYPES, loadGame, menOf, readSave, stepInPlace, type Command, type GameEvent, type GameState, type Params, type SaveData } from '../src/core/index.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { capacityOf } from '../src/economy/buildings.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { bldDiffs, showBld, type BldCount } from './lib/bld-fields.ts';
import { applyCommands, newbornsSeen, runDays, runDaysWithBirths, selapParams } from './lib/economy-oracle.ts';
import { hasRecord, hasScene, replayScene, sceneDir, type SceneRecord } from './lib/late.ts';
import { bDir, hasBScene, replayB } from './lib/b41.ts';
import { dDir, hasDScene, replayD } from './lib/d41.ts';
import { hasKScene, kDir, replayK } from './lib/k51.ts';
import { aiDir, runTo } from './lib/ai-oracle.ts';
import { realmMods, world } from './lib/realm.ts';
import { fight, hasScen, records, runOracleDays, scenDir, scenState, type BattleRec } from './lib/realm-oracle.ts';
import { hasWb, runDaysWb, WB_DIR, WB_SCENARIOS, wbMeta, wonderbowsSeen } from './lib/wonderbow-oracle.ts';
import { apply, chunkRecord, frames, hasPlay, marks, playMods, playSave, playState, playWorld, PLAY13, PLAY30, PLAY49, runChunk, setPlaySource, type PlaySource } from './playthrough/lib/play.ts';

const W = workDir(), P = selapParams();
const ls = (d: string): string[] => (existsSync(join(W, d)) ? readdirSync(join(W, d)) : []);
const save = (f: string): SaveData => readSave(new Uint8Array(readFileSync(f)));
const state = (f: string): GameState => { const s = loadGame(new Uint8Array(readFileSync(f))); playMods().economy.loaded?.(s, P); return s; };
const total: BldCount & { saves: number } = { buildings: 0, types: new Set(), saves: 0 };
let writeFrom = 'before.tsg';

/** Известные расхождения: метка сверки → «провинция/тип номер поле» и причина. */
const E15 = 'нарезка суток на такты: дробь суточной еды (e7-fast, расхождение этапа 7)', BIRTH = 'сытость новорождённого: food-70 берёт её из day.jsonl, здесь — своя';
const KNOWN: Record<string, { diff: string[]; why: string }> = {
  'e7-fast/t1.tsg': { diff: ['25/Mstore 466 stock'], why: E15 },
  'e7-fast/t2.tsg': { diff: ['25/Mstore 466 stock'], why: E15 },
  'human/t4.tsg': { diff: ['25/Store1 468 stock'], why: BIRTH },
};
function cmp(what: string, port: GameState, oracle: SaveData): void {
  const d = bldDiffs(port.save, oracle, total);
  total.saves++;
  expect(port.save.game.realm.day, `${what}: сутки`).toBe(oracle.game.realm.day);
  expect(d.map(x => `${x.prov}/${x.type} ${x.index} ${x.field}`).sort(), `${what}\n${showBld(d)}`).toEqual(KNOWN[what]?.diff ?? []);
}
afterAll(() => process.stderr.write(`\nэтап 95: сверено сохранений ${total.saves}, построек ${total.buildings}, типов ${total.types.size}\n`));

describe('экономика', () => {
  for (const [root, ids] of [['7-economy/scenarios', ls('7-economy/scenarios')], ['70-food/scenes', ls('70-food/scenes')]] as const)
    for (const id of ids.filter(x => x.startsWith('e7') || root.startsWith('70')).filter(x => existsSync(join(W, root, x, 'meta.json')))) it(`${root}/${id}`, () => {
      const dir = join(W, root, id), meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) as { saves: { file: string }[]; selap?: Record<string, number> };
      const saves = meta.saves.filter(x => existsSync(join(dir, x.file))).map(x => x.file);
      if (/demolish|full|quarry|heal|hosp|jewel|lama$|govslide/.test(id)) { const n = id === 'e7-govslide' ? saves.length - 1 : 1; writeFrom = saves[n - 1]; saves.splice(0, n); }
      const s = state(join(dir, writeFrom)), after = saves.map(f => save(join(dir, f)));
      if (/govon|govjobs/.test(id)) applyCommands(s, [{ type: 'governor', tribe: 0, province: 25, on: true } as unknown as Command]);
      writeFrom = 'before.tsg'; const p = { ...P, ...meta.selap } as Params, seen = newbornsSeen(save(join(dir, 'before.tsg')), after), at = new Map(after.map(a => [a.game.realm.day, a]));
      after.forEach((o, k) => { runDaysWithBirths(s, o.game.realm.day, seen, p, [], at); cmp(`${id}/${saves[k]}`, s, o); });
    }, 300_000);
  for (const n of ['s0-start', 's1-orders', 's2-days', 's3-built', 's4-console', 's5-days', 's6-year', 's7-days']) it.skipIf(!existsSync(join(W, `5-core/saves/${n}/W.tsg`)))(`5/${n}`, () => {
    const s = state(join(W, `5-core/saves/${n}/X.tsg`)), o = save(join(W, `5-core/saves/${n}/W.tsg`));
    runDays(s, o.game.realm.day); cmp(`5/${n}`, s, o);
  });
  for (const sc of WB_SCENARIOS) it.skipIf(!hasWb(sc.id))(sc.id, () => {
    const d = WB_DIR(sc.id), meta = wbMeta(sc.id), after = meta.saves.map(x => save(join(d, x.file))), s = state(join(d, 'before.tsg'));
    const seen = newbornsSeen(save(join(d, 'before.tsg')), after), at = new Map(after.map(a => [a.game.realm.day, a]));
    after.forEach((o, k) => { runDaysWb(s, o.game.realm.day, seen, wonderbowsSeen(after), P, [], at); cmp(`${sc.id}/${meta.saves[k].file}`, s, o); });
  });
});
describe('Realm', () => {
  for (const id of ['daily', 'long']) it.skipIf(!existsSync(join(aiDir(id), 'before.tsg')))(id, () => {
    const s = state(join(aiDir(id), 'before.tsg'));
    const m = readdirSync(aiDir(id)).filter(f => /^t\d+\.tsg$/.test(f)).map(f => ({ f, o: save(join(aiDir(id), f)) })).sort((a, b) => a.o.game.realm.day - b.o.game.realm.day);
    for (const { f, o } of m) { runTo(s, o.game.realm.day); cmp(`${id}/${f}`, s, o); }
  }, 600_000);
  const R = records<{ cmds: [number, number, number, string][]; milestones: { file: string; day: number }[] }>('routes');
  const KIND: Record<string, Command['type']> = { wait: 'unitGo', enter: 'unitTent', attack: 'unitEnter' };
  for (const id of ['m1-w-19', 'm2-sl-31', 'm3-l-22', 'm4-w-22-enter']) it.skipIf(!R[id])(id, () => {
    const s = scenState(id); let cmds = R[id].cmds.map(([unit, , to, kind]) => ({ type: KIND[kind], tribe: 0, unit, province: to }) as Command);
    for (const m of R[id].milestones) { runOracleDays(s, m.day, cmds, PLAY_MODULES); cmds = []; cmp(`${id}/${m.file}`, s, save(join(scenDir(id), m.file))); }
  }, 300_000);
  // этап 10, без вех в records: Е0 (армия 25 → 31), караван К1, М5 (два `owner` и союз — консоль и Diplomacy), автобои А и Е
  const SAVES = (id: string) => (JSON.parse(readFileSync(join(scenDir(id), 'meta.json'), 'utf8')) as { saves: { file: string; day: number }[] }).saves;
  const now = (s: GameState, c: Command[]) => stepInPlace(s, { dtUs: 0, commands: c }, realmMods('realm=original,economy=original'), P, world());
  const loadedState = (id: string, f: string) => state(join(scenDir(id), f));
  const go = (id: string, s: GameState, first: Command[], skip: string[]) => {
    let cmds = first;
    for (const m of SAVES(id).filter(x => !skip.includes(x.file) && x.day > s.save.game.realm.day)) { runOracleDays(s, m.day, cmds, PLAY_MODULES); cmds = []; cmp(`${id}/${m.file}`, s, save(join(scenDir(id), m.file))); }
  };
  it.skipIf(!hasScen('e0-attack-31', 'army.tsg'))('e0-attack-31', () => { go('e0-attack-31', loadedState('e0-attack-31', 'army.tsg'), [{ type: 'unitEnter', tribe: 0, unit: 0, province: 31 }], []); }, 300_000);
  it.skipIf(!hasScen('c1-trade-31', 'before.tsg'))('c1-trade-31', () => { // число ниже: отряд T, провинции, грузы — как realm-oracle-routes
    go('c1-trade-31', loadedState('c1-trade-31', 'before.tsg'), [{ type: 'caravanTrade', tribe: 0, unit: 3, from: 25, to: 31, loadHere: [false, false, true, false, false, false], loadThere: [true, false, false, false, false, false], feedHere: true, feedThere: false } as Command], ['cmd.tsg']);
  }, 300_000);
  it.skipIf(!hasScen('m5-via-ally-33', 'before.tsg'))('m5-via-ally-33', () => {
    const id = 'm5-via-ally-33', s = loadedState(id, 'before.tsg');
    now(s, [{ type: 'provinceChangeOwner', province: 33, tribe: 0 } as Command]); now(s, [{ type: 'provinceChangeOwner', province: 22, tribe: 1 } as Command]); // число: провинции 33, 22
    cmp(`${id}/owners.tsg`, s, save(join(scenDir(id), 'owners.tsg')));
    s.save.game.tribes[0].jewel = 650 * 5; now(s, [{ type: 'diplomacyOffer', tribe: 0, other: 1, action: 'offerAlliance', jewels: 650 * 5 } as Command]); // число: цена союза
    go(id, s, [{ type: 'unitGo', tribe: 0, unit: 2, province: 33 } as Command], []);
  }, 300_000);
  const B = records<BattleRec>('battles');
  for (const [id, prov] of [['a1-sw10', 25], ['a1-sw10-r2', 25], ['a1-sw10-r3', 25], ['a2-mixed', 25], ['a3-priests', 25], ['a4-escape', 25], ['e1-emulate', 31], ['e1-emulate-r2', 31], ['e1-escape', 31]] as const) // число: провинции автобоёв
    it.skipIf(!B[id] || !hasScen(id, 'after.tsg'))(id, () => { const { s } = fight(id, B[id], prov, id === 'a1-sw10-r2' ? 1 : 0, prov === 31); playMods().economy.loaded?.(s, P); cmp(`${id}/after.tsg`, s, save(join(scenDir(id), 'after.tsg'))); }); // число: сдвиг ГСЧ r2
});
/** c3 — два визита в 25 одного сеанса эталона: кадров в каждом. Партии 30 и 49 — по pf журнала звука (sound.log: визиты 1–471 и
 *  472–986, 1–470 и 471–982; последний кадр — уже выход). У партии 13 журнала нет: числа подобраны (сходится при 505–506 и 524–527). */
const C3_VISITS: Record<string, [number, number]> = { 13: [505, 525], 30: [470, 514], 49: [469, 511] };
const C3_CAST = 100; // число: кадр заклинания во втором визите (≈ 1,5 с и выбор жреца); на носильщиков не влияет
describe('партии', () => {
  for (const [n, src] of [['13', PLAY13], ['30', PLAY30], ['49', PLAY49]] as [string, PlaySource][]) {
    for (const c of ['c1', 'c4', 'c6', 'c7']) it(`${n}/${c}`, () => {
      setPlaySource(src); if (!hasPlay(c, 'before.tsg')) return;
      const s = playState(c, 'before.tsg'); let first = true;
      for (const m of marks(c)) {
        if (m.file === 'before.tsg' || m.day < s.save.game.realm.day) continue;
        if (/^j\d+\.tsg$/.test(m.file)) { s.save.game.realm.day = m.day; continue; }
        if (c === 'c1' && m.file === 'cmd.tsg') continue;
        const cmds = c === 'c1' && first ? { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: 32 } as Command] } : undefined; first = false;
        runChunk(c, s, m.day, { from: 'x', cmds }); cmp(`${n}/${c}/${m.file}`, s, playSave(c, m.file));
      }
    }, 600_000);
    it(`${n}/c2`, async () => {
      setPlaySource(src); if (!hasPlay('c2', 'before.tsg')) return;
      const s = playState('c2', 'before.tsg'), w = await playWorld(s, [32]);
      apply(s, [{ type: 'enterProvince', province: 32 }], w);
      frames(s, 6000, w, undefined, (_s: GameState, e: GameEvent[]) => e.some(x => x.type === 'battleEnd'));
      frames(s, 60, w); apply(s, [{ type: 'leaveProvince' }], w);
      cmp(`${n}/c2/won`, s, playSave('c2', 'won.tsg'));
      const o = playSave('c2', 'won2.tsg'); runChunk('c2', s, o.game.realm.day, { from: 'x' }); cmp(`${n}/c2/won2`, s, o);
    }, 600_000);
    it(`${n}/c3`, async () => {
      setPlaySource(src); if (!hasPlay('c3', 'prespell.tsg')) return;
      // второй визит — не с загрузки prespell.tsg: порядок мест выхода построек (GameState.leaveOrder, FUN_081b0410) живёт в памяти
      // процесса, в .tsg его нет; от него зависит, где выходит носильщик и кто раньше дойдёт до склада
      const s = playState('c3', 'before.tsg'), w = await playWorld(s, [25]), pre = playSave('c3', 'prespell.tsg'), no = chunkRecord('c3').extra.priest as number;
      const men = (x: SaveData) => menOf(x.game.realm.provinces.items[25].men[0]);
      const carriers = (x: SaveData) => men(x).filter(m => m.workBuilding === 714).map(m => `${m.index}: в ${m.building} @${m.x},${m.y},${m.x === 0xffff ? '-' : m.unkF8 & 0xf}`); // число: лесопилка 714; подклетка — 4 бита, у людей без места не сверяется (research.md)
      const visit = (k: number) => { apply(s, [{ type: 'enterProvince', province: 25 }], w); return (at: number, c: Command[]) => { frames(s, at, w); apply(s, c, w); frames(s, C3_VISITS[n][k] - at, w); apply(s, [{ type: 'leaveProvince' }], w); }; };
      visit(0)(0, []);
      cmp(`${n}/c3/prespell`, s, pre); expect(carriers(s.save)).toEqual(carriers(pre));
      // подмостки съёмки: консоль `man sunpriest`, `mannaking 100`; ГСЧ — записанный
      s.save.game.realm.provinces.items[25].men[0].singles.push(structuredClone(men(pre).find(m => m.index === no)!)); s.save.game.tribes[0].mana = [100, 100, 100, 100, 100];
      const mark = marks('c3').find(m => m.file === 'prespell.tsg')!; s.rng.main = { count: mark.rng.count, x: mark.rng.x >>> 0 };
      visit(1)(C3_CAST, [{ type: 'cast', tribe: 0, spell: 2, caster: no }]);
      expect(carriers(s.save)).toEqual(carriers(playSave('c3', 'spell.tsg')));
      cmp(`${n}/c3`, s, playSave('c3', 'spell.tsg'));
    }, 300_000);
  }
});
describe('миссии', () => {
  for (const id of ls('28-verify-late/scenes')) it.skipIf(!hasRecord(id) || !hasScene(id) || !existsSync(join(sceneDir(id), 'after.tsg')))(`28/${id}`, async () => {
    cmp(`28/${id}`, (await replayScene(id)).s, save(join(sceneDir(id), 'after.tsg')));
  }, 600_000);
  for (const id of ['b-m10', 'b-m11w', 'b-m2', 'b-m4', 'b-m7', 'b-m8']) it.skipIf(!hasBScene(id))(`41/${id}`, async () => { cmp(`41/${id}`, (await replayB(id)).s, save(join(bDir(id), 'after.tsg'))); }, 600_000);
  for (const id of ['d-load', 'd-wall']) it.skipIf(!hasDScene(id))(`41/${id}`, async () => { cmp(`41/${id}`, (await replayD(id)).s, save(join(dDir(id), 'after.tsg'))); }, 600_000);
  for (const [id, k] of [['a-annex', 'a'], ['a-m9', 'a']] as const) it.skipIf(!existsSync(join(W, `41-verify-tails/${k}/scenes`, id, 'after.tsg')))(`41/${id}`, async () => {
    const dir = join(W, `41-verify-tails/${k}/scenes`, id), f = join(repoRoot, `stages/41-verify-tails/out/records-${k}`, `${id}.json`);
    cmp(`41/${id}`, (await replayScene(id, { dir, rec: JSON.parse(readFileSync(f, 'utf8')) as SceneRecord })).s, save(join(dir, 'after.tsg')));
  }, 600_000);
  it.skipIf(!hasKScene('k-wall'))('51/k-wall', async () => { cmp('51/k-wall', (await replayK('k-wall')).s, save(join(kDir('k-wall'), 'after.tsg'))); }, 600_000);
});

describe('capacity в сохранениях эталона (InitCommon пишет её при каждой загрузке и постройке)', () => {
  // стартовые сохранения, собранные скриптом (правка, не эталон): Farm3 93 — по образцу Farm1.
  // Запись load этапа 95 (чужие числа нарочно, у типов без ключа они остаются) сверяет capacity-95.test.ts
  const EDITED = /^(93-spain-ruins\/(enter|enter-men|dragon)\/(in\/)?(start|save00)\.tsg)$/;
  const DIRS = ['5-core/saves', '7-economy/scenarios', '11-ai', '13-playthrough', '23-wonderbow', '28-verify-late/scenes', '39-province-enter', '41-verify-tails', '49-playthrough-3', '70-food/scenes', '93-spain-ruins'];
  it.skipIf(!existsSync(join(W, '93-spain-ruins')))('каждая постройка каждого .tsg: selap по типу, у типов без ключа — 0', () => {
    const files = DIRS.flatMap(d => (existsSync(join(W, d)) ? (readdirSync(join(W, d), { recursive: true }) as string[]).filter(f => f.endsWith('.tsg')).map(f => `${d}/${f}`) : [])).filter(f => !EDITED.test(f));
    const seen = new Set<string>(), bad = new Set<string>(), types = new Set<number>();
    for (const f of files) {
      const bytes = readFileSync(join(W, f)), h = createHash('sha256').update(bytes).digest('hex');
      if (seen.has(h)) continue;
      seen.add(h);
      let s: SaveData;
      try { s = readSave(new Uint8Array(bytes)); } catch { bad.add(`${f}: не читается`); continue; }
      for (const p of s.game.realm.provinces.items) for (const b of p.buildings) { types.add(b.type); if (b.capacity !== capacityOf(b.type, P)) bad.add(`${f}: ${BUILDING_TYPES[b.type]} ${b.index} ${b.capacity}`); }
    }
    process.stderr.write(`\nэтап 95: скан capacity — файлов ${files.length}, разных ${seen.size}, типов ${types.size}\n`);
    expect([...bad]).toEqual([]);
    expect(seen.size).toBeGreaterThan(100); // число: записи на месте
  }, 600_000);
});
