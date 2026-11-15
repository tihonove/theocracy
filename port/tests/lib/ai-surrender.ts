// Капитуляция против эталона (этап 17, критерий 3): записи stages/17-ai-tactics/src/surrender.py.
//  • срез в git — stages/17-ai-tactics/out/records/surrender.json: по сценарию счётчик DAT_084ca13d и ГСЧ RandomServer по
//    кадрам, кадры проверок (счётчик вырос), люди в кадрах проверок и сдачи (племя, каста, HP/ATT/DEF);
//  • полные записи — work/17-ai-tactics/surrender/<C>/rep<k>/{meta.json, trace.jsonl} и старт starts/<S>/start.tsg (не в git,
//    манифест stages/17-ai-tactics/out/manifest-scenarios.sha256). Формат трассы — как у боёв этапа 8 (tests/lib/battles.ts).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from './data.ts';
import type { Meta, Rec, Row } from './battles.ts';

export const SURRENDER_WORK = join(workDir(), '17-ai-tactics/surrender');
export const RECREATE17 = 'python3 -I stages/17-ai-tactics/src/surrender.py setup && … run && … summary';

export interface SMan { tribe: number; caste: number; hp: number; mhp: number; att: number; matt: number; def: number; mdef: number; doing: number; status: number; mode: number }
export interface SRow { f: number; surr: number; rng: [number, number]; prov?: { owner: number; battleSituation: number; hostilesPresent: number; battleStatFrames: number } | null; men?: Record<string, SMan> }
export interface SCheck { f: number; gap: number; before: number; after: number; rng: [number, number]; rngPrev: [number, number]; R: number | null; main: number | null; strong: boolean; sumP: number[]; sumE: number[] }
export interface SRec {
  case: string; rep: number; desc: string; start: string; own: number[]; foe: number[]; spawn: { cmd: string; frameBefore: number; frameAfter: number }[];
  frameOrder: number; checks: SCheck[]; surrender: { f: number; man: number; was: number; now: number; caste: number } | null;
  log: string[]; battleEndLog: boolean; missing: number; rows: SRow[];
}

/** Срез записей (в git). */
export function surrenderRecs(): SRec[] {
  const p = join(repoRoot, 'stages/17-ai-tactics/out/records/surrender.json');
  if (!existsSync(p)) return [];
  return Object.values(JSON.parse(readFileSync(p, 'utf8')) as Record<string, SRec>);
}

/** Полная запись сценария в формате боёв этапа 8 (для tests/lib/battles.ts simToSpawn); нет файлов — null. */
export function fullRec(r: SRec): Rec | null {
  const d = join(SURRENDER_WORK, r.case, `rep${r.rep}`), start = join(SURRENDER_WORK, 'starts', r.start, 'start.tsg');
  if (!existsSync(join(d, 'trace.jsonl')) || !existsSync(start)) return null;
  const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8')) as Meta;
  const trace = readFileSync(join(d, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row);
  return { meta, trace, start };
}
