// Машинная таблица звука оригинала → stages/21-sound/out/sound-table.json.
//
// Запуск: node stages/21-sound/src/extract.ts   (Node 25, без зависимостей; THEO_ROOT — основной каталог, по умолчанию
// ~/workspace/theocracy). Всё выводится из кода и данных — руками набраны только смысловые подписи мест вызова
// (src/annotations.tsv: адрес → событие порта), они в выходе помечены источником «annotations.tsv».
//
// Входы (только `out/` других этапов и общие жирные файлы):
//   - бинарник theocracy.real (disc2/linux; sha256 — в stages/0-oracle/out/manifest-disc2.sha256): .data/.rodata;
//   - дизассемблер objdump этапа 4 (work/4-balance/theocracy.real.objdump; манифест — stages/4-balance/out);
//   - читаемый псевдокод этапа 4 (work/4-balance/readable/theocracy.real; stages/4-balance/out/readable);
//   - data/mananim/*.idx (столбец звука) через загрузчик этапа 2 (stages/2-resources/out/loaders);
//   - список wav (install/data/sounds) и список файлов, открытых эталоном в партии (stages/0-oracle/out/prophecy-files.txt).
//
// Что откуда (адреса — theocracy.real, 📖 по коду):
//   samples      — все вызовы cData_Sample::cData_Sample(<объект|new>, "data/sounds/…") в статических инициализаторах;
//   eventTable   — FUN_081a3d30: таблица событий DAT_08648280[32] (→ cAO DAT_08648300[32], FUN_081a2f70);
//   eventCalls   — вызовы обёрток FUN_081a3000/3030/3070/30b0/30e0/3110 (аргумент — `push $idx` перед `push $0x8648274`,
//                  с учётом переходов на общий вызов);
//   messages     — FUN_0806b1a0: сообщения панели (+8 звук «время не меняется», +0xc звук иначе, +4 интервал, +0x40 скорость);
//   men          — конструкторы cMan_X: массив сэмплов (.data, группы через 0) → cMan::cMan 0x8093df0; каста — по
//                  PTR_DAT_084c9ee0[каста] − 0x3c; приоритет касты — FUN_081bf190; кадры со звуком — .idx класса;
//   groups       — FUN_081a3150 (очередь со случайной паузой) и FUN_081a33f0 (случайный выбор): списки сэмплов;
//   ambient      — FUN_081ed430: петли по типу местности DAT_0865a8e0[t], случайные DAT_0865a720[t]; подсчёт типов
//                  клеток — FUN_081e8b00; громкость фона по умолчанию — FUN_0817b410;
//   spells       — конструкторы cSpell_X: 5 ячеек сэмплов + 5 флагов петли (cSpell::cSpell → FUN_08159380);
//                  фазы — вызовы SetPhase FUN_08158d30 (push $фаза);
//   buildings    — cBld_X: workSound = новый cAO(сэмпл) (поле +0x44); стройка — cBuilding+0x48 (epites2);
//   positional   — вызовы FUN_081a2900 (громкость по положению): делители .data 0x84c9752…0x84c975c и константы push;
//   ui           — cVOAButton::SetSample/SetSoundSrv, cVOSlider (PlayLoop), серверы DAT_084c9304/DAT_084c9308.

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseIdx } from '../../2-resources/out/loaders/src/formats/idx.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const STAGE = join(HERE, '..');
const REPO = join(STAGE, '..', '..');
const THEO = process.env.THEO_ROOT ?? join(process.env.HOME ?? '', 'workspace/theocracy');
const BIN = join(THEO, 'disc2/linux/theocracy.real');
const OBJDUMP = join(THEO, 'work/4-balance/theocracy.real.objdump');
const READABLE = join(THEO, 'work/4-balance/readable/theocracy.real');
const DATA = join(THEO, 'install/data');
const ORACLE_FILES = join(REPO, 'stages/0-oracle/out/prophecy-files.txt');
const ANNOT = join(HERE, 'annotations.tsv');
/** Куда писать выходы: по умолчанию out/ этапа; SOUND_OUT_DIR — другой каталог (тест «пересборка = файлы в git»). */
const OUT_DIR = process.env.SOUND_OUT_DIR ?? join(STAGE, 'out');
const OUT = join(OUT_DIR, 'sound-table.json');

const hex = (n: number) => '0x' + (n >>> 0).toString(16).padStart(8, '0');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const H = (s: string) => parseInt(s, 16);

// ------------------------------------------------------------------ бинарник: ELF32, секции
const bin = readFileSync(BIN);
interface Sect { name: string; va: number; off: number; size: number }
function sections(): Sect[] {
  const shoff = bin.readUInt32LE(0x20), shentsize = bin.readUInt16LE(0x2e), shnum = bin.readUInt16LE(0x30), shstrndx = bin.readUInt16LE(0x32);
  const sh = (i: number) => { const o = shoff + i * shentsize; return { nameOff: bin.readUInt32LE(o), type: bin.readUInt32LE(o + 4), va: bin.readUInt32LE(o + 12), off: bin.readUInt32LE(o + 16), size: bin.readUInt32LE(o + 20) }; };
  const strtab = sh(shstrndx);
  const res: Sect[] = [];
  for (let i = 0; i < shnum; i++) {
    const s = sh(i);
    let e = strtab.off + s.nameOff; while (bin[e]) e++;
    res.push({ name: bin.toString('latin1', strtab.off + s.nameOff, e), va: s.va, off: s.off, size: s.size });
  }
  return res;
}
const SECTS = sections().filter(s => s.va && s.name !== '.bss');
const BSS = sections().find(s => s.name === '.bss')!;
function u32(va: number): number {
  for (const s of SECTS) if (va >= s.va && va + 4 <= s.va + s.size) return bin.readUInt32LE(s.off + va - s.va);
  if (va >= BSS.va && va < BSS.va + BSS.size) return 0;
  throw new Error('адрес вне секций ' + hex(va));
}
const s16 = (va: number) => { const w = u32(va & ~3) ; const sh = (va & 3) * 8; const v = (sh <= 16 ? w >>> sh : (w >>> sh) | (u32((va & ~3) + 4) << (32 - sh))) & 0xffff; return v >= 0x8000 ? v - 0x10000 : v; };
const u8 = (va: number) => (u32(va & ~3) >>> ((va & 3) * 8)) & 0xff;
const isData = (va: number) => SECTS.some(s => s.name === '.data' && va >= s.va && va < s.va + s.size);

// ------------------------------------------------------------------ читаемый псевдокод: функции
interface Fn { addr: number; name: string; file: string; line: number; text: string }
const FNS: Fn[] = [];
function walk(d: string): string[] { return readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
for (const p of walk(READABLE).filter(p => p.endsWith('.c')).sort()) {
  const lines = readFileSync(p, 'latin1').split('\n'), rel = relative(READABLE, p);
  let cur: Fn | null = null;
  for (let i = 0; i < lines.length; i++) {
    const m = /^\/\/ @ ([0-9a-f]{8})/.exec(lines[i]);
    if (m) { cur = { addr: H(m[1]), name: lines[i - 1].slice(3).trim(), file: rel, line: i + 1, text: '' }; FNS.push(cur); continue; }
    if (cur) cur.text += lines[i] + '\n';
  }
}
FNS.sort((a, b) => a.addr - b.addr);
const FA = FNS.map(f => f.addr);
function fnAt(a: number): Fn { let lo = 0, hi = FA.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (FA[m] <= a) lo = m; else hi = m - 1; } return FNS[lo]; }
const fnByAddr = (a: number) => FNS.find(f => f.addr === a)!;
const where = (a: number) => { const f = fnAt(a); return `${hex(a)} ${f.name} (${f.file}:${f.line})`; };
const fnSrc = (f: Fn) => `${hex(f.addr)} ${f.name} (${f.file}:${f.line})`;

// ------------------------------------------------------------------ objdump
const OA: number[] = [], OL: string[] = [];
for (const l of readFileSync(OBJDUMP, 'latin1').split('\n')) {
  const m = /^\s*([0-9a-f]+):\t/.exec(l);
  if (m) { OA.push(H(m[1])); OL.push(l); }
}
const jumpsTo = new Map<number, number[]>();
OL.forEach((l, i) => { const m = /\tj\w+\s+([0-9a-f]+) /.exec(l); if (m) { const t = H(m[1]); (jumpsTo.get(t) ?? jumpsTo.set(t, []).get(t)!).push(i); } });
const callsTo = (target: number) => OL.flatMap((l, i) => (new RegExp(`\\tcall\\s+${target.toString(16)} `).test(l) ? [i] : []));
/** `push $imm` перед инструкцией i (через mov/lea; до первого push/перехода/вызова). */
function immBefore(i: number): number | null { return immAt(i)?.v ?? null; }
/** То же с адресом самой инструкции push (источник значения ветки). */
function immAt(i: number): { v: number; at: number } | null {
  for (let k = i - 1; k > i - 4; k--) {
    const m = /\tpush\s+\$0x([0-9a-f]+)$/.exec(OL[k]); if (m) return { v: H(m[1]), at: OA[k] };
    if (/\t(push|call|j\w+|ret)/.test(OL[k])) return null;
  }
  return null;
}
/** Аргументы push перед вызовом в строке i (в порядке аргументов: первый — последний push). */
function pushArgs(i: number, n: number): string[] {
  const a: string[] = [];
  for (let k = i - 1; k > i - 40 && a.length < n; k--) {
    if (/\tcall\s/.test(OL[k])) break;
    const m = /\tpush\s+(\S+)$/.exec(OL[k]); if (m) a.push(m[1]);
  }
  return a;
}

// ------------------------------------------------------------------ 1. сэмплы
interface Sample { file: string; holder: string; kind: 'obj' | 'ptr'; init: string }
const samples: Sample[] = [];
for (const f of FNS) {
  for (const m of f.text.matchAll(/(?:_?DAT_([0-9a-f]{8}) = )?cData_Sample::cData_Sample\((&DAT_[0-9a-f]{8}|\w+),"(data\/sounds\/[^"]+)"\)/g)) {
    const obj = m[2].startsWith('&');
    samples.push({ file: m[3].replace(/^data\//, ''), holder: hex(H(obj ? m[2].slice(5) : m[1])), kind: obj ? 'obj' : 'ptr', init: fnSrc(f) });
  }
}
/** Значение «сэмпл» по адресу объекта (obj) или переменной-указателю (ptr). */
const byObj = new Map(samples.filter(s => s.kind === 'obj').map(s => [H(s.holder), s.file]));
const byPtr = new Map(samples.filter(s => s.kind === 'ptr').map(s => [H(s.holder), s.file]));
/** Ячейка, заполняемая кодом: `DAT_x = cData_Sample(..)` / `_DAT_x = &DAT_obj` / `DAT_x = 0`. */
function cellsFromCode(text: string): Map<number, string | null> {
  const r = new Map<number, string | null>();
  for (const m of text.matchAll(/^\s*_?DAT_([0-9a-f]{8}) = (?:cData_Sample::cData_Sample\(\w+,"data\/(sounds\/[^"]+)"\)|&DAT_([0-9a-f]{8})|(0));/gm)) {
    r.set(H(m[1]), m[2] ?? (m[3] ? byObj.get(H(m[3])) ?? null : null));
  }
  return r;
}
/** Список сэмплов из .data (указатели на объекты, до 0). */
function dataList(va: number, max = 64): string[] { const r: string[] = []; for (let i = 0; i < max; i++) { const w = u32(va + 4 * i); if (!w) break; r.push(byObj.get(w) ?? hex(w)); } return r; }

// ------------------------------------------------------------------ 2. таблица событий (FUN_081a3d30)
const evInit = fnByAddr(0x081a3d30);
const EV_BASE = 0x08648280;
const evCells = cellsFromCode(evInit.text);
const eventTable = Array.from({ length: 32 }, (_, i) => ({ index: i, file: evCells.get(EV_BASE + 4 * i) ?? null, src: `${fnSrc(evInit)} DAT_${(EV_BASE + 4 * i).toString(16)}` }));

// ------------------------------------------------------------------ 3. вызовы обёрток таблицы событий
const WRAP: Record<number, { op: string; fn: Fn }> = {};
for (const [a, op] of [[0x081a3000, 'play'], [0x081a3030, 'playVolume'], [0x081a3070, 'playLoopVolume'], [0x081a30b0, 'stop'], [0x081a30e0, 'setVolume'], [0x081a3110, 'isPlaying']] as const) WRAP[a] = { op, fn: fnByAddr(a) };
/** sources — откуда номер по каждой ветке (адрес `push $imm`): на него можно поставить свою подпись (annotations.tsv), если
 *  ветки одного вызова — разные события (cDragon::vslot2 0x08178d3c: громкость 0x1d в show, 0x1f в hide/die). */
interface EvCall { push: string; call: string; op: string; indices: number[]; variable: boolean; files: (string | null)[]; where: string; sources: { index: number; at: string }[] }
const eventCalls: EvCall[] = [];
OL.forEach((l, i) => {
  if (!/\tpush\s+\$0x8648274$/.test(l)) return;
  let c = i + 1; while (c < i + 4 && !/\tcall\s/.test(OL[c])) c++;
  const tgt = H(/call\s+([0-9a-f]+)/.exec(OL[c])![1]);
  if (!WRAP[tgt]) return;
  const vals = new Set<number | null>();
  const src: { v: number; at: number }[] = [];
  const add = (r: { v: number; at: number } | null) => { vals.add(r?.v ?? null); if (r) src.push(r); };
  if (!/\tj\w+\s/.test(OL[i - 1])) add(immAt(i));
  for (const j of jumpsTo.get(OA[i]) ?? []) add(immAt(j));
  const idx = [...vals].filter((v): v is number => v !== null).sort((a, b) => a - b);
  const sources = src.sort((a, b) => a.at - b.at).map(r => ({ index: r.v, at: hex(r.at) }));
  eventCalls.push({ push: hex(OA[i]), call: hex(OA[c]), op: WRAP[tgt].op, indices: idx, variable: vals.has(null), files: idx.map(k => eventTable[k]?.file ?? null), where: where(OA[c]), sources });
});

// ------------------------------------------------------------------ 4. сообщения (FUN_0806b1a0)
const msgInit = fnByAddr(0x0806b1a0);
const MSG_BASE = 0x0859b900, MSG_STRIDE = 0x44;
const msgVals = new Map<number, number>();
for (const m of msgInit.text.matchAll(/_?DAT_([0-9a-f]{8}) = (0x[0-9a-f]+|\d+);/g)) msgVals.set(H(m[1]), Number(m[2]) | 0);
const msgKeys = [...msgInit.text.matchAll(/cLocaleEntry\(&DAT_([0-9a-f]{8}),"(message_[a-z_]+)"\)/g)].filter(m => !m[2].startsWith('message_name_')).map(m => m[2]);
const messages = msgKeys.map((key, k) => {
  const b = MSG_BASE + k * MSG_STRIDE;
  const v = (o: number) => msgVals.get(b + o) ?? null;
  return { k, key, intervalSec: v(4), soundIfNoChange: v(8), soundOtherwise: v(0xc), speedDefault: v(0x40),
    files: [v(8), v(0xc)].map(s => (s === null ? null : eventTable[s]?.file ?? null)), src: `${fnSrc(msgInit)} DAT_${b.toString(16)}+4/+8/+0xc/+0x40` };
});
const msgPlay = fnByAddr(0x08069f40);

// ------------------------------------------------------------------ 5. люди
const CASTE_PROPS = 0x084c9ee0, NCASTE = 42;
const casteOfProps = new Map<number, number>();
for (let c = 0; c < NCASTE; c++) { const p = u32(CASTE_PROPS + 4 * c); if (p) casteOfProps.set(p - 0x3c, c); }
const prioFn = fnByAddr(0x081bf190);
const castePriority: Record<number, number> = {};
for (const m of prioFn.text.matchAll(/param_1\[(0x[0-9a-f]+|\d+)\] = (0x[0-9a-f]+|\d+);/g)) castePriority[Number(m[1])] = Number(m[2]);
for (const m of prioFn.text.matchAll(/\*param_1 = (0x[0-9a-f]+|\d+);/g)) castePriority[0] = Number(m[1]);
function groupsAt(va: number): string[][] {
  const g: string[][] = []; let cur: string[] = [];
  for (let i = 0; i < 256; i++) {
    const w = u32(va + 4 * i);
    if (!w) { if (!cur.length) break; g.push(cur); cur = []; continue; }
    cur.push(byObj.get(w) ?? hex(w));
  }
  return g;
}
const idxCache = new Map<string, [number, number][]>();
function idxSoundRows(name: string): [number, number][] {
  if (!idxCache.has(name)) {
    const p = join(DATA, name);
    const rows = existsSync(p) ? parseIdx(new Uint8Array(readFileSync(p))).frames.flatMap((e, i) => (e.event ? [[i, e.event] as [number, number]] : [])) : [];
    idxCache.set(name, rows);
  }
  return idxCache.get(name)!;
}
const men: unknown[] = [];
for (const f of FNS) {
  const cm = /^(cMan_\w+)::\1\(/.exec(f.name);
  if (!cm || men.some((x: any) => x.class === cm[1])) continue;
  const m = /::\w+\(this,&DAT_([0-9a-f]{8}),[^,]+,&(?:PTR_)?DAT_([0-9a-f]{8})/.exec(f.text);
  if (!m) continue;
  const caste = casteOfProps.get(H(m[1])) ?? null;
  const cls = FNS.filter(g => g.file === f.file || g.name.startsWith(cm[1] + '::'));
  const idxNames = [...new Set(cls.flatMap(g => [...g.text.matchAll(/"data\/(mananim\/[a-z0-9_]+\.idx)"/g)].map(x => x[1])))].sort();
  men.push({ class: cm[1], caste, priority: caste === null ? null : castePriority[caste] ?? 0, array: hex(H(m[2])), groups: groupsAt(H(m[2])),
    anims: idxNames.map(n => ({ idx: n, soundRows: idxSoundRows(n) })).filter(a => a.soundRows.length), src: fnSrc(f) });
}
const blind = { sample: byObj.get(0x085c0280) ?? null, priority: 500, src: 'cMan::ctorNew 0x8093df0 (this->aoSample=&DAT_085c0280, aoPriority=500); играет cMan::Process 0x80a0c60 @0x80a129d (blindTimer)' };

// ------------------------------------------------------------------ 6. группы (FUN_081a3150 — очередь, FUN_081a33f0 — случайная)
const groups: unknown[] = [];
for (const [fa, kind] of [[0x081a3150, 'sequence'], [0x081a33f0, 'random']] as const) {
  for (const i of callsTo(fa)) {
    const a = pushArgs(i, 4);
    const list = a[1]?.startsWith('$') ? H(a[1].slice(3)) : null;
    let files: string[] = [];
    if (list !== null) files = isData(list) ? dataList(list) : (() => { const r: string[] = []; for (let k = 0; k < 64; k++) { const v = byPtr.get(list + 4 * k); if (!v) break; r.push(v); } return r; })();
    groups.push({ kind, list: list === null ? null : hex(list), files, min: kind === 'sequence' ? Number(a[2]?.slice(1)) : null, max: kind === 'sequence' ? Number(a[3]?.slice(1)) : null, where: where(OA[i]) });
  }
}

// ------------------------------------------------------------------ 7. фон (FUN_081ed430, FUN_081d5310, FUN_081e8b00)
const ambInit = fnByAddr(0x081ed430);
const ambCells = cellsFromCode(ambInit.text);
const AMB_LOOP = 0x0865a8e0, AMB_RND = 0x0865a720, NTERRAIN = 15;
const rndAssign = new Map<number, [number, number, number]>();
for (const m of ambInit.text.matchAll(/DAT_([0-9a-f]{8}) = FUN_081a3150\(\w+,&PTR_DAT_([0-9a-f]{8}),(0x[0-9a-f]+|\d+),(0x[0-9a-f]+|\d+)\);/g)) rndAssign.set(H(m[1]), [H(m[2]), Number(m[3]), Number(m[4])]);
const ambProc = fnByAddr(0x081d5310);
const rndPrio = /FUN_081a3280\([^;]*,(0x[0-9a-f]+|\d+)\);/.exec(ambProc.text);
const countFn = fnByAddr(0x081e8b00);
const tileBuckets: Record<string, number> = {};
for (const m of countFn.text.matchAll(/if \(\(?cVar3 == '\\(x[0-9a-f]{2}|a|b)'[^)]*\)?[^{]*\{\s*param_1\[(\d+)\]/g)) {
  const code = m[1] === 'a' ? 7 : m[1] === 'b' ? 8 : H(m[1].slice(1)); tileBuckets[code] = Number(m[2]) - 1;
}
{ const b = /if \(bVar1\) \{\s*param_1\[(\d+)\]/.exec(countFn.text); if (b && /cVar3 == '\\x04'\) \|\| \(\(byte\)\(cVar3 - 9U\) < 2\)/.test(countFn.text)) for (const c of [4, 9, 10]) tileBuckets[c] = Number(b[1]) - 1; }
const provCtor = fnByAddr(0x081c80b0);
const rndCleared = /if \(\*\(int \*\)\(&DAT_0865a8e0 \+ iVar1\) != 0\) \{[\s\S]*?\*\(undefined4 \*\)\(&DAT_0865a720 \+ iVar1\) = 0;/.test(provCtor.text);
const ambient = {
  randomClearedByProvinceCtor: rndCleared ? fnSrc(provCtor) + ': для каждой местности с петлёй DAT_0865a720[t] = 0 — случайные группы фона отключены' : null,
  loops: Array.from({ length: NTERRAIN }, (_, t) => ({ terrain: t, file: ambCells.get(AMB_LOOP + 4 * t) ?? null })),
  random: Array.from({ length: NTERRAIN }, (_, t) => { const r = rndAssign.get(AMB_RND + 4 * t); return { terrain: t, list: r ? hex(r[0]) : null, files: r ? dataList(r[0]) : [], min: r?.[1] ?? null, max: r?.[2] ?? null }; }),
  randomPriority: rndPrio ? Number(rndPrio[1]) : null,
  tileTypeToTerrain: tileBuckets,
  src: { init: fnSrc(ambInit), process: fnSrc(ambProc), count: fnSrc(countFn) },
};

// ------------------------------------------------------------------ 8. заклинания
const setPhaseCalls = callsTo(0x08158d30).map(i => ({ phase: immBefore(i - 1) ?? immBefore(i), fn: fnAt(OA[i]), at: OA[i] }));
const spells: unknown[] = [];
for (const f of FNS) {
  const cm = /^(cSpell_\w+)::\1\b/.exec(f.name);
  if (!cm || spells.some((x: any) => x.class === cm[1])) continue;
  const m = /cSpell::cSpell\(this,\w+,(\d+),[^;]*?&(PTR_)?DAT_([0-9a-f]{8}),&DAT_([0-9a-f]{8})\);/.exec(f.text);
  if (!m) { spells.push({ class: cm[1], sphere: null, slots: null, loop: null, phases: [], src: fnSrc(f) }); continue; }
  const sl = H(m[3]), fl = H(m[4]);
  let slots: (string | null)[];
  if (isData(sl) && m[2]) slots = Array.from({ length: 5 }, (_, k) => byObj.get(u32(sl + 4 * k)) ?? null);
  else {
    const init = FNS.filter(g => g.text.includes('DAT_' + sl.toString(16).padStart(8, '0') + ' = ')).map(g => cellsFromCode(g.text)).find(c => c.has(sl));
    slots = Array.from({ length: 5 }, (_, k) => init?.get(sl + 4 * k) ?? null);
  }
  const loop = Array.from({ length: 5 }, (_, k) => u8(fl + k));
  const phases = [...new Set(setPhaseCalls.filter(c => c.fn.name.startsWith(cm[1] + '::') || c.fn.file === cm[1] + '.c').map(c => c.phase))].filter(p => p !== null).sort();
  spells.push({ class: cm[1], sphere: Number(m[1]), slotsAt: hex(sl), slots, loopAt: hex(fl), loop, phases, src: fnSrc(f) });
}
const commonPhases = setPhaseCalls.filter(c => !c.fn.name.startsWith('cSpell_')).map(c => ({ phase: c.phase, where: where(c.at) }));

// ------------------------------------------------------------------ 9. постройки
const buildings: unknown[] = [];
for (const f of FNS) {
  if (!/^cBld_/.test(f.file)) continue;
  const m = /uVar\d+ = DAT_([0-9a-f]{8});\s*\n[^\n]*\n\s*\*puVar\d+ = uVar\d+;[\s\S]*?this->workSound = puVar\d+;/.exec(f.text);
  if (!m || !byPtr.has(H(m[1]))) continue;
  buildings.push({ class: f.file.replace(/\.c$/, ''), file: byPtr.get(H(m[1])), ptr: hex(H(m[1])), src: fnSrc(f) });
}
const bctor = fnByAddr(0x081b4db0);
/** cBuilding::vslot61 0x81b5b50 (стройка): «рабочие есть» = assignedMen[a] || assignedMen[b] — касты строителей. */
const v61 = fnByAddr(0x081b5b50);
const builders = [...v61.text.matchAll(/assignedMen\[(\d+)\]/g)].map(m => Number(m[1]));
/** cBuilding::vslot55 0x81b4980: тип (vslot3), при котором ветка «без проверки рабочих» (`iVar4 != 5`). */
const v55 = fnByAddr(0x081b4980);
const anyType = Number(/iVar\d+ = \(\*\*\(code \*\*\)\(this->vtable \+ 0x14\)\)\(\);\s*\n\s*if \(iVar\d+ != (\d+)\)/.exec(v55.text)![1]);
/** Смещение ближнего вида по высоте постройки h (*(this+0xa0+4)): `(h·0x10 − h)·2` → h·rowPx. */
const hm = /\(\*\(int \*\)\(iVar\d+ \+ 4\) \* (0x[0-9a-f]+) - \*\(int \*\)\(iVar\d+ \+ 4\)\) \* (\d+)/.exec(v55.text)!;
const rowPx = (Number(hm[1]) - 1) * Number(hm[2]);
/** cBld_Jaguarlair::vslot1 0x8281c20: тик очереди FUN_081a3280(this+0x238, громкость, приоритет). */
const lairV1 = fnByAddr(0x08281c20);
const lairTick = { priority: Number(/FUN_081a3280\(this \+ 0x[0-9a-f]+,local_8,(0x[0-9a-f]+|\d+)\)/.exec(lairV1.text)![1]), src: fnSrc(lairV1) };
const buildSound = { file: byObj.get(H(/this->buildSound = &DAT_([0-9a-f]{8})/.exec(bctor.text)![1])) ?? null, src: fnSrc(bctor), process: fnSrc(v55),
  builders, buildersSrc: fnSrc(v61), anyType, rowPx, lairTick };

/**
 * Классы построек для cBuilding::vslot55 (каждый кадр): по vtable класса (шапка readable — «[N] +0x… адрес имя») — слоты
 * 3 (тип), 20 (каста мастера), 40/43/44 (флаги ветки), 61/62 («работает ли»), 52/67 (логово: каста, корм). Значение
 * слота: константа, если тело — `return N;`, иначе имя функции. Каста мастера добывающих — 3-й аргумент
 * ProdBuilding_SetProduction 0x081bde70 в функциях класса (push).
 */
const SLOT_NO = [3, 20, 40, 43, 44, 52, 55, 61, 62, 67];
const constOf = (f: Fn | undefined): number | null => {
  if (!f) return null;
  const body = f.text.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ');
  const m = /^[^{}]*\{ return (0x[0-9a-f]+|\d+); \}\s*$/.exec(body); // всё тело — одна константа
  return m ? Number(m[1]) : null;
};
const setProd = callsTo(0x081bde70);
const bclasses: unknown[] = [];
for (const file of readdirSync(READABLE).filter(f => /^cBld_.*\.c$/.test(f)).sort()) {
  const head = readFileSync(join(READABLE, file), 'latin1').split('\n').slice(0, 80).join('\n');
  const slots: Record<string, { fn: string; addr: string; value: number | null; men?: number[]; via?: string }> = {};
  for (const n of SLOT_NO) {
    const m = new RegExp(`^//   \\[ ?${n}\\] \\+0x[0-9a-f]+  ([0-9a-f]{8})  (\\S+)`, 'm').exec(head);
    if (!m) continue;
    const f = FNS.find(g => g.addr === H(m[1]));
    // какие касты assignedMen читает функция (и вызванная ею FUN_…: vslot62 пирамиды/школы — обёртки)
    const callee = f && /^\s*(?:\w+ )?(?:uVar\d+ = )?(FUN_[0-9a-f]{8})\(this\);/m.exec(f.text.split('{').slice(1).join('{'));
    const g = callee ? FNS.find(x => x.addr === H(callee[1].slice(4))) : undefined;
    const men = [...new Set([...(f?.text ?? '').matchAll(/assignedMen\[(\d+)\]/g), ...(g?.text ?? '').matchAll(/assignedMen\[(\d+)\]/g)].map(x => Number(x[1])))];
    slots[n] = { fn: m[2].replace(/\(\)$/, ''), addr: hex(H(m[1])), value: constOf(f), ...(men.length ? { men } : {}), ...(g ? { via: fnSrc(g) } : {}) };
  }
  const cls = file.replace(/\.c$/, '');
  const calls = setProd.filter(i => fnAt(OA[i]).file === file);
  const master = calls.map(i => pushArgs(i, 3)[2]).map(a => (a && /^\$0x/.test(a) ? H(a.slice(3)) : null));
  bclasses.push({ class: cls, slots, master: master.length && master.every(x => x !== null && x === master[0]) ? master[0] : null,
    masterSrc: calls.length ? calls.map(i => where(OA[i])).join('; ') : null });
}

// ------------------------------------------------------------------ 10. положение → громкость (FUN_081a2900)
const DIV_BASE = 0x084c9750;
const positional = callsTo(0x081a2900).map(i => {
  const a = pushArgs(i, 11);
  const divVar = [...OL.slice(i - 30, i).join('\n').matchAll(/movswl 0x(84c97[0-9a-f]{2}),/g)].map(x => H(x[1])).pop() ?? null;
  const win = OL.slice(i - 150, i); const fromRet = win.map(x => /\tret/.test(x)).lastIndexOf(true);
  const imms = [...win.slice(fromRet + 1).join('\n').matchAll(/movl\s+\$0x([0-9a-f]+),-0x[0-9a-f]+\(%ebp\)/g)].map(x => H(x[1]) | 0).filter(v => v < 0);
  return { where: where(OA[i]), args: a, negativeImms: [...new Set(imms)], divisorVar: divVar === null ? null : hex(divVar), divisor: divVar === null ? null : s16(divVar), farMul: s16(DIV_BASE + 2) };
});
const divisors = Object.fromEntries([2, 4, 6, 8, 0xa, 0xc].map(o => [hex(DIV_BASE + o), s16(DIV_BASE + o)]));

// ------------------------------------------------------------------ 11. настройки по умолчанию (FUN_0817b410)
const gsRead = fnByAddr(0x0817b410);
const def = /local_28 = (0x[0-9a-f]+);/.exec(gsRead.text);
const settingsDefault = def ? { fx: Number(def[1]) >>> 16, ambient: Number(def[1]) & 0xffff, src: fnSrc(gsRead) } : null;

// ------------------------------------------------------------------ 12. интерфейс
const btnSamples: Record<string, number> = {};
for (const f of FNS) for (const m of f.text.matchAll(/cVO(?:AButton|ListReq)::SetSample\([^;]*?&DAT_([0-9a-f]{8})\)/g)) { const k = byObj.get(H(m[1])) ?? hex(H(m[1])); btnSamples[k] = (btnSamples[k] ?? 0) + 1; }
const objRefs = (a: number) => OL.flatMap((l, i) => (l.includes('$' + '0x' + a.toString(16)) ? [OA[i]] : []));
const ui = {
  servers: [
    { var: '0x084c9308', channels: 16, use: 'игра (события, люди, постройки, фон, заклинания)', src: where(0x08144ca0) },
    { var: '0x084c9304', channels: 16, use: 'кнопки интерфейса (SetSoundSrv)', src: where(0x08144650) },
  ],
  buttonSetSampleCalls: OL.filter(l => /call.*<SetSample__10cVO(AButton|ListReq)/.test(l)).length,
  buttonSetSoundSrv: { '0x084c9304': OL.filter((l, i) => /call.*<SetSoundSrv__10cVO/.test(l) && OL.slice(i - 6, i).some(x => /0x84c9304/.test(x))).length, total: OL.filter(l => /call.*<SetSoundSrv__10cVO/.test(l)).length },
  buttonSamplesInReadable: btnSamples,
  sampleRefs: Object.fromEntries([0x085c0b40, 0x085c0b00, 0x085bd640].map(a => [byObj.get(a) ?? hex(a), [...new Set(objRefs(a).map(x => fnAt(x)).filter(f => f.addr !== 0x0813c370 && f.addr !== 0x08141f30 && f.addr !== 0x08130be0 && f.addr !== 0x08130ec0).map(fnSrc))]])),
  slider: fnSrc(fnByAddr(0x082ceee0)),
};

// ------------------------------------------------------------------ 13. прямые Play/PlayLoop
const PLT: Record<string, string> = {};
for (const l of OL) { const m = /call\s+([0-9a-f]+) <((?:Play|PlayLoop)__12cSoundServerR3cAO|StopAll__12cSoundServer|SetVolume__3cAORC7cVolume|Rnd__7cRandom)@plt>/.exec(l); if (m) PLT[m[2]] = m[1]; }
const directPlays = OL.flatMap((l, i) => { const m = /call.*<(Play|PlayLoop)__12cSoundServerR3cAO@plt>/.exec(l); return m ? [{ op: m[1], where: where(OA[i]) }] : []; });
const simRngInSound = OL.flatMap((l, i) => (/<Rnd__7cRandom@plt>/.test(l) && OL.slice(i - 3, i).some(x => /push\s+\$0x8598718/.test(x)) && [0x0809fec0, 0x080a0150].includes(fnAt(OA[i]).addr) ? [where(OA[i])] : []));
const soundRng = OL.flatMap((l, i) => (/<Rnd__7cRandom@plt>/.test(l) && OL.slice(i - 3, i).some(x => /push\s+\$0x864826c/.test(x)) ? [where(OA[i])] : []));

// ------------------------------------------------------------------ 14. wav: использование
const wavs = walk(join(DATA, 'sounds')).filter(p => p.endsWith('.wav')).map(p => 'sounds/' + relative(join(DATA, 'sounds'), p)).sort();
const opened = new Set(readFileSync(ORACLE_FILES, 'utf8').split('\n').filter(l => l.startsWith('data/sounds/')).map(l => l.slice(5)));
const annots = new Map<string, { event: string; note: string }>();
if (existsSync(ANNOT)) for (const l of readFileSync(ANNOT, 'utf8').split('\n')) { if (!l.trim() || l.startsWith('#')) continue; const [k, event, note] = l.split('\t'); annots.set(k, { event, note: note ?? '' }); }

interface Use { how: string; where: string; event?: string; dead?: boolean }
const uses = new Map<string, Use[]>(wavs.map(w => [w, []]));
const addUse = (file: string | null | undefined, u: Use) => { if (file) (uses.get(file) ?? uses.set(file, []).get(file)!).push(u); };
const usedEv = new Set<number>();
for (const c of eventCalls) if (['play', 'playVolume', 'playLoopVolume'].includes(c.op)) c.indices.forEach(k => usedEv.add(k));
for (const m of messages) [m.soundIfNoChange, m.soundOtherwise].forEach(k => k !== null && usedEv.add(k));
for (const c of eventCalls) if (['play', 'playVolume', 'playLoopVolume'].includes(c.op)) c.indices.forEach(k => addUse(eventTable[k]?.file, { how: `событие ${k} (${c.op})`, where: c.where, event: annots.get(c.call)?.event }));
for (const m of messages) for (const k of new Set([m.soundIfNoChange, m.soundOtherwise])) if (k !== null) addUse(eventTable[k]?.file, { how: `сообщение ${m.k} ${m.key} → событие ${k}`, where: fnSrc(msgPlay), event: annots.get('msg')?.event });
for (const x of men as any[]) x.groups.forEach((g: string[], gi: number) => {
  const rows = x.anims.flatMap((a: any) => a.soundRows.filter((r: number[]) => r[1] === gi + 1).map((r: number[]) => `${a.idx}#${r[0]}`));
  for (const s of g) addUse(s, rows.length ? { how: `${x.class} (каста ${x.caste}) группа ${gi + 1}: ${rows.join(', ')}`, where: 'FUN_0809fec0 PlayManSound', event: annots.get('man')?.event } : { how: `${x.class} группа ${gi + 1} — кадров с этим звуком в .idx нет`, where: x.src, dead: true });
});
addUse(blind.sample, { how: 'человек ослеплён/парализован (blindTimer), петля по таймеру', where: blind.src, event: annots.get('blind')?.event });
for (const g of groups as any[]) for (const s of g.files) {
  const dead = rndCleared && g.where.includes('FUN_081ed430');
  addUse(s, { how: `группа ${g.kind} ${g.list}${dead ? ' — обнулена в cProvince (FUN_081c80b0), не звучит' : ''}`, where: g.where, event: annots.get(g.where.slice(0, 10))?.event, dead });
}
for (const a of ambient.loops) addUse(a.file, { how: `фон: петля местности ${a.terrain}`, where: ambient.src.process, event: annots.get('ambient')?.event });
for (const sp of spells as any[]) (sp.slots ?? []).forEach((s: string | null, k: number) => {
  const reached = k === 0 || k === 1 || sp.phases.includes(k);
  addUse(s, reached ? { how: `${sp.class} фаза ${k}${sp.loop?.[k] ? ' (петля)' : ''}`, where: 'FUN_08158d30 SetPhase → FUN_08159430', event: annots.get('spell')?.event } : { how: `${sp.class} ячейка ${k} — фаза ${k} классом не ставится`, where: sp.src, dead: true });
});
for (const b of buildings as any[]) addUse(b.file, { how: `${b.class}: звук работы (петля)`, where: buildSound.process, event: annots.get('building')?.event });
addUse(buildSound.file, { how: 'стройка любой постройки (петля)', where: buildSound.process, event: annots.get('construction')?.event });
for (const [file, fns] of Object.entries(ui.sampleRefs)) if ((fns as string[]).length) addUse(file, { how: `интерфейс: ${(fns as string[]).length} мест (кнопки/ползунки)`, where: (fns as string[]).slice(0, 3).join('; '), event: annots.get('ui:' + file)?.event });

/** Звучал в записях журнала звуков эталона (out/records/*.sound.log: play/loop, и зонды построек из заголовка) ✅. */
const RECORDS = join(STAGE, 'out/records');
const recorded = new Map<string, string[]>();
for (const f of readdirSync(RECORDS).filter(f => f.endsWith('.sound.log')).sort()) {
  const rec = f.replace(/\.sound\.log$/, '');
  for (const l of readFileSync(join(RECORDS, f), 'utf8').split('\n')) {
    const files = / ev=(play|loop) /.test(l) ? [/ file=data\/(\S+)/.exec(l)?.[1]] : l.startsWith('# сжато') ? [...l.matchAll(/data\/(sounds\/\S+) ×/g)].map(m => m[1]) : [];
    for (const x of files) if (x && !(recorded.get(x) ?? []).includes(rec)) recorded.set(x, [...(recorded.get(x) ?? []), rec]);
  }
}
const wavTable = wavs.map(w => {
  const u = uses.get(w) ?? [];
  const real = u.filter(x => !x.dead);
  const loaded = samples.filter(s => s.file === w);
  return { file: w, status: real.length ? 'used' : loaded.length ? 'never-played' : 'not-loaded', openedByOracle: opened.has(w), inRecords: recorded.get(w) ?? [], loaders: loaded.map(s => `${s.holder} ${s.init}`), uses: u };
});

// ------------------------------------------------------------------ 15. порядок статических конструкторов (.ctors, обход с конца: 0x82cbbd0)
const CT = sections().find(x => x.name === '.ctors')!;
const ctors = Array.from({ length: CT.size / 4 }, (_, i) => bin.readUInt32LE(CT.off + 4 * i));
const ctorRank = (a: number) => ({ fn: fnSrc(fnByAddr(a)), index: ctors.indexOf(a), runsAt: ctors.length - 1 - ctors.indexOf(a) });
const ctorOrder = { note: 'обход .ctors с конца (__do_global_ctors_aux 0x82cbbd0): меньший runsAt — раньше', soundRngSeed: ctorRank(0x081a3d30), ambientGroups: ctorRank(0x081ed430), staticSamples: ctorRank(0x08141f30) };

// ------------------------------------------------------------------ вывод
// ------------------------------------------------------------------ числа мест вызова (этап 21, заход 2: нужны порту)
const lineOf = (a: number) => { const i = OA.indexOf(a); if (i < 0) throw new Error(`нет строки ${hex(a)} в objdump`); return i; };
const immOf = (arg: string) => { const m = /^\$0x([0-9a-f]+)$/.exec(arg); if (!m) throw new Error(`не число: ${arg}`); return H(m[1]); };
/** `movw $v,…` в окне перед строкой i (в порядке появления) — громкость cVolume, собранная на стеке. */
function movwBefore(i: number, n: number): number[] {
  const r: number[] = [];
  for (let k = i - 1; k > i - 12 && r.length < n; k--) { const m = /\tmovw\s+\$0x([0-9a-f]+),/.exec(OL[k]); if (m) r.unshift(H(m[1])); if (/\tcall\s/.test(OL[k])) break; }
  return r;
}
/** Отклик на приказ FUN_081c1c30: каста +0xb3 сравнивается с немыми (cmp $x), приоритет — 3-й аргумент FUN_081a34a0, вне
 *  слышимости — событие таблицы (push $k перед FUN_081a3000). */
const ackCall = lineOf(0x081c1d46), ackFar = lineOf(0x081c1d57);
const ackArgs = pushArgs(ackCall, 3);
const silent: number[] = [];
for (let k = lineOf(0x081c1d26); k < ackCall; k++) { const m = /\tcmp\s+\$0x([0-9a-f]+),%eax$/.exec(OL[k]); if (m) silent.push(H(m[1])); }
const orderAck = {
  priority: immOf(ackArgs[2]), group: ackArgs[0].replace('$', ''), silentCastes: silent, farEvent: immOf(pushArgs(ackFar, 2)[1]),
  src: `${where(0x081c1d46)}: cmpb +0xb3 $… (немые касты), FUN_081a34a0(группа, громкость FUN_080a0030, приоритет); тишина ((L+R)/2 = 0) → FUN_081a3000(событие) @0x081c1d57`,
};
/** AO таблицы событий FUN_081a2f70: громкость (movw $… → +8/+0xa) и приоритет (+0xc). */
const evAoAt = lineOf(0x081a2fa7);
const evAoVol = [/\$0x([0-9a-f]+)/.exec(OL[evAoAt])![1], /\$0x([0-9a-f]+)/.exec(OL[evAoAt + 2])![1]].map(H);
const eventAo = { L: evAoVol[0], R: evAoVol[1], priority: H(/\$0x([0-9a-f]+),0xc\(/.exec(OL[lineOf(0x081a2fc0)])![1]), src: where(0x081a2fa7) };
/** Громкости-константы у вызовов FUN_081a3070/3030 (movw $… на стеке перед вызовом). */
const callVolumes = eventCalls.filter(c => /Volume/.test(c.op)).map(c => ({ call: c.call, volume: movwBefore(lineOf(H(c.call)), 2) })).filter(c => c.volume.length === 2);
/** Ослепление (cMan::Process @0x80a1252…0x80a12cf): маска номера (and $x), сервер и сам Play. */
const blindMask = H(/\tand\s+\$0x([0-9a-f]+),%edx/.exec(OL[lineOf(0x080a1268)])![1]);
/** Кнопка cVOAButton (libmvos, вне theocracy.real): громкость и приоритет её AO — из журнала звуков эталона (✅ первая
 *  кнопка меню, ret libmvos.so+0x46597). */
const MENU_LOG = join(STAGE, 'out/records/menu-click-1.sound.log');
const btnLine = readFileSync(MENU_LOG, 'utf8').split('\n').find(l => / ev=play /.test(l) && /ret=libmvos\.so\+0x46597/.test(l))!;
const fld = (k: string) => Number(new RegExp(`\\b${k}=(-?\\d+)`).exec(btnLine)![1]);
const uiButton = { L: fld('L'), R: fld('R'), priority: fld('pri'), src: `${relative(REPO, MENU_LOG)} (✅ эталон: cVOAButton::Press libmvos+0x46570)` };
const codeFacts = { orderAck, eventAo, callVolumes, uiButton, blind: { indexMask: blindMask, src: where(0x080a1268) } };

const out = {
  generatedBy: 'stages/21-sound/src/extract.ts',
  inputs: {
    'theocracy.real': sha(BIN), objdump: relative(THEO, OBJDUMP), readable: relative(THEO, READABLE), data: relative(THEO, DATA),
    oracleFiles: relative(REPO, ORACLE_FILES), annotations: existsSync(ANNOT) ? relative(REPO, ANNOT) : null,
  },
  mixer: { channelsPerServer: 16, servers: ui.servers, divisors, settingsDefault, soundRng: { object: '0x0864826c', seedSetBy: fnSrc(evInit), calls: soundRng, ctorOrder }, gameRngInManSound: { object: 'RandomServer 0x08598718 (копия libmvos)', calls: simRngInSound } },
  samples, eventTable, eventCalls: eventCalls.map(c => ({ ...c, annotation: annots.get(c.call) ?? null, sources: c.sources.map(r => ({ ...r, annotation: annots.get(r.at) ?? null })) })), messages: { table: messages, play: fnSrc(msgPlay) },
  men: { castePriority, classes: men, blind, play: fnSrc(fnByAddr(0x0809fec0)), priorityFn: fnSrc(fnByAddr(0x080a0150)), volumeFn: fnSrc(fnByAddr(0x080a0030)) },
  groups: (groups as any[]).map(g => ({ ...g, annotation: annots.get(g.where.slice(0, 10)) ?? null })), ambient, spells: { classes: spells, commonPhases, setPhase: fnSrc(fnByAddr(0x08158d30)), play: fnSrc(fnByAddr(0x08159430)) },
  buildings: { work: buildings, construction: buildSound, classes: bclasses },
  positional: { fn: fnSrc(fnByAddr(0x081a2900)), pan: fnSrc(fnByAddr(0x081a2360)), calls: positional },
  ui, directPlays, codeFacts, annotations: Object.fromEntries(annots), wavs: wavTable,
  summary: {
    wavs: wavTable.length, used: wavTable.filter(w => w.status === 'used').length, neverPlayed: wavTable.filter(w => w.status === 'never-played').map(w => w.file),
    notLoaded: wavTable.filter(w => w.status === 'not-loaded').map(w => w.file), unusedEventIndices: eventTable.filter(e => e.file && !usedEv.has(e.index)).map(e => `${e.index} ${e.file}`),
  },
};
const contra = wavTable.filter(w => w.inRecords.length && w.status !== 'used').map(w => w.file);
if (contra.length) throw new Error(`звучат в записях эталона, а таблица считает «не звучит»: ${contra.join(', ')}`);
writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
console.log(`${relative(REPO, OUT)}: wav ${out.summary.wavs}, звучат ${out.summary.used}, не звучат ${out.summary.neverPlayed.length}, не загружаются ${out.summary.notLoaded.length}`);

// ------------------------------------------------------------------ out/sounds.md — та же таблица для человека
const esc = (t: string) => t.replace(/\|/g, '\\|');
const md: string[] = [
  '# Звуки Prophecy: файл → событие',
  '',
  'Сгенерировано `stages/21-sound/src/extract.ts` из `out/sound-table.json` — руками не править. Устройство звука и формулы —',
  '[sound-code.md](sound-code.md), сопоставление с событиями порта — [events-gap.md](events-gap.md), допущения — [assumptions.md](assumptions.md).',
  '',
  `Итого: ${out.summary.wavs} wav; звучат ${out.summary.used}; не звучат ${out.summary.neverPlayed.length} (объект сэмпла создаётся, но`,
  'проиграть его некому — файл и не открывается: загрузка ленивая, `cSystemMemory::Use` при Play); не загружаются кодом — ' + out.summary.notLoaded.length + '.',
  'Столбец «эталон»: ✅ — файл открыт игрой в партии эталона (`stages/0-oracle/out/prophecy-files.txt`, звук реально играл); пусто — в той партии не звучал.',
  'Столбец «в записи»: ✅ — play/loop файла есть в журнале звуков эталона (`out/records/*.sound.log`, сценарии — [scenarios.md](scenarios.md)); имена записей.',
  'Метки: все места вызова — 📖 (по коду, адреса theocracy.real); «событие порта» — ручная подпись (`src/annotations.tsv`), NEW: — события нет, UI: — точка вида/ввода.',
  '',
];
const dirs = [...new Set(wavTable.map(w => w.file.split('/')[1]))];
for (const d of dirs) {
  md.push(`## ${d}`, '', '| файл | эталон | в записи | статус | как звучит (по коду) | где | событие порта |', '|---|---|---|---|---|---|---|');
  for (const w of wavTable.filter(x => x.file.split('/')[1] === d)) {
    const st = w.status === 'used' ? 'звучит' : w.status === 'never-played' ? '**не звучит**' : '**не загружается**';
    const why = w.uses.length ? w.uses.map(u => esc(u.how)).join('<br>') : 'загружается (' + esc(w.loaders.join('; ')) + '), но ни одного обращения к сэмплу/ячейке, кроме загрузки и деструктора';
    const wh = [...new Set(w.uses.map(u => esc(u.where)))].join('<br>');
    const ev = [...new Set(w.uses.filter(u => !u.dead).map(u => u.event ?? '').filter(Boolean))].join(', ');
    const rc = w.inRecords.length ? `✅ ${w.inRecords.slice(0, 3).join(', ')}${w.inRecords.length > 3 ? ` (+${w.inRecords.length - 3})` : ''}` : '';
    md.push(`| \`${w.file.slice(7)}\` | ${w.openedByOracle ? '✅' : ''} | ${rc} | ${st} | ${why} | ${wh} | ${esc(ev)} |`);
  }
  md.push('');
}
writeFileSync(join(OUT_DIR, 'sounds.md'), md.join('\n'));

