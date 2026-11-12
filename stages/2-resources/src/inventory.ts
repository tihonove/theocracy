// Опись типов файлов: data/ каталога игры и Addon/data на CD → out/inventory.json + out/inventory.md.
// Запуск: node stages/2-resources/src/inventory.ts   (данные — выход этапа 0, только читаются; THEO_GAME_DIR/THEO_CHROOT)
// Догадки о содержимом — ❓ (по сигнатурам и каталогам, не по коду).

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cdDir, gameDir, prophecyFiles, requireGameDir } from '../out/loaders/src/node/gamedata.ts';
import { lookup, nonResourceReason } from '../out/loaders/src/registry.ts';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, '../out');

interface F { rel: string; abs: string; ext: string; size: number; head: Uint8Array; prophecy: boolean }

function walk(root: string): string[] {
  const out: string[] = [];
  const go = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
      const p = join(d, e.name);
      if (e.isDirectory()) go(p); else if (e.isFile()) out.push(p);
    }
  };
  go(root);
  return out;
}

function head(p: string, n = 64): Uint8Array {
  const b = readFileSync(p);
  return new Uint8Array(b.buffer, b.byteOffset, Math.min(n, b.length));
}

const extOf = (p: string) => extname(p) || '(нет)';
const sigText = (b: Uint8Array, n = 8) =>
  [...b.subarray(0, n)].map(x => x >= 0x20 && x < 0x7f && x !== 0x5c && x !== 0x60 && x !== 0x7c ? String.fromCharCode(x) : `\\x${x.toString(16).padStart(2, '0')}`).join('');
const ascii = (b: Uint8Array, a: number, n: number) => String.fromCharCode(...b.subarray(a, a + n));
const be16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const le16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const le32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const isPlainText = (b: Uint8Array) => b.length > 0 && b.every(x => x === 9 || x === 10 || x === 13 || (x >= 0x20 && x < 0x7f));
const dir2 = (rel: string) => rel.split('/').slice(0, -1).slice(0, 2).join('/') || '.';

/** Внутренний вариант файла: сигнатура/подтип, чтобы увидеть разные форматы под одним расширением. */
function variant(f: F): string {
  const b = f.head;
  if (ascii(b, 0, 6) === 'mhwanh') return `mhwanh v${be16(b, 6)}, палитра ${be16(b, 12)} цветов`;
  if (ascii(b, 0, 7) === 'RSA4096') return `RSA4096, ${dir2(f.rel)}`;
  if (ascii(b, 0, 3) === 'SPR') return `SPR${ascii(b, 3, 1).replace('\0', '\\0')}`;
  if (ascii(b, 0, 3) === 'SPN') return 'SPN';
  if (ascii(b, 0, 4) === 'RIFF') return `RIFF WAVE, каналов ${le16(b, 22)}, ${le32(b, 24)} Гц, ${le16(b, 34)} бит, формат ${le16(b, 20)}`;
  if (ascii(b, 0, 8) === 'MVOSFONT') return `MVOSFONT v${le32(b, 8)}`;
  if (ascii(b, 0, 4) === 'MP4\0') return `MP4, u32@4=${le32(b, 4)}`;
  if (isPlainText(b)) return 'обычный текст';
  if (f.ext === '.dat') return `двоичный, ${dir2(f.rel)}`;
  return `сигнатура ${sigText(b, 4)}`;
}

// Догадки по расширению (❓ — не проверено по коду). Ключ — расширение в нижнем регистре.
const GUESS: Record<string, string> = {
  '(нет)': '❓ 5 байт «Green» (anim/Green, 8/anim/Green) — имя набора/цвета для анимаций; возможно, мусор установки',
  '.anim': '❓ анимации на карте Realm (`map/realm/mapNN.anim` в кампании/сценариях); начинается с нулей, двоичный',
  '.cfg': '❓ две разновидности: открытый текст с числами (hero.cfg, mitem.cfg) и RSA4096-контейнер (help/*, menu/*)',
  '.dat': '❓ `init.dat` — начальное состояние кампании/сценария; в начале похожие на указатели 0x08xxxxxx — вероятно, дамп структур памяти',
  '.drn': '❓ RSA4096-контейнер (текст?), map/netgame — описания сетевых карт (мультиплеер)',
  '.dsc': '❓ RSA4096-контейнер, descr/ — описания (племена, постройки…)',
  '.ico': 'иконка Windows (ICO) — окно игры; в Linux-версии не открывается',
  '.idx': '❓ RSA4096-контейнер, mananim/ — индекс кадров анимаций юнитов к .spn',
  '.man': '❓ RSA4096-контейнер, mancfg/ сценариев и миссий — расстановка/конфиг людей',
  '.map': '❓ «MP4\\0» — карта провинции (рельеф, объекты); campaign/map, scenario, map/netgame',
  '.mft': 'шрифт MVOS (разобран: `src/formats/mft.ts`)',
  '.pal': '❓ mhwanh-картинка (teamh/thfont.pal) — палитра/картинка шрифта teamh',
  '.pic': '❓ mhwanh-картинка, map/netgame — превью сетевых карт',
  '.raw': '❓ картинка mhwanh (формат RAW Image Alchemy: заголовок 32 байта BE, палитра RGB, пиксели 8 бит) — интерфейс, иконки, панели',
  '.sdb': '❓ база строк локализации (locale/<язык>.sdb), начинается с u32 (0x699/0x69e — число строк?)',
  '.sp0': '❓ спрайты «SPR\\0» и «SPR3» — юниты, анимации построек, заклинания',
  '.sp1': '❓ спрайты: «SPR1»/«SPR2»/«SPR3» или «SPN» — указатели, свечения',
  '.spn': '❓ «SPN\\xb0» — спрайты/анимации (постройки, юниты, карта), вероятно сжатые',
  '.txt': '❓ RSA4096-контейнер (все .txt!) — тексты справки, миссий, сценариев, скрипты; шифр/обфускация (XOR с ключом по позиции ❓)',
  '.wav': 'звук RIFF WAVE (PCM)',
};

function main() {
  requireGameDir();
  const prophecy = prophecyFiles();
  const pset = new Set(prophecy);
  const trees = [
    { name: 'data', root: join(gameDir(), 'data'), prefix: 'data/' },
    { name: 'Addon/data (CD)', root: join(cdDir(), 'Addon/data'), prefix: null as string | null },
  ];

  const result: Record<string, unknown> = {
    generated_by: 'stages/2-resources/src/inventory.ts',
    game_dir: '<THEO_GAME_DIR>', cd_dir: '<THEO_CD_DIR>',
    prophecy_files: prophecy.length,
  };
  const md: string[] = [];
  md.push('# Опись файлов игры (этап 2, кусок A0)', '');
  md.push('Сгенерировано `node stages/2-resources/src/inventory.ts` (машинная версия — `inventory.json`). ' +
    'Догадки о содержимом — ❓ (по сигнатурам и каталогам). «В Prophecy» — путь есть в `0-oracle/out/prophecy-files.txt`.', '');

  const treeData: Record<string, unknown> = {};
  const filesByTree: Record<string, F[]> = {};
  for (const t of trees) {
    const files: F[] = walk(t.root).map(abs => {
      const rel = relative(t.root, abs);
      return { rel, abs, ext: extOf(rel), size: statSync(abs).size, head: head(abs), prophecy: t.prefix ? pset.has(t.prefix + rel) : false };
    });
    filesByTree[t.name] = files;
    const byExt = new Map<string, F[]>();
    for (const f of files) byExt.set(f.ext, [...(byExt.get(f.ext) ?? []), f]);

    const types = [...byExt].sort((a, b) => b[1].length - a[1].length).map(([ext, fs]) => {
      const sigs = new Map<string, number>();
      for (const f of fs) { const s = sigText(f.head, 8); sigs.set(s, (sigs.get(s) ?? 0) + 1); }
      const variants = new Map<string, F[]>();
      for (const f of fs) { const v = variant(f); variants.set(v, [...(variants.get(v) ?? []), f]); }
      const dirs = new Map<string, number>();
      for (const f of fs) { const d = dir2(f.rel); dirs.set(d, (dirs.get(d) ?? 0) + 1); }
      const reg = lookup(`data/${fs[0].rel}`);
      return {
        ext, files: fs.length, in_prophecy: fs.filter(f => f.prophecy).length,
        total_size: fs.reduce((s, f) => s + f.size, 0),
        min_size: Math.min(...fs.map(f => f.size)), max_size: Math.max(...fs.map(f => f.size)),
        signatures: [...sigs].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([sig, n]) => ({ sig, n })),
        dirs: [...dirs].sort((a, b) => b[1] - a[1]).map(([dir, n]) => ({ dir, n })),
        variants: [...variants].sort((a, b) => b[1].length - a[1].length).map(([v, vs]) => ({
          variant: v, files: vs.length, in_prophecy: vs.filter(f => f.prophecy).length,
          min_size: Math.min(...vs.map(f => f.size)), max_size: Math.max(...vs.map(f => f.size)), example: vs[0].rel,
        })),
        loader: reg ? (reg.kind === 'loader' ? reg.format : `не нужен: ${reg.reason}`) : null,
        guess: GUESS[ext.toLowerCase()] ?? '❓',
        examples: fs.slice(0, 3).map(f => f.rel),
      };
    });
    treeData[t.name] = { files: files.length, total_size: files.reduce((s, f) => s + f.size, 0), types };
  }
  result.trees = treeData;

  // регистр: расширения и пути с заглавными буквами
  const upper = Object.fromEntries(Object.entries(filesByTree).map(([k, fs]) => [k, {
    ext_with_upper: [...new Set(fs.map(f => f.ext).filter(e => e !== e.toLowerCase()))],
    paths_with_upper: fs.filter(f => f.rel !== f.rel.toLowerCase()).length,
    upper_dirs: [...new Set(fs.filter(f => f.rel !== f.rel.toLowerCase()).map(f => f.rel.split('/').slice(0, -1).join('/')))]
      .filter(d => d !== d.toLowerCase()).slice(0, 20),
    upper_files: fs.filter(f => { const n = f.rel.split('/').pop()!; return n !== n.toLowerCase(); }).map(f => f.rel),
  }]));
  result.case = upper;

  // Addon/data против data
  const dataSet = new Map(filesByTree['data'].map(f => [f.rel, f]));
  let same = 0, differ = 0, only = 0;
  const differEx: string[] = [];
  for (const f of filesByTree['Addon/data (CD)']) {
    const d = dataSet.get(f.rel);
    if (!d) { only++; continue; }
    if (d.size === f.size && Buffer.compare(readFileSync(d.abs), readFileSync(f.abs)) === 0) same++;
    else { differ++; if (differEx.length < 5) differEx.push(f.rel); }
  }
  result.addon_vs_data = { same, differ, only_in_addon: only, differ_examples: differEx };

  // записи prophecy-files.txt, не являющиеся ресурсами
  const nonRes = prophecy.map(p => ({ path: p, reason: nonResourceReason(p) })).filter(x => x.reason);
  result.non_resources = nonRes;
  const resources = prophecy.filter(p => !nonResourceReason(p));
  result.prophecy_resources = { total: resources.length, outside_data: resources.filter(p => !p.startsWith('data/')) };

  writeFileSync(join(OUT, 'inventory.json'), JSON.stringify(result, null, 1) + '\n');

  // --- Markdown ---
  const kb = (n: number) => n >= 1 << 20 ? `${(n / (1 << 20)).toFixed(1)} МБ` : `${(n / 1024).toFixed(1)} КБ`;
  md.push('## Сводка', '');
  md.push(`- \`prophecy-files.txt\`: ${prophecy.length} записей; ресурсов игры ${resources.length} ` +
    `(в \`data/\` — ${resources.filter(p => p.startsWith('data/')).length}, вне — ${resources.filter(p => !p.startsWith('data/')).join(', ') || 'нет'}), не ресурсов ${nonRes.length}.`);
  for (const [k, v] of Object.entries(treeData) as [string, { files: number; total_size: number }][])
    md.push(`- \`${k}\`: ${v.files} файлов, ${kb(v.total_size)}.`);
  md.push(`- \`Addon/data\` на CD против \`data/\`: совпадают ${same}, отличаются ${differ}, только в Addon ${only}. ` +
    'Игра в эталоне открывает только `data/…` каталога игры (в `prophecy-files.txt` нет ни одного пути `/mnt/cdrom/Addon`), ' +
    'значит Addon — это более старая/другая версия части файлов (шрифты, тексты), для Prophecy не нужна ❓.');
  for (const [k, u] of Object.entries(upper)) {
    const byDir = new Map<string, number>();
    for (const f of u.upper_files) { const d = f.split('/').slice(0, -1).join('/'); byDir.set(d, (byDir.get(d) ?? 0) + 1); }
    md.push(`- Регистр, \`${k}\`: расширения ${u.ext_with_upper.length ? 'с заглавными: ' + u.ext_with_upper.join(', ') : 'все строчные'}; ` +
      `заглавные буквы в ${u.paths_with_upper} путях` + (u.upper_dirs.length ? ` (каталоги: ${u.upper_dirs.map(d => '`' + d + '`').join(', ')})` : '') +
      (byDir.size ? `; в именах файлов: ${[...byDir].map(([d, n]) => `\`${d || '.'}/\` ×${n}`).join(', ')} (например \`${u.upper_files[u.upper_files.length - 1]}\`)` : '') +
      '. Для веба: пути сравнивать как есть (Linux-версия открывает их с учётом регистра ❓).');
  }
  md.push('');

  for (const [k, v] of Object.entries(treeData) as [string, { types: any[] }][]) {
    md.push(`## Типы файлов: \`${k}\``, '');
    md.push('| расширение | файлов | в Prophecy | размер всего | размер мин–макс | сигнатура (первые байты) | загрузчик | догадка |');
    md.push('|---|---:|---:|---:|---|---|---|---|');
    for (const t of v.types) {
      const sig = t.signatures.slice(0, 3).map((s: any) => `\`${s.sig}\`${t.signatures.length > 1 ? ` ×${s.n}` : ''}`).join('<br>');
      md.push(`| \`${t.ext}\` | ${t.files} | ${t.in_prophecy} | ${kb(t.total_size)} | ${t.min_size}–${t.max_size} | ${sig} | ${t.loader ?? '—'} | ${t.guess} |`);
    }
    md.push('');
  }

  md.push('## Разные внутренние форматы под одним расширением (`data/`)', '');
  md.push('Группы по сигнатуре/подтипу (для RSA4096 — по каталогу). Одна строка — один вариант.', '');
  md.push('| расширение | вариант | файлов | в Prophecy | размер мин–макс | пример |');
  md.push('|---|---|---:|---:|---|---|');
  for (const t of (treeData['data'] as { types: any[] }).types)
    for (const vv of t.variants)
      md.push(`| \`${t.ext}\` | ${vv.variant} | ${vv.files} | ${vv.in_prophecy} | ${vv.min_size}–${vv.max_size} | \`${vv.example}\` |`);
  md.push('');
  md.push('Наблюдения ❓:',
    '- **RSA4096** — общий контейнер для `.txt`, `.idx`, `.man`, `.dsc`, `.drn` и части `.cfg` (help, menu): 7 байт «RSA4096», дальше ' +
    'непечатаемый текст. У `descr/tribe/tribe0.dsc` и `tribe4.dsc` байт 8 отличается ровно на `0x04` (= `\'0\'^\'4\'`) — похоже на XOR с ключом, ' +
    'зависящим от позиции. Один загрузчик (расшифровка) закроет ~4400 файлов; разбор содержимого после расшифровки — по назначению (скрипты, тексты, индексы).',
    '- **mhwanh** — `.raw`, `.pic`, `.pal`: заголовок 32 байта (big-endian: версия 4, ширина, высота, число цветов палитры, DPI, …), палитра RGB, пиксели 8 бит; ' +
    'размер всех файлов сходится с `32 + 3·цветов + ширина·высота`. Хвост заголовка у части файлов — DPI (72/96/200/300…) и мусор памяти. Один загрузчик на все три расширения.',
    '- **Спрайты**: `.sp0` (SPR\\0, SPR3), `.sp1` (SPR1/SPR2/SPR3 или SPN!), `.spn` (SPN) — `.sp1` не однородно: часть файлов — SPN.',
    '- **`.cfg`** — два формата: открытый текст (числа) и RSA4096.',
    '- **`.dat`** — `init.dat`: в Prophecy один (`data/campaign/init.dat`); в начале значения вида 0x0889xxxx — похоже на сырые указатели.',
    '');

  md.push('## Записи `prophecy-files.txt`, которые не являются ресурсами игры', '');
  md.push('Правила — `out/loaders/src/registry.ts` (`nonResourceReason`).', '');
  md.push('| путь | причина |', '|---|---|');
  for (const x of nonRes) md.push(`| \`${x.path}\` | ${x.reason} |`);
  md.push('');
  md.push(`Ресурсы вне \`data/\`: ${resources.filter(p => !p.startsWith('data/')).map(p => '`' + p + '`').join(', ')} — ini-файл движка ` +
    '(`[vmachine] directx=yes`, `[game] language=english`), нужен (язык → `data/locale/<язык>.sdb`).', '');

  writeFileSync(join(OUT, 'inventory.md'), md.join('\n'));
  console.log(`inventory: ${join(OUT, 'inventory.md')}, ${join(OUT, 'inventory.json')}`);
}

main();
