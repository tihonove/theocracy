// Уровень 2: сверка загрузчиков TS с родной загрузкой оригинала, побайтно. Только node.
//
// Дампы родной загрузки делает харнесс stages/2-resources/src/harness/h.c (в процессе theocracy.real, внутри chroot
// эталона) — команда stages/2-resources/src/level2/make. Дамп: work/2-resources/level2/dump/<формат>/<путь>.bin —
// записи [u32 длина имени][имя][u32 длина][байты]; dump/status.txt — «формат путь код».
// Здесь: список заданий для харнесса (jobs) и сверка каждого дампа с результатом загрузчика TS.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookup } from '../registry.ts';
import { gameDir, prophecyFiles, readGameFile } from './gamedata.ts';
import { gameLines, isRsa4096, readTextFile, textLines, latin1 } from '../formats/rsa4096.ts';
import { ByteReader, parseStrict } from '../reader.ts';
import { parseMhwanh } from '../formats/mhwanh.ts';
import { parseSprite, spriteKind } from '../formats/sprite.ts';
import { parseMft } from '../formats/mft.ts';
import { parseWav } from '../formats/wav.ts';
import { parseSdb, sdbNativeBuffer } from '../formats/sdb.ts';
import { parseIni } from '../formats/ini.ts';
import { idxNativeArrays, parseIdx } from '../formats/idx.ts';
import { parseTdAnim } from '../formats/tdanim.ts';
import { parseDsc, TRIBE_FIELDS } from '../formats/dsc.ts';
import { parseMenuCfg } from '../formats/menucfg.ts';
import { parseRollDemo } from '../formats/rolldemo.ts';
import { parseMapAnim } from '../formats/mapanim.ts';
import { mapEngineCells, parseMap, readMap } from '../formats/map.ts';
import { parsePathList } from '../formats/textdoc.ts';
import { parseNumTable } from '../formats/numtable.ts';
import { parseSaveState, readSaveState } from '../formats/initdat.ts';
import type { Section } from '../formats/savestate/sreader.ts';

export const level2Dir = (): string => process.env.THEO_LEVEL2_DIR ?? join(homedir(), 'workspace/theocracy/work/2-resources/level2');
export const dumpDir = (): string => join(level2Dir(), 'dump');
export const liveDir = (): string => join(level2Dir(), 'live');

export const HOWTO_LEVEL2 = 'Дампов уровня 2 нет: их делает stages/2-resources/src/level2/make (харнесс в chroot эталона, под блокировкой этапа 0).';

/** Как получен родной результат. */
export type Way = 'харнесс' | 'харнесс+трасса' | 'живая игра (трасса)' | 'харнесс+трасса (родной разбор — Fatal)';

export interface Level2Row {
  format: string;
  file: string;
  way: Way;
  fn: string;               // родная функция
  ok: boolean;
  bytes: number;            // сколько байт родного результата сверено
  note: string;             // что сверено / расхождение
}

// ---------------- дамп ----------------
export type Dump = Map<string, Uint8Array>;

export function readDump(p: string): Dump {
  const b = readFileSync(p); const d = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const m: Dump = new Map(); let i = 0;
  while (i < d.length) {
    const l = dv.getUint32(i, true); i += 4;
    let name = latin1(d.subarray(i, i + l)); i += l;
    const n = dv.getUint32(i, true); i += 4;
    while (m.has(name)) name += "'";       // повторные имена (palette.count у спрайтов)
    m.set(name, d.subarray(i, i + n)); i += n;
  }
  return m;
}
const u32 = (b: Uint8Array | undefined) => (b && b.length >= 4 ? new DataView(b.buffer, b.byteOffset).getUint32(0, true) : NaN);
const i32a = (b: Uint8Array) => new Int32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const u32a = (b: Uint8Array) => new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const text = (b: Uint8Array | undefined) => (b ? latin1(b) : '');

/** Первое расхождение двух массивов байт; null — равны. */
export function firstDiff(a: Uint8Array, b: Uint8Array): string | null {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return `байт ${i}: родной ${a[i]}, TS ${b[i]}`;
  return a.length === b.length ? null : `длина: родная ${a.length}, TS ${b.length}`;
}

export class Check {
  errs: string[] = []; notes: string[] = []; bytes = 0;
  eq(what: string, nat: unknown, ts: unknown) { if (nat !== ts) this.errs.push(`${what}: родное ${String(nat)}, TS ${String(ts)}`); }
  bin(what: string, nat: Uint8Array | undefined, ts: Uint8Array) {
    if (!nat) { this.errs.push(`${what}: нет в дампе`); return; }
    const d = firstDiff(nat, ts); if (d) this.errs.push(`${what}: ${d}`); else this.bytes += nat.length;
  }
  str(what: string, nat: string, ts: string) {
    if (nat === ts) { this.bytes += nat.length; return; }
    const a = nat.split('\n'), b = ts.split('\n');
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    this.errs.push(`${what}: строка ${i + 1}: родное ${JSON.stringify(a[i])}, TS ${JSON.stringify(b[i])}`);
  }
}

// ---------------- задания ----------------
export interface Job { format: string; file: string; args?: string[] }

function walk(dir: string, base = dir, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, base, out); else out.push(relative(base, p));
  }
  return out;
}
let allDataCache: string[] | undefined;
const allData = () => (allDataCache ??= walk(join(gameDir(), 'data')).map(p => `data/${p}`).sort());

/** Ресурсы Prophecy с загрузчиком — по формату реестра. */
function prophecyByFormat(): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const p of prophecyFiles()) {
    const e = lookup(p);
    if (e?.kind !== 'loader') continue;
    m.set(e.format, [...(m.get(e.format) ?? []), p]);
  }
  return m;
}

/** Файлы со статусом уровня 3 «используется»/«частично» из out/resources-report.tsv (если отчёт есть) — по формату. */
function usedByFormat(): Map<string, string[]> {
  const m = new Map<string, string[]>();
  const p = join(dirname(fileURLToPath(import.meta.url)), '../../../resources-report.tsv');
  if (!existsSync(p)) return m;
  const [head, ...rows] = readFileSync(p, 'utf8').split('\n').filter(Boolean).map(l => l.split('\t'));
  const iP = head.indexOf('путь'), iF = head.indexOf('формат'), iU = head.indexOf('ур3_статус');
  for (const r of rows) if (r[iU] === 'используется' || r[iU] === 'частично') m.set(r[iF], [...(m.get(r[iF]) ?? []), r[iP]]);
  return m;
}

export function level2Jobs(): Job[] {
  const P0 = prophecyByFormat(); const U = usedByFormat(); const jobs: Job[] = [];
  // файлы Prophecy + все, что по уровню 3 нужны игре («используется»/«частично»), — без повторов, по порядку
  const P = new Map<string, string[]>();
  for (const [f, xs] of [...P0, ...U]) P.set(f, [...new Set([...(P.get(f) ?? []), ...xs])].filter(x => x.startsWith('data/') || x === 'mvos.cfg').sort());
  const add = (format: string, files: string[], args?: (f: string) => string[]) => { for (const f of files) jobs.push({ format, file: f, args: args?.(f) }); };
  // контейнер RSA4096: все зашифрованные файлы Prophecy (родной cTextFile::Read + ReadLine)
  const textFiles = new Set(prophecyFiles().filter(p => p.startsWith('data/') && lookup(p)?.kind === 'loader'));
  for (const f of U.get('text') ?? []) textFiles.add(f);
  add('text', [...textFiles].filter(p => isRsa4096(readGameFile(p))).sort());
  // форматы вне Prophecy: контейнер RSA4096 + родной разбор (харнесс)
  add('text', allData().filter(f => (lookup(f)?.format === 'numtable' || lookup(f)?.format === 'dsc-forms') && isRsa4096(readGameFile(f))));
  add('numtable', allData().filter(f => lookup(f)?.format === 'numtable' && /\.man$/i.test(f)));
  add('numtable-cfg', ['data/hero.cfg', 'data/mitem.cfg']);
  add('dsc-forms', allData().filter(f => lookup(f)?.format === 'dsc-forms'));
  add('mhwanh', P.get('mhwanh') ?? []);
  // спрайты: Prophecy + все файлы подвидов SPR\0/SPR1/SPR2/SPR3 из data/ (SPN — только Prophecy: их 58)
  const sprites = new Set(P.get('sprite') ?? []);
  for (const f of allData()) if (lookup(f)?.format === 'sprite') { const k = spriteKind(readGameFile(f)); if (k && k !== 'SPN') sprites.add(f); }
  add('sprite', [...sprites].sort());
  add('mft', allData().filter(f => lookup(f)?.format === 'mft'));
  add('wav', P.get('wav') ?? []);
  add('sdb', allData().filter(f => lookup(f)?.format === 'sdb'));
  add('ini', ['data/selap.txt']); add('ini', ['mvos.cfg'], () => ['plain']);
  add('idx', P.get('idx') ?? []);
  add('tdanim', ['data/tdanim/tablejo2.txt']);   // одна родная функция грузит все четыре tablejo2..5
  add('dsc-tribe', allData().filter(f => lookup(f)?.format === 'dsc-tribe'));
  add('menucfg', ['data/menu/menu.cfg'], f => parseMenuCfg(readGameFile(f)).buttons.map(b => b.name));
  add('rolldemo', ['data/rd/rd.txt']);
  add('mapanim', allData().filter(f => lookup(f)?.format === 'mapanim'));
  add('map', P.get('map') ?? []);
  add('savestate', allData().filter(f => lookup(f)?.format === 'savestate'));
  return jobs;
}
export const jobLine = (j: Job) => [j.format, j.file, ...(j.args ?? [])].join(' ');

// ---------------- сверки ----------------
type Checker = (file: string, d: Dump, c: Check) => void;

function rows4(b: Uint8Array): number[][] { const a = i32a(b); const r: number[][] = []; for (let i = 0; i < a.length; i += 4) r.push([a[i], a[i + 1], a[i + 2], a[i + 3]]); return r; }

/** Трасса харнесса: строки «ТЕГ значение». */
function traceLines(b: Uint8Array | undefined): [string, string][] {
  return text(b).split('\n').filter(Boolean).map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1).replace(/\\(n|\\)/g, (_, x) => (x === 'n' ? '\n' : '\\'))]; });
}

function buildChecks(): Record<string, { fn: string; way: Way; check: Checker }> {
  return {
    text: { fn: 'cTextFile::Read / ReadLine (libmvos 0x54eb0 / 0x55070)', way: 'харнесс', check(f, d, c) {
      const t = parseStrict(readGameFile(f), r => readTextFile(r));
      c.bin('расшифрованный буфер', d.get('data'), t.data);
      // игра читает строки так: n = CountLines, затем n раз ReadLine (см. gameLines в rsa4096.ts)
      const lines = textLines(t.data).map(l => l.text);
      const game = gameLines(t.data);
      c.eq('CountLines', u32(d.get('lines.count')), game.length);
      const nat = text(d.get('lines')).split('\0'); nat.pop();
      c.str('строки ReadLine', nat.join('\n'), game.join('\n'));
      if (game.length < lines.length) c.notes.push(`последняя строка без \\n («${lines.at(-1)!.slice(0, 30)}»): CountLines её не считает — игра её не читает`);
    } },
    mhwanh: { fn: 'cData_Bitmap::Load (libmvos 0x4d070) через Lock→_Validate', way: 'харнесс', check(f, d, c) {
      const m = parseMhwanh(readGameFile(f));
      c.eq('ширина', u32(d.get('width')), m.width); c.eq('высота', u32(d.get('height')), m.height);
      c.eq('размер буфера', u32(d.get('pixels.size')), m.width * m.height);
      c.bin('пиксели', d.get('pixels'), m.pixels);
      c.eq('цветов палитры', u32(d.get('palette.count')), m.colors);
      c.bin('палитра', d.get('palette'), m.palette);
    } },
    sprite: { fn: 'cData_AnimBitmap::Load (libmvos 0x4e280) через Lock→_Validate', way: 'харнесс', check(f, d, c) {
      const s = parseSprite(readGameFile(f));
      c.eq('eBMType', u32(d.get('bmtype')), s.bmType);
      c.eq('кадров', u32(d.get('frames')), s.frames.length);
      const offs = u32a(d.get('offsets')!), rects = rows4(d.get('rects')!);
      s.frames.forEach((fr, i) => {
        c.eq(`кадр ${i} смещение`, offs[i], fr.offset);
        c.eq(`кадр ${i} прямоугольник`, rects[i]?.join(','), [fr.x, fr.y, fr.width, fr.height].join(','));
      });
      if (!c.errs.length) c.bytes += offs.length * 4 + rects.length * 16;
      c.eq('размер буфера', u32(d.get('data.size')), s.nativeDataSize);
      c.bin('буфер кадров (заполненная часть)', d.get('data')?.subarray(0, s.data.length), s.data);
      c.eq('палитр', u32(d.get('palettes')), s.palettes.length);
      s.palettes.forEach((p, i) => c.bin(`палитра ${i}`, d.get(`palette.${i}`), p));
      // сжатые кадры: вывод родного блиттера LFB16_PutBitmap8C1_AMask (тождественная палитра, прозрачное = 0) ↔ pixels
      if (s.bmType === 8) {
        // не сравниваются (записано в примечании): кадр 'exhausted' — блиттер дочитывает неинициализированный запас буфера
        // (в игре там мусор кучи, TS — прозрачно); кадр с ownFlagsDiffer (8/musi.sp0 №82) — игра рисует его как C1, TS — как есть
        const nat = d.get('blit') ?? new Uint8Array(); let p = 0, skipped = 0, cmp = 0;
        s.frames.forEach((fr, i) => {
          const n = fr.width * fr.height;
          if (fr.exhausted || fr.ownFlagsDiffer) { skipped++; c.notes.push(`кадр ${i}: ${fr.exhausted ? 'exhausted — блиттер читает неинициализированный запас' : 'ownFlagsDiffer — игра рисует его как C1'}, вывод блиттера не сравнивался`); }
          else { const dd = firstDiff(nat.subarray(p, p + n), fr.pixels); if (dd) c.errs.push(`кадр ${i}, вывод блиттера C1: ${dd}`); else cmp += n; }
          p += n;
        });
        c.eq('пикселей в выводе блиттера', nat.length, p);
        if (!c.errs.length) c.bytes += cmp;
      }
    } },
    mft: { fn: 'cData_Font::Load (libmvos 0x57640) через Lock→_Validate', way: 'харнесс', check(f, d, c) {
      const m = parseMft(readGameFile(f));
      c.eq('eBMType', u32(d.get('bmtype')), 2); c.eq('кадров', u32(d.get('frames')), 256);
      const offs = u32a(d.get('offsets')!), rects = rows4(d.get('rects')!), data = d.get('data')!;
      let end = 0;
      m.glyphs.forEach((g, i) => {
        if (!g) { c.eq(`глиф ${i} пустой`, rects[i][2] * rects[i][3], 0); return; }
        end = Math.max(end, g.offset + g.width * g.height);
        c.eq(`глиф ${i} смещение`, offs[i], g.offset);
        c.eq(`глиф ${i} прямоугольник`, rects[i].join(','), [0, 0, g.width, g.height].join(','));
        c.bin(`глиф ${i} пиксели`, data.subarray(g.offset, g.offset + g.width * g.height), g.pixels);
      });
      c.eq('размер буфера пикселей', u32(d.get('data.size')), end);
      c.eq('палитр', u32(d.get('palettes')), m.palettes.length);
      m.palettes.forEach((p, i) => c.bin(`палитра ${i}`, d.get(`palette.${i}`), p));
    } },
    wav: { fn: 'cData_Sample::Load → sWave::MakeSample (libmvos 0x506d0, 0x905a0) через Lock→_Validate', way: 'харнесс', check(f, d, c) {
      const w = parseWav(readGameFile(f));
      c.eq('формат (1 — 8 бит, 4 — 16 бит)', u32(d.get('format')), w.fmt.bitsPerSample === 16 ? 4 : 1);
      c.eq('стерео', u32(d.get('stereo')), w.fmt.channels === 2 ? 1 : 0);
      c.eq('частота', u32(d.get('rate')), w.fmt.sampleRate);
      c.eq('отсчётов на канал', u32(d.get('frames')), w.frames);
      c.bin('отсчёты', d.get('data'), w.samples);
    } },
    sdb: { fn: 'cLocaleDataBase::Load / Read (libmvos 0x5f720 / 0x5f8b0); записи cLocaleEntry глобальной базы (+0x10 текст, +0x14 флаги)', way: 'харнесс', check(f, d, c) {
      c.eq('код Load', u32(d.get('rc')), 0);
      c.bin('буфер this+0x98', d.get('buffer'), sdbNativeBuffer(parseSdb(readGameFile(f))));
      // записи: глобальная база игры (VM_GetLocaleDataBase) после Load — у каждого ключа, который использует код, текст и флаги
      const sdb = parseSdb(readGameFile(f));
      const byKey = new Map(sdb.entries.map(e => [e.key, e]));
      const b = d.get('list') ?? new Uint8Array(); const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
      let i = 0, n = 0, withText = 0;
      while (i < b.length) {
        const kl = dv.getUint32(i, true); const key = latin1(b.subarray(i + 4, i + 4 + kl)); i += 4 + kl;
        const flags = dv.getUint32(i, true), has = dv.getUint32(i + 4, true), tl = dv.getUint32(i + 8, true); i += 12;
        const txt = latin1(b.subarray(i, i + tl)); i += tl; n++;
        const e = byKey.get(key);
        c.eq(`ключ ${key}: есть в файле`, has === 1, e !== undefined);
        if (has && e) { withText++; c.eq(`ключ ${key}: флаги`, flags, e.flags); c.eq(`ключ ${key}: текст`, txt, e.text.replace(/[ \t]+$/, '')); }
      }
      c.eq('записей в списке', n, u32(d.get('entries')));
      c.notes.push(`ключей кода ${n}, из них в файле ${withText}: флаги и текст совпали`);
      if (!c.errs.length) c.bytes += b.length;
    } },
    ini: { fn: 'cEnvSystem::ProcIniFile (libmvos 0x52dd0) → дерево cEnvClass/cEnvVar', way: 'харнесс', check(f, d, c) {
      const ini = parseIni(readGameFile(f));
      // как дерево cEnvSystem: группы с одинаковым именем сливаются (CreateClass ищет существующую), переменная с тем же
      // именем в группе — одна (CreateVariable), значение режется strtok(",") (cEnvVar), без токенов — значение как есть
      const groups = new Map<string, Map<string, string>>();
      for (const g of ini.groups) { if (!groups.has(g.name)) groups.set(g.name, new Map()); const vs = groups.get(g.name)!; for (const v of g.vars) if (!vs.has(v.name)) vs.set(v.name, v.value); }
      let t = '';
      for (const [g, vs] of groups) {
        t += `[${g}]\n`;
        for (const [n, v] of vs) { const tok = v.split(',').filter(Boolean); t += `${n}\t${tok.length}\t${(tok.length ? tok : [v]).join('\t')}\n`; }
      }
      c.str('дерево', text(d.get('tree')), t);
    } },
    idx: { fn: 'theocracy.real 0x814ba70 (ReadLine + sscanf «%d», «%d %d %d»)', way: 'харнесс', check(f, d, c) {
      const [a, b, cc] = idxNativeArrays(parseIdx(readGameFile(f)));
      const u8 = (x: Int32Array) => new Uint8Array(x.buffer);
      c.bin('кадры', d.get('a'), u8(a)); c.bin('события', d.get('b'), u8(b)); c.bin('звуки', d.get('c'), u8(cc));
    } },
    tdanim: { fn: 'theocracy.real 0x80788d0 (tablejo2..5, sscanf «%d [ %d - %d ]»)', way: 'харнесс', check(_f, d, c) {
      const t = [2, 3, 4, 5].map(k => parseTdAnim(readGameFile(`data/tdanim/tablejo${k}.txt`)).rows);
      const map = new Uint8Array(2000).fill(0xff);
      t[0].forEach((r, k) => { for (let id = r.from; id <= r.to; id++) map[id] = k; });
      c.bin('карта id → строка (0x85a0760)', d.get('map'), map);
      const rows = d.get('rows')!; const dv = new DataView(rows.buffer, rows.byteOffset);
      for (let k = 0; k < 32; k++) {
        const present = rows[k * 9] === 1;
        c.eq(`строка ${k} есть`, present, k < t[0].length);
        if (!present) continue;
        for (let j = 0; j < 4; j++) if (k < t[j].length) c.eq(`строка ${k} tablejo${j + 2}`, dv.getUint16(k * 9 + 1 + j * 2, true), t[j][k].id);
      }
      if (!c.errs.length) c.bytes += t.reduce((s, x) => s + x.length * 2, 0);
    } },
    'dsc-tribe': { fn: 'theocracy.real 0x8050610 (ReadLine + sscanf «-%d»; объект — заглушка)', way: 'харнесс+трасса', check(f, d, c) {
      const ts = parseDsc(readGameFile(f));
      if (ts.kind !== 'tribe') { c.errs.push('не tribe'); return; }
      const tr = traceLines(d.get('trace'));
      c.eq('открыт файл', tr.find(([k]) => k === 'OPEN')?.[1], f);
      const vals = tr.filter(([k]) => k === 'SRET').map(([, v]) => v.split(' ').map(Number)).filter(v => v[0] === 1).map(v => v[1]);
      c.eq('значений', vals.length, TRIBE_FIELDS.length);
      TRIBE_FIELDS.forEach((k, i) => c.eq(k, vals[i], ts.values[k]));
      if (!c.errs.length) c.bytes += vals.length * 4;
    } },
    menucfg: { fn: 'theocracy.real 0x812e750 (поиск кнопки: strtok + strtol)', way: 'харнесс', check(f, d, c) {
      const m = parseMenuCfg(readGameFile(f));
      c.str('кнопки (имя x y)', text(d.get('lookup')), m.buttons.map(b => `${b.name} ${b.x} ${b.y}\n`).join(''));
    } },
    rolldemo: { fn: 'theocracy.real cRDFrameCounter 0x8063600 (глобальный конструктор до main, разбор у 0x80637a8; strtok + strtol)', way: 'харнесс+трасса', check(f, d, c) {
      const rd = parseRollDemo(readGameFile(f));
      const tr = traceLines(d.get('trace'));
      const s = tr.findIndex(([k, v]) => k === 'OPEN' && v === f);
      if (s < 0) { c.errs.push('в трассе нет открытия rd.txt'); return; }
      let e = tr.findIndex(([k], i) => i > s && k === 'OPEN'); if (e < 0) e = tr.length;
      // по строкам: числа strtol (в порядке ключей строки) и ключи strtok «имя=»
      const lines: { line: string; longs: number[]; toks: string[] }[] = [];
      for (const [k, v] of tr.slice(s + 1, e)) {
        if (k === 'LINE') lines.push({ line: v, longs: [], toks: [] });
        else if (k === 'LONG') lines.at(-1)?.longs.push(Number(v));
        else if (k === 'TOK') lines.at(-1)?.toks.push(v);
      }
      const nat = lines.filter(l => l.longs.length);
      c.eq('строк с подписями', nat.length, rd.captions.length);
      rd.captions.forEach((cap, i) => {
        const l = nat[i]; if (!l) return;
        const keys = l.toks.filter((_, j) => j % 3 === 0);   // strtok: «ключ», «значение», (null) — проверка, что «=» один
        const byKey = Object.fromEntries(keys.map((k, j) => [k, l.longs[j]]));
        c.eq(`подпись ${i + 1} ключи`, keys.join(','), 'start,end,x,y,width,height');
        for (const k of ['start', 'end', 'x', 'y', 'width', 'height'] as const) c.eq(`подпись ${i + 1} ${k}`, byKey[k], cap[k]);
      });
      // текст подписи: родной код собирает его из строки (\\n → перевод строки, \\x → x) и копирует strcpy (трасса CPY)
      const texts: string[] = [];
      for (const [k, v] of tr.slice(s + 1, e)) if (k === 'CPY') texts.push(v);
      c.eq('текстов подписей (strcpy)', texts.length, rd.captions.length);
      rd.captions.forEach((cap, i) => { if (texts[i] !== undefined) c.eq(`подпись ${i + 1} текст`, JSON.stringify(texts[i]), JSON.stringify(cap.text)); });
      if (!c.errs.length) c.bytes += nat.reduce((s2, l) => s2 + l.longs.length * 4, 0) + texts.reduce((s2, t) => s2 + t.length, 0);
    } },
    mapanim: { fn: 'theocracy.real 0x814e3d0 → cMapAnim 0x814d2d0 (cFile::Read)', way: 'харнесс', check(f, d, c) {
      const a = parseMapAnim(readGameFile(f));
      const ex = new Set(text(d.get('excluded')).split('\n').filter(Boolean));
      const kept = a.entries.filter(e => !ex.has(e.path.slice(13, -4)));
      c.str('анимации (путь x y u8 режим пауза)', text(d.get('anims')), kept.map(e => `${e.path} ${e.x} ${e.y} ${e.unknown1} ${e.startMode} ${e.pause}\n`).join(''));
    } },
    map: { fn: 'theocracy.real cMap::SetupMap 0x8077ad0 (сетка клеток)', way: 'харнесс', check(f, d, c) {
      const m = parseMap(readGameFile(f));
      c.eq('W (+0x40044)', u32(d.get('w')), m.width - 1);
      c.eq('H (+0x40048)', u32(d.get('h')), m.height);
      c.bin('клетки +0x40040 (по 15 байт)', d.get('cells'), mapEngineCells(m));
    } },
    savestate: { fn: 'theocracy.real LoadGame 0x81a07f0 (заголовок 0x48 байт, «theosg42»)', way: 'харнесс+трасса', check(f, _d, c) {
      // в харнессе мира нет: LoadGame проходит заголовок и падает дальше в загрузке мира — сверяем заголовок;
      // весь поток — по живой игре (liveSavestate)
      const bytes = readGameFile(f);
      const reads = readReads(join(dumpDir(), 'savestate', `${f}.bin.reads`)).filter(r => r.name === f);
      const first = reads[0];
      if (!first) { c.errs.push('нет чтений файла'); return; }
      c.eq('первое чтение: позиция', first.off, 0); c.eq('первое чтение: байт', first.ret, 72);
      c.bin('заголовок: title[64] + «theosg42»', first.bytes, bytes.subarray(0, 72));
      const fatal = traceLines(readTrace(f)).find(([k]) => k === 'FATAL');
      if (fatal) c.errs.push(`Fatal: ${fatal[1]}`);
      c.eq('проверка заголовка пройдена (дальше идут чтения потока)', reads.length > 1, true);
    } },
    numtable: { fn: 'theocracy.real 0x82143f0 + 0x8214ac0 (CountLines, ReadLine, strtok « » + strtol ×5)', way: 'харнесс', check(f, d, c) {
      const t = parseNumTable(readGameFile(f));
      // родной разбор: CountLines+1 раз ReadLine (последняя строка без \n тоже читается); строки, начинающиеся с \0, « »,
      // «#», \t, пропускаются; строка короче 5 чисел — конец разбора
      const lines = textLines(t.data).map(l => l.text);
      const exp: number[][] = [];
      for (const l of lines) {
        if (!l.length || l[0] === ' ' || l[0] === '#' || l[0] === '\t') continue;
        const tok = l.split(' ').filter(Boolean).map(x => Number.parseInt(x, 10));
        if (tok.length < 5) break;
        exp.push(tok.slice(0, 5));
      }
      c.eq('записей (+0x28)', u32(d.get('count')), exp.length);
      const rec = d.get('records') ?? new Uint8Array(); const dv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
      exp.forEach((e, i) => {
        if (14 * i + 14 > rec.length) return;
        const nat = [dv.getUint8(14 * i + 8), dv.getUint8(14 * i + 13), dv.getInt32(14 * i, true), dv.getInt32(14 * i + 4, true), dv.getInt32(14 * i + 9, true)];
        const ts = [e[0] & 0xff, e[1] & 0xff, e[2], e[3], e[4]];
        c.eq(`запись ${i}`, nat.join(' '), ts.join(' '));
      });
      // все строки TS-разбора дошли до игры
      c.eq('строк с числами (TS) = записей игры', exp.length, t.rows.length);
      if (!c.errs.length) c.bytes += rec.length;
    } },
    'numtable-cfg': { fn: 'theocracy.real 0x8215130+0x8215300 (hero.cfg), 0x8214d60+0x8214ef0 (mitem.cfg) через cTextFile', way: 'харнесс+трасса (родной разбор — Fatal)', check(f, _d, c) {
      // ожидаемый родной результат — Fatal: файлы открытым текстом, cTextFile::OpenR их не принимает
      const tr = traceLines(readTraceOf('numtable-cfg', f));
      const fatal = tr.find(([k]) => k === 'FATAL');
      c.eq('родной разбор кончается Fatal', fatal?.[1], `Unknown textfile format! ${f}`);
      c.notes.push('игра этот файл прочесть не может (открытый текст через cTextFile → Fatal); загрузчик TS читает его как открытый текст');
    } },
    'dsc-forms': { fn: 'theocracy.real cBattleFormations 0x8054bb0 (ReadLine, sscanf «>%d», 11×11 символов)', way: 'харнесс', check(f, d, c) {
      const t = parseDsc(readGameFile(f));
      if (t.kind !== 'forms') { c.errs.push('не forms'); return; }
      const exp = new Uint8Array(13 * 121);
      // в памяти — по столбцам: символ k строки r файла → this[id·121 + k·11 + r]
      for (const fm of t.formations) fm.grid.forEach((row, r) => { for (let k = 0; k < 11; k++) exp[fm.id * 121 + k * 11 + r] = row.charCodeAt(k); });
      c.bin('формации this[id·121 + столбец·11 + строка]', d.get('grid'), exp);
    } },
  };
}
const readTraceOf = (fmt: string, f: string) => { const p = join(dumpDir(), fmt, `${f}.bin.trace`); return existsSync(p) ? new Uint8Array(readFileSync(p)) : undefined; };
const readTrace = (f: string) => readTraceOf('savestate', f);

/** Двоичная трасса cFile::Read (харнесс h.c): имя, позиция до чтения, запрошено, прочитано, адрес возврата, байты. */
export interface NativeRead { name: string; off: number; req: number; ret: number; caller: number; dst: number; bytes: Uint8Array }
export function readReads(p: string): NativeRead[] {
  if (!existsSync(p)) return [];
  const b = readFileSync(p); const d = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const out: NativeRead[] = []; let i = 0;
  while (i + 4 <= d.length) {
    const l = dv.getUint32(i, true); i += 4;
    const name = latin1(d.subarray(i, i + l)); i += l;
    const off = dv.getUint32(i, true), req = dv.getUint32(i + 4, true), ret = dv.getUint32(i + 8, true), caller = dv.getUint32(i + 12, true), dst = dv.getUint32(i + 16, true); i += 20;
    const n = ret === 0xffffffff ? 0 : ret;
    out.push({ name, off, req, ret, caller, dst, bytes: d.subarray(i, i + n) }); i += n;
  }
  return out;
}

/** Плоский список секций дерева разбора (для подписей). */
function flatSections(xs: Section[], path = '', out: { name: string; offset: number; length: number; count?: number }[] = []) {
  for (const x of xs) { const n = path ? `${path}/${x.name}` : x.name; out.push({ name: n, offset: x.offset, length: x.length, count: x.count }); if (x.children) flatSections(x.children, n, out); }
  return out;
}

/**
 * Сверка потока сохранения: родные чтения LoadGame ↔ листовые поля разбора TS.
 * (а) родные чтения идут подряд с 0 до конца файла; каждая граница родного чтения — граница поля TS, т. е. каждое родное
 *     чтение = ровно одно поле TS или группа подряд идущих полей, и ни одно поле TS не пересекает границу родного чтения;
 * (б) байты родных чтений = байты файла;
 * (в) каждая секция TS со счётчиком записей (массивы/коллекции) начинается и кончается на границе родного чтения.
 */
export function compareSaveStream(bytes: Uint8Array, reads: NativeRead[], c: Check): string {
  const r = new ByteReader(bytes); r.log = [];
  const st = readSaveState(r);
  const ts = new Set<number>(); let at = 0;
  for (let i = 0; i < r.log.length; i += 2) {
    if (r.log[i] !== at) { c.errs.push(`TS: поле с 0x${r.log[i].toString(16)} не встык (ожидалось 0x${at.toString(16)})`); break; }
    ts.add(at); at += r.log[i + 1];
  }
  ts.add(at);
  const nat = new Set<number>(); let pos = 0, bad = 0;
  for (const x of reads) {
    if (x.off !== pos) { c.errs.push(`родное чтение с 0x${x.off.toString(16)}, ожидалось 0x${pos.toString(16)}`); break; }
    if (firstDiff(x.bytes, bytes.subarray(x.off, x.off + x.ret))) { c.errs.push(`байты родного чтения @0x${x.off.toString(16)} ≠ файлу`); break; }
    nat.add(pos); pos += x.ret;
  }
  nat.add(pos);
  c.eq('родные чтения покрывают файл (байт)', pos, bytes.length);
  const secs = flatSections(st.sections);
  const where = (o: number) => secs.filter(s => s.offset <= o && o < s.offset + s.length).at(-1)?.name ?? '?';
  for (const b of nat) if (!ts.has(b)) { if (bad++ < 5) c.errs.push(`граница родного чтения 0x${b.toString(16)} внутри поля TS (${where(b)})`); }
  if (bad > 5) c.errs.push(`… всего ${bad} границ родных чтений внутри полей TS`);
  const counted = secs.filter(s => s.count !== undefined);
  let cb = 0;
  for (const s of counted) for (const o of [s.offset, s.offset + s.length]) if (!nat.has(o)) { if (cb++ < 3) c.errs.push(`секция со счётчиком ${s.name} (count ${s.count}): граница 0x${o.toString(16)} не на границе родного чтения`); }
  if (!c.errs.length) c.bytes += pos;
  const tsFields = r.log.length / 2;
  return `родных чтений ${reads.length}, полей TS ${tsFields}, границ родных чтений ${nat.size} — все на границах полей TS; ` +
    `секций со счётчиком ${counted.length} (из ${secs.length} секций дерева) — на границах родных чтений; байт ${pos}`;
}

/** Живой прогон (pathlist): трасса OPEN/LINE из настоящей игры. */
function livePathlist(): Level2Row[] {
  const p = join(liveDir(), 'prophecy', 'tutorial.trace');
  const files = prophecyFiles().filter(f => lookup(f)?.format === 'pathlist');
  const fn = 'cTextFile::OpenR/ReadLine в живой игре (кто читает — ❓, вызывается из обучения Prophecy)';
  if (!existsSync(p)) return files.map(file => ({ format: 'pathlist', file, way: 'живая игра (трасса)', fn, ok: false, bytes: 0, note: `нет трассы ${p}` }));
  const tr = traceLines(new Uint8Array(readFileSync(p)));
  return files.map(file => {
    const c = new Check();
    const s = tr.findIndex(([k, v]) => k === 'OPEN' && v === file);
    if (s < 0) c.errs.push('файл не открыт в живом прогоне');
    else {
      let e = tr.findIndex(([k], i) => i > s && k === 'OPEN'); if (e < 0) e = tr.length;
      const nat = tr.slice(s + 1, e).filter(([k]) => k === 'LINE').map(([, v]) => v.trim()).filter(Boolean);
      const ts = parsePathList(readGameFile(file)).paths;
      c.str('пути (строки ReadLine)', nat.join('\n'), ts.join('\n'));
    }
    return { format: 'pathlist', file, way: 'живая игра (трасса)' as Way, fn, ok: !c.errs.length, bytes: c.bytes, note: c.errs.slice(0, 3).join('; ') || 'пути совпали' };
  });
}

/** Живые прогоны: LoadGame настоящей игры — старт Prophecy (campaign/init.dat) и загрузка сохранений .tsg (menu load --saves). */
export const LIVE_LOADS: { id: string; file: string; source: string }[] = [
  { id: 'prophecy', file: 'data/campaign/init.dat', source: 'старт Prophecy' },
  { id: 'load-a', file: 'save/save00.tsg', source: '0-oracle saves/prophecy-1419-07-08' },
  { id: 'load-b', file: 'save/save00.tsg', source: '0-oracle runs/check-files-230814-1' },
  { id: 'load-c', file: 'save/save00.tsg', source: '0-oracle runs/check-frames-231144' },
];
/** Снимок памяти после LoadGame (h.c, puts «Loading OK»): по адресу назначения каждого чтения — n байт или «не читается». */
export interface Snap { dst: number; n: number; bytes?: Uint8Array }
export function readSnaps(p: string): Snap[] {
  if (!existsSync(p)) return [];
  const b = readFileSync(p); const d = new Uint8Array(b.buffer, b.byteOffset, b.byteLength); const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const out: Snap[] = []; let i = 0;
  while (i + 12 <= d.length) {
    const dst = dv.getUint32(i, true), n = dv.getUint32(i + 4, true), ok = dv.getUint32(i + 8, true); i += 12;
    out.push({ dst, n, bytes: ok ? d.subarray(i, i + n) : undefined }); if (ok) i += n;
  }
  return out;
}

export interface SnapStats { bytes: number; equal: number; bySection: Map<string, [number, number]>; byCaller: Map<number, [number, string]>; counted: number; countFound: number; countInMemory: number; keyCounts: string[] }
/**
 * Значения в памяти после загрузки: родной Read положил байты поля TS по адресу dst; после LoadGame там должно лежать
 * то же значение, если игра его не пересчитала/не перезаписала (временные буферы на стеке — перезаписываются).
 * Счётчики записей: для каждой секции TS со счётчиком — значение в памяти по адресу родного чтения счётчика.
 */
export function compareSnapshot(bytes: Uint8Array, reads: NativeRead[], snaps: (Snap | undefined)[]): SnapStats {
  const r = new ByteReader(bytes); const st = readSaveState(r);
  const secs = flatSections(st.sections);
  const top = (o: number) => { const x = secs.filter(s => s.offset <= o && o < s.offset + s.length); return (x.at(-1)?.name ?? '?').split('/').slice(0, 2).join('/'); };
  const res: SnapStats = { bytes: 0, equal: 0, bySection: new Map(), byCaller: new Map(), counted: 0, countFound: 0, countInMemory: 0, keyCounts: [] };
  const byOff = new Map<number, number>(); reads.forEach((x, i) => byOff.set(x.off, i));
  reads.forEach((x, i) => {
    const sn = snaps[i]; if (!x.ret || x.ret === 0xffffffff) return;
    let eq = 0;
    if (sn?.bytes) for (let k = 0; k < x.ret; k++) if (sn.bytes[k] === x.bytes[k]) eq++;
    res.bytes += x.ret; res.equal += eq;
    const t = top(x.off); const a = res.bySection.get(t) ?? [0, 0]; a[0] += x.ret; a[1] += eq; res.bySection.set(t, a);
    if (eq < x.ret) { const b = res.byCaller.get(x.caller) ?? [0, t]; b[0] += x.ret - eq; res.byCaller.set(x.caller, b); }
  });
  const val = (b: Uint8Array) => b.reduce((v, x, k) => v + x * 2 ** (8 * k), 0);
  for (const s of secs) {
    if (s.count === undefined) continue;
    res.counted++;
    // поле-счётчик: чтение ≤4 байт прямо перед секцией или первым в ней, со значением = count
    let i = -1;
    for (const cand of [byOff.get(s.offset), ...reads.map((x, j) => (x.off + x.ret === s.offset ? j : -1)).filter(j => j >= 0).slice(0, 1)])
      if (cand !== undefined && cand >= 0 && reads[cand].ret <= 4 && val(reads[cand].bytes) === s.count) { i = cand; break; }
    if (i < 0) continue;
    res.countFound++;
    const sn = snaps[i];
    const mem = sn?.bytes ? val(sn.bytes) : NaN;
    if (mem === s.count) res.countInMemory++;
    if (/^realm\.(provinces|realmUnits|roads|crosses)$/.test(s.name)) res.keyCounts.push(`${s.name.slice(6)} ${s.count} (в памяти ${Number.isNaN(mem) ? '—' : mem})`);
  }
  return res;
}

function liveSavestate(): Level2Row[] {
  return LIVE_LOADS.map(L => {
    const row: Level2Row = { format: 'savestate', file: `${L.file} (живая игра: ${L.source})`, way: 'живая игра (трасса)', fn: 'theocracy.real LoadGame 0x81a07f0 → cGameInfo 0x817b610 (поток)', ok: false, bytes: 0, note: '' };
    const dir = join(liveDir(), L.id);
    const raw = readReads(join(dir, 'reads.bin'));
    const all = raw.filter(x => x.name === L.file);
    // до загрузки окно выбора слота читает из файла только title (64 байта); сама загрузка — последний сеанс с чтения 0x48 байт с 0
    let k = all.length - 1; while (k >= 0 && !(all[k].off === 0 && all[k].ret === 72)) k--;
    const reads = k >= 0 ? all.slice(k) : all;
    const before = k > 0 ? `; до загрузки — ${k} чтений заголовка окном выбора слота` : '';
    if (!reads.length) return { ...row, note: `нет трассы чтений ${join(dir, 'reads.bin')}` };
    const fp = L.id === 'prophecy' ? null : join(dir, 'save00.tsg');
    const bytes = fp ? (existsSync(fp) ? new Uint8Array(readFileSync(fp)) : new Uint8Array()) : readGameFile(L.file);
    const c = new Check();
    let summary = '';
    try { summary = compareSaveStream(bytes, reads, c); } catch (e) { c.errs.push(`разбор TS: ${e instanceof Error ? e.message : String(e)}`); }
    // значения в памяти после загрузки
    const allNamed = raw.filter(x => x.ret && x.ret !== 0xffffffff);
    const snapsAll = readSnaps(join(dir, 'raw', 'snap.bin'));
    if (snapsAll.length && snapsAll.length === allNamed.length) {
      const idx = new Map(allNamed.map((x, j) => [x, j]));
      const sn = reads.map(x => { const j = idx.get(x); return j === undefined ? undefined : snapsAll[j]; });
      const st = compareSnapshot(bytes, reads, sn);
      SNAPS.set(L.id, st);
      summary += `; память по адресам родных чтений после загрузки: ${st.equal} из ${st.bytes} байт = байтам полей TS (${(100 * st.equal / st.bytes).toFixed(1)} %)`;
    } else c.errs.push(`снимок памяти: ${snapsAll.length} записей при ${allNamed.length} чтениях`);
    const log = existsSync(join(dir, 'loading.txt')) ? readFileSync(join(dir, 'loading.txt'), 'utf8') : '';
    c.eq('в журнале игры «Loading OK»', /Loading OK/.test(log), true);
    // мир в памяти после загрузки: число элементов коллекций Realm (h.c, puts «Loading OK») ↔ count коллекций TS
    const m = /level2: realm ok provinces=(\d+) realmUnits=(\d+) roads=(\d+) crosses=(\d+)/.exec(log);
    if (!m) c.errs.push('нет строки «level2: realm ok …» (коллекции мира после загрузки)');
    else {
      const g = parseSaveState(bytes).game.realm;
      const ts = [g.provinces.count, g.realmUnits.count, g.roads.count, g.crosses.count];
      ['провинций', 'отрядов на карте', 'дорог', 'перекрёстков/городов'].forEach((n, k) => c.eq(`${n} в памяти мира`, Number(m[k + 1]), ts[k]));
      summary += `; в памяти мира после загрузки: провинций ${m[1]}, отрядов ${m[2]}, дорог ${m[3]}, перекрёстков/городов ${m[4]} — как count TS`;
    }
    return { ...row, ok: !c.errs.length, bytes: c.bytes, note: (c.errs.slice(0, 6).join('; ') || summary) + before };
  });
}

/** Трасса обращений родного кода к буферу .map (h.c, L2_MAPACC): по загрузке — имя, размер, [смещение, EIP]… */
export interface MapLoad { size: number; caller: number; acc: [number, number][] }
export function readMapAcc(p: string): Map<string, MapLoad[]> {
  const m = new Map<string, MapLoad[]>();
  if (!existsSync(p)) return m;
  const b = readFileSync(p); const d = new Uint8Array(b.buffer, b.byteOffset, b.byteLength); const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let i = 0; let cur: MapLoad | undefined;
  while (i + 4 <= d.length) {
    const a = dv.getUint32(i, true); i += 4;
    if (a === 0xffffffff) {
      const l = dv.getUint32(i, true); const name = latin1(d.subarray(i + 4, i + 4 + l)); i += 4 + l;
      const size = dv.getUint32(i, true), caller = dv.getUint32(i + 4, true); i += 8;
      cur = { size, caller, acc: [] }; m.set(name, [...(m.get(name) ?? []), cur]);
    } else { const e = dv.getUint32(i, true); i += 4; cur?.acc.push([a, e]); }
  }
  return m;
}

/** Метки листовых полей .map после сетки (по раскладке readMap). */
function mapFieldLabels(bytes: Uint8Array, m: ReturnType<typeof parseMap>): Map<number, string> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offExtra = dv.getUint32(8, true), offChains = dv.getUint32(12, true), offObjects = dv.getUint32(16, true);
  const L = new Map<number, string>();
  L.set(offExtra, 'extra');
  L.set(offObjects, 'objects.count');
  const OBJ: [number, string][] = [[0, 'type'], [2, 'unknown2'], [3, 'x'], [7, 'y'], [11, 'flagB'], [12, 'unknown12'], [13, 'flagD'], [14, 'unknown14'], [15, 'param']];
  m.objects.forEach((_, i) => { for (const [o, n] of OBJ) L.set(offObjects + 4 + 17 * i + o, `object.${n}`); });
  const LINK: [number, string][] = [[0, 'flags'], [1, 'type'], [2, 'unknown2'], [3, 'x'], [5, 'y'], [7, 'f7'], [8, 'f8'], [9, 'f9']];
  let p = offChains;
  if (!m.chains.length) L.set(p, 'chains.empty');
  for (const ch of m.chains) for (const [k, l] of [ch.head, ...ch.links].entries()) { void l; for (const [o, n] of LINK) L.set(p + o, `${k ? 'link' : 'head'}.${n}`); p += 10; }
  L.set(bytes.length - 4, 'tail');
  return L;
}

/** .map в живой игре: обращения cProvince::LoadFull к блокам после сетки ↔ поля TS. */
function liveMapAccess(): Level2Row[] {
  const files = prophecyFiles().filter(f => lookup(f)?.format === 'map');
  const acc = readMapAcc(join(liveDir(), 'prophecy', 'mapacc.bin'));
  const fn = 'theocracy.real cProvince::LoadFull 0x81d6a90 (буфер cFile::Load; обращения — по защите страниц)';
  const total = new Map<string, [number, number]>();
  const rows = files.map(file => {
    const row: Level2Row = { format: 'map', file: `${file} (живая игра: объекты и цепочки)`, way: 'живая игра (трасса)', fn, ok: false, bytes: 0, note: '' };
    const loads = acc.get(file); if (!loads?.length) return { ...row, note: 'нет трассы обращений' };
    const bytes = readGameFile(file); const c = new Check();
    for (const l of loads) c.eq('размер файла', l.size, bytes.length);
    const a = { acc: loads.flatMap(l => l.acc) };   // все загрузки файла (LoadFull, SetupMap, …) вместе
    const callers = [...new Set(loads.map(l => '0x' + l.caller.toString(16)))].join(',');
    const r = new ByteReader(bytes); r.log = []; const m = readMap(r);
    const offExtra = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true);
    const starts = new Set<number>(); for (let i = 0; i < r.log.length; i += 2) if (r.log[i] >= offExtra) starts.add(r.log[i]);
    const labels = mapFieldLabels(bytes, m);
    const seen = new Set<number>(); let bad = 0;
    for (const [o] of a.acc) {
      if (o < offExtra) continue;
      if (!starts.has(o)) { if (bad++ < 3) c.errs.push(`обращение к 0x${o.toString(16)} внутри поля TS`); continue; }
      seen.add(o);
    }
    const per = new Map<string, [number, number]>();
    for (const o of starts) { const l = labels.get(o) ?? '?'; const x = per.get(l) ?? [0, 0]; x[0]++; if (seen.has(o)) x[1]++; per.set(l, x); }
    for (const [l, x] of per) { const t = total.get(l) ?? [0, 0]; t[0] += x[0]; t[1] += x[1]; total.set(l, t); }
    const typesRead = per.get('object.type')?.[1] ?? 0;
    c.eq('объектов, у которых игра прочла тип (= count TS)', typesRead, m.objects.length);
    if (!c.errs.length) c.bytes += [...seen].length;
    const readL = [...per].filter(([, x]) => x[1]).map(([l, x]) => `${l} ${x[1]}/${x[0]}`).join(', ');
    return { ...row, ok: !c.errs.length, bytes: c.bytes, note: c.errs.join('; ') || `загрузок ${loads.length} (возврат ${callers}); объектов ${m.objects.length}, цепочек ${m.chains.length}; читает: ${readL || '—'}` };
  });
  MAPACC_TOTAL.clear(); for (const [k, v] of total) MAPACC_TOTAL.set(k, v);
  return rows;
}
/** Сводка по меткам полей .map: [полей TS, прочитано игрой] — для level2.md. */
export const MAPACC_TOTAL = new Map<string, [number, number]>();

/** Форматы, сверенные частично (подробно — level2.md, «Сверено частично»). */
export const PARTIAL: Record<string, string> = {
  map: 'частично: после сетки игра в Prophecy читает только count, тип и x/y ворот; extra, прочие поля объектов, цепочки, хвост не читает',
  savestate: 'частично: поток — границы и байты целиком, память после загрузки — 95 %; смысл 87 % полей неизвестен',
  sdb: 'частично: флаги записей, ключей которых нет в коде, не сверены (игра их не запрашивает)',
  tdanim: 'частично: диапазоны tablejo3..5 игра не использует',
  'dsc-tribe': 'частично: значения, но не их места в объекте племени',
  sprite: 'почти полностью: 3 кадра (exhausted ×2, ownFlagsDiffer ×1) — вывод блиттера не сравнивался',
};

/** Файлы, у которых родной разбор не даёт результата для сверки (исключения): подтверждено харнессом. */
export const EXCEPTIONS: { file: string; format: string; confirmed: boolean; reason: string }[] = [];

/** Статистика снимков памяти по живым загрузкам (для level2.md). */
export const SNAPS = new Map<string, SnapStats>();

export function hasDumps(): boolean { return existsSync(join(dumpDir(), 'status.txt')); }

export function level2All(): Level2Row[] {
  if (!hasDumps()) throw new Error(HOWTO_LEVEL2);
  const checks = buildChecks();
  const status = new Map<string, string>();
  for (const l of readFileSync(join(dumpDir(), 'status.txt'), 'utf8').split('\n').filter(Boolean)) { const [fm, fl, code] = l.split(' '); status.set(`${fm} ${fl}`, code); }
  const rows: Level2Row[] = [];
  EXCEPTIONS.length = 0;
  for (const j of level2Jobs()) {
    const ch = checks[j.format];
    const reg = lookup(j.file)?.format;
    const fmtName = j.format === 'text' && (reg === 'numtable' || reg === 'dsc-forms') ? `${reg} (контейнер)` : j.format === 'numtable-cfg' ? 'numtable-cfg' : j.format;
    const row: Level2Row = { format: fmtName, file: j.file, way: ch.way, fn: ch.fn, ok: false, bytes: 0, note: '' };
    const code = status.get(`${j.format} ${j.file}`);
    const p = join(dumpDir(), j.format, `${j.file}.bin`);
    // savestate: процесс харнесса падает дальше в загрузке мира (мира нет) — это ожидаемо, трасса пишется сразу
    if (code === undefined || (code !== '0' && j.format !== 'savestate' && j.format !== 'numtable-cfg')) { row.note = `харнесс: ${code === undefined ? 'нет задания в status.txt' : `код ${code}`}`; rows.push(row); continue; }
    try {
      const c = new Check();
      ch.check(j.file, existsSync(p) ? readDump(p) : new Map(), c);
      row.ok = c.errs.length === 0; row.bytes = c.bytes;
      row.note = [...c.errs.slice(0, 3), ...(c.errs.length > 3 ? [`(+${c.errs.length - 3})`] : []), ...c.notes].join('; ');
      if (j.format === 'savestate' && code !== '0') row.note = (row.note ? row.note + '; ' : '') + `после заголовка харнесс падает в загрузке мира (код ${code}) — ожидаемо`;
    } catch (e) { row.note = `ошибка сверки: ${e instanceof Error ? e.message : String(e)}`; }
    if (j.format === 'numtable-cfg') { EXCEPTIONS.push({ file: j.file, format: 'numtable', confirmed: row.ok, reason: 'родной разбор открывает файл через cTextFile и падает с Fatal «Unknown textfile format!» (открытый текст) — игра файл не читает' }); continue; }
    rows.push(row);
    if (j.format === 'tdanim')   // один родной вызов грузит все четыре файла: tablejo2 (id и диапазоны), tablejo3..5 (id)
      for (const k of [3, 4, 5]) rows.push({ ...row, file: `data/tdanim/tablejo${k}.txt`, bytes: 0, note: (row.ok ? 'id строк совпали; ' : '') + 'в том же вызове, что tablejo2; диапазоны [from - to] tablejo3..5 игра читает, но не использует' });
  }
  rows.push(...livePathlist(), ...liveSavestate(), ...liveMapAccess());
  return rows;
}
