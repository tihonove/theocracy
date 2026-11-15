// Обработчик миссий против сохранений эталона (stages/12-missions/out/formulas.md §3.4 «сверено в эталоне» ✅):
// прогон DailyTick порта от сохранения «до» до сохранения «после» — обработчик в .tsg совпадает байт в байт (обе копии).
// Сохранения — общий work/ (прогоны этапов 0 и 11); нет файлов — тест пропускается.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState } from '../src/core/index.ts';
import { sync } from '../src/missions/index.ts';
import { readAbs, workDir } from './lib/data.ts';
import { days, handlerText, mctx, selap } from './lib/missions.ts';

const W = (rel: string) => join(workDir(), rel);
const load = (p: string): GameState => loadGame(readAbs(p));

/** [до, после, что сверено] — formulas.md §3.4. */
const CASES: [string, string, string][] = [
  ['11-ai/scenarios/daily/before.tsg', '11-ai/scenarios/daily/t01.tsg',
    'первые сутки: Spain0 1519/04/08, Spain1 1519/06/13 armed; М1 +MISSION_001_YEARLEFT лет (1424/07/04); М5, М8 active + initialized'],
  ['11-ai/scenarios/daily/before.tsg', '11-ai/scenarios/daily/t05.tsg', '5 суток: ничего нового, day = realm.day − 1'],
  ['0-oracle/runs/s10-m1-w-19-143050/save/save00.tsg', '0-oracle/runs/s10-m1-w-19-143050/save/save01.tsg',
    '5 провинций игрока (19, 22, 25, 31, 32): М2 по P(32) +5 лет, М11 +15 суток (1419/07/19), М9 (> 5) не взведена'],
];

describe('DailyTick 0x8216480 против сохранений эталона (formulas §3.4 ✅)', () => {
  it.each(CASES)('%s → %s: %s', (before, after, _what) => {
    if (!existsSync(W(before)) || !existsSync(W(after))) return; // нет общего work/ — нечего сверять
    const s = load(W(before)), want = load(W(after));
    const n = want.save.game.realm.day - s.save.game.realm.day;
    days(s, mctx(s, selap()), n);
    sync(s);
    expect(handlerText(s)).toBe(handlerText(want));
    expect(s.save.game.missions).toEqual(want.save.game.missions);
    expect(s.save.game.realm.missions2).toEqual(want.save.game.realm.missions2);
    expect(s.save.game.realm.unk838).toBe(want.save.game.realm.unk838);
  });
});
