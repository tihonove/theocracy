// npm run level1:other [-- --list]: уровень 1 по ВСЕМ файлам неграфических форматов (кусок A2) в data/ и mvos.cfg:
// тексты RSA4096 (.txt/.idx/.dsc/.man/.drn/.cfg) и их разборы, ini, .sdb, .wav, .map, init.dat.
// Сводка по формату и расширению; строки не «ok» — всегда, все — с --list. Код 1 при проблемах.

import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { lookup } from '../src/registry.ts';
import { gameDir, requireGameDir } from '../src/node/gamedata.ts';
import { level1Row, type Level1Row } from '../src/node/level1.ts';

const FORMATS = new Set(['idx', 'tdanim', 'dsc', 'dsc-tribe', 'dsc-forms', 'ini', 'menucfg', 'rolldemo', 'pathlist',
  'numtable', 'text', 'sdb', 'wav', 'map', 'savestate']);
const list = process.argv.includes('--list');
requireGameDir();

function* walk(d: string): Generator<string> {
  for (const n of readdirSync(d).sort()) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) yield* walk(p); else yield p;
  }
}

const rows: (Level1Row & { ext: string })[] = [];
for (const rel of ['mvos.cfg', ...[...walk(join(gameDir(), 'data'))].map(a => relative(gameDir(), a))]) {
  const e = lookup(rel);
  if (!e || !FORMATS.has(e.format)) continue;
  const ext = rel.includes('.') ? rel.slice(rel.lastIndexOf('.')).toLowerCase() : '(нет)';
  rows.push({ ...level1Row(rel), ext });
}

const groups = new Map<string, typeof rows>();
for (const r of rows) { const k = `${r.format}\t${r.ext}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
console.log('Сводка по data/ (формат, расширение: всего / ok / ошибка / остаток)');
for (const [k, rs] of [...groups].sort()) {
  const n = (s: string) => rs.filter(r => r.status === s).length;
  console.log(`  ${k.replace('\t', '  ')}: ${rs.length} / ${n('ok')} / ${n('error')} / ${n('uncovered')}`);
}
console.log('\nфайл\tформат\tитог\tразмер\tнеучтено\tпримечание');
for (const r of rows) if (list || r.status !== 'ok') console.log(`${r.path}\t${r.format}\t${r.status}\t${r.size}\t${r.uncovered}\t${r.message}`);
const bad = rows.filter(r => r.status !== 'ok');
console.log(`\nИтого: ${rows.length} файлов, ok ${rows.length - bad.length}, проблем ${bad.length}`);
process.exitCode = bad.length ? 1 : 0;
