// Уровень 2: сверка загрузчиков TS с родной загрузкой оригинала, побайтно. Только node.
//
// Дампы родной загрузки делает харнесс stages/2-resources/src/harness/h.c (в процессе theocracy.real, внутри chroot
// эталона) — команда stages/2-resources/src/level2/make. Дамп: work/2-resources/level2/dump/<формат>/<путь>.bin —
// записи [u32 длина имени][имя][u32 длина][байты]; dump/status.txt — «формат путь код».
// Здесь: список заданий для харнесса (jobs) и сверка каждого дампа с результатом загрузчика TS.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative } from 'node:path';
import { lookup } from '../registry.ts';
import { gameDir, prophecyFiles, readGameFile } from './gamedata.ts';
import { gameLines, isRsa4096, readTextFile, textLines, latin1 } from '../formats/rsa4096.ts';
import { parseStrict } from '../reader.ts';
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
import { mapEngineCells, parseMap } from '../formats/map.ts';
import { parsePathList } from '../formats/textdoc.ts';

export const level2Dir = (): string => process.env.THEO_LEVEL2_DIR ?? join(homedir(), 'workspace/theocracy/work/2-resources/level2');
export const dumpDir = (): string => join(level2Dir(), 'dump');
export const liveDir = (): string => join(level2Dir(), 'live');

export const HOWTO_LEVEL2 = 'Дампов уровня 2 нет: их делает stages/2-resources/src/level2/make (харнесс в chroot эталона, под блокировкой этапа 0).';

/** Как получен родной результат. */
export type Way = 'харнесс' | 'харнесс+трасса' | 'живая игра (трасса)';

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

class Check {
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

export function level2Jobs(): Job[] {
  const P = prophecyByFormat(); const jobs: Job[] = [];
  const add = (format: string, files: string[], args?: (f: string) => string[]) => { for (const f of files) jobs.push({ format, file: f, args: args?.(f) }); };
  // контейнер RSA4096: все зашифрованные файлы Prophecy (родной cTextFile::Read + ReadLine)
  add('text', prophecyFiles().filter(p => p.startsWith('data/') && lookup(p)?.kind === 'loader' && isRsa4096(readGameFile(p))));
  // форматы, которых нет в Prophecy: родной разбор не вызвать без объекта миссии/формаций — сверяем контейнер RSA4096
  add('text', allData().filter(f => (lookup(f)?.format === 'numtable' || lookup(f)?.format === 'dsc-forms') && isRsa4096(readGameFile(f))));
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
  add('dsc-tribe', P.get('dsc-tribe') ?? []);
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
  return text(b).split('\n').filter(Boolean).map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1).replace(/\\n/g, '\n').replace(/\\\\/g, '\\')]; });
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
    sdb: { fn: 'cLocaleDataBase::Load / Read (libmvos 0x5f720 / 0x5f8b0)', way: 'харнесс', check(f, d, c) {
      c.eq('код Load', u32(d.get('rc')), 0);
      c.bin('буфер this+0x98', d.get('buffer'), sdbNativeBuffer(parseSdb(readGameFile(f))));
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
      if (!c.errs.length) c.bytes += nat.reduce((s2, l) => s2 + l.longs.length * 4, 0);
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
      const bytes = readGameFile(f);
      const tr = traceLines(readTrace(f));
      const reads = tr.filter(([k]) => k === 'READ').map(([, v]) => v.split(' '));
      const first = reads[0];
      if (!first) { c.errs.push('нет чтений файла в трассе'); return; }
      c.eq('первое чтение (байт)', first[1], '72');
      const hex = first[3] ?? '';
      const nat = Uint8Array.from(hex.match(/../g) ?? [], h => parseInt(h, 16));
      c.bin('заголовок: title[64] + «theosg42»', nat, bytes.subarray(0, 72));
      const fatal = tr.find(([k]) => k === 'FATAL');
      if (fatal) c.errs.push(`Fatal: ${fatal[1]}`);
      c.eq('проверка заголовка пройдена (дальше идут чтения потока)', reads.length > 1, true);
    } },
  };
}
const readTrace = (f: string) => { const p = join(dumpDir(), 'savestate', `${f}.bin.trace`); return existsSync(p) ? new Uint8Array(readFileSync(p)) : undefined; };

/** Живой прогон (pathlist): трасса OPEN/LINE из настоящей игры. */
function livePathlist(): Level2Row[] {
  const p = join(liveDir(), 'trace.txt');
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

/** Живой прогон: LoadGame настоящей игры при старте Prophecy читает init.dat целиком. */
function liveSavestate(): Level2Row[] {
  const file = 'data/campaign/init.dat', p = join(liveDir(), 'trace.txt');
  const row: Level2Row = { format: 'savestate', file: `${file} (живая игра)`, way: 'живая игра (трасса)', fn: 'theocracy.real LoadGame 0x81a07f0 → загрузка мира', ok: false, bytes: 0, note: '' };
  if (!existsSync(p)) return [{ ...row, note: `нет трассы ${p}` }];
  const c = new Check();
  const reads = traceLines(new Uint8Array(readFileSync(p))).filter(([k, v]) => k === 'READ' && v.startsWith(file + ' ')).map(([, v]) => v.split(' '));
  const bytes = readGameFile(file);
  const total = reads.reduce((s, r) => s + Number(r[2]), 0);
  c.eq('прочитано за загрузку (байт)', total, bytes.length);
  const nat = Uint8Array.from(reads[0]?.[3]?.match(/../g) ?? [], h => parseInt(h, 16));
  c.bin('заголовок', nat, bytes.subarray(0, 72));
  const log = existsSync(join(liveDir(), 'game.log')) ? readFileSync(join(liveDir(), 'game.log'), 'utf8') : '';
  c.eq('в журнале игры «Loading OK»', /Loading OK/.test(log), true);
  return [{ ...row, ok: !c.errs.length, bytes: c.bytes, note: c.errs.join('; ') || `игра прочитала файл целиком (${reads.length} чтений, ${total} байт), «Loading OK»` }];
}

export function hasDumps(): boolean { return existsSync(join(dumpDir(), 'status.txt')); }

export function level2All(): Level2Row[] {
  if (!hasDumps()) throw new Error(HOWTO_LEVEL2);
  const checks = buildChecks();
  const status = new Map<string, string>();
  for (const l of readFileSync(join(dumpDir(), 'status.txt'), 'utf8').split('\n').filter(Boolean)) { const [fm, fl, code] = l.split(' '); status.set(`${fm} ${fl}`, code); }
  const rows: Level2Row[] = [];
  for (const j of level2Jobs()) {
    const ch = checks[j.format];
    const reg = lookup(j.file)?.format;
    const fmtName = j.format === 'text' && (reg === 'numtable' || reg === 'dsc-forms') ? `${reg} (контейнер)` : j.format;
    const row: Level2Row = { format: fmtName, file: j.file, way: ch.way, fn: ch.fn, ok: false, bytes: 0, note: '' };
    const code = status.get(`${j.format} ${j.file}`);
    const p = join(dumpDir(), j.format, `${j.file}.bin`);
    // savestate: процесс харнесса падает дальше в загрузке мира (мира нет) — это ожидаемо, трасса пишется сразу
    if (code === undefined || (code !== '0' && j.format !== 'savestate')) { row.note = `харнесс: ${code === undefined ? 'нет задания в status.txt' : `код ${code}`}`; rows.push(row); continue; }
    try {
      const c = new Check();
      ch.check(j.file, existsSync(p) ? readDump(p) : new Map(), c);
      row.ok = c.errs.length === 0; row.bytes = c.bytes;
      row.note = [...c.errs.slice(0, 3), ...(c.errs.length > 3 ? [`(+${c.errs.length - 3})`] : []), ...c.notes].join('; ');
      if (j.format === 'savestate' && code !== '0') row.note = (row.note ? row.note + '; ' : '') + `после заголовка харнесс падает в загрузке мира (код ${code}) — ожидаемо`;
    } catch (e) { row.note = `ошибка сверки: ${e instanceof Error ? e.message : String(e)}`; }
    rows.push(row);
    if (j.format === 'tdanim')   // один родной вызов грузит все четыре файла: tablejo2 (id и диапазоны), tablejo3..5 (id)
      for (const k of [3, 4, 5]) rows.push({ ...row, file: `data/tdanim/tablejo${k}.txt`, bytes: 0, note: (row.ok ? 'id строк совпали; ' : '') + 'в том же вызове, что tablejo2; диапазоны [from - to] tablejo3..5 игра читает, но не использует' });
  }
  rows.push(...livePathlist(), ...liveSavestate());
  return rows;
}
