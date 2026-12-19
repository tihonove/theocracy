// Этап 41, кусок Б (критерий 11): успех миссий М2, М4, М7, М10 с наградами и снос стены М11 предметом против эталона.
// Сцены — stages/41-verify-tails/src/b_oracle.py (поверх съёмщика этапа 28): before.tsg эталона → вход в провинцию миссии
// (М2, М7: `owner 0` над провинцией — здания-цели уже игрока, успех на первой проверке; М4, М10: автовход по Initialize,
// подмостки консоли провинции `killtribe all`; М11: правка .tsg — копейщик с Symbol of Power у тайла стены) → развязка →
// выход → сутки. Порт (все модули настоящие, tests/lib/late.ts replayScene) повторяет те же шаги от того же .tsg; срез —
// stages/41-verify-tails/out/records-b/<сцена>.json. Сверка: сутки (как этап 28), люди провинции при входе и после
// развязки (живые по племени и касте), обработчик миссий внутри и после выхода, владельцы, награды (снимок `bx`: герои —
// каста, клетка, bonus, предметы; предметы на земле — клетка и тип; таблица построек 0x865a760; поля М11/М12).
// Нет work/ — сверка порта пропускается, факты срезов проверяются всегда.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { addManToList, createManObject, loadGame, menOf, rngInit, type GameEvent, type GameState, type Man, type SimContext, type SpellBody } from '../src/core/index.ts';
import { ITEM, placeHero } from '../src/missions/index.ts';
import { wallUfoFrame } from '../src/missions/descr/m11.ts';
import { battleTurn } from '../src/realm/index.ts';
import { surrenderLoser } from '../src/combat/index.ts';
import { hasRecord, hasScene, replayScene, sceneDir } from './lib/late.ts';
import { diffPaths } from './playthrough/lib/control.ts';
import { alive, firstDaily } from './lib/late.ts';
import { bRecord, groundOf, hasBRecord, hasBScene, heroesOf, portBx, replayB, rewardsOf, type BRecord, type BRun } from './lib/b41.ts';
import { mctx, selap, start } from './lib/missions.ts';

interface Scene {
  id: string; mission: number;
  facts: (r: BRecord) => void;
  /** Известные расхождения суток («день путь»). */
  known?: string[];
  /** Известные расхождения людей после развязки (живые, пути diffPaths). */
  menKnown?: string[];
  /** Известные расхождения людей при входе. */
  entryKnown?: string[];
  /** Клетки героев не сверяются (известное расхождение — в `port`). */
  heroCellKnown?: boolean;
  port?: (run: BRun, r: BRecord) => void;
}
const ev = (r: BRecord, kind: string) => r.events.find(e => e.kind === kind)!;
/** ГСЧ суток после визита в провинцию: порт ≠ эталон (Р-ГСЧ этапа 28: вход/бой кадр в кадр — этап 42). */
const rngKnown = (days: number[], port: [number, number], oracle: [number, number]): string[] =>
  days.flatMap(d => [`${d} rng.0: ${port[0]} ≠ ${oracle[0]}`, `${d} rng.1: ${port[1]} ≠ ${oracle[1]}`]);

function sceneTest(sc: Scene): void {
  describe(`${sc.id}: миссия ${sc.mission}`, () => {
    it.skipIf(!hasBRecord(sc.id))('срез эталона: развязка видна', () => { sc.facts(bRecord(sc.id)); });
    it.skipIf(!hasBRecord(sc.id) || !hasBScene(sc.id))('порт = эталон: сутки, вход, развязка, награды, выход', { timeout: 600_000 }, async () => {
      const r = bRecord(sc.id);
      const run = await replayB(sc.id);
      expect(run.lines).toBeGreaterThan(0);
      expect(run.daily.flatMap(d => d.diff.map(x => `${d.day} ${x}`)), firstDaily(run)).toEqual(sc.known ?? []);
      expect(run.visits).toHaveLength(1);
      const v = run.visits[0];
      expect(diffPaths(alive(v.byPort), alive(v.byOracle ?? {})), 'люди при входе').toEqual(sc.entryKnown ?? []);
      expect(v.mhInside, 'обработчик при входе').toEqual(v.mhInsideOracle);
      expect(v.mhAfter, 'обработчик после выхода').toEqual(v.mhAfterOracle);
      expect(v.ownersAfter, 'владельцы после выхода').toEqual(v.ownersAfterOracle);
      // после развязки (снимок эталона inside1, порт — в тот же кадр)
      const o = ev(r, 'inside1'), p = run.snaps.get('inside1')!;
      expect(diffPaths(alive(p.by), alive(o.by ?? {})), 'люди после развязки').toEqual(sc.menKnown ?? []);
      expect(rewardsOf(p.bx.men), 'награды: живые с предметами и герои').toEqual(rewardsOf(o.bx!.men));
      const noCell = (h: (number | number[])[][]) => h.map(x => [x[0], x[3], x[4]]);
      if (sc.heroCellKnown) expect(noCell(heroesOf(p.bx.men)), 'герои: каста, bonus, предметы').toEqual(noCell(heroesOf(o.bx!.men)));
      else expect(heroesOf(p.bx.men), 'герои: каста, клетка, bonus, предметы').toEqual(heroesOf(o.bx!.men));
      expect(groundOf(p.bx.men), 'предметы на земле').toEqual(groundOf(o.bx!.men));
      const x = ev(r, 'exited').bx!, px = portBx(run.s);
      expect(px.unlock, 'таблица построек после выхода').toEqual(x.unlock);
      expect(px.m12, 'М12: стена').toBe(x.m12);
      sc.port?.(run, r);
    });
  });
}

const M_ = (r: BRecord, kind: string, n: number) => ev(r, kind).mh!.missions[n - 1];

sceneTest({
  id: 'b-m2', mission: 2,
  facts: r => {
    expect(M_(r, 'exited', 2).slice(1, 3)).toEqual([1, 0]); // успех, active 0
    const b0 = ev(r, 'inside0').bx!, b1 = ev(r, 'exited').bx!;
    expect([b0.unlock[8], b1.unlock[8]]).toEqual([0, 1]); // число: Jaguar Lair — таблица[8] (Finish 0x8218b40) ✅
    const h = heroesOf(ev(r, 'inside1').bx!.men);
    expect(h).toEqual([[33, 194, 273, [100, 2000, 45, 0], [ITEM.Axe_of_Nature]]]); // число: Garkuna — мечник-герой, (0xc2, 0x111) → (194,273), HERO10_MOD + надетый Axe of Nature (AN_HP 50, AN_ATT 20) ✅
    expect(groundOf(ev(r, 'inside1').bx!.men)).toEqual([[205, 253, ITEM.Jaguar_Killer]]); // число: (0xcc, 0xff) → клетка (205,253) ✅
  },
  known: rngKnown([519936, 519937], [152826, 1725603392], [152744, 833257282]).concat(rngKnown([519938], [152832, 2350900010], [152750, 1850081644])), // число: ГСЧ порт ≠ эталон (Р-ГСЧ); этап 41, кусок В: 114 ягуаров деревни в отрядах хозяев ягуаров держатся у командира (FollowMaster, ветка отряда) — порт ближе к эталону (+278 → +82)
});

sceneTest({
  id: 'b-m7', mission: 7,
  facts: r => {
    expect(M_(r, 'exited', 7).slice(1, 3)).toEqual([1, 0]);
    expect([ev(r, 'inside0').bx!.unlock[6], ev(r, 'exited').bx!.unlock[6]]).toEqual([0, 1]); // число: Armoury — таблица[6] (Finish 0x821c190) ✅
    expect(ev(r, 'scroll').log).toContain('LINES = 43'); // окно mission07_text_e0 (43 строки) ✅
    expect(ev(r, 'exited').owners![5]).toBe(0); // число: 5 у игрока
  },
  known: rngKnown([518429, 518430, 518431], [102107, 4150181727], [102163, 3379209959]), // число: ГСЧ порт ≠ эталон (Р-ГСЧ); этап 51 (кусок Р): вход без рамки и бой с кадра входа (MissionList_AnyKeepsBattle) — 102591 → 102107 (эталон 102163)
});

sceneTest({
  id: 'b-m4', mission: 4,
  facts: r => {
    expect(ev(r, 'tribeIn').n).toBe(186); // число: все 186 нападавших (misi004) в провинции до `killtribe all`
    expect(M_(r, 'exited', 4).slice(1, 3)).toEqual([1, 0]);
    expect(heroesOf(ev(r, 'inside1').bx!.men)).toEqual([[35, 217, 184, [0, 0, 0, 0], [ITEM.Mask_of_Death]]]); // число: лучник-герой без имени в (217,184), Mask of Death ✅
    expect(ev(r, 'exited').owners![28]).toBe(0); // число: 28 остаётся игроку
  },
  // 523576 — снимок эталона посреди суточного прохода (окно «Starving» встало в нём; этап 28 assumptions п. 4);
  // 523578 — пустой отряд нападения (Р-М4 этапа 28) и ГСЧ после боя (Р-ГСЧ)
  known: [...rngKnown([523576], [12, 3603254462], [4, 2129414]), ...rngKnown([523578], [107492, 4202735398], [107474, 912597672]),
    '523578 units.2: undefined ≠ [0,5,-1,-1,0]', ...rngKnown([523579, 523580], [107492, 4202735398], [107474, 912597672]), ...rngKnown([523581], [107494, 722659444], [107476, 3471013302])], // число: ГСЧ, отряды порт ≠ эталон
  // этап 51 (кусок Р): после `killtribe all` бой не кончается, пока М4 держит бой (MissionList_AnyKeepsBattle до исхода) — как у
  // эталона (журнал: «Frame Left To View Battlestat : 40» — после «Waiting for mission info : 20»); ГСЧ 107466 → 107492 (эталон 107474)
});

sceneTest({
  id: 'b-m10', mission: 10,
  facts: r => {
    expect(M_(r, 'exited', 10).slice(1, 3)).toEqual([1, 0]);
    expect(heroesOf(ev(r, 'inside1').bx!.men).filter(h => h[0] === 34)).toEqual([[34, 139, 284, [-25, 1500, 60, 9], [ITEM.Flame_Spears, ITEM.Ghost_Shield]]]); // число: Akrisi — копейщик-герой (0x8b, 0x11c), HERO8_MOD + надетые предметы ✅
    const d0 = r.daily.find(l => l.day === 521725)!, d1 = r.daily.find(l => l.day === 521726)!;
    expect(d1.mana[0][4] - d0.mana[0][4]).toBe(1001); // число: SUV_JOSDA_MANA 1000 в сферу Душ (4) + 1 суточного прироста ✅
    expect(ev(r, 'exited').owners![38]).toBe(0); // число: 38 остаётся игроку
  },
  // при входе 3 раба у порта лишние (Р-Рожд этапа 28: проход провинций с бюджетом времени у эталона после `date` на 10 лет);
  // мана Iztahuacan (4) после боя в 38 — его жрецы колдовали в бою кадр в кадр иначе (Р-ГСЧ, этап 42)
  entryKnown: ['0:25:alive: 20 ≠ 17'],
  // 2026-12-19, этап 77 (2daa920e, «в лесу» +0xe8 при cProvince::Appear): сумма ГСЧ к 521726–29 54139 → 54155 при эталоне
  // 54032 — разрыв 107 → 123, ДАЛЬШЕ; первые сутки расхождения те же. Допустимо: правка подтверждена записью эталона at137-1
  // (цены шага 18 = эталону) и ord144 (клетки кадр в кадр до конца записи); в сцене b-m8 та же правка дала клетки misi008 в
  // кадре 17 = эталону у 60 из 60 (r51-frame). Бой в 38 кадр в кадр не записан — сумма ГСЧ после расхождения близость не меряет.
  known: [521726, 521727, 521728, 521729].flatMap(d => [...rngKnown([d], [54155, 164909103], [54032, 3084571290]), `${d} mana.4.3: 69700 ≠ 70000`]), // число: ГСЧ, мана порт ≠ эталон
});

sceneTest({
  id: 'b-m11w', mission: 11,
  facts: r => {
    const w = ev(r, 'wall').bx!;
    expect(w.m11[2]).toBe(1); // +0x7c «стена разрушена» — копейщик с Symbol of Power в центре клетки людей тайла (0x27, 99) ✅
    expect(w.m12).toBe(1); // М12 видит проход: +0x3c := 1 ✅
    expect(w.tiles!.find(t => t[0] === 0x28 && t[1] === 0x60)!.slice(2, 4)).toEqual([2, 0x19e]); // число: тайл (0x28, 0x60) → 0x19e, байт [0] 5 → 2 (проходим) ✅
    expect(ev(r, 'inside0').by!['5:24:alive']).toBe(1); // число: жрец Teotitlan без бойцов не сдался (М11 запрещает авторасчёт — слот 13)
    expect(M_(r, 'exited', 11).slice(1, 3)).toEqual([1, 0]); // после `killtribe 5` — успех
    expect(groundOf(ev(r, 'inside1').bx!.men)).toContainEqual([164, 151, ITEM.Axe_of_Flame]); // число: (0xa4, 0x98) → (164,151) ✅
  },
  port: (run, r) => {
    const w = run.snaps.get('wall')!.bx, o = ev(r, 'wall').bx!;
    expect([w.m11, w.m12]).toEqual([o.m11, o.m12]);
  },
  known: rngKnown([518079, 518080], [95206, 1277204596], [95298, 3303730872]), // число: ГСЧ порт ≠ эталон (Р-ГСЧ); этап 51 (кусок Р): М11 держит бой (MissionList_AnyKeepsBattle) — 95186 → 95206 (эталон 95298)
});

sceneTest({
  id: 'b-m8', mission: 8,
  facts: r => {
    expect(ev(r, 'order').men).toEqual([336]); // число: приказ «в дом колец» — носителю половин
    const g = ev(r, 'ring');
    expect(g.ringFrame! - ev(r, 'order').f0!).toBeLessThan(30); // число: кольцо собрано в кадрах после приказа
    expect(g.bx!.men!.find(m => m[0] === 336)![7]).toEqual([ITEM.RingTogether]); // число: обе половины → cMI_RingTogether ✅
    expect(M_(r, 'exited', 8).slice(1, 3)).toEqual([1, 0]); // успех
    expect(heroesOf(ev(r, 'inside1').bx!.men)).toEqual([[34, 51, 134, [0, 3000, 60, 12], [ITEM.Earring_of_Shielding, ITEM.Spears_of_Piercing]]]); // число: Kukurbuki (0x33, 0x86), HERO5_MOD + надетые ✅
    expect(groundOf(ev(r, 'inside1').bx!.men)).toEqual(expect.arrayContaining([[142, 161, ITEM.Head_Cutter_Axe], [142, 163, ITEM.Axitars_Blade]])); // число: (0x8e, 0xa2) → волна ✅
    expect(Object.keys(ev(r, 'inside0').by!).filter(k => k.startsWith('7:')).reduce((a, k) => a + ev(r, 'inside0').by![k], 0)).toBe(60); // число: misi008 — 60 человек племени 7, и в рамке края мира ✅
  },
  // Этап 51 (кусок Р): misi008 встаёт 60 из 60 — вход без рамки края мира (edgeMargin = 0: MissionList_AnyKeepsBattle М8 в
  // FUN_081d7e40), как у эталона (клетки — tests/r51-frame.test.ts). Бой misi008 с людьми 11 до развязки — кадр в кадр не сходится
  // (Р-ГСЧ, этап 42): у порта погибло на 4 раба и 3 копейщика больше (было 38 и 3 — без половины врагов). 2026-12-19, этап 77
  // (2daa920e, «в лесу» при входе — 8 копейщиков misi008 в лесу больше не шагают к кадру 17 раньше эталона): живых своих после
  // развязки = эталону (было 55 ≠ 59 рабов, 44 ≠ 47 копейщиков), menKnown снят — ближе к эталону.
  // Клетка героя: Finish ставит его в (51,134) = эталону (r51-frame). Но приказ «в дом колец» порт отдаёт в кадр f0 + 1 = 671
  // (щелчок эталона — между 670 и 684): кольцо у порта собрано в 687, у эталона — в 694; исход, Finish, конец боя (+50 кадров)
  // и выход по +0x40aad — на 7 кадров раньше (763 < 770), и к снимку 769 порт уже вышел: ReplaceToSmallMap (клетка карты x = 17
  // < 0x14) перенёс героя в (60,141) — ровно куда эталон ставит его при своём выходе (after.tsg: (60,141), +0xfc = 3, подклетка 5).
  heroCellKnown: true,
  port: run => {
    const h = heroesOf(run.snaps.get('inside1')!.bx.men);
    expect(h.map(x => [x[1], x[2]])).toEqual([[60, 141]]); // число: после выхода — как в after.tsg эталона
    expect(run.snaps.get('ring')!.bx.men!.find(m => m[0] === 336)![7]).toEqual([ITEM.RingTogether]); // число: носитель
  },
  // Этап 50 (п. 10, FUN_081b4140): носитель колец 336, войдя в дом колец 821 (кадр 694), выходит сам — чужому бойцу там быть нельзя
  // ✅ after.tsg эталона: 336 вне постройки в (100, 316), +0xfc = 3 (у порта — та же клетка). Снаружи он стоит в Rest и переминается
  // (FUN_0809c340, ГСЧ в кадр ворот cMan::Process): у порта +12 вызовов за посещение (переминания 336 снаружи, кадры 715…770; без выхода — их нет) — то же
  // делает и эталон; до этапа 50 336 сидел внутри (119755 / 119761). Остаток ≈ 5000 был от расстановки misi008 — закрыт этапом 51 (119767 → 124488 при эталоне 124762; остаток 274 — бой кадр в кадр и кадр приказа, Р-ГСЧ).
  // 2026-12-19, этап 77 (2daa920e, «в лесу» +0xe8 при cProvince::Appear): 124488 → 124427 (518081: 124494 → 124433) при эталоне
  // 124762 — разрыв 274 → 335, ДАЛЬШЕ; первые сутки расхождения те же. Допустимо: правка подтверждена записью эталона at137-1
  // (цены шага 18 = эталону) и ord144, а в этой же сцене — срезом r51 b-m8: 8 копейщиков misi008 стоят в лесу от входа, теперь
  // смотрят радиусом 9 и к кадру 17 не шагают — клетки 60 из 60 = эталону (было 52). Дальше бой кадр в кадр не записан (Р-ГСЧ).
  known: rngKnown([518079, 518080], [124427, 3839234479], [124762, 3450632416]).concat(rngKnown([518081], [124433, 539610617], [124768, 3525779914])), // число: ГСЧ порт ≠ эталон
});

describe('награды миссии надеваются (FUN_080a8120 → FUN_080a81f0)', () => {
  it('открытая провинция: предметы героя идут через SpellBody.giveItem модуля боя (надевание), не кладутся ненадетыми', () => {
    const s = start(), P = selap();
    s.screen = { kind: 'province', province: 26 } as typeof s.screen; // число: провинция М2
    const given: number[] = [];
    const body = {
      createMan: (x: number, y: number, caste: number, tribe: number): Man => { const m = createManObject(caste, tribe, 9999, [100, 100, 100, 100], P, rngInit()); m.x = x; m.y = y; return m; }, // число: номер, качество
      giveItem: (m: Man, it: Man['items'][number]) => { it.flag = 1; m.items.push(it); given.push(it.type); return true; },
    } as unknown as SpellBody;
    const ctx = Object.assign(mctx(s, P), { spellBody: () => body }) as unknown as SimContext;
    const h = placeHero({ s, ctx, n: 2 }, 26, 33, 0xc2, 0x111, 10, [ITEM.Axe_of_Nature])!; // число: М2 — Garkuna
    expect(given).toEqual([ITEM.Axe_of_Nature]);
    expect(h.items.map(i => i.flag)).toEqual([1]);
  });
});

describe('стена М11: cWallDestruct в ufoList (vslot2 0x8215b00)', () => {
  it('создан в кадре F — тайлы (FUN_08215c30) в кадре F + 11: шаг ufoList до проверки миссий, счётчик 0…10 ✅ b-m11w', () => {
    const s = start(), P = selap(), ctx = mctx(s, P);
    s.save.game.realm.provinces.items[2].wallUfo = { x: 0xecf, y: 0xb21, counter: 0 }; // число: провинция М11, точка DAT_08660ca0
    const fired: number[] = [];
    for (let f = 1; f <= 12; f++) { // число: кадры после создания
      wallUfoFrame({ s, P, ctx }, 2); // число: провинция М11
      if (ctx.events.some((e: GameEvent) => e.type === 'wallDestroyed') && !fired.length) fired.push(f);
    }
    expect(fired).toEqual([11]); // число: 11-й кадр
    expect(s.save.game.realm.provinces.items[2].wallUfo).toMatchObject({ counter: 12 }); // число: провинция М11; этап 51 — объект живёт до кадра 31 (анимация)
  });
});

describe('автобой: смерть в открытой провинции — Man_Die модуля боя (Man_AddHP → Man_RecalcStats → FUN_080974d0)', () => {
  it('ход Province_BattleTurn: погибшие идут через SpellBody.die (предметы падают); закрытая провинция — призрак', () => {
    const P = selap();
    const run = (open: boolean) => {
      const s: GameState = start(), p = s.save.game.realm.provinces.items[25]; // число: Halls of Freedom
      if (open) s.screen = { kind: 'province', province: 25 } as typeof s.screen; // число: та же
      for (let i = 0; i < 60; i++) addManToList(p.men[6], createManObject(17, 6, 30000 + i, [200, 200, 200, 200], P, rngInit())); // число: 60 конников испанцев, качество 200
      const died: number[] = [];
      const body = { die: (m: Man) => { died.push(m.index); m.cur[0] = 0; m.doing = 2; } } as unknown as SpellBody; // число: doing 2 — умирает
      const ctx = Object.assign(mctx(s, P), { spellBody: () => body }) as unknown as SimContext;
      const t = battleTurn(s, p, 100, ctx); // число: AUTOBATTLE_ESCAPE_PERCENT
      const dead = menOf(p.men[0]).filter(m => m.cur[0] === 0);
      return { t, died, dead };
    };
    const o = run(true), c = run(false);
    expect(o.t.after[0]).toBeLessThan(o.t.before[0]);
    expect(o.died.length).toBe(o.t.before[0] - o.t.after[0]);
    expect(c.died).toEqual([]);
    expect(c.dead.every(m => m.doing === 10)).toBe(true); // число: призрак
  });
  it.skipIf(!hasRecord('lose-spain') || !hasScene('lose-spain'))('бегство из 25 (lose-spain этапа 28): предметы героя на земле — клетки и типы = after.tsg эталона', { timeout: 600_000 }, async () => {
    const items = (s: GameState) => menOf(s.save.game.realm.provinces.items[25].men[9]).map(m => [m.index, m.x, m.y, m.mitem?.item?.type ?? -1]); // число: 25, племя 9
    const o = loadGame(new Uint8Array(readFileSync(sceneDir('lose-spain') + '/after.tsg')));
    const run = await replayScene('lose-spain');
    expect(items(o)).toEqual([[581, 118, 228, 32], [596, 118, 230, 9]]); // число: номер, клетка, тип ✅ (предметы 32 и 9 героя-копейщика №768)
    expect(items(run.s)).toEqual(items(o));
    const turn = run.ev.filter(e => e.type === 'battleTurn').map(e => [(e as unknown as { player: number }).player, (e as unknown as { enemy: number }).enemy]);
    expect(turn[0]).toEqual([45, 80]); // число: «Before… Player : 45 Enemy : 80» ✅ журнал эталона
    expect(turn[1][0]).toBe(0); // «After… Player : 0» ✅ (Enemy 79 у эталона — ГСЧ хода, Р-ГСЧ)
  });
});

describe('капитуляция спрашивает миссии провинции (шаг 16 cProvince::Do: MissionList_AllowAutoBattle, MissionList_AllSlot14)', () => {
  const no = { autoBattle: () => false, surrender: () => false }, yes = { autoBattle: () => true, surrender: () => true };
  const W = [1200, 400, 300, 10], none = [0, 0, 0, 0]; // число: 10 мечников [ΣHP, ΣATT, ΣDEF, N]
  it('у врага нет бойцов: без миссий и с разрешением — сдаётся враг; миссия без авторасчёта (М11) — никто', () => {
    expect(surrenderLoser({ p: W, e: none }, 5, 0, false)).toBe(5); // число: Teotitlan, игрок 0
    expect(surrenderLoser({ p: W, e: none }, 5, 0, false, yes)).toBe(5); // число: те же
    expect(surrenderLoser({ p: W, e: none }, 5, 0, false, no)).toBeNull(); // число: те же
  });
  it('у игрока нет бойцов: слот 14 запрещает — игрок не сдаётся; перевес при запрете авторасчёта — сдачи нет', () => {
    expect(surrenderLoser({ p: none, e: W }, 5, 0, false, yes)).toBe(0); // число: игрок
    expect(surrenderLoser({ p: none, e: W }, 5, 0, false, no)).toBeNull(); // число: те же
    expect(surrenderLoser({ p: W, e: [120, 44, 30, 1] }, 1, 0, false)).toBe(1); // число: R = 10 (С-1 этапа 17) — враг сдаётся
    expect(surrenderLoser({ p: W, e: [120, 44, 30, 1] }, 1, 0, false, no)).toBeNull(); // число: те же, миссия запрещает
  });
});
