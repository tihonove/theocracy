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
import { createManObject, rngInit, type Man, type SimContext, type SpellBody } from '../src/core/index.ts';
import { ITEM, placeHero } from '../src/missions/index.ts';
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
      expect(diffPaths(alive(v.byPort), alive(v.byOracle ?? {})), 'люди при входе').toEqual([]);
      expect(v.mhInside, 'обработчик при входе').toEqual(v.mhInsideOracle);
      expect(v.mhAfter, 'обработчик после выхода').toEqual(v.mhAfterOracle);
      expect(v.ownersAfter, 'владельцы после выхода').toEqual(v.ownersAfterOracle);
      // после развязки (снимок эталона inside1, порт — в тот же кадр)
      const o = ev(r, 'inside1'), p = run.snaps.get('inside1')!;
      expect(diffPaths(alive(p.by), alive(o.by ?? {})), 'люди после развязки').toEqual(sc.menKnown ?? []);
      expect(rewardsOf(p.bx.men), 'награды: живые с предметами и герои').toEqual(rewardsOf(o.bx!.men));
      expect(heroesOf(p.bx.men), 'герои: каста, клетка, bonus, предметы').toEqual(heroesOf(o.bx!.men));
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
  known: rngKnown([519936, 519937], [153022, 2721579996], [152744, 833257282]).concat(rngKnown([519938], [153028, 3020706374], [152750, 1850081644])), // число: ГСЧ порт ≠ эталон (Р-ГСЧ)
});

sceneTest({
  id: 'b-m7', mission: 7,
  facts: r => {
    expect(M_(r, 'exited', 7).slice(1, 3)).toEqual([1, 0]);
    expect([ev(r, 'inside0').bx!.unlock[6], ev(r, 'exited').bx!.unlock[6]]).toEqual([0, 1]); // число: Armoury — таблица[6] (Finish 0x821c190) ✅
    expect(ev(r, 'scroll').log).toContain('LINES = 43'); // окно mission07_text_e0 (43 строки) ✅
    expect(ev(r, 'exited').owners![5]).toBe(0); // число: 5 у игрока
  },
  known: rngKnown([518429, 518430, 518431], [102591, 1716626203], [102163, 3379209959]), // число: ГСЧ порт ≠ эталон (Р-ГСЧ)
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
  known: [...rngKnown([523576], [12, 3603254462], [4, 2129414]), ...rngKnown([523578], [107466, 1958686960], [107474, 912597672]),
    '523578 units.2: undefined ≠ [0,5,-1,-1,0]', ...rngKnown([523579, 523580], [107466, 1958686960], [107474, 912597672]), ...rngKnown([523581], [107468, 2617901822], [107476, 3471013302])], // число: ГСЧ, отряды порт ≠ эталон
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
