// Отчёт по ресурсам (этап 2, кусок C): уровень 3 — использование каждого файла режимом Prophecy,
// плюс уровни 1 (загрузчик из реестра), 2 (out/level2.json, если есть) и 4 (out/marks.json, если есть).
//
//   node stages/2-resources/src/usage/report.ts [--no-level1]
//   (или из out/loaders: npm run report)
//
// Выход (детерминированно, без дат):
//   out/resources-report.tsv — строка на файл: data/ каталога игры, mvos.cfg, Addon/data на CD;
//   out/resources-report.md  — сводка, правила с доказательствами, сомнительные случаи.
// Источники: 0-oracle/out/prophecy-files.txt (✅), строки и ссылки в theocracy.real/libmvos.so (📖),
// ссылки из данных, прочитанных загрузчиками out/loaders (📖). Правила — RULES ниже и функция classify().

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enclosing, findU32, functionStarts, hex, parseElf, section, sectionStrings, stringAt, u32At, type Elf } from './elf.ts';
import { lookup } from '../../out/loaders/src/registry.ts';
import { measure } from '../../out/loaders/src/reader.ts';
import { cdDir, chrootDir, gameDir, prophecyFiles, requireGameDir } from '../../out/loaders/src/node/gamedata.ts';
import { parseSdb, type Sdb } from '../../out/loaders/src/formats/sdb.ts';
import { parseMapAnim, type MapAnim } from '../../out/loaders/src/formats/mapanim.ts';
import { parseIdx } from '../../out/loaders/src/formats/idx.ts';
import { parseSprite } from '../../out/loaders/src/formats/sprite.ts';
import { parseIni, iniGet } from '../../out/loaders/src/formats/ini.ts';

const here = dirname(fileURLToPath(import.meta.url));
const STAGE = resolve(here, '../..');
const OUT = join(STAGE, 'out');
const noLevel1 = process.argv.includes('--no-level1');

requireGameDir();
const GAME = gameDir();
const ADDON_ABS = '/mnt/cdrom/Addon/data'; // как в prophecy-files.txt: абсолютные пути — от корня chroot
const addonDisk = join(cdDir(), 'Addon/data');

// ---------------------------------------------------------------- файлы
function* walk(d: string): Generator<string> {
  for (const n of readdirSync(d).sort()) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) yield* walk(p); else yield p;
  }
}
const dataFiles = [...walk(join(GAME, 'data'))].map(a => relative(GAME, a));
const addonFiles = existsSync(addonDisk) ? [...walk(addonDisk)].map(a => ADDON_ABS + '/' + relative(addonDisk, a)) : [];
const allFiles = [...dataFiles, 'mvos.cfg', ...addonFiles];
const diskPath = (p: string) => p.startsWith('/') ? join(chrootDir(), p) : join(GAME, p);
const lc = (s: string) => s.toLowerCase();
const byLc = new Map(dataFiles.map(p => [lc(p), p]));

const opened = new Set(prophecyFiles());
const openedLc = new Set([...opened].map(lc));
const isOpened = (p: string) => opened.has(p) || openedLc.has(lc(p));

// ---------------------------------------------------------------- бинарники
const theo: Elf = parseElf(new Uint8Array(readFileSync(join(GAME, 'theocracy.real'))));
const mvos: Elf = parseElf(new Uint8Array(readFileSync(join(GAME, 'libmvos.so'))));
const theoStr = sectionStrings(theo, '.rodata');
const mvosStr = sectionStrings(mvos, '.rodata');
const strAddr = new Map<string, number[]>();          // строка (lc) → адреса в .rodata theocracy.real
for (const [a, s] of theoStr) { const k = lc(s); const l = strAddr.get(k); if (l) l.push(a); else strAddr.set(k, [a]); }
const mvosAddr = new Map<string, number>();
for (const [a, s] of mvosStr) if (!mvosAddr.has(lc(s))) mvosAddr.set(lc(s), a);
const allStrLc = new Set([...strAddr.keys(), ...mvosAddr.keys()]);

// Таблица исключений загрузчика .anim и шаблоны путей — по адресам (проверяются ниже).
const ANIM_DROP_TABLE = 0x84c9480;

const TEMPLATES: { str: string; counts: boolean; why: string; expand: (f: string) => boolean }[] = [
  { str: 'data/descr/tribe/tribe%d.dsc', counts: true, why: 'описание племени по номеру племени (sprintf, номер — байт объекта племени)', expand: f => /^data\/descr\/tribe\/tribe\d+\.dsc$/.test(f) },
  { str: 'data/descr/forms/tribe%d.dsc', counts: true, why: 'строи племени в бою (конструктор списка боя, номер племени)', expand: f => /^data\/descr\/forms\/tribe\d+\.dsc$/.test(f) },
  { str: 'data/locale/%s.sdb', counts: true, why: 'строки локализации, %s — язык из mvos.cfg [game] language', expand: f => /^data\/locale\/[^/]+\.sdb$/.test(f) },
  { str: '%s/init.dat', counts: true, why: 'начальный мир; %s — каталог кампании/сценария (строки data/campaign, data/scenario/scnN)', expand: f => /^data\/(campaign|scenario\/scn\d)\/init\.dat$/.test(f) },
  { str: 'data/mapanim/%s.spn', counts: false, why: 'только консольная чит-команда «anim» (рядом строки «You can recall this anim with CTRL+Z in province cheat mode», «mapbitmap»)', expand: f => /^data\/mapanim\/[^/]+\.spn$/.test(f) },
  { str: '%s/realm/provtribe.txt', counts: false, why: 'при старте Prophecy не открывается (мир берётся из init.dat); рядом «Not enought tribes in %s» — похоже на генерацию/проверку мира ❓', expand: f => /^data\/(campaign|scenario\/scn\d)\/realm\/provtribe\.txt$/.test(f) },
  { str: '%s/tutorial%d.txt', counts: false, why: 'обучение', expand: f => /\/tutorial\d+\.txt$/.test(f) && !f.startsWith('data/locale/help/') },
  { str: '%s/briefing%d.txt', counts: false, why: 'брифинги сценариев (Chronicles)', expand: f => /\/briefing\d+\.txt$/.test(f) },
  { str: 'data/scenario/scn7/mancfg/unit%02d.man', counts: false, why: 'сценарий 7 (Chronicles)', expand: f => /^data\/scenario\/scn7\/mancfg\/unit\d\d\.man$/.test(f) },
];
const MAP_SUFFIX = /^\/map\/realm\/map\d\d\.map$/;
const MAP_DIRS = [...strAddr.keys()].filter(s => /^data\/(campaign|scenario\/scn\d)$/.test(s)).sort();

// Адреса-цели: строки-пути файлов, шаблоны, суффиксы карт, таблица исключений .anim.
const targets = new Set<number>();
const pathStrAddrs = new Map<number, string>();    // адрес строки → путь файла (как на диске)
for (const p of dataFiles) for (const a of strAddr.get(lc(p)) ?? []) { targets.add(a); pathStrAddrs.set(a, p); }
const tmplAddr = new Map<string, number[]>();
for (const t of TEMPLATES) { const a = strAddr.get(lc(t.str)) ?? []; tmplAddr.set(t.str, a); a.forEach(x => targets.add(x)); }
for (const [s, as] of strAddr) if (MAP_SUFFIX.test(s)) as.forEach(x => targets.add(x));
targets.add(ANIM_DROP_TABLE);
const animErrStr = [...theoStr].find(([, t]) => t.startsWith("Couldn't open map-anim file"))?.[0];
if (animErrStr) targets.add(animErrStr);

const codeRefs = findU32(theo, '.text', targets);
const dataRefs = findU32(theo, '.data', targets);
const starts = functionStarts(theo);

// Функция → пути, на которые она ссылается.
const funcPaths = new Map<number, Set<string>>();
const pathFuncs = new Map<string, Set<number>>();
const pathTables = new Map<string, number[]>();
for (const [a, p] of pathStrAddrs) {
  for (const at of codeRefs.get(a) ?? []) {
    const f = enclosing(starts, at);
    (funcPaths.get(f) ?? funcPaths.set(f, new Set()).get(f)!).add(p);
    (pathFuncs.get(p) ?? pathFuncs.set(p, new Set()).get(p)!).add(f);
  }
  for (const at of dataRefs.get(a) ?? []) (pathTables.get(p) ?? pathTables.set(p, []).get(p)!).push(at);
}

// Имена функций — из чернового входа этапа 1 (names.tsv), только для читаемости отчёта; на статусы не влияет.
const NAMES_CANDIDATES = [
  process.env.THEO_CODEMAP_OUT, resolve(STAGE, '../1-code-map/out'),
  join(process.env.HOME ?? '', 'workspace/theocracy-worktrees/1-code-map/stages/1-code-map/out'),
].filter((x): x is string => !!x);
const namesDir = NAMES_CANDIDATES.find(d => existsSync(join(d, 'names.tsv')));
const funcName = new Map<number, string>();
if (namesDir) for (const l of readFileSync(join(namesDir, 'names.tsv'), 'utf8').split('\n')) {
  const t = l.split('\t');
  if (t[0] === 'theocracy.real' && t[2] === 'func' && /^[0-9a-f]{8}$/.test(t[1])) funcName.set(parseInt(t[1], 16), t[4] || t[3]);
}
const fname = (f: number) => funcName.has(f) ? `${hex(f)} ${funcName.get(f)}` : hex(f);

// ---------------------------------------------------------------- категории «не для Prophecy» (по пути)
interface Verdict { rule: string; status: Status; src: string; reason: string; partial?: string }
type Status = 'используется' | 'частично' | 'не используется';
const LANGS = ['french', 'german', 'italian', 'magyar', 'spanish'];

function category(p: string): Verdict | null {
  const l = lc(p);
  const nu = (rule: string, src: string, reason: string): Verdict => ({ rule, status: 'не используется', src, reason });
  if (p.startsWith(ADDON_ABS + '/'))
    return nu('addon', '📖', 'Addon/data на CD: код к нему не обращается (см. раздел Addon в .md)');
  if (l.startsWith('data/scenario/')) return nu('chronicles', '📖', 'сценарии Chronicles');
  if (l.startsWith('data/tutorial/')) return nu('tutorial', '📖', 'обучение (Tutorials)');
  if (l.startsWith('data/map/netgame/') || l.startsWith('data/svrgfx/')) return nu('multiplayer', '📖', 'мультиплеер');
  if (l.startsWith('data/help/')) return nu('help', '📖', 'справка — пункт Help главного меню (из партии не вызывается ❓)');
  if (l.startsWith('data/credits/')) return nu('credits', '📖', 'титры (Credits главного меню)');
  for (const g of LANGS) if (l.includes(`/${g}/`) || l === `data/locale/${g}.sdb`)
    return nu('language', '📖', `другой язык (${g}; в mvos.cfg language=${LANGUAGE})`);
  if (l === 'data/theocracy.ico') return nu('windows', '📖', 'значок окна Windows-версии; Linux-код его не читает (строки нет)');
  return null;
}

const mvosCfg = parseIni(new Uint8Array(readFileSync(join(GAME, 'mvos.cfg'))));
const LANGUAGE = (iniGet(mvosCfg, 'game', 'language') ?? 'english').toLowerCase();

// ---------------------------------------------------------------- ссылки из данных
interface DataRef { from: string; why: string; counts: boolean; src: string }
const dataRefsTo = new Map<string, DataRef[]>();
const addDataRef = (to: string, r: DataRef) => {
  const k = byLc.get(lc(to)); if (!k) return;
  (dataRefsTo.get(k) ?? dataRefsTo.set(k, []).get(k)!).push(r);
};

// .sdb: записи-имена файлов (flags&1). Ключ должен встречаться в theocracy.real — иначе запись коду не нужна.
const theoLatin = Buffer.from(theo.bytes).toString('latin1');
const sdbs = new Map<string, Sdb>();
const sdbKeyInCode = new Map<string, boolean>();
for (const p of dataFiles.filter(p => /^data\/locale\/[^/]+\.sdb$/.test(p))) {
  const s = parseSdb(new Uint8Array(readFileSync(diskPath(p))));
  sdbs.set(p, s);
  for (const e of s.entries) {
    if (!sdbKeyInCode.has(e.key)) sdbKeyInCode.set(e.key, theoLatin.includes('\0' + e.key + '\0'));
    if (e.isFileName) addDataRef(e.text.trim(), {
      from: p, counts: sdbKeyInCode.get(e.key)!, src: '📖',
      why: sdbKeyInCode.get(e.key) ? `запись «${e.key}» в ${p} (имя файла, ключ есть в коде)` : `запись «${e.key}» в ${p}, но ключа в коде нет ❓`,
    });
  }
}

// .anim: пути спрайтов; записи с именами из таблицы исключений игра читает и сразу удаляет.
const animDrop = new Set<string>();
for (let i = 0; i < 64; i++) {
  const ptr = u32At(theo, ANIM_DROP_TABLE + 4 * i);
  if (!ptr) break;
  const s = stringAt(theo, ptr); if (s) animDrop.add(s);
}
const animDropCode = (codeRefs.get(ANIM_DROP_TABLE) ?? []).map(hex);
const animLoader = animErrStr ? (codeRefs.get(animErrStr) ?? []).map(a => enclosing(starts, a)) : [];
const animName = (path: string) => path.replace(/^data\/mapanim\//i, '').replace(/\.spn$/i, '');
const anims = new Map<string, MapAnim>();
for (const p of dataFiles.filter(p => /\.anim$/i.test(p))) {
  const a = parseMapAnim(new Uint8Array(readFileSync(diskPath(p))));
  anims.set(p, a);
  for (const e of a.entries) {
    const drop = animDrop.has(animName(e.path));
    addDataRef(e.path, {
      from: p, counts: !drop, src: '📖',
      why: drop ? `запись ${p}: имя «${animName(e.path)}» в таблице исключений ${hex(ANIM_DROP_TABLE)}: объект читается и сразу удаляется (${animDropCode.join(', ')})`
        : `спрайт из ${p}`,
    });
  }
}
// .map → .anim с тем же именем (загрузчик .anim вызывается из загрузчика провинции).
for (const p of dataFiles.filter(p => /\.anim$/i.test(p))) {
  const m = p.replace(/\.anim$/i, '.map');
  if (byLc.has(lc(m))) addDataRef(p, { from: byLc.get(lc(m))!, counts: true, src: '📖', why: `карта ${m}: .anim читается вместе с ней (загрузчик .anim ${animLoader.map(hex).join(', ')}, «Couldn't open map-anim file…»)` });
}

// Суффиксы карт: «data/campaign» + «/map/realm/mapNN.map».
const mapSuffixAddr = new Map<string, number>();
for (const [s, as] of strAddr) if (MAP_SUFFIX.test(s)) mapSuffixAddr.set(s, as[0]);

// ---------------------------------------------------------------- частично: mananim .spn по .idx
interface Partial { used: number; total: number; note: string }
function mananimPartial(p: string): Partial | null {
  const idxP = byLc.get(lc(p.replace(/\.spn$/i, '.idx')));
  if (!idxP) return null;
  let n: number;
  try { n = parseSprite(new Uint8Array(readFileSync(diskPath(p)))).frames.length; } catch { return null; }
  const idx = parseIdx(new Uint8Array(readFileSync(diskPath(idxP))));
  const fs = new Set(idx.frames.map(f => f.frame));
  if (n % 8 !== 0 || Math.max(...fs) >= n / 8)
    return { used: -1, total: n, note: `кадров ${n}, в ${idxP} номера ${Math.min(...fs)}..${Math.max(...fs)} — раскладка «8 направлений × n/8» не сходится ❓, покадрово не разбиралось` };
  const per = n / 8;
  const used = fs.size * 8;
  return { used, total: n, note: used === n ? `все ${n} кадров (8 направлений × ${per}) по ${idxP}` : `кадров ${used} из ${n}: по ${idxP} номера {${[...fs].sort((a, b) => a - b).join(',')}} из 0..${per - 1} в каждом из 8 направлений (раскладка ❓ по данным)` };
}

// ---------------------------------------------------------------- классификация
const status = new Map<string, Verdict>();
const executed = (f: number) => [...(funcPaths.get(f) ?? [])].some(isOpened);
const excludedCtx = (f: number) => !executed(f) && [...(funcPaths.get(f) ?? [])].every(p => category(p) !== null);
const isUsed = (p: string) => { const s = status.get(p); return !!s && s.status !== 'не используется'; };

interface Ref { counts: boolean; src: string; text: string }
function refs(p: string): Ref[] {
  const out: Ref[] = [];
  const l = lc(p);
  for (const f of [...(pathFuncs.get(p) ?? [])].sort((a, b) => a - b)) {
    const ex = executed(f);
    out.push({ counts: !excludedCtx(f), src: '📖', text: `строка «${p}» в theocracy.real, код функции ${fname(f)}${ex ? ' (функция исполнялась в эталоне: открыты другие её файлы)' : ''}${excludedCtx(f) ? ' — функция ссылается только на файлы Chronicles/обучения/мультиплеера' : ''}` });
  }
  for (const t of pathTables.get(p) ?? []) out.push({ counts: true, src: '📖', text: `строка «${p}» в таблице указателей .data @${hex(t)}` });
  if (mvosAddr.has(l)) out.push({ counts: true, src: '📖', text: `строка «${p}» в libmvos.so @${hex(mvosAddr.get(l)!)}` });
  for (const t of TEMPLATES) if (t.expand(l) && (tmplAddr.get(t.str) ?? []).length) {
    const at = (tmplAddr.get(t.str) ?? []).flatMap(a => codeRefs.get(a) ?? []).map(a => hex(enclosing(starts, a)));
    out.push({ counts: t.counts, src: '📖', text: `шаблон «${t.str}» (строка ${hex(tmplAddr.get(t.str)![0])}, код ${at.join(', ') || '—'}): ${t.why}` });
  }
  if (/\.map$/i.test(p)) for (const d of MAP_DIRS) {
    if (!l.startsWith(d + '/')) continue;
    const suf = l.slice(d.length);
    if (mapSuffixAddr.has(suf)) out.push({ counts: true, src: '📖', text: `строки «${d}» + «${suf}» (${hex(mapSuffixAddr.get(suf)!)}; таблица карт провинций)` });
  }
  for (const r of dataRefsTo.get(p) ?? []) out.push({ counts: r.counts && isUsed(r.from), src: r.src, text: r.why + (isUsed(r.from) ? '' : ` (сам ${r.from} не используется)`) });
  const seen = new Set<string>();
  return out.filter(r => !seen.has(r.text) && !!seen.add(r.text));
}

function classify(p: string): Verdict {
  const rs = refs(p);
  const counting = rs.filter(r => r.counts);
  const brief = (xs: Ref[]) => xs.slice(0, 2).map(r => r.text).join('; ') + (xs.length > 2 ? `; …ещё ${xs.length - 2}` : '');
  if (isOpened(p)) {
    // Особый случай: спрайт с карты, который загрузчик .anim открывает и тут же удаляет.
    const dropOnly = /^data\/mapanim\//i.test(p) && animDrop.has(animName(lc(p))) && counting.length === 0;
    if (dropOnly) return { rule: 'anim-drop', status: 'не используется', src: '✅📖', reason: `открыт в эталоне, но не показывается — ${brief(rs.filter(r => r.text.includes('исключений')))}` };
    return { rule: 'oracle', status: 'используется', src: '✅', reason: 'открыт в эталоне (prophecy-files.txt)' + (counting.length ? '; также ' + brief(counting) : '') };
  }
  const cat = category(p);
  if (cat) return cat;
  if (p === 'mvos.cfg') return { rule: 'oracle', status: 'используется', src: '✅', reason: 'открыт в эталоне' };
  if (counting.length) {
    const kind = counting.some(r => r.text.startsWith('строка')) ? 'bin' : counting.some(r => r.text.startsWith('шаблон') || r.text.startsWith('строки')) ? 'tmpl' : 'data';
    const weak = counting.every(r => r.text.includes('❓')) || (p === 'data/descr/tribe/tribe0.dsc' || p === 'data/descr/forms/tribe0.dsc');
    return { rule: `ref-${kind}`, status: 'используется', src: weak ? '📖❓' : '📖', reason: brief(counting) + (p.endsWith('tribe0.dsc') ? ' ❓ (в эталоне открыты tribe1–7, племя 0 — возможно, «ничьё»)' : '') };
  }
  if (rs.length) return { rule: 'ref-ignored', status: 'не используется', src: rs.some(r => r.text.includes('❓')) ? '📖❓' : '📖', reason: 'ссылки есть, но не из Prophecy: ' + brief(rs) };
  const base = lc(p.split('/').pop()!);
  const stem = base.replace(/\.[^.]+$/, '');
  const hint = allStrLc.has(base) ? ` (имя «${base}» есть в строках бинарника без каталога)` : allStrLc.has(stem) && stem.length > 3 ? ` (строка «${stem}» есть в бинарнике — проверить)` : '';
  return { rule: 'no-refs', status: 'не используется', src: '❓', reason: 'ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком или по шаблону), ни в разобранных данных' + hint };
}

for (let pass = 0; pass < 6; pass++) {
  let changed = false;
  for (const p of allFiles) {
    const v = classify(p);
    const o = status.get(p);
    if (!o || o.status !== v.status || o.reason !== v.reason) { status.set(p, v); changed = true; }
  }
  if (!changed) break;
}

// Частично: mananim, английский .sdb, .anim кампании.
for (const p of allFiles) {
  const v = status.get(p)!;
  if (v.status === 'не используется') continue;
  if (/^data\/mananim\/.*\.spn$/i.test(p)) {
    const m = mananimPartial(p);
    if (m) { v.partial = m.note; if (m.used >= 0 && m.used < m.total) v.status = 'частично'; }
    else v.partial = 'нет .idx с тем же именем — покадрово не разбиралось ❓';
  } else if (sdbs.has(p)) {
    const s = sdbs.get(p)!;
    const miss = s.entries.filter(e => !sdbKeyInCode.get(e.key));
    v.partial = `записей ${s.entries.length - miss.length} из ${s.entries.length} (ключ есть в коде); не нужны: ${miss.map(e => e.key).join(', ')}`;
    if (miss.length) v.status = 'частично';
  } else if (anims.has(p)) {
    const a = anims.get(p)!;
    const drop = a.entries.filter(e => animDrop.has(animName(e.path)));
    v.partial = `записей ${a.entries.length - drop.length} из ${a.entries.length}` + (drop.length ? `; отбрасываются (таблица ${hex(ANIM_DROP_TABLE)}): ${[...new Set(drop.map(e => animName(e.path)))].join(', ')}` : '');
    if (drop.length) v.status = 'частично';
  } else if (v.status === 'используется') {
    v.partial = '';
  }
}

// ---------------------------------------------------------------- уровень 1
interface L1 { status: string; note: string; format: string }
function level1(p: string): L1 {
  const rel = p.startsWith(ADDON_ABS + '/') ? 'data/' + p.slice(ADDON_ABS.length + 1) : p;
  const e = lookup(rel);
  if (!e) return { status: 'нет загрузчика', note: '', format: '—' };
  if (e.kind === 'not-needed') return { status: 'не нужен', note: e.reason, format: e.format };
  if (noLevel1) return { status: '—', note: 'не прогонялся (--no-level1)', format: e.format };
  const bytes = new Uint8Array(readFileSync(diskPath(p)));
  try {
    const { coverage } = measure(bytes, e.read);
    return coverage.uncovered ? { status: 'остаток', note: `не учтено ${coverage.uncovered} байт`, format: e.format } : { status: 'ok', note: '', format: e.format };
  } catch (err) {
    return { status: 'ошибка', note: (err instanceof Error ? err.message : String(err)).slice(0, 200), format: e.format };
  }
}

// ---------------------------------------------------------------- уровни 2 и 4 (необязательные входы)
function loadMarks(file: string): Map<string, string> | null {
  const f = join(OUT, file);
  if (!existsSync(f)) return null;
  const j = JSON.parse(readFileSync(f, 'utf8'));
  const m = new Map<string, string>();
  const val = (v: unknown): string => {
    if (typeof v === 'boolean') return v ? 'совпал' : 'расхождение';
    if (typeof v === 'string' || typeof v === 'number') return String(v);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      for (const k of ['status', 'verdict', 'result', 'match', 'ok', 'mark']) if (k in o) return val(o[k]);
    }
    return JSON.stringify(v);
  };
  const put = (o: unknown) => {
    if (!o || typeof o !== 'object') return;
    const r = o as Record<string, unknown>;
    const p = (r.path ?? r.file) as string | undefined;
    if (typeof p === 'string') m.set(p.replace(/^\.\//, ''), val(r));
  };
  if (Array.isArray(j)) j.forEach(put);
  else if (j && typeof j === 'object') {
    const o = j as Record<string, unknown>;
    const arr = (o.files ?? o.rows ?? o.results) as unknown;
    if (Array.isArray(arr)) arr.forEach(put);
    else for (const [k, v] of Object.entries(o)) if (/^(data\/|mvos\.cfg|\/mnt\/)/.test(k)) m.set(k, val(v));
  }
  return m;
}
const level2 = loadMarks('level2.json');
const marks = loadMarks('marks.json');

// ---------------------------------------------------------------- строки отчёта
interface Row { path: string; ext: string; format: string; size: number; l1: string; l1note: string; l2: string; l3: Status; oracle: boolean; src: string; rule: string; reason: string; partial: string; l4: string; total: string }
const rows: Row[] = [];
for (const p of allFiles) {
  const v = status.get(p)!;
  const l1 = level1(p);
  const l2 = level2?.get(p) ?? '—';
  const l4 = marks?.get(p) ?? '—';
  const base = p.split('/').pop()!;
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.')).toLowerCase() : '(нет)';
  let total: string;
  if (v.status === 'не используется') total = 'не нужен для Prophecy';
  else if (l1.status !== 'ok') total = `ПРОБЛЕМА: ур.1 ${l1.status}`;
  else if (/расхожд|mismatch|fail|ошиб/i.test(l2)) total = 'ПРОБЛЕМА: ур.2';
  else if (/подозр|suspic|bad/i.test(l4)) total = 'ПРОБЛЕМА: ур.4';
  else total = 'ок: ур.1' + (l2 !== '—' ? ',2' : '') + ',3' + (l4 !== '—' ? ',4' : '');
  rows.push({ path: p, ext, format: l1.format, size: statSync(diskPath(p)).size, l1: l1.status, l1note: l1.note, l2, l3: v.status, oracle: isOpened(p), src: v.src, rule: v.rule, reason: v.reason, partial: v.partial ?? '', l4, total });
}

const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ');
const HEAD = ['путь', 'расширение', 'формат', 'размер', 'ур1', 'ур1_примечание', 'ур2', 'ур3_статус', 'открыт_в_эталоне', 'источник', 'правило', 'причина', 'что_используется', 'ур4', 'итог'];
const tsv = [HEAD.join('\t'), ...rows.map(r => [r.path, r.ext, r.format, r.size, r.l1, r.l1note, r.l2, r.l3, r.oracle ? 'да' : 'нет', r.src, r.rule, r.reason, r.partial, r.l4, r.total].map(x => clean(String(x))).join('\t'))].join('\n') + '\n';
writeFileSync(join(OUT, 'resources-report.tsv'), tsv);

// ---------------------------------------------------------------- отчёт для человека
const ST: Status[] = ['используется', 'частично', 'не используется'];
const count = (xs: Row[], f: (r: Row) => boolean) => xs.filter(f).length;
const md: string[] = [];
const group = (key: (r: Row) => string, xs = rows) => {
  const m = new Map<string, Row[]>();
  for (const r of xs) { const k = key(r); (m.get(k) ?? m.set(k, []).get(k)!).push(r); }
  return [...m].sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
};
const statLine = (xs: Row[]) => `${xs.length} | ${count(xs, r => r.l3 === ST[0])} | ${count(xs, r => r.l3 === ST[1])} | ${count(xs, r => r.l3 === ST[2])} | ${count(xs, r => r.oracle)} | ${count(xs, r => r.l3 !== ST[2] && r.src.startsWith('📖'))} | ${count(xs, r => r.l1 === 'ok')} | ${count(xs, r => r.l1 !== 'ok')}`;
const isAddon = (r: Row) => r.path.startsWith(ADDON_ABS);

md.push('# Ресурсы Theocracy: использование в Prophecy (уровень 3) и сводка уровней 1–4', '');
md.push('Сгенерировано `node stages/2-resources/src/usage/report.ts` (из `out/loaders`: `npm run report`). Не править руками.');
md.push('Построчно (каждый файл: путь, формат, ур.1, ур.2, ур.3, источник, правило, причина, что используется, ур.4, итог) — [`resources-report.tsv`](resources-report.tsv).', '');
md.push('Пометки: ✅ — открыт в эталоне (`0-oracle/out/prophecy-files.txt`, короткий сценарий: меню → Prophecy → провинция → лесопилка → Realm → сохранение — это **нижняя граница**); 📖 — по коду/данным (статический разбор `theocracy.real`/`libmvos.so` и данных загрузчиками `out/loaders`); ❓ — предположение / ссылок не найдено.', '');
md.push('Входы: `0-oracle/out/prophecy-files.txt`, бинарники и данные игры (выход этапа 0), загрузчики `out/loaders`. ' +
  (namesDir ? 'Имена функций в причинах — из чернового `1-code-map/out/names.tsv` (**черновой вход этапа 1**, только подписи; на статусы не влияют).' : 'Имена функций этапа 1 не найдены — в причинах только адреса.'));
md.push(`Уровень 2: ${level2 ? `\`out/level2.json\` — ${level2.size} записей` : '`out/level2.json` ещё нет — колонка «—» (подхватится при повторном запуске)'}. Уровень 4: ${marks ? `\`out/marks.json\` — ${marks.size} пометок` : '`out/marks.json` нет — колонка «—»'}.`);
md.push(`Уровень 1: ${noLevel1 ? 'НЕ прогонялся (--no-level1)' : 'прогон загрузчика из реестра по каждому файлу'}.`, '');

md.push('## Итог', '');
md.push('| набор | файлов | используется | частично | не используется | открыт в эталоне ✅ | используется только по коду/данным 📖 | ур.1 ok | ур.1 не ok |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
md.push(`| \`data/\` + mvos.cfg | ${statLine(rows.filter(r => !isAddon(r)))} |`);
md.push(`| \`Addon/data\` (CD) | ${statLine(rows.filter(isAddon))} |`);
md.push(`| всего | ${statLine(rows)} |`, '');
const bad = rows.filter(r => r.total.startsWith('ПРОБЛЕМА'));
md.push(`Нужных Prophecy файлов (используется + частично): **${count(rows, r => r.l3 !== ST[2])}**; из них с проблемой уровня 1/2/4: **${bad.length}**` + (bad.length ? ` (${bad.slice(0, 10).map(r => '`' + r.path + '`').join(', ')}${bad.length > 10 ? ', …' : ''})` : '') + '.', '');

md.push('## По форматам (реестр загрузчиков)', '');
md.push('| формат | файлов | используется | частично | не используется | ✅ | 📖 | ур.1 ok | ур.1 не ok |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const [k, xs] of group(r => r.format)) md.push(`| \`${k}\` | ${statLine(xs)} |`);
md.push('', '## По каталогам', '');
md.push('| каталог | файлов | используется | частично | не используется | ✅ | 📖 | ур.1 ok | ур.1 не ok | главные правила |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|---|');
const dirKey = (r: Row) => {
  if (r.path === 'mvos.cfg') return 'mvos.cfg';
  if (isAddon(r)) return 'Addon/data/' + (r.path.slice(ADDON_ABS.length + 1).split('/')[0]);
  const s = r.path.split('/');
  return s.length <= 2 ? s[0] + '/' : s.slice(0, s.length > 3 ? 3 : 2).join('/');
};
for (const [k, xs] of group(dirKey)) {
  const rules = group(r => r.rule, xs).sort((a, b) => b[1].length - a[1].length).map(([r, ys]) => `${r} ${ys.length}`).join(', ');
  md.push(`| \`${k}\` | ${statLine(xs)} | ${rules} |`);
}

md.push('', '## Правила (по порядку применения)', '');
const ruleCount = (r: string) => count(rows, x => x.rule === r);
const strHex = (s: string) => { const a = strAddr.get(lc(s)); return a ? hex(a[0]) : '—'; };
md.push(`1. **oracle** (${ruleCount('oracle')}) — ✅ путь есть в \`prophecy-files.txt\` → «используется». Исключение — правило anim-drop.`);
md.push(`2. **anim-drop** (${ruleCount('anim-drop')}) — ✅📖 спрайт \`data/mapanim/X.spn\` открывается загрузчиком \`.anim\`, но имя X есть в таблице исключений ${hex(ANIM_DROP_TABLE)} (${[...animDrop].join(', ')}): код ${animDropCode.join(', ')} сравнивает имя (strcmp) и вызывает виртуальный деструктор — объект на карту не попадает. Если на файл есть и другая ссылка (как у mos1/mos2 — строки в коде), он «используется». → «не используется», хотя открыт.`);
md.push(`3. **Категории по пути** — «не используется»: **chronicles** (${ruleCount('chronicles')}) \`data/scenario/\` (cScenario_N, cMission_S*, cMissionHandler_S* — черновой вход этапа 1); **tutorial** (${ruleCount('tutorial')}) \`data/tutorial/\` (iScenario «Playing Tutorial»); **multiplayer** (${ruleCount('multiplayer')}) \`data/map/netgame/\`, \`data/svrgfx/\` (cVOSetMultiGame, cMapSelector, cNet*; функции с этими строками ссылаются только на такие же файлы); **help** (${ruleCount('help')}) \`data/help/\` — справка главного меню (строки \`data/help/config/\` ${strHex('data/help/config/')}, \`data/help/config/pmenu.cfg\` ${strHex('data/help/config/pmenu.cfg')}; из партии не вызывается ❓); **credits** (${ruleCount('credits')}) \`data/credits/\` — титры; **language** (${ruleCount('language')}) — каталоги/файлы ${LANGS.join(', ')} (язык из \`mvos.cfg\`: ${LANGUAGE}); **windows** (${ruleCount('windows')}) \`theocracy.ico\`; **addon** (${ruleCount('addon')}) — весь \`Addon/data\` (см. раздел Addon).`);
md.push(`4. **ref-bin** (${ruleCount('ref-bin')}) — 📖 полный путь файла есть строкой в \`.rodata\` theocracy.real и на неё ссылается код (4-байтовый адрес строки в \`.text\`: push/mov $imm) или таблица указателей в \`.data\`; либо строка в libmvos.so. Ссылка **не засчитывается**, если функция (начало — пролог \`55 89 e5\`) ссылается только на файлы категорий из п.3 и не исполнялась в эталоне. «Исполнялась в эталоне» — функция ссылается и на открытые в эталоне файлы.`);
md.push(`5. **ref-tmpl** (${ruleCount('ref-tmpl')}) — 📖 путь собирается по шаблону-строке:`);
for (const t of TEMPLATES) md.push(`   - \`${t.str}\` (${(tmplAddr.get(t.str) ?? []).map(hex).join(', ') || 'нет в бинарнике'}; код ${(tmplAddr.get(t.str) ?? []).flatMap(a => codeRefs.get(a) ?? []).map(hex).join(', ') || '—'}) — ${t.counts ? 'засчитывается' : '**не засчитывается**'}: ${t.why}`);
md.push(`   - каталог (\`${MAP_DIRS.join('`, `')}\`) + \`/map/realm/mapNN.map\` (44 строки с ${hex(Math.min(...mapSuffixAddr.values()))}) — карты провинций.`);
md.push(`6. **ref-data** (${ruleCount('ref-data')}) — 📖 путь из данных, которые сами используются: записи-имена файлов (\`flags&1\`) в \`data/locale/${LANGUAGE}.sdb\`, если ключ записи есть строкой в theocracy.real (иначе ❓, не засчитывается); пути спрайтов в \`.anim\`; \`.anim\` рядом с используемой \`.map\` (загрузчик .anim ${animLoader.map(hex).join(', ')} вызывается из загрузчика провинции).`);
md.push(`7. **ref-ignored** (${ruleCount('ref-ignored')}) — ссылки есть, но ни одна не засчитана (шаблон консольной команды, ключ .sdb не в коде, источник сам не используется) → «не используется».`);
md.push(`8. **no-refs** (${ruleCount('no-refs')}) — ❓ ссылок не найдено → «не используется». Это файлы, на которые нет пути ни строкой, ни шаблоном, ни из данных; вероятно — остатки разработки, но путь может собираться в коде по частям, которые мы не нашли.`);
md.push('', 'Статус «частично» (поверх «используется»):');
md.push(`- \`data/mananim/*.spn\` — кадры по \`.idx\` с тем же именем: спрайт = 8 направлений × n/8 кадров, \`.idx\` перечисляет номера кадров внутри направления (раскладка по данным: у ${count(rows, r => /^data\/mananim\/.*\.spn$/.test(r.path) && r.partial.startsWith('все'))} спрайтов совпадает ровно ❓ — чтение направлений в коде не разбиралось). Использовано меньше n → «частично».`);
md.push(`- \`data/locale/${LANGUAGE}.sdb\` — записи, ключи которых есть в коде; остальные (${count(rows, r => r.l3 === 'частично' && r.path.endsWith('.sdb'))} файл) перечислены в колонке «что_используется».`);
md.push(`- \`.anim\` кампании — записи с именами из таблицы исключений ${hex(ANIM_DROP_TABLE)} отбрасываются.`);
md.push('- Остальное «используется» — покадрово/поэлементно не разбиралось (колонка «что_используется» пустая).');

md.push('', '## Частично', '');
for (const r of rows.filter(r => r.l3 === 'частично')) md.push(`- \`${r.path}\` — ${r.partial}`);
const odd = rows.filter(r => r.partial.includes('не сходится'));
if (odd.length) { md.push('', 'Спрайты mananim, где раскладка по направлениям не сходится (покадрово ❓):'); for (const r of odd) md.push(`- \`${r.path}\` — ${r.partial}`); }

md.push('', '## Addon', '');
const addonRows = rows.filter(isAddon);
md.push(`\`Addon/data\` на CD — ${addonRows.length} файлов. **Код его не читает** 📖: строки «addon» (без учёта регистра) нет ни в theocracy.real, ни в libmvos.so; путь к CD движок берёт из \`mvos.cfg\` (\`cdrom_mountpoint\`, по умолчанию \`/mnt/cdrom\`, строка в libmvos.so ${mvosAddr.has('/mnt/cdrom') ? hex(mvosAddr.get('/mnt/cdrom')!) : '—'}), а с CD открываются только \`cd.key\` и \`%s/movie/%s\` (ролики). В эталоне ни одного пути \`/mnt/cdrom/Addon\` не открыто ✅. Статус всех файлов — «не используется» (правило addon). Уровень 1 для них прогоняется загрузчиком того же формата, что у \`data/…\`.`);

md.push('', '## Сомнительные случаи ❓', '');
const doubt = rows.filter(r => r.src.includes('❓'));
md.push(`Всего ${doubt.length} файлов с ❓ (фильтр по колонке «источник» в TSV). По группам:`, '');
for (const [k, xs] of group(r => `${r.rule} · ${dirKey(r)}`, doubt)) {
  const names = xs.map(r => r.path.split('/').pop()).slice(0, 12).join(', ');
  md.push(`- **${k}** — ${xs.length}: ${names}${xs.length > 12 ? ', …' : ''}. ${xs[0].reason.slice(0, 220)}`);
}
md.push('', 'Отдельно (решения без человека):');
md.push('- `data/help/` целиком — «не используется»: справка вызывается из главного меню; если в партии есть вызов справки (не нашли) — пересмотреть ❓.');
md.push('- `data/rd/rd.txt` открыт в эталоне при старте (подписи демо-ролика меню, cRDFrameCounter) — по правилу oracle «используется», хотя к партии отношения не имеет ❓.');
md.push('- `data/campaign/realm/provtribe.txt` — шаблон `%s/realm/provtribe.txt` есть, но при старте Prophecy файл не открыт (мир из `init.dat`) → «не используется» ❓.');
md.push('- `data/descr/tribe/tribe0.dsc`, `data/descr/forms/tribe0.dsc` — по шаблону `tribe%d` «используется», но в эталоне открыты только tribe1–7 ❓.');
md.push('- `data/8/*.sp0` (юниты старого формата), часть `data/builds/`, `data/bldanims/spn/`, `data/mananim/*_castN.idx` — ссылок нет (правило no-refs); у `*_castN.idx` есть общий `*_cast.idx`, который в коде есть.');

md.push('', '## Как запустить', '');
md.push('```', 'cd stages/2-resources/out/loaders && npm run report      # ≈ 10 с, с уровнем 1 по всем файлам', 'node ../../src/usage/report.ts --no-level1               # быстро, без уровня 1', 'npx vitest run tests/report.test.ts                      # проверка: у каждого файла есть строка и статус', '```');
md.push('Данные игры — как у загрузчиков (`THEO_GAME_DIR`, `THEO_CHROOT`, `THEO_CD_DIR`). Имена функций этапа 1 — `THEO_CODEMAP_OUT` (необязательно).');
writeFileSync(join(OUT, 'resources-report.md'), md.join('\n') + '\n');

const s = (st: Status) => count(rows, r => r.l3 === st);
console.log(`файлов ${rows.length}: используется ${s(ST[0])}, частично ${s(ST[1])}, не используется ${s(ST[2])}; ур.1 не ok ${count(rows, r => r.l1 !== 'ok')}; проблем ${bad.length}`);
