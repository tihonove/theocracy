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
import { parsePathList } from '../../out/loaders/src/formats/textdoc.ts';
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
const theoStr = sectionStrings(theo, '.rodata', 4, ['data/']);
const mvosStr = sectionStrings(mvos, '.rodata', 4, ['data/']);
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

// Имена функций — из принятого входа этапа 1 (names.tsv, тег s1-1-code-map), только для читаемости отчёта; на статусы не влияет.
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
const excludedCtx = (f: number) => !executed(f) && (funcPaths.get(f)?.size ?? 0) > 0 && [...funcPaths.get(f)!].every(p => category(p) !== null);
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

// Для файла без ссылок: есть ли в коде «вариант» из того же каталога (тот же корень имени без префикса s,
// цифр и суффикса -x/-cc) — признак, что файл заменён другим (переименован/устарел).
const stemOf = (b: string) => lc(b).replace(/\.[^.]+$/, '').replace(/^s(?=\d|[a-z]{3})/, '').replace(/[-_](a|b|c|d|cc|c\d)$/, '').replace(/\d+$/, '').replace(/^\d+/, '');
const refStems = new Map<string, Set<string>>();
for (const [, p] of pathStrAddrs) {
  const d = p.slice(0, p.lastIndexOf('/')), st = stemOf(p.slice(p.lastIndexOf('/') + 1));
  (refStems.get(d + '|' + st) ?? refStems.set(d + '|' + st, new Set()).get(d + '|' + st)!).add(p.slice(p.lastIndexOf('/') + 1));
}
function siblingHint(p: string): string {
  const d = p.slice(0, p.lastIndexOf('/')), b = p.slice(p.lastIndexOf('/') + 1);
  const xs = [...(refStems.get(d + '|' + stemOf(b)) ?? [])].sort();
  return xs.length ? `; в коде есть вариант того же имени: ${xs.slice(0, 4).join(', ')}${xs.length > 4 ? ', …' : ''} — вероятно, файл заменён ❓` : '';
}

/** Исключения уровня 2 (out/level2.json → exceptions): родной разбор файла невозможен (Fatal), подтверждено харнессом. */
// eslint-disable-next-line no-var
var unreadableCache: Map<string, string> | undefined;   // var — classify() зовётся раньше этой строки
function unreadable(): Map<string, string> {
  if (unreadableCache) return unreadableCache;
  const f = join(OUT, 'level2.json');
  const m = new Map<string, string>(); unreadableCache = m;
  if (!existsSync(f)) return m;
  for (const e of (JSON.parse(readFileSync(f, 'utf8')).exceptions ?? []) as { file: string; confirmed: boolean; reason: string }[]) if (e.confirmed) m.set(e.file, e.reason);
  return m;
}

function classify(p: string): Verdict {
  const unr = unreadable().get(p);
  if (unr && !isOpened(p)) return { rule: 'unreadable', status: 'не используется', src: '✅', reason: `ссылка в коде есть, но чтение невозможно: ${unr} (уровень 2, харнесс)` };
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
  const sib = siblingHint(p);
  return { rule: 'no-refs', status: 'не используется', src: '❓', reason: 'ссылок не найдено: пути нет ни в строках theocracy.real/libmvos.so (целиком, хвостом строки или по шаблону), ни в разобранных данных' + hint + sib };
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

// ---------------------------------------------------------------- обратная проверка: путь есть, файла нет
interface Missing { path: string; from: string; prophecy: boolean }
const missing: Missing[] = [];
{
  const exists = (q: string) => byLc.has(lc(q));
  const PATHRE = /^data\/[^\s%]+\.[a-z0-9]{2,4}$/i;
  const cand = new Map<number, string>();
  for (const [a, t] of theoStr) if (PATHRE.test(t) && !exists(t)) cand.set(a, t);
  const cref = findU32(theo, '.text', new Set(cand.keys()));
  const dref = findU32(theo, '.data', new Set(cand.keys()));
  for (const [a, t] of [...cand].sort((x, y) => x[0] - y[0])) {
    const fs = [...new Set((cref.get(a) ?? []).map(x => enclosing(starts, x)))];
    const tb = dref.get(a) ?? [];
    if (!fs.length && !tb.length) continue;
    const ctxOk = category(t) === null && (tb.length > 0 || fs.some(f => !excludedCtx(f)));
    missing.push({ path: t, prophecy: ctxOk, from: `строка ${hex(a)}` + (fs.length ? `, код ${fs.map(fname).join(', ')}` : '') + (tb.length ? `, таблица .data ${tb.map(hex).join(', ')}` : '') });
  }
  for (const [suf, a] of mapSuffixAddr) for (const d of MAP_DIRS) if (!exists(d + suf))
    missing.push({ path: d + suf, prophecy: category(d + suf) === null, from: `строки «${d}» + «${suf}» (${hex(a)})` });
  const sdb = sdbs.get(`data/locale/${LANGUAGE}.sdb`);
  for (const e of sdb?.entries ?? []) if (e.isFileName && !exists(e.text.trim()))
    missing.push({ path: e.text.trim(), prophecy: !!sdbKeyInCode.get(e.key) && category(e.text.trim()) === null, from: `запись «${e.key}» в data/locale/${LANGUAGE}.sdb${sdbKeyInCode.get(e.key) ? '' : ' (ключа в коде нет)'}` });
  for (const [ap, a] of anims) for (const e of a.entries) if (!exists(e.path))
    missing.push({ path: e.path, prophecy: isUsed(ap) && !animDrop.has(animName(e.path)), from: `запись ${ap}` });
  for (const p of dataFiles.filter(q => /^data\/locale\/help\/[^/]+\/tutorial\d+\.txt$/i.test(q))) {
    const pl = parsePathList(new Uint8Array(readFileSync(diskPath(p))));
    for (const q of pl.paths) if (!exists(q)) missing.push({ path: q, prophecy: isUsed(p) && category(q) === null, from: `список ${p}` });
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
// level2.json (кусок B): { summary: [...], rows: [{ format, file, way, fn, ok, bytes, note }] }; file может
// иметь пометку « (живая игра)». Несколько строк на файл — объединяем способы.
function loadLevel2(): Map<string, { ok: boolean; ways: string[] }> | null {
  const f = join(OUT, 'level2.json');
  if (!existsSync(f)) return null;
  const j = JSON.parse(readFileSync(f, 'utf8')) as { rows?: { file?: string; path?: string; ok?: boolean; way?: string }[] };
  const m = new Map<string, { ok: boolean; ways: string[] }>();
  for (const r of j.rows ?? []) {
    const p = (r.file ?? r.path ?? '').replace(/\s+\(.*\)$/, '').trim();
    if (!p) continue;
    const e = m.get(p) ?? { ok: true, ways: [] };
    e.ok = e.ok && r.ok === true;
    if (r.way && !e.ways.includes(r.way)) e.ways.push(r.way);
    m.set(p, e);
  }
  return m;
}
const level2 = loadLevel2();
const level2Summary = existsSync(join(OUT, 'level2.json')) ? (JSON.parse(readFileSync(join(OUT, 'level2.json'), 'utf8')).summary ?? []) as { format: string; way: string; fn: string; files: number; matched: number }[] : [];
const marks = loadMarks('marks.json');

// ---------------------------------------------------------------- строки отчёта
interface Row { path: string; ext: string; format: string; size: number; l1: string; l1note: string; l2: string; l3: Status; oracle: boolean; src: string; rule: string; reason: string; partial: string; l4: string; total: string }
const rows: Row[] = [];
for (const p of allFiles) {
  const v = status.get(p)!;
  const l1 = level1(p);
  const l2e = level2?.get(p);
  const l2 = !level2 ? '—' : unreadable().has(p) ? 'исключение: родной разбор — Fatal (харнесс)' : l2e ? (l2e.ok ? 'совпало' : 'РАСХОЖДЕНИЕ') + ` (${l2e.ways.join('; ')})` : v.status === 'не используется' ? 'не применимо' : 'не сверялся';
  const l4 = marks?.get(p) ?? '—';
  const base = p.split('/').pop()!;
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.')).toLowerCase() : '(нет)';
  let total: string;
  if (v.status === 'не используется') total = 'не нужен для Prophecy';
  else if (l1.status !== 'ok') total = `ПРОБЛЕМА: ур.1 ${l1.status}`;
  else if (/расхожд|mismatch|fail|ошиб/i.test(l2)) total = 'ПРОБЛЕМА: ур.2';
  else if (/подозр|suspic|bad/i.test(l4)) total = 'ПРОБЛЕМА: ур.4';
  else total = 'ок: ур.1' + (l2.startsWith('совпало') ? ',2' : '') + ',3' + (l4 !== '—' ? ',4' : '');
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
  (namesDir ? 'Имена функций в причинах — из `1-code-map/out/names.tsv` (принятый вход этапа 1, тег s1-1-code-map; только подписи, на статусы не влияют).' : 'Имена функций этапа 1 не найдены — в причинах только адреса.'));
md.push(`Уровень 2: ${level2 ? `\`out/level2.json\` — ${level2.size} файлов (колонка «ур2»: совпало / РАСХОЖДЕНИЕ / не сверялся / не применимо — для «не используется»; сводка — раздел «Уровень 2»)` : '`out/level2.json` ещё нет — колонка «—» (подхватится при повторном запуске)'}. Уровень 4: ${marks ? `\`out/marks.json\` — ${marks.size} пометок` : '`out/marks.json` нет — колонка «—»'}.`);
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
md.push(`3. **Категории по пути** — «не используется»: **chronicles** (${ruleCount('chronicles')}) \`data/scenario/\` (cScenario_N, cMission_S*, cMissionHandler_S* — сверено с принятой \`code-map.md\`, тег s1-1-code-map); **tutorial** (${ruleCount('tutorial')}) \`data/tutorial/\` (iScenario «Playing Tutorial»); **multiplayer** (${ruleCount('multiplayer')}) \`data/map/netgame/\`, \`data/svrgfx/\` (cVOSetMultiGame, cMapSelector, cNet*; функции с этими строками ссылаются только на такие же файлы); **help** (${ruleCount('help')}) \`data/help/\` — справка главного меню (строки \`data/help/config/\` ${strHex('data/help/config/')}, \`data/help/config/pmenu.cfg\` ${strHex('data/help/config/pmenu.cfg')}; из партии не вызывается ❓); **credits** (${ruleCount('credits')}) \`data/credits/\` — титры; **language** (${ruleCount('language')}) — каталоги/файлы ${LANGS.join(', ')} (язык из \`mvos.cfg\`: ${LANGUAGE}); **windows** (${ruleCount('windows')}) \`theocracy.ico\`; **addon** (${ruleCount('addon')}) — весь \`Addon/data\` (см. раздел Addon).`);
md.push(`4. **ref-bin** (${ruleCount('ref-bin')}) — 📖 полный путь файла есть строкой в \`.rodata\` theocracy.real и на неё ссылается код (4-байтовый адрес строки в \`.text\`: push/mov $imm) или таблица указателей в \`.data\`; либо строка в libmvos.so. Ссылка **не засчитывается**, если функция (начало — пролог \`55 89 e5\`) ссылается только на файлы категорий из п.3 и не исполнялась в эталоне. «Исполнялась в эталоне» — функция ссылается и на открытые в эталоне файлы.`);
md.push(`5. **ref-tmpl** (${ruleCount('ref-tmpl')}) — 📖 путь собирается по шаблону-строке:`);
for (const t of TEMPLATES) md.push(`   - \`${t.str}\` (${(tmplAddr.get(t.str) ?? []).map(hex).join(', ') || 'нет в бинарнике'}; код ${(tmplAddr.get(t.str) ?? []).flatMap(a => codeRefs.get(a) ?? []).map(hex).join(', ') || '—'}) — ${t.counts ? 'засчитывается' : '**не засчитывается**'}: ${t.why}`);
md.push(`   - каталог (\`${MAP_DIRS.join('`, `')}\`) + \`/map/realm/mapNN.map\` (44 строки с ${hex(Math.min(...mapSuffixAddr.values()))}) — карты провинций.`);
md.push(`6. **ref-data** (${ruleCount('ref-data')}) — 📖 путь из данных, которые сами используются: записи-имена файлов (\`flags&1\`) в \`data/locale/${LANGUAGE}.sdb\`, если ключ записи есть строкой в theocracy.real (иначе ❓, не засчитывается); пути спрайтов в \`.anim\`; \`.anim\` рядом с используемой \`.map\` (загрузчик .anim ${animLoader.map(hex).join(', ')} вызывается из загрузчика провинции).`);
md.push(`7. **ref-ignored** (${ruleCount('ref-ignored')}) — ссылки есть, но ни одна не засчитана (шаблон консольной команды, ключ .sdb не в коде, источник сам не используется) → «не используется».`);
md.push(`8a. **unreadable** (${ruleCount('unreadable')}) — ✅ ссылка в коде есть, но родной разбор файла невозможен: уровень 2 (харнесс) показал, что код открывает файл через cTextFile и падает с Fatal «Unknown textfile format!» (открытый текст) — игра его не читает (\`out/level2.json\` → exceptions) → «не используется».`);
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

md.push('', '## Уровень 2', '');
if (!level2) md.push('`out/level2.json` нет.');
else {
  md.push('Колонка «ур2»: «совпало (способ)» — файл сверен с родной загрузкой побайтно (`out/level2.json`, кусок B); «не сверялся» — нужен Prophecy, но в сверку не попал; «не применимо» — файл не используется.', '');
  md.push('| формат | нужных Prophecy | сверено, совпало | расхождение | не сверялся | сверено среди «не используется» |', '|---|---:|---:|---:|---:|---:|');
  for (const [k, xs] of group(r => r.format)) {
    const need = xs.filter(r => r.l3 !== 'не используется');
    md.push(`| \`${k}\` | ${need.length} | ${count(need, r => r.l2.startsWith('совпало'))} | ${count(xs, r => r.l2.startsWith('РАСХОЖ'))} | ${count(need, r => r.l2 === 'не сверялся')} | ${count(xs, r => r.l3 === 'не используется' && r.l2.startsWith('совпало'))} |`);
  }
  md.push('', 'Как сверял кусок B (из `level2.json`):', '', '| формат | способ | родная функция | файлов | совпало |', '|---|---|---|---:|---:|');
  for (const x of level2Summary) md.push(`| ${x.format} | ${x.way} | ${x.fn} | ${x.files} | ${x.matched} |`);
  md.push('', '«Не сверялся» — это в основном файлы, используемые только по коду (📖): в эталоне их не открывали, а харнесс сверял файлы из `prophecy-files.txt`. Сверенные «не используется» — файлы, которые B проверил шире набора Prophecy.');
}

md.push('', '## Addon', '');
const addonRows = rows.filter(isAddon);
md.push(`\`Addon/data\` на CD — ${addonRows.length} файлов. **Код его не читает** 📖: строки «addon» (без учёта регистра) нет ни в theocracy.real, ни в libmvos.so; путь к CD движок берёт из \`mvos.cfg\` (\`cdrom_mountpoint\`, по умолчанию \`/mnt/cdrom\`, строка в libmvos.so ${mvosAddr.has('/mnt/cdrom') ? hex(mvosAddr.get('/mnt/cdrom')!) : '—'}), а с CD открываются только \`cd.key\` и \`%s/movie/%s\` (ролики). В эталоне ни одного пути \`/mnt/cdrom/Addon\` не открыто ✅. Статус всех файлов — «не используется» (правило addon). Уровень 1 для них прогоняется загрузчиком того же формата, что у \`data/…\`.`);

md.push('', '## Сомнительные случаи ❓', '');
const doubt = rows.filter(r => r.src.includes('❓'));
md.push(`Всего ${doubt.length} файлов с ❓ (фильтр по колонке «источник» в TSV); из них ${count(doubt, r => r.rule === 'no-refs')} без ссылок — отдельный раздел ниже. Остальные по группам:`, '');
for (const [k, xs] of group(r => `${r.rule} · ${dirKey(r)}`, doubt.filter(r => r.rule !== 'no-refs'))) {
  const names = xs.map(r => r.path.split('/').pop()).slice(0, 12).join(', ');
  md.push(`- **${k}** — ${xs.length}: ${names}${xs.length > 12 ? ', …' : ''}. ${xs[0].reason.slice(0, 220)}`);
}
md.push('', 'Отдельно (решения без человека):');
md.push('- `data/help/` целиком — «не используется»: справка вызывается из главного меню; если в партии есть вызов справки (не нашли) — пересмотреть ❓.');
md.push('- `data/rd/rd.txt` открыт в эталоне при старте (подписи демо-ролика меню, cRDFrameCounter) — по правилу oracle «используется», хотя к партии отношения не имеет ❓.');
md.push('- `data/campaign/realm/provtribe.txt` — шаблон `%s/realm/provtribe.txt` есть, но при старте Prophecy файл не открыт (мир из `init.dat`) → «не используется» ❓.');
md.push('- `data/descr/tribe/tribe0.dsc`, `data/descr/forms/tribe0.dsc` — по шаблону `tribe%d` «используется», но в эталоне открыты только tribe1–7 ❓.');
md.push('- `data/dumpmap/` — «используется» по строкам в коде (функция 0x8073ae0), но в эталоне она не исполнялась; возможно, отладочный вывод карты ❓.');

// --- остаток без ссылок и проверка «путь собирается из частей»
md.push('', '## Остаток без ссылок (no-refs) и проверка сборки путей', '');
const noRefs = rows.filter(r => r.rule === 'no-refs');
const nrDirs = [...new Set(noRefs.map(r => r.path.slice(0, r.path.lastIndexOf('/'))))].sort();
const EXTS = /\.(spn|sp0|sp1|idx|raw|wav|mft|pal|txt|cfg|dsc|man|map|anim|fli|mpg)$/i;
const dirFrag = [...allStrLc].filter(t => nrDirs.some(d => t === lc(d) || t === lc(d) + '/' || (t.includes(lc(d) + '/') && !EXTS.test(t)))).sort();
const tailRe = (t: string) => new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%[0-9]*[sd]/g, '.*') + '$', 'i');
const extFrag = [...allStrLc].filter(t => EXTS.test(t) && !t.startsWith('data/') && !t.includes(' ') && t.length < 60)
  .filter(t => { const re = tailRe(t); return noRefs.some(r => re.test(r.path)); }).sort();
const pctFrag = [...allStrLc].filter(t => /%[0-9]*[sdc]/.test(t) && (EXTS.test(t) || /(^|\/)data\//.test(t))).sort();
md.push('Как проверено, что эти пути не собираются в коде из частей (📖, автоматически при каждом запуске):');
md.push(`- полные пути ищутся в \`.rodata\` theocracy.real и libmvos.so не только как отдельные строки, но и как «хвосты» строк (код может ссылаться внутрь строки: так нашёлся \`data/radar/back800.raw\` внутри «Cdata/radar/back800.raw»);`);
md.push(`- строк-префиксов каталогов этих файлов (\`${nrDirs.slice(0, 6).join('/`, `')}/\`, …) и обрывков пути в них без расширения: **${dirFrag.length}**${dirFrag.length ? ' — ' + dirFrag.slice(0, 8).map(t => '`' + t + '`').join(', ') : ''};`);
md.push(`- строк-окончаний (без каталога, с расширением, в т. ч. с \`%s\`/\`%d\`), которыми мог бы кончаться путь хоть одного из этих файлов (\`-c.spn\`, \`_cast%d.idx\`, \`%s.sp0\` …): **${extFrag.length}**${extFrag.length ? ' — ' + extFrag.slice(0, 8).map(t => '`' + t + '`').join(', ') : ''};`);
md.push(`- шаблонов с \`%s\`/\`%d\` для путей: ${pctFrag.length} — ${pctFrag.map(t => '`' + t + '`').join(', ')}; все разобраны в правиле ref-tmpl, ни один не даёт эти каталоги;`);
md.push('- путей к этим файлам нет и в данных: расшифрованные тексты RSA4096 (справка, меню, .man, .dsc, tdanim), `.anim`, `init.dat`, имена-файлы в `.sdb` (проверено поиском на этапе разбора, ❓ кроме сжатых спрайтов);');
md.push('- у файлов из этих же каталогов, открытых в эталоне (`data/builds/boss-c.spn`, `s1falu-c.spn`, …), полный путь лежит в коде строкой целиком (правило ref-bin), т. е. игра пути построек/юнитов не собирает.');
md.push('', 'Вывод: это файлы, на которые нет ссылок — по виду остатки разработки (старые/переименованные варианты). Статус «не используется ❓». По каталогам:', '');
const NR_NOTE: Record<string, string> = {
  'data/builds': 'старые/переименованные варианты построек: в коде есть 1gyar-*, 2tika/3tika, diszn-*, vampir-c, visko*-c, 1bbar-*, а файлы gyar-*, 2tica/3tica, diszno, vampir, vis05–10, vkor*, ranch-*, 1flu/2flu, ring, rstone-c, fanyuvo, favago без пары в коде',
  'data/bldanims/spn': 'анимации построек без ссылок; используемые лежат строками в таблицах указателей .data',
  'data/bldanims': '.sp0 с номерами — без ссылок; используемые — строки в таблицах .data',
  'data/8': 'спрайты юнитов SPR\\0 с венгерскими именами (banyasz, epito, ijasz…) — прежний формат; в игре юниты — data/mananim/*.spn + .idx',
  'data/mananim': '*_castN.idx (N=1..3): в коде только общий *_cast.idx (тот же формат, «склейка» трёх вариантов); slavefood_* — нет ни одной строки',
  'data/pointer': 'указатели мыши без ссылок (используемые 8 открыты в эталоне)',
  'data/req': 'окна-запросы (req) — ни одной строки с этим каталогом',
  'data/mission/button': 'кнопки миссий — ни одной строки с этим каталогом',
  'data/mission': 's2/s3/sp1 — нет строк (s1 используется)',
  'data/menu': 'demo1/demo2 — фон демо, строк нет',
  'data/teamh': 'thfont.mft/.pal — шрифт без ссылок',
  'data/fonts': 'big_1pix.mft — шрифт без ссылок',
};
for (const [d, xs] of group(r => r.path.slice(0, r.path.lastIndexOf('/')), noRefs)) {
  const sib = count(xs, r => r.reason.includes('вариант того же имени'));
  md.push(`- \`${d}/\` — ${xs.length}: ${xs.map(r => r.path.slice(d.length + 1)).slice(0, 14).join(', ')}${xs.length > 14 ? ', …' : ''}.${NR_NOTE[d] ? ' ' + NR_NOTE[d] + '.' : ''}${sib ? ` У ${sib} есть в коде вариант того же корня имени (см. причину в TSV).` : ''}`);
}

md.push('', '## Обратная проверка: путь в коде/данных есть, файла нет', '');
const mP = missing.filter(m => m.prophecy), mO = missing.filter(m => !m.prophecy);
const allFromList = mP.length > 0 && mP.every(m => m.from.startsWith('список data/locale/help/'));
md.push(`Путь формируется кодом или данными Prophecy, а файла в \`data/\` нет: **${mP.length}**${allFromList ? ' (все — из списков подсказок `data/locale/help/<язык>/tutorialN.txt`: сам список открыт в эталоне ✅, а файлов, на которые он указывает, нет ни в data/, ни в Addon; в эталоне их открытий не видно — попадают ли неудачные открытия в prophecy-files.txt, не проверял ❓)' : ''}; ещё ${mO.length} — в коде/данных вне Prophecy (Chronicles, обучение, мультиплеер, ключ .sdb не в коде, отбрасываемые записи).`, '');
if (mP.length) {
  md.push('| путь | откуда |', '|---|---|');
  const gm = new Map<string, Missing[]>();
  for (const m of mP) { const k = m.path.replace(/\/[^/]*$/, '/') + '|' + m.from; (gm.get(k) ?? gm.set(k, []).get(k)!).push(m); }
  for (const ms of [...gm.values()]) md.push(`| ${ms.slice(0, 4).map(m => '`' + m.path + '`').join(', ')}${ms.length > 4 ? ` … (${ms.length})` : ''} | ${ms[0].from} |`);
}
if (mP.some(m => /\.fli$/i.test(m.path))) md.push('', '- `.fli` — ролики FLC (`PlayFLCFile` в libmvos), файлов на диске нет; по этапу 1 ❓ это интро/ролик стройки, без них игра идёт (в эталоне не открывались).');
if (mP.some(m => m.from.startsWith('список data/locale/help/'))) md.push('- `data/locale/help/<язык>/tutorialN/helpK.txt` — пути из списков подсказок (сам список открыт в эталоне ✅); файлов нет ни в data/, ни в Addon. Попадают ли неудачные открытия в `prophecy-files.txt`, не проверял ❓. Бегущие подсказки в эталоне видны — их текст, видимо, берётся из .sdb ❓.');
if (mO.length) md.push('', 'Вне Prophecy (кратко): ' + [...new Set(mO.map(m => m.path.replace(/\/[^/]*$/, '/')))].slice(0, 15).map(d => '`' + d + '`').join(', ') + '.');

md.push('', '## Как запустить', '');
md.push('```', 'cd stages/2-resources/out/loaders && npm run report      # ≈ 10 с, с уровнем 1 по всем файлам', 'node ../../src/usage/report.ts --no-level1               # быстро, без уровня 1', 'npx vitest run tests/report.test.ts                      # проверка: у каждого файла есть строка и статус', '```');
md.push('Данные игры — как у загрузчиков (`THEO_GAME_DIR`, `THEO_CHROOT`, `THEO_CD_DIR`). Имена функций этапа 1 — `THEO_CODEMAP_OUT` (необязательно).');
writeFileSync(join(OUT, 'resources-report.md'), md.join('\n') + '\n');

const s = (st: Status) => count(rows, r => r.l3 === st);
console.log(`файлов ${rows.length}: используется ${s(ST[0])}, частично ${s(ST[1])}, не используется ${s(ST[2])}; ур.1 не ok ${count(rows, r => r.l1 !== 'ok')}; проблем ${bad.length}`);
