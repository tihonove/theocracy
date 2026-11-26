// Поздняя игра против эталона (этап 28, кусок К1; критерий 3): по сцене на миссию 2–12 — сохранение эталона «до события
// миссии» (stages/28-verify-late/src/late_oracle.py, work/28-verify-late/scenes/<сцена>/before.tsg) и прогон эталона до события
// (брифинг/запуск, таймер дракона, автовход по Initialize, вход в провинцию миссии и выход). Порт со всеми настоящими
// модулями повторяет те же шаги от того же .tsg (tests/lib/late.ts) и сравнивается со срезом
// stages/28-verify-late/out/records/<сцена>.json: каждые сутки — ГСЧ, владельцы, обработчик миссий целиком, казна, мана,
// отношения и ИИ племён, отряды Realm; окна миссий — те же ключи в те же сутки; входы — люди по племени и касте, обработчик
// внутри и после выхода, владельцы. Известные расхождения — KNOWN (число и причина; stages/28-verify-late/out/scenarios.md).
// Нет work/ — тесты сверки пропускаются; срезы проверяются всегда (что видно на эталоне — «факты записи»).
import { describe, expect, it } from 'vitest';
import { alive, firstDaily, hasRecord, hasScene, oracleWindows, replayScene, sceneRecord, type SceneRun } from './lib/late.ts';

/** Сцена: миссия, что ожидается увидеть в записи эталона (факты, ✅), и известные расхождения порта (пусто — всё сошлось). */
interface Scene {
  id: string; mission: number;
  /** Факты записи эталона (проверяются по срезу без work/). */
  facts: (r: ReturnType<typeof sceneRecord>) => void;
  /** Проверки порта поверх общей сверки. */
  port?: (run: SceneRun, r: ReturnType<typeof sceneRecord>) => void;
  /** Известные расхождения суток: строки «день путь» (KNOWN), пусто — сошлось всё. */
  known?: string[];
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
        expect(alive(v.byPort), `люди ${v.prov} после входа`).toEqual(alive(v.byOracle ?? {}));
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

for (const sc of SCENES) sceneTest(sc);
