// Общее тестов звука: записи журнала звуков эталона (stages/21-sound/out/records/*.sound.log — в git).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLine, type SoundLogLine } from '../../src/sound/log.ts';

export const STAGE21 = join(dirname(fileURLToPath(import.meta.url)), '../../../stages/21-sound');

/** Строка записи: поля сверки + адрес AO (ao=) — один AO, один «источник». */
export type RecordLine = SoundLogLine & { ao?: string; f?: number };

export function recordText(name: string): string[] {
  return readFileSync(join(STAGE21, 'out/records', `${name}.sound.log`), 'utf8').split('\n');
}

export function recordLines(name: string): RecordLine[] {
  return recordText(name).flatMap(t => {
    const l = parseLine(t);
    if (!l) return [];
    const ao = /\bao=(\S+)/.exec(t)?.[1], f = /^f=(\d+)/.exec(t)?.[1];
    return [{ ...l, ...(ao ? { ao } : {}), ...(f ? { f: Number(f) } : {}) }];
  });
}
