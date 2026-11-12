// npm run level1:gfx [-- --list]: уровень 1 по ВСЕМ файлам графических форматов в data/ (не только Prophecy):
// mhwanh (.raw/.pic/.pal), sprite (.spn/.sp0/.sp1), mapanim (.anim), ico, green.
// Сводка по формату и подвиду (сигнатуре); строки не «ok» — всегда, все строки — с --list. Код 1 при проблемах.

import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { lookup } from '../src/registry.ts';
import { gameDir, readGameFile, requireGameDir } from '../src/node/gamedata.ts';
import { level1Row, type Level1Row } from '../src/node/level1.ts';
import { spriteKind } from '../src/formats/sprite.ts';

const FORMATS = new Set(['mhwanh', 'sprite', 'mapanim', 'ico', 'green']);
const list = process.argv.includes('--list');
requireGameDir();

function* walk(d: string): Generator<string> {
  for (const n of readdirSync(d).sort()) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) yield* walk(p); else yield p;
  }
}

const rows: (Level1Row & { sub: string })[] = [];
for (const abs of walk(join(gameDir(), 'data'))) {
  const rel = relative(gameDir(), abs);
  const e = lookup(rel);
  if (!e || !FORMATS.has(e.format)) continue;
  let sub = '';
  if (e.format === 'sprite') sub = spriteKind(readGameFile(rel)) ?? '?';
  const ext = rel.includes('.') ? rel.slice(rel.lastIndexOf('.')).toLowerCase() : '(нет)';
  rows.push({ ...level1Row(rel), sub: `${ext} ${sub}`.trim() });
}

const groups = new Map<string, typeof rows>();
for (const r of rows) { const k = `${r.format}\t${r.sub}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
console.log('Сводка по data/ (формат, подвид: всего / ok / ошибка / остаток)');
for (const [k, rs] of [...groups].sort()) {
  const n = (s: string) => rs.filter(r => r.status === s).length;
  console.log(`  ${k.replace('\t', '  ')}: ${rs.length} / ${n('ok')} / ${n('error')} / ${n('uncovered')}`);
}
console.log('\nфайл\tформат\tитог\tразмер\tнеучтено\tпримечание');
for (const r of rows) if (list || r.status !== 'ok') console.log(`${r.path}\t${r.format}\t${r.status}\t${r.size}\t${r.uncovered}\t${r.message}`);
const bad = rows.filter(r => r.status !== 'ok');
console.log(`\nИтого: ${rows.length} файлов, ok ${rows.length - bad.length}, проблем ${bad.length}`);
process.exitCode = bad.length ? 1 : 0;
