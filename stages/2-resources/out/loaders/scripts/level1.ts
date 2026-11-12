// npm run level1 [-- --all]: таблица уровня 1 по ресурсам из prophecy-files.txt.
//   по умолчанию — сводка по форматам + все строки не «ok»; --all — все строки.
//   код возврата 1, если есть ошибка/остаток/нет загрузчика/нет файла (критерий 2 этапа).

import { level1All, type Level1Row } from '../src/node/level1.ts';
import { requireGameDir } from '../src/node/gamedata.ts';

const all = process.argv.includes('--all');
requireGameDir();
const rows = level1All();

const extOf = (p: string) => { const b = p.split('/').pop()!; const i = b.lastIndexOf('.'); return i > 0 ? b.slice(i).toLowerCase() : '(без расширения)'; };
const groups = new Map<string, Level1Row[]>();
for (const r of rows) { const k = `${extOf(r.path)}\t${r.format}`; groups.set(k, [...(groups.get(k) ?? []), r]); }

console.log('Сводка (расширение, формат: всего / ok / ошибка / остаток / нет загрузчика / не нужен / нет файла)');
for (const [k, rs] of [...groups].sort()) {
  const n = (s: string) => rs.filter(r => r.status === s).length;
  console.log(`  ${k.replace('\t', '  ')}: ${rs.length} / ${n('ok')} / ${n('error')} / ${n('uncovered')} / ${n('no-loader')} / ${n('not-needed')} / ${n('missing')}`);
}

console.log('\nфайл\tформат\tитог\tразмер\tнеучтено\tпримечание');
for (const r of rows) {
  if (!all && r.status === 'ok') continue;
  console.log(`${r.path}\t${r.format}\t${r.status}\t${r.size}\t${r.uncovered}\t${r.message}`);
}
const bad = rows.filter(r => r.status !== 'ok' && r.status !== 'not-needed');
console.log(`\nИтого: ${rows.length} файлов, ok ${rows.filter(r => r.status === 'ok').length}, не нужны ${rows.filter(r => r.status === 'not-needed').length}, проблем ${bad.length}`);
process.exitCode = bad.length ? 1 : 0;
