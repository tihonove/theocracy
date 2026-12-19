// Испанцы и захват пустой провинции против эталона (этап 28, кусок К2; критерий 9). Сцены эталона — late_oracle.py:
// capture-empty (отряд ИИ входит в пустую провинцию игрока), lose-spain (высадка 1 → вход в 25 → бегство), spain-closed
// (высадка 1 без входа игрока: время стоит), landing2 (две провинции игрока из таблицы высадки). Порт — tests/lib/late.ts
// (все настоящие модули, тот же before.tsg, сутки по одной); срезы stages/28-verify-late/out/records/<сцена>.json.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, resolveModules, stepInPlace } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { selap } from './lib/realm.ts';
import { playWorld } from './playthrough/lib/play.ts';
import { alive, firstDaily, hasRecord, hasScene, replayScene, sceneDir, sceneRecord, type SceneRecord } from './lib/late.ts';
import { diffPaths } from './playthrough/lib/control.ts';

const PLAYER = 0, SPAIN = 6, AXOCOPAN = 1, HOME = 25; // число: племена, провинция игрока
const day = (r: SceneRecord, d: number) => r.daily.find(l => l.day === d)!;
const rngKnown = (days: number[], port: [number, number], oracle: [number, number]): string[] =>
  days.flatMap(d => [`${d} rng.0: ${port[0]} ≠ ${oracle[0]}`, `${d} rng.1: ${port[1]} ≠ ${oracle[1]}`]);

interface Scene { id: string; facts: (r: SceneRecord) => void; known?: string[]; menKnown?: string[]; /** Сверять сутки только до этого дня (дальше — следствия Р-ГСЧ). */ until?: number; port?: (run: Awaited<ReturnType<typeof replayScene>>, r: SceneRecord) => void }
const SCENES: Scene[] = [
  {
    // отряд Axocopan 295 (near.tsg этапа 11) входит в 25 игрока без живых людей (killtribe 0), у игрока есть 24 — партия идёт
    id: 'capture-empty',
    facts: r => {
      expect(r.err).toBeNull();
      expect(r.gameEnd ?? null).toBeNull();
      const a = day(r, 518116), b = day(r, 518117); // число: сутки прихода и захвата
      expect(a.units).toContainEqual([295, AXOCOPAN, HOME, HOME, 0]); // число: отряд 295 в городе 25 ✅
      expect(a.owners[HOME]).toBe(PLAYER);
      expect(b.owners[HOME]).toBe(AXOCOPAN); // ✅ на следующие сутки — захват без боя, окна боя нет
      expect(b.units.length).toBe(0);
      expect(r.events.filter(e => ['briefing', 'scroll', 'enterInfo'].includes(e.kind))).toEqual([]);
    },
  },
  {
    // высадка 1 в 25 → вход → бегство: 25 испанцам, люди игрока — отрядом Realm (114), GAME OVER нет (отряд игрока жив)
    id: 'lose-spain',
    facts: r => {
      expect(r.err).toBeNull();
      expect(r.gameEnd ?? null).toBeNull(); // ✅ поражения нет: у игрока отряд Realm (Realm_CheckGameEnd считает отряды)
      const last = r.daily.at(-1)!;
      expect(last.owners[HOME]).toBe(SPAIN);
      expect(last.units).toContainEqual([0, PLAYER, HOME, HOME, 114]); // число: 114 человек бежали отрядом
      expect(last.extra![String(HOME)].stock).toEqual([0, 0, 0, 0, 0, 0, 0]); // к испанцам — здания в развалины (vslot59)
    },
    // бой бегства (Province_EmulatedEscape) кадр в кадр не сверяется (Р-ГСЧ): ГСЧ — scenarios.md «Испанцы, предметы, захват».
    // 2 предмета на земле (у героя, погибшего в ходе бегства: Man_AddHP → Man_Die) — сходятся с этапа 41 (кусок Б).
    // этап 77, звено 3 (combat/tactics-ops.ts placeAt: людям точки входа, и стоявшим тоже, — doing stand, кадр анимации 0, конец
    // анимации стояния; ✅ oracle/one этапа 77 — кадр 5 у 176 из 176): ГСЧ сутки 554504–05 — было 88940 / 594141790, стало
    // 88881 / 2091851225 (эталон 88872 — разрыв 68 → 9); 554506–08 — было 88946 / 1934614024, стало 88887 / 2144747619
    // (эталон 88878 — 68 → 9). Бой бегства по-прежнему кадр в кадр не сверяется (Р-ГСЧ)
    known: [...rngKnown([554504, 554505], [88881, 2091851225], [88872, 3617223874]), ...rngKnown([554506, 554507, 554508], [88887, 2144747619], [88878, 3376178924])].sort(),
  },
  {
    // у игрока 25 и 5 (обе в таблице высадки {15, 25, 32, 5}; `owner 0` над 5): высадка 1 — место 1 Rnd среди провинций игрока
    // таблицы → 25 ✅; вход, бегство — 25 испанцам; высадка 2 (Spain1) — в 25 (испанская), к игроку не идёт («Unit Died»,
    // окна осады нет) ✅. После боя бегства ГСЧ расходится (Р-ГСЧ) — ИИ и дальше по ГСЧ; сверка суток — до бегства.
    id: 'landing2',
    until: 554503, // число: 1519/04/09 — высадка 1, вход
    facts: r => {
      expect(r.err).toBeNull();
      const att = r.events.filter(e => e.kind === 'attacked');
      expect(att.map(e => e.prov)).toEqual([HOME, null]); // число: высадка 1 — в 25, высадка 2 — не к игроку
      const d0 = day(r, 554501); // число: до высадки
      expect([d0.owners[HOME], d0.owners[5]]).toEqual([PLAYER, PLAYER]); // число: провинция 5
      const l = r.daily.at(-1)!;
      expect(l.mh.spainEntered).toBe(2);
      expect([l.owners[HOME], l.owners[5]]).toEqual([SPAIN, PLAYER]); // число: провинция 5 осталась игроку
    },
    port: run => expect(run.ev.filter(e => e.type === 'spainLanding').map(e => (e as unknown as { province: number }).province)).toEqual([HOME, HOME]),
  },
];

for (const sc of SCENES) {
  describe(`${sc.id}`, () => {
    it.skipIf(!hasRecord(sc.id))('срез эталона', () => sc.facts(sceneRecord(sc.id)));
    it.skipIf(!hasRecord(sc.id) || !hasScene(sc.id))('порт = эталон по суткам', { timeout: 900_000 }, async () => {
      const r = sceneRecord(sc.id);
      const run = await replayScene(sc.id);
      expect(run.lines).toBeGreaterThan(0);
      const daily = run.daily.filter(d => sc.until === undefined || d.day <= sc.until).flatMap(d => d.diff.map(x => `${d.day} ${x}`)).sort();
      expect(daily, firstDaily(run)).toEqual(sc.known ?? []);
      for (const v of run.visits) expect(diffPaths(alive(v.byPort), alive(v.byOracle ?? {})), `люди ${v.prov} после входа`).toEqual(sc.menKnown ?? []);
      sc.port?.(run, r);
    });
  });
}

// Осада запирает время (FUN_081fcb00 → FUN_081f93f0): эталон после высадки в 25 без входа игрока сутки не идут (прогон
// spain-closed оборвался «время не идёт на 1519/04/09», кнопка паузы не помогла) ✅; порт — так же, вход и выход снимают запирание.
describe.skipIf(!hasRecord('spain-closed'))('spain-closed: высадка без входа — время стоит', () => {
  it('эталон: последние сутки — день высадки', () => {
    const r = sceneRecord('spain-closed');
    expect(r.err).toMatch(/время не идёт/);
    expect(r.daily.at(-1)!.day).toBe(554503); // число: 1519/04/09 — высадка 1
    expect(r.daily.at(-1)!.mh.spainEntered).toBe(1);
  });
  it.skipIf(!hasScene('spain-closed'))('порт: после высадки время заперто (underAttack), вход и выход — снова идёт', { timeout: 300_000 }, async () => {
    const s = loadGame(new Uint8Array(readFileSync(join(sceneDir('spain-closed'), 'before.tsg'))));
    const w = await playWorld(s, [HOME]);
    const mods = resolveModules(PLAY_MODULES, REGISTRY), P = selap();
    const tick = (cmds: { type: string; province?: number }[] = []) => stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: cmds as never }, mods, P, w);
    s.timer.locks = 0; // Load запирает — как пуск времени скриптом
    for (let n = 0; n < 40; n++) tick(); // число: тактов-суток (окно брифинга время ядра не запирает — его держит оболочка)
    expect(s.save.game.realm.day).toBe(554503); // число: стоит в день высадки
    expect(s.save.game.realm.provinces.items[HOME].underAttack).toBe(1);
    expect(s.timer.locks).toBe(1);
    // кнопка паузы при осаде не действует (cVOTime::vslot2 0x81af620 → FUN_081fcb40 ≠ 0) ✅ эталон: 6 нажатий — время стоит
    const ev = tick([{ type: 'resume' }]);
    expect(ev.some(e => e.type === 'unhandled')).toBe(true);
    expect(s.save.game.realm.day).toBe(554503); // число: стоит
    expect(s.timer.locks).toBe(1);
    tick([{ type: 'enterProvince', province: HOME }]);
    tick([{ type: 'leaveProvince' }]);
    expect(s.save.game.realm.provinces.items[HOME].underAttack).toBe(0);
    expect(s.save.game.realm.unk5c0).toBe(0); // осад нет — кнопка снова действует
    tick([{ type: 'resume' }]); // пуск времени после выхода (выход ставит паузу — core/step.ts)
    expect(s.timer.locks).toBe(0);
    tick(); tick();
    expect(s.save.game.realm.day).toBeGreaterThan(554503);
  });
});

// Сдвиг предметов М5 (cMission_Vampire::Finish: 3 предмета у (150,150) — prov vslot +0x1c(…, 0xf) → vslot +0xd8): снимки эталона
// этапа 12 С13 enter-23-win (вход отрядом в 23, консоль `killtribe all`, `win` → успех) — срез out/records/m5-loot.json
// (late_oracle.py loot). Эталон ✅: (150,149), (150,151), (151,151) — точка свободна (vslot5 = она же), волна vslot52 без
// начальной клетки: направления 7, 5, 3 чётной строки; порт до исправления клал первый на саму (150,150). Четвёртый предмет
// эталона (177,179) выпал у убитого консолью `killtribe` (Man_Die) — подмостки порта ставят HP 0 без выпадения (не миссия).
// Люди игрока при входе (misi005 + отряд, 44) — клетки = эталону (prov vslot +0x1c → vslot55 у ManCfg_PlaceMen 0x82144c0).
import { menOf, PROVINCE_FRAME_US, type Command } from '../src/core/index.ts';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import { existsSync } from 'node:fs';
import { gameFile, workDir } from './lib/data.ts';

describe('М5: клетки предметов победы и людей при входе против эталона (enter-23-win этапа 12)', () => {
  const rec = JSON.parse(readFileSync(join(import.meta.dirname, '../../stages/28-verify-late/out/records/m5-loot.json'), 'utf8')) as {
    base: string; menAtEnter: number[][]; items: number[][];
  };
  const LOOT = [[150, 149], [150, 151], [151, 151]]; // число: клетки предметов М5 у эталона ✅
  it('срез эталона: 3 предмета у (150,150) и предмет убитого консолью', () => {
    expect(rec.items.map(i => [i[0], i[1]]).filter(i => !(i[0] === 177 && i[1] === 179)).sort()).toEqual(LOOT); // число: (177,179) — выпал у убитого
    expect(rec.menAtEnter.length).toBe(44); // число: люди игрока при входе
  });
  const tsg = join(workDir(), '..', rec.base);
  it.skipIf(!existsSync(tsg))('порт: те же клетки людей при входе и предметов после победы', { timeout: 300_000 }, async () => {
    const s = loadGame(new Uint8Array(readFileSync(tsg)));
    const w = { ...await playWorld(s, [23]), gameText: (p: string) => parseTextFile(gameFile(p)).data }; // число: провинция М5
    const mods = resolveModules(PLAY_MODULES, REGISTRY), P = selap();
    const tick = (c: Command[], dt = 0) => stepInPlace(s, { dtUs: dt, commands: c }, mods, P, w);
    tick([{ type: 'enterProvince', province: 23 }]); // число: провинция М5
    const p = s.save.game.realm.provinces.items[23]; // число: провинция М5
    expect(menOf(p.men[PLAYER]).map(m => [m.x, m.y, m.caste]).sort()).toEqual([...rec.menAtEnter].sort());
    tick([], PROVINCE_FRAME_US);
    p.men.forEach((l, t) => { if (t !== PLAYER) for (const m of menOf(l)) m.cur[0] = 0; }); // подмостки `killtribe all`
    for (const b of p.buildings) b.tribe = PLAYER; // подмостки `win`
    for (let k = 0; k < 2 * P.MISSION_END_SHOW_DELAY; k++) tick([], PROVINCE_FRAME_US); // до развязки (Finish)
    expect(s.save.game.missions.missions[4].flags[0]).toBe(1); // число: М5 — успех
    const items = menOf(p.men[9]).filter(m => m.cur[0] > 0).map(m => [m.x, m.y]).sort(); // число: племя 9 — предметы
    expect(items).toEqual(LOOT);
  });
});
