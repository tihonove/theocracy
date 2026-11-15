// Автопрогон «час игры» (этап 13, критерий 9; полный вариант — в npm run check:full, эталон не нужен): новая партия Prophecy,
// все модули настоящие (PLAY_MODULES), 43 200 тактов по 83 333 мкс (час настоящего времени на обычной скорости: кадр
// провинции — 12 в секунду; в Realm сутки идут по шкале, которую ставит сам прогон), случайные допустимые команды раз в
// секунду игры, проверки после каждого пакета (tests/playthrough/lib/soak-run.ts). Сиды — SOAK_SEEDS=1,2,3 (по умолчанию 1);
// SOAK_TICKS — другое число тактов. Отчёт — в stdout (JSON) и в SOAK_OUT (файл), если задан.
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { HOUR_TICKS, runSoak, type SoakReport } from '../playthrough/lib/soak-run.ts';
import { SOAK_KNOWN, unknownErrors } from '../playthrough/lib/soak-known.ts';

const seeds = (process.env.SOAK_SEEDS ?? '1').split(',').map(Number);
const ticks = Number(process.env.SOAK_TICKS ?? HOUR_TICKS);

describe('автопрогон: час игры без падений', () => {
  const reports: SoakReport[] = [];
  it.each(seeds)('сид %i', async seed => {
    const rep = await runSoak({ files: diskFiles(), seed, ticks, exclude: SOAK_KNOWN.exclude });
    reports.push(rep);
    console.log(JSON.stringify(rep));
    if (process.env.SOAK_OUT) writeFileSync(process.env.SOAK_OUT, JSON.stringify(reports, null, 1));
    expect(rep.ticks).toBe(ticks);
    const { unknown, known } = unknownErrors(rep.errors);
    console.log(`сид ${seed}: известных падений ${JSON.stringify(known)}`); // lib/soak-known.ts — воспроизведены soak-known.test.ts
    expect(unknown.map(e => `${e.where}: ${e.message.split('\n')[0]}`)).toEqual([]);
  }, 3_600_000);
});
