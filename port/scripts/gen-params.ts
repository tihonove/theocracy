// Генератор таблицы параметров баланса: stages/4-balance/out/balance/params.tsv → src/core/params/table.gen.ts.
// Запуск: `npm run gen:params`. В таблицу идут только ключ, секция selap.txt, тип, значение по умолчанию (.data бинарника)
// и статус; значения из selap.txt — во время работы (src/core/params/index.ts). Тест params.test.ts сверяет таблицу с tsv.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const PARAMS_TSV = resolve(here, '../../stages/4-balance/out/balance/params.tsv');
const OUT = resolve(here, '../src/core/params/table.gen.ts');

export interface TsvRow { n: number; key: string; cls: string; type: string; def: string; selap: string; effective: string; status: string }

export function readParamsTsv(path = PARAMS_TSV): TsvRow[] {
  const lines = readFileSync(path, 'utf8').split('\n').filter(l => l && !l.startsWith('#'));
  const head = lines[0].split('\t');
  const col = (name: string) => { const i = head.indexOf(name); if (i < 0) throw new Error(`params.tsv: нет колонки ${name}`); return i; };
  const c = { n: col('n'), key: col('key'), cls: col('cls'), type: col('type'), def: col('default'), selap: col('selap'), eff: col('effective'), status: col('status') };
  return lines.slice(1).map(l => {
    const f = l.split('\t');
    return { n: Number(f[c.n]), key: f[c.key], cls: f[c.cls], type: f[c.type], def: f[c.def], selap: f[c.selap], effective: f[c.eff], status: f[c.status] };
  });
}

const STATUS: Record<string, string> = { 'Prophecy': 'P', 'Prophecy (по классу)': 'p', 'вне Prophecy': 'x', 'не читается': '-' };

function generate(): string {
  const rows = readParamsTsv();
  const out = [
    '// Сгенерировано scripts/gen-params.ts из stages/4-balance/out/balance/params.tsv — не править руками.',
    '// [ключ, секция selap.txt, тип, значение по умолчанию (.data бинарника), статус: P Prophecy, p Prophecy по классу, x вне Prophecy, - не читается]',
    '/* eslint-disable */',
    'export const PARAM_DEFS = [',
  ];
  for (const r of rows) {
    if (r.type !== 'int' && r.type !== 'double') throw new Error(`${r.key}: тип ${r.type}`);
    const st = STATUS[r.status];
    if (!st) throw new Error(`${r.key}: статус ${r.status}`);
    const def = Number(r.def);
    if (!Number.isFinite(def)) throw new Error(`${r.key}: default ${r.def}`);
    out.push(`  [${JSON.stringify(r.key)}, ${JSON.stringify(r.cls)}, '${r.type}', ${r.def}, '${st}'],`);
  }
  out.push('] as const;', '');
  return out.join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, generate());
  console.log(`записано ${OUT}`);
}
