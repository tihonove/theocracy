// Состояния «с эталона» из каталога port/states/oracle/*.json (пишет stages/5-core/src/catalog.ts).
// Сами файлы — в work/5-core/saves/ (не в git); нет файла или sha256 не тот — тест падает с понятной ошибкой
// (не пропускается молча): `npm run check` работает без живого эталона, но с общим work/.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workFile } from './data.ts';

export interface Shown {
  frames: { realm: string; info: string };
  date: string | null; treasury: number | null;
  stored: (number | null)[];
  storage: { used: number | null; total: number | null };
  people: number[]; buildings: number[]; births: number | null;
}
export interface OracleState {
  name: string; description: string; origin: 'oracle'; recreate: string;
  files: Partial<Record<'X' | 'Y' | 'Y2' | 'Z' | 'W' | 'gamesettings', { file: string; sha256: string }>>;
  runs: Record<string, string | number>;
  shown: Partial<Record<'X' | 'Y' | 'W', Shown>>;
  /** Ответы консоли эталона (строки журнала «console| …»), если состояние сделано консолью. */
  console?: string[];
}

export const STATES_DIR = join(repoRoot, 'port/states/oracle');

export function oracleStates(): OracleState[] {
  return readdirSync(STATES_DIR).filter(f => f.endsWith('.json')).sort()
    .map(f => JSON.parse(readFileSync(join(STATES_DIR, f), 'utf8')) as OracleState);
}

/** Файл состояния из work/ со сверкой sha256 по каталогу. */
export function stateFile(s: OracleState, k: keyof OracleState['files']): Uint8Array {
  const f = s.files[k];
  if (!f) throw new Error(`${s.name}: нет файла ${k} в каталоге`);
  const b = workFile(f.file);
  const h = createHash('sha256').update(b).digest('hex');
  if (h !== f.sha256) throw new Error(`${s.name}/${k}: sha256 ${h} ≠ каталогу ${f.sha256} (пересоздать: ${s.recreate})`);
  return b;
}

/** Число отличий с offset (заголовок 0x00–0x3f — имя позиции + мусор памяти, см. normalize.ts). */
export function diffFrom(a: Uint8Array, b: Uint8Array, from = 0x40): number {
  if (a.length !== b.length) return Math.max(a.length, b.length);
  let n = 0;
  for (let i = from; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

/** Мультимножество чисел (значки каст и построек не распознаём — сравниваем наборы чисел ❓). */
export const sortedCounts = (m: Map<number, number>) => [...m.values()].sort((a, b) => a - b);
