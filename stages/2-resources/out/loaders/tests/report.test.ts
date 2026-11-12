// Уровень 3 (кусок C): у каждого файла data/ и Addon/data есть строка в out/resources-report.tsv с непустым статусом;
// все ресурсы из prophecy-files.txt — «используется»/«частично» (кроме правила anim-drop: файл открывается,
// но игра тут же отбрасывает объект — см. resources-report.md). Отчёт строит `npm run report`.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, test } from 'vitest';
import { cdDir, gameDir, requireGameDir } from '../src/node/gamedata.ts';
import { prophecyResources } from '../src/node/level1.ts';

const TSV = resolve(dirname(fileURLToPath(import.meta.url)), '../../resources-report.tsv');
const STATUSES = new Set(['используется', 'частично', 'не используется']);

function* walk(d: string): Generator<string> {
  for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) yield* walk(p); else yield p; }
}

let rows: Map<string, Record<string, string>>;
beforeAll(() => {
  requireGameDir();
  if (!existsSync(TSV)) throw new Error(`Нет ${TSV}: запустите npm run report`);
  const [head, ...lines] = readFileSync(TSV, 'utf8').trimEnd().split('\n');
  const cols = head.split('\t');
  rows = new Map(lines.map(l => { const t = l.split('\t'); return [t[0], Object.fromEntries(cols.map((c, i) => [c, t[i] ?? '']))]; }));
});

describe('resources-report.tsv (уровень 3)', () => {
  test('каждый файл data/ и Addon/data — строка с непустым статусом, источником и причиной', () => {
    const files = [...walk(join(gameDir(), 'data'))].map(a => relative(gameDir(), a));
    const addon = join(cdDir(), 'Addon/data');
    if (existsSync(addon)) files.push(...[...walk(addon)].map(a => '/mnt/cdrom/Addon/data/' + relative(addon, a)));
    expect(files.length).toBeGreaterThan(7000);
    const missing = files.filter(p => !rows.has(p));
    expect(missing, 'нет строки').toEqual([]);
    const bad = files.filter(p => { const r = rows.get(p)!; return !STATUSES.has(r['ур3_статус']) || !r['источник'] || !r['причина']; });
    expect(bad, 'пустой/неизвестный статус').toEqual([]);
    expect(rows.size, 'лишние строки (файла нет)').toBe(files.length + 1); // + mvos.cfg
  });

  test('ресурсы из prophecy-files.txt — «используется» или «частично» (исключение: anim-drop)', () => {
    const bad = prophecyResources().filter(p => {
      const r = rows.get(p);
      if (!r) return true;
      if (r['открыт_в_эталоне'] !== 'да') return true;
      return r['ур3_статус'] === 'не используется' && r['правило'] !== 'anim-drop';
    });
    expect(bad).toEqual([]);
  });

  test('уровень 1 в отчёте: у нужных Prophecy файлов нет ошибок и остатков', () => {
    const bad = [...rows.values()].filter(r => r['ур3_статус'] !== 'не используется' && r['ур1'] !== 'ok').map(r => `${r['путь']}: ${r['ур1']}`);
    expect(bad).toEqual([]);
  });
});
