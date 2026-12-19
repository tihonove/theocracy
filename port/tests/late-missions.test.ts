// Поздняя игра против эталона (этап 28, кусок К1; критерий 3): по сцене на миссию 2–12 — сохранение эталона «до события
// миссии» (stages/28-verify-late/src/late_oracle.py, work/28-verify-late/scenes/<сцена>/before.tsg) и прогон эталона до события
// (брифинг/запуск, таймер дракона, автовход по Initialize, вход в провинцию миссии и выход). Порт со всеми настоящими
// модулями повторяет те же шаги от того же .tsg (tests/lib/late.ts) и сравнивается со срезом
// stages/28-verify-late/out/records/<сцена>.json: каждые сутки — ГСЧ, владельцы, обработчик миссий целиком, казна, мана,
// отношения и ИИ племён, отряды Realm; окна миссий — те же ключи в те же сутки; входы — люди по племени и касте, обработчик
// внутри и после выхода, владельцы. Известные расхождения — KNOWN (число и причина; stages/28-verify-late/out/scenarios.md).
// Нет work/ — тесты сверки пропускаются; срезы проверяются всегда (что видно на эталоне — «факты записи»).
import { describe, expect, it } from 'vitest';
import { diffPaths } from './playthrough/lib/control.ts';
import { alive, firstDaily, hasRecord, hasScene, menBy, oracleWindows, replayScene, sceneRecord, type SceneRun } from './lib/late.ts';

/** Сцена: миссия, что ожидается увидеть в записи эталона (факты, ✅), и известные расхождения порта (пусто — всё сошлось). */
interface Scene {
  id: string; mission: number;
  /** Факты записи эталона (проверяются по срезу без work/). */
  facts: (r: ReturnType<typeof sceneRecord>) => void;
  /** Проверки порта поверх общей сверки. */
  port?: (run: SceneRun, r: ReturnType<typeof sceneRecord>) => void;
  /** Известные расхождения суток: строки «день путь» (KNOWN), пусто — сошлось всё. */
  known?: string[];
  /** Известные расхождения людей провинции после входа (пути diffPaths «племя:каста:alive»). */
  menKnown?: string[];
}

const mi = (r: ReturnType<typeof sceneRecord>, day: number, n: number) => r.daily.find(l => l.day === day)?.mh.missions[n - 1];
const brief = (r: ReturnType<typeof sceneRecord>) => r.events.filter(e => e.kind === 'briefing');

const SCENES: Scene[] = [];

export function sceneTest(sc: Scene): void {
  describe(`${sc.id}: миссия ${sc.mission}`, () => {
    it.skipIf(!hasRecord(sc.id))('срез эталона: событие миссии видно', () => { sc.facts(sceneRecord(sc.id)); });
    it.skipIf(!hasRecord(sc.id) || !hasScene(sc.id))('порт = эталон: сутки, окна, входы', { timeout: 600_000 }, async () => {
      const r = sceneRecord(sc.id);
      const run = await replayScene(sc.id);
      expect(run.lines).toBeGreaterThan(0);
      const daily = run.daily.flatMap(d => d.diff.map(x => `${d.day} ${x}`));
      expect(daily, firstDaily(run)).toEqual(sc.known ?? []);
      // окна: каждое окно-свиток Realm эталона (брифинг/окно таймера) — у порта окно в те же сутки обработчика
      const realmWins = [...new Set(oracleWindows(r).filter(w => w[0] === 'briefing').map(w => w[1]))];
      const portDays = new Set(run.windows.map(w => w[0]));
      expect(realmWins.filter(d => !portDays.has(d)), JSON.stringify(run.windows)).toEqual([]);
      for (const v of run.visits) {
        expect(diffPaths(alive(v.byPort), alive(v.byOracle ?? {})), `люди ${v.prov} после входа`).toEqual(sc.menKnown ?? []);
        if (v.itemsOracle) expect(v.itemsPort, `предметы на земле ${v.prov} после входа`).toEqual(v.itemsOracle);
        if (v.mhInsideOracle) expect(v.mhInside, `обработчик в ${v.prov}`).toEqual(v.mhInsideOracle);
        if (v.mhAfterOracle) expect(v.mhAfter, `обработчик после ${v.prov}`).toEqual(v.mhAfterOracle);
        if (v.ownersAfterOracle) expect(v.ownersAfter, `владельцы после ${v.prov}`).toEqual(v.ownersAfterOracle);
      }
      sc.port?.(run, r);
    });
  });
}

// ---------------------------------------------------------------- сцены
SCENES.push({
  id: 'm2', mission: 2,
  facts: r => {
    const b = brief(r);
    expect(b.length).toBeGreaterThanOrEqual(1);
    expect(b[0].mh!.missions[1][0]).toBe(519932); // число: М2 — 1424/09/13 (взятие 32 1419/09/13 + 5 лет, этап 13 c6)
    expect(mi(r, 519933, 2)?.slice(1, 4)).toEqual([0, 1, 1]); // complete 0, active 1, initialized 1
  },
  port: run => expect(run.windows).toContainEqual([519932, 'mission02_info']), // число: сутки брифинга М2
});

SCENES.push({
  id: 'm7', mission: 7,
  facts: r => {
    const b = brief(r);
    expect(b[0].mh!.cur).toBe(518425); // число: 1420/07/06 — взятие 15 (1419/07/06) + 1 год (MISSION_007_YEARLEFT)
    expect(b[0].lines).toBe(25); // число: строк окна mission07_info ✅
  },
  port: run => expect(run.windows).toContainEqual([518425, 'mission07_info']), // число: сутки брифинга М7
});
SCENES.push({
  id: 'm6d0', mission: 6,
  facts: r => {
    const b = brief(r).find(e => e.mh!.timers[0][2] === 1)!;
    expect(b.mh!.cur).toBe(518426); // число: 1420/07/07 — Dragon0 = взятие 42 (1419/07/07) + 1 год (литерал 0x8216ca8)
    expect(b.lines).toBe(33); // число: строк окна mission06_info ✅
    expect(b.mh!.timers[0].slice(1, 4)).toEqual([6, 1, 1]); // число: missionNo 6, fired, armed
  },
  port: run => { expect(run.windows).toContainEqual([518426, 'mission06_info']); expect(run.windows).toContainEqual([518425, 'mission07_info']); }, // число: сутки окон
});
SCENES.push({
  id: 'm3', mission: 3,
  facts: r => {
    const b = brief(r);
    expect(b[0].lines).toBe(18); // число: окно активации mission03_info ✅
    expect(b[0].mh!.missions[2][0] - b[0].mh!.cur).toBe(40); // число: MISSION_003_MONTHLEFT = 2 мес. = 40 суток
    const auto = r.events.find(e => e.kind === 'inside0')!;
    expect(Object.entries(auto.by!).filter(([k]) => k.startsWith('5:')).reduce((a, [, n]) => a + n, 0)).toBe(39); // число: misi003 38 + вор
  },
  // ГСЧ после автовхода и выхода (бегство): бой в 28 кадр в кадр не сверяется — снимок эталона берётся посреди кадра,
  // а бегство (Province_EmulatedEscape) тратит ГСЧ по живым на момент выхода (бой 369 кадров) — scenarios.md «Расхождения»
  known: [519928, 519929, 519930].flatMap(d => [`${d} rng.0: 108360 ≠ 108294`, `${d} rng.1: 2512184226 ≠ 2335974484`]), // число: ГСЧ порт ≠ эталон
});
SCENES.push({
  id: 'm5', mission: 5,
  facts: r => {
    const info = r.events.find(e => e.kind === 'enterInfo')!;
    expect(info.lines).toBe(43); // число: окно mission05_text_s0 при входе ✅ (этап 12 С13)
    const o = r.events.find(e => e.kind === 'outcome')!;
    expect(o.mh!.missions[4].slice(1, 3)).toEqual([2, 1]); // провал выходом: complete 2 (окно f0 сразу, до бегства)
    const x = r.events.find(e => e.kind === 'exited')!;
    expect(x.mh!.missions[4].slice(1, 3)).toEqual([2, 0]); // после выхода: active 0
    expect(x.owners![23]).toBe(7); // число: 23 остаётся нейтралам
  },
  // ГСЧ после боя в 23 (370 кадров) и бегства — как m3
  known: [518094, 518095].flatMap(d => [`${d} rng.0: 29783 ≠ 29794`, `${d} rng.1: 2169141315 ≠ 3365879192`]), // число: ГСЧ порт ≠ эталон
});

/** ГСЧ суток после визита в провинцию: порт ≠ эталон (вход/бой — вне модуля миссий; scenarios.md «Расхождения», Р-ГСЧ). */
const rngKnown = (days: number[], port: [number, number], oracle: [number, number]): string[] =>
  days.flatMap(d => [`${d} rng.0: ${port[0]} ≠ ${oracle[0]}`, `${d} rng.1: ${port[1]} ≠ ${oracle[1]}`]);
const ev = (r: ReturnType<typeof sceneRecord>, kind: string) => r.events.find(e => e.kind === kind)!;

SCENES.push({
  id: 'm8', mission: 8,
  facts: r => {
    expect(ev(r, 'enterInfo').lines).toBe(49); // число: окно mission08_text_s0 при входе ✅ (этап 12 С14)
    const by = ev(r, 'inside0').by!;
    expect(['7:1', '7:26', '7:6', '7:25'].map(k => by[`${k}:alive`])).toEqual([96, 38, 36, 20]); // число: жители 11 + misi008 (60) ✅
    expect(ev(r, 'outcome').mh!.missions[7].slice(1, 3)).toEqual([2, 1]); // бегство: FailAll → провал (complete 2)
    expect(ev(r, 'exited').mh!.missions[7].slice(1, 3)).toEqual([2, 0]);
    expect(ev(r, 'exited').owners![11]).toBe(7); // число: 11 остаётся нейтралам
    // половины кольца: точки файла (143,202), (199,354) — заняты людьми misi008; cProvince::vslot5 0x81d0400 (кольцо 1: первая
    // свободная (142,201) / (198,353)) → vslot52 0x81d0150 (волна FUN_08151160 без начальной клетки: направление 7) ✅
    expect((ev(r, 'inside0') as { items?: number[][] }).items).toEqual([[141, 200], [197, 352]]); // число: клетки предметов у эталона
  },
  // этап 41, кусок Д: бегство — ChangeOwner(…, 1) (Province_EmulatedEscape) — люди прочих племён 11 к новому владельцу с понижением
  // кодом боя (Man_CloneAsCaste тратит ГСЧ): было 119144 (−149), стало +11
  // этап 77, лес при входе (combat/enter.ts appearForest: +0xe8 «в лесу» по cProvince::Appear — обзор и цена осмотра шага 18; ✅ запись
  // at137-1 — цены шага 18 по кадрам = эталону): 119304 → 119169 (эталон 119293; +11 → −124).
  // Первые расходящиеся сутки те же (518157); бой 300 человек по кадрам не записан — сумма ГСЧ после расхождения не мера близости
  known: rngKnown([518157, 518158], [119169, 1464502281], [119293, 2924297325]), // число: ГСЧ порт ≠ эталон (бой 300 человек, 388 кадров; с этапа 41 смерть в ходе бегства — Man_Die модуля боя)
});
SCENES.push({
  id: 'm9', mission: 9,
  facts: r => {
    expect(ev(r, 'enterInfo').lines).toBe(25); // число: окно mission09_text_s0 при входе ✅
    expect(ev(r, 'inside0').mh!.missions[8].slice(1, 3)).toEqual([1, 1]); // Start: complete := 1 сразу
    expect(ev(r, 'exited').mh!.missions[8].slice(1, 7)).toEqual([1, 0, 1, 1, 0, 1]); // развязка: active 0, finished 1
    expect(Object.keys(ev(r, 'inside0').by!).every(k => k.startsWith('0:'))).toBe(true); // все люди 38 — игрока (owner консолью переводит и людей)
  },
  // вход без чужих: ГСЧ до Start = эталону (987, окно s0). Этап 35: Start — Province_ChangeOwner(38, игрок, 0) в открытой
  // провинции теперь кодом боя (шов changeOwnerMen): Man_CmdStop(1) людям игрока (📖 0x81d6570) — +49 при входе; итог после
  // выхода +13 (до этапа 35 было −26: стоп не делался) — ближе к эталону (stages/35-feedback-5/out/scenarios.md)
  known: rngKnown([518079, 518080], [50131, 2322389031], [50118, 2280321428]), // число: ГСЧ порт ≠ эталон
});
SCENES.push({
  id: 'm11', mission: 11,
  facts: r => {
    expect(ev(r, 'enterInfo').lines).toBe(29); // число: окно mission11_text_s0 при входе
    const by = ev(r, 'inside0').by!;
    expect(by['0:35:alive']).toBe(1); // число: герой-лучник Skalaki (каста 0x23) ✅
    expect(ev(r, 'scroll').frame).toBe(27); // число: окно итога e0 — кадр 1 + MISSION_END_SHOW_DELAY ✅
    expect(ev(r, 'exited').mh!.missions[10].slice(1, 7)).toEqual([1, 0, 1, 1, 0, 1]); // успех (чужих нет после owner)
    expect(ev(r, 'exited').mh!.missions[11].slice(1, 3)).toEqual([0, 1]); // М12 WallChecker: Start — active 1
  },
  // этап 35: Finish — Province_ChangeOwner(2, игрок, 1) в открытой провинции кодом боя: Man_CmdStop(1) 227 людям игрока (📖) —
  // в кадрах после исхода порт тянет на 152 числа больше (у эталона тот же вызов; поведение «стоп → отдых» у порта ❓); было 94849
  // этап 51 (кусок Р): М11 держит бой (MissionList_AnyKeepsBattle в FUN_081d7e40) — вход без рамки края мира и бой с кадра входа: 95001 (+413) → 94517 (−71)
  known: [...rngKnown([518079, 518080], [94517, 2545607669], [94588, 4029752782]), ...rngKnown([518081], [94523, 3700711423], [94594, 664102776])], // число: ГСЧ порт ≠ эталон
});
SCENES.push({
  id: 'm12', mission: 12,
  facts: r => {
    expect(r.daily[0].mh.missions[11].slice(1, 3)).toEqual([1, 0]); // правка: complete 1 (стена снесена), active 0
    expect(r.daily[1].mh.missions[11].slice(1, 4)).toEqual([0, 1, 1]); // DailyTick п. 2: WallChecker.Initialize — перезарядка ✅
    expect(ev(r, 'exited').mh!.missions[11].slice(1, 3)).toEqual([0, 1]); // вход в 2: флаг стены есть — Check не ставит complete
  },
  // этап 35: как m11 (Finish М11 — Man_CmdStop людям игрока); было 94849
  // этап 41, кусок Д: при входе М12 Start сносит стену и на карте (пролом проходим — пути людей иные): было 95001 (+406), стало +398
  // этап 51 (кусок Р): М11 держит бой при входе — вход без рамки и бой с кадра входа: +398 → 94542 (−53)
  known: [...rngKnown([518080], [94542, 2644297676], [94595, 775876599]), ...rngKnown([518081], [94548, 1296477238], [94601, 3835922753])], // число: ГСЧ порт ≠ эталон
});

SCENES.push({
  id: 'm6', mission: 6,
  facts: r => {
    const d1 = r.daily.find(l => l.mh.timers[1][2] === 1)!;
    expect(d1.mh.timers[1][0]).toBe(d1.mh.cur); // Dragon1 = взятие 43 + MISSION_006_YEARLEFT лет (1429/07/08)
    expect(d1.owners[43]).toBe(7); // число: 43 разрушена и отдана нейтралам (Dragon1 Fire) ✅
    const b = brief(r).find(e => e.mh!.missions[5][3] === 1)!;
    expect(b.mh!.cur - d1.mh.cur).toBe(30); // число: брифинг М6 на 1 мес. 10 сут. позже Dragon1 ✅
  },
  port: run => expect(run.windows).toContainEqual([521742, 'mission06_text_s0']), // число: сутки брифинга М6 (1429/08/18)
});
SCENES.push({
  id: 'm4', mission: 4,
  facts: r => {
    const b = brief(r)[0];
    expect(b.mh!.cur).toBe(523577); // число: 1434/09/08 — провал М3 (1424/09/08, сцена m3) + 10 лет
    const by = ev(r, 'inside0').by!;
    expect(Object.entries(by).filter(([k]) => k.startsWith('5:') && k.endsWith(':alive')).reduce((a, [, n]) => a + n, 0)).toBe(186); // число: misi004 — 186 человек отрядом ✅
  },
  // пустой отряд нападения (племя 5) эталон держит в коллекции до следующих суток, порт убирает сразу; ГСЧ — бой в 28.
  // Этап 77, звено 1 (combat/move.ts requestRoute: путь строевого командира с отрядом без проверки «зажат», FUN_08153360 📖):
  // ГСЧ порта к суткам было 108101 / 3772150117 → стало 108147 / 636684935 (эталон 108184 — разрыв 83 → 37); бой в 28 по-прежнему
  // расходится, записи по кадрам этого боя нет — ближе причину не сузить.
  // этап 77, лес при входе (combat/enter.ts appearForest: +0xe8 «в лесу» по cProvince::Appear — обзор и цена осмотра шага 18; ✅ запись
  // at137-1 — цены шага 18 по кадрам = эталону): 108147 → 108101 / 3772150117
  // (эталон 108184; разрыв 37 → 83); первые расходящиеся сутки те же (523578)
  known: [...rngKnown([523578], [108101, 3772150117], [108184, 3334088658]),
    '523578 units.2.1: 0 ≠ 5', '523578 units.2.2: 28 ≠ -1', '523578 units.2.3: 28 ≠ -1', '523578 units.2.4: 41 ≠ 0', '523578 units.3: undefined ≠ [0,0,28,28,41]',
    ...rngKnown([523579, 523580], [108101, 3772150117], [108184, 3334088658])], // число: ГСЧ, отряды порт ≠ эталон
});
SCENES.push({
  id: 'm10', mission: 10,
  facts: r => {
    expect(brief(r)[0].mh!.cur).toBe(521725); // число: 1429/08/01 — брифинг М9 (1419/08/01) + MISSION_010_YEARLEFT
    const by = ev(r, 'inside0').by!;
    expect(Object.entries(by).filter(([k]) => k.startsWith('4:') && k.endsWith(':alive')).reduce((a, [, n]) => a + n, 0)).toBe(201); // число: misi010 — 201 человек Iztahuacan (formulas.md §2.10: 117 + 84) ✅
    expect(ev(r, 'exited').owners![38]).toBe(4); // число: бегство → провал М10, 38 → Iztahuacan
  },
  // 3 раба в 38 при входе (рождения после прыжка на 10 лет — проход провинций эталона с бюджетом, ❓), ГСЧ, мана Душ ±1
  menKnown: ['0:25:alive: 20 ≠ 17'],
  // этап 35: бегство — Province_ChangeOwner(38, 4, …) в открытой провинции кодом боя (TransferTribe: выход из построек, vslot45,
  // стоп): от exitConfirm до суток порт тянет 147 (эталон 167, до этапа 35 — 27), итог +194 (было +74) — разрыв копился раньше
  // этап 36: при входе люди с местом встают по очереди (FUN_081cd500, core/placemen.ts) — 38 при входе у порта иначе
  // расставлен, ГСЧ к суткам 58829 → 58808 (на 21 ближе к эталону 58635)
  // этап 77, лес при входе (combat/enter.ts appearForest: +0xe8 «в лесу» по cProvince::Appear — обзор и цена осмотра шага 18; ✅ запись
  // at137-1 — цены шага 18 по кадрам = эталону): 58808 → 58730 / 293421648
  // (эталон 58635; разрыв 173 → 95), но мана племени 4 (Iztahuacan) 69675 ≠ 69700 — после боя в 38 (первые сутки те же)
  known: [521726, 521727, 521728].flatMap(d => [...rngKnown([d], [58730, 293421648], [58635, 2080934575]), `${d} mana.0.4: 1824 ≠ 1823`, `${d} mana.4.1: 69675 ≠ 69700`]), // число: ГСЧ, мана порт ≠ эталон
});
SCENES.push({
  id: 'm10f', mission: 10,
  facts: r => {
    const d = r.daily.find(l => l.owners[38] === 4)!;
    expect(d.mh.cur).toBe(521725); // число: в день М10 38 не у игрока → Iztahuacan
    expect(d.mh.missions[8].slice(1, 3)).toEqual([2, 1]); // М9 провалена молча (слот 12)
    expect(d.mh.missions[9].slice(1, 4)).toEqual([2, 0, 1]); // М10: complete 2, active 0
  },
  // Province_ChangeOwner(38, 4, 1): понижение людей до рабов (TransferTribe с цепочкой, 2 Rnd на клон — 104 вызова ГСЧ) —
  // исправлено этапом 28 К2 (realm/province.ts transferTribeChain, тест late-fixes): ГСЧ побитово. Живые в 38 после — как в
  // after.tsg эталона: 67 рабов Iztahuacan (призраки старых эталон держит в списке, порт убирает сразу ❓)
  port: run => expect(alive(menBy(run.s, 38))).toEqual({ '4:25:alive': 67 }), // число: провинция 38, рабы племени 4 (after.tsg)
});

for (const sc of SCENES) sceneTest(sc);
