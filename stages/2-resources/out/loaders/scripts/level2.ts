// npm run level2 [-- --all | --jobs]: уровень 2 — сверка загрузчиков TS с родной загрузкой (дампы харнесса).
//   по умолчанию — сводка по форматам + строки «не совпало»; --all — все строки;
//   --jobs — напечатать задания харнесса (их пишет stages/2-resources/src/level2/make);
//   --write — записать stages/2-resources/out/level2.json и таблицу в out/level2.md (между метками).
//   код 1 — есть несовпадение или нет дампов.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireGameDir } from '../src/node/gamedata.ts';
import { PARTIAL, EXCEPTIONS, HOWTO_LEVEL2, MAPACC_TOTAL, SNAPS, hasDumps, jobLine, level2All, level2Jobs, type Level2Row } from '../src/node/level2.ts';

const args = process.argv.slice(2);
requireGameDir();
if (args.includes('--jobs')) {
  for (const j of level2Jobs()) console.log(jobLine(j));
  process.exit(0);
}
if (!hasDumps()) { console.error(HOWTO_LEVEL2); process.exit(1); }

const rows = level2All();
const groups = new Map<string, Level2Row[]>();
for (const r of rows) groups.set(r.format, [...(groups.get(r.format) ?? []), r]);

const summary = [...groups].map(([format, rs]) => ({
  format, way: [...new Set(rs.map(r => r.way))].join(' + '), fn: [...new Set(rs.map(r => r.fn))].join('; '), files: rs.length, matched: rs.filter(r => r.ok).length,
  bytes: rs.reduce((s, r) => s + (r.ok ? r.bytes : 0), 0),
}));
console.log('формат\tпуть\tфайлов\tсовпало\tбайт сверено\tродная функция');
for (const s of summary) console.log(`${s.format}\t${s.way}\t${s.files}\t${s.matched}\t${s.bytes}\t${s.fn}`);
console.log('\nформат\tфайл\tпуть\tитог\tбайт\tпримечание');
for (const r of rows) if (args.includes('--all') || !r.ok) console.log(`${r.format}\t${r.file}\t${r.way}\t${r.ok ? 'совпало' : 'НЕТ'}\t${r.bytes}\t${r.note}`);
const bad = rows.filter(r => !r.ok);
console.log(`\nИтого: ${rows.length} сверок, совпало ${rows.length - bad.length}, не совпало ${bad.length}`);
for (const e of EXCEPTIONS) console.log(`исключение: ${e.format} ${e.file} — ${e.reason} (${e.confirmed ? 'подтверждено харнессом' : 'НЕ подтверждено'})`);

if (args.includes('--write')) {
  const out = join(dirname(fileURLToPath(import.meta.url)), '../..');
  writeFileSync(join(out, 'level2.json'), JSON.stringify({ summary: summary.map(x => ({ ...x, scope: PARTIAL[x.format] ?? 'полностью' })), exceptions: EXCEPTIONS, mapFields: Object.fromEntries(MAPACC_TOTAL),
    snapshots: Object.fromEntries([...SNAPS].map(([k, v]) => [k, { bytes: v.bytes, equal: v.equal, counted: v.counted, countFound: v.countFound, countInMemory: v.countInMemory, keyCounts: v.keyCounts,
      bySection: Object.fromEntries(v.bySection), byCaller: Object.fromEntries([...v.byCaller].sort((a, b) => b[1][0] - a[1][0]).slice(0, 15).map(([c, x]) => ['0x' + c.toString(16), x])) }])),
    rows }, null, 1) + '\n');
  const md = join(out, 'level2.md');
  if (existsSync(md)) {
    const table = ['| формат | путь | родная функция | файлов | совпало | байт сверено | сверено |', '|---|---|---|---|---|---|---|',
      ...summary.map(s => `| ${s.format} | ${s.way} | ${s.fn} | ${s.files} | ${s.matched} | ${s.bytes} | ${PARTIAL[s.format] ?? (s.format.includes('контейнер') ? 'только контейнер (разбор — отдельная строка)' : 'полностью')} |`),
      ...EXCEPTIONS.map(e => `| ${e.format}: ${e.file} | харнесс+трасса | — | исключение | — | — | ${e.reason} |`)].join('\n');
    const t = readFileSync(md, 'utf8');
    writeFileSync(md, t.replace(/<!-- level2:table -->[\s\S]*<!-- \/level2:table -->/, `<!-- level2:table -->\n${table}\n<!-- /level2:table -->`));
  }
}
process.exitCode = bad.length || EXCEPTIONS.some(e => !e.confirmed) ? 1 : 0;
