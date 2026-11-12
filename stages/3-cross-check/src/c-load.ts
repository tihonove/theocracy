// Этап 3, ячейка C1: прогнать загрузчики этапа 2 (stages/2-resources/out/loaders) по списку путей.
// Вход (stdin): строки «путь<TAB>абсолютный_файл» (абсолютный — где лежит байтовая копия; пусто — по gamedata этапа 2).
// Выход (stdout): JSON-строка на путь: {path, rule, format, status, size, uncovered, message}.
// status: ok | uncovered | error | missing | not-needed | non-resource | no-loader.
// Только чтение; node ≥ 23 (TypeScript без сборки, как у этапа 2).

import { existsSync, readFileSync } from 'node:fs';
import { measure } from '../../2-resources/out/loaders/src/reader.ts';
import { lookup, nonResourceReason } from '../../2-resources/out/loaders/src/registry.ts';
import { resolveGamePath } from '../../2-resources/out/loaders/src/node/gamedata.ts';

const input = readFileSync(0, 'utf8').split('\n').filter(Boolean);
for (const line of input) {
  const [path, absArg, forceRule] = line.split('\t');
  const abs = absArg || resolveGamePath(path);
  const nr = nonResourceReason(path);
  // forceRule: путь, по которому искать загрузчик (например, save/*.tsg → init.dat: тот же формат savestate)
  const e = lookup(forceRule || path);
  const row: Record<string, unknown> = { path, abs, rule: forceRule || path, format: e?.format ?? '—', nonResource: nr };
  if (!existsSync(abs)) { console.log(JSON.stringify({ ...row, status: 'missing' })); continue; }
  const b = readFileSync(abs);
  const bytes = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  row.size = bytes.length;
  if (nr !== null && !forceRule) { console.log(JSON.stringify({ ...row, status: 'non-resource', message: nr })); continue; }
  if (!e) { console.log(JSON.stringify({ ...row, status: 'no-loader' })); continue; }
  if (e.kind === 'not-needed') { console.log(JSON.stringify({ ...row, status: 'not-needed', message: e.reason })); continue; }
  try {
    const { coverage } = measure(bytes, e.read);
    row.uncovered = coverage.uncovered;
    row.status = coverage.uncovered ? 'uncovered' : 'ok';
  } catch (err) {
    row.status = 'error';
    row.message = err instanceof Error ? err.message : String(err);
  }
  console.log(JSON.stringify(row));
}
