// Автопрогон (этап 13): снять состояние партии перед тактом падения — для воспроизводящего теста (soak-known.test.ts).
// Запуск: SOAK_DUMP=<сид>:<такт>[:<файл>] npx vitest run tests/playthrough/soak-dump.test.ts — файл по умолчанию
// ~/workspace/theocracy/work/13-playthrough/soak/crash<сид>-<такт>.json.gz (состояние GameState с живым состоянием модулей +
// команды такта); манифест — stages/13-playthrough/out/manifest-soak.sha256. Без SOAK_DUMP тест пропускается (это инструмент).
import { describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { workDir } from '../lib/data.ts';
import { runSoak } from './lib/soak-run.ts';

const spec = process.env.SOAK_DUMP?.split(':');
describe.skipIf(!spec)('снять состояние перед тактом', () => {
  it('сид:такт', async () => {
    const [seed, tick] = [Number(spec![0]), Number(spec![1])];
    const out = spec![2] ?? join(workDir(), `13-playthrough/soak/crash${seed}-${tick}.json.gz`);
    let saved = false;
    await runSoak({ files: diskFiles(), seed, ticks: tick + 1, beforeTick: (k, s, commands) => {
      if (k !== tick) return;
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, gzipSync(JSON.stringify({ seed, tick, s, commands })));
      saved = true;
    } });
    expect(saved).toBe(true);
  }, 1_800_000);
});
