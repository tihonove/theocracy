// Таблица звука для порта: stages/21-sound/out/sound-table.json → port/src/sound/table.gen.ts.
//
// Запуск (из корня репозитория): node stages/21-sound/src/gen_port_table.ts   (Node 25, без зависимостей).
// Проверка воспроизводимости — port/tests/sound/table.test.ts (genTable(json) === файл).
// Всё — из json (его выводит extract.ts из кода и данных оригинала); здесь только перекладка в вид для кода.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '../../..');
export const JSON_PATH = join(REPO, 'stages/21-sound/out/sound-table.json');
export const OUT_PATH = join(REPO, 'port/src/sound/table.gen.ts');

/* eslint-disable @typescript-eslint/no-explicit-any */
type J = any;

const file = (f: string | null): string | null => (f ? `data/${f}` : null); // сэмплы в json — «sounds/…», в файлах игры — «data/sounds/…»
const q = (v: unknown) => JSON.stringify(v);
const imm = (a: string) => { const m = /^\$0x([0-9a-f]+)$/.exec(a); if (!m) throw new Error(`не число ${a}`); return parseInt(m[1], 16); };

export function genTable(j: J): string {
  const L: string[] = [];
  const out = (s: string) => L.push(s);
  out('// СГЕНЕРИРОВАНО stages/21-sound/src/gen_port_table.ts из stages/21-sound/out/sound-table.json (его выводит extract.ts из');
  out('// кода и данных оригинала). Не править руками. Адреса — theocracy.real; 📖 по коду, ✅ эталон.');
  out('');
  // ---- микшер и серверы
  const sv = j.mixer.servers as J[];
  out('/** Серверы звука: 0 — интерфейс (кнопки, ползунки), 1 — игра; каналов на сервер. */');
  out(`export const SERVERS = { ui: 0, game: 1, count: ${sv.length}, channels: ${j.mixer.channelsPerServer} } as const; // ${sv.map(s => `${s.var} ${s.src}`).join('; ')}`);
  out(`/** Громкости без .gamesettings (Soundfx 0…255, Ambient 0…500). */`);
  out(`export const DEFAULTS = { fx: ${j.mixer.settingsDefault.fx}, ambient: ${j.mixer.settingsDefault.ambient} } as const; // ${j.mixer.settingsDefault.src}`);
  // ---- громкость по положению
  const pos = j.positional.calls as J[];
  const byFn = (re: RegExp) => { const c = pos.find(p => re.test(p.where)); if (!c) throw new Error(`нет вызова ${re}`); return c; };
  const c0 = pos[0];
  const radii = c0.args.filter((a: string) => a.startsWith('$')).map(imm);
  for (const p of pos) {
    if (q(p.args.filter((a: string) => a.startsWith('$')).map(imm)) !== q(radii)) throw new Error(`радиусы ${p.where}`);
    if (q(p.negativeImms) !== q(c0.negativeImms) || p.farMul !== c0.farMul) throw new Error(`константы ${p.where}`);
  }
  out('/** FUN_081a2900 → FUN_081a2360: радиусы ближнего и дальнего вида (push), смещение дальнего вида, множитель делителя дальнего вида');
  out(' *  (DAT_084c9752) и делители мест вызова (.data 0x84c9756…0x84c975c). */');
  out(`export const POSITIONAL = {`);
  out(`  nearR: ${radii[0]}, farR: ${radii[1]}, farOffX: ${c0.negativeImms[0]}, farOffY: ${c0.negativeImms[1]}, farMul: ${c0.farMul}, // ${j.positional.fn}; ${j.positional.pan}`);
  const div = (name: string, re: RegExp) => { const c = byFn(re); out(`  ${name}: ${c.divisor}, // ${c.divisorVar} — ${c.where}`); };
  div('man', /FUN_080a0030/); div('spell', /FUN_08158520/); div('dragon', /FUN_08178d80/); div('building', /cBuilding::vslot55/);
  div('wall', /FUN_08215bb0/); div('bullet', /FUN_08259250/); div('lair', /cBld_Jaguarlair::vslot1/);
  out('} as const;');
  // ---- таблица событий
  out('');
  out(`/** Таблица событий DAT_08648280[32] (FUN_081a3d30): номер → сэмпл; AO таблицы — громкость и приоритет FUN_081a2f70. */`);
  out(`export const EVENT_FILES: readonly (string | null)[] = ${q((j.eventTable as J[]).map(e => file(e.file)))}; // ${j.eventTable[0].src.split(' DAT_')[0]}`);
  const ea = j.codeFacts.eventAo;
  out(`export const EVENT_AO = { L: ${ea.L}, R: ${ea.R}, priority: ${ea.priority} } as const; // ${ea.src}`);
  // места вызова обёрток по подписи события
  const calls = new Map<string, { op: string; index: number; volume?: number[]; src: string }[]>();
  const vols = new Map((j.codeFacts.callVolumes as J[]).map(v => [v.call, v.volume]));
  for (const c of j.eventCalls as J[]) {
    const ev = c.annotation?.event as string | undefined;
    if (!ev || !c.indices.length) continue;
    const list = calls.get(ev) ?? [];
    for (const i of c.indices) if (!list.some(x => x.op === c.op && x.index === i)) list.push({ op: c.op, index: i, ...(vols.has(c.call) ? { volume: vols.get(c.call) } : {}), src: c.where });
    calls.set(ev, list);
  }
  out('/** Места вызова обёрток FUN_081a3000…3110 по событию (подписи — src/annotations.tsv): операция, номер события таблицы. */');
  out('export const CALLS: Readonly<Record<string, readonly { op: string; index: number; volume?: readonly number[] }[]>> = {');
  for (const [ev, list] of [...calls].sort((a, b) => a[0].localeCompare(b[0])))
    out(`  ${q(ev)}: [${list.map(x => `{ op: ${q(x.op)}, index: ${x.index}${x.volume ? `, volume: ${q(x.volume)}` : ''} }`).join(', ')}], // ${[...new Set(list.map(x => x.src))].join('; ')}`);
  out('};');
  // ---- кнопки
  const ub = j.codeFacts.uiButton;
  out(`/** AO кнопки cVOAButton и ползунка cVOSlider (libmvos): громкость, приоритет; сэмплы. */`);
  out(`export const UI_AO = { L: ${ub.L}, R: ${ub.R}, priority: ${ub.priority} } as const; // ${ub.src}`);
  const btn = Object.entries(j.ui.buttonSamplesInReadable as Record<string, number>).sort((a, b) => b[1] - a[1])[0][0];
  out(`export const UI_FILES = { button: ${q(file(btn))}, slider: ${q(file('sounds/gadgets/slider3.wav'))} } as const; // cVOAButton::SetSample (${j.ui.buttonSetSampleCalls} вызовов), ${j.ui.slider}`);
  // ---- сообщения
  out('');
  out(`/** Сообщения панели (FUN_0806b1a0): k → интервал (с), событие при скорости −1 (+8) и иначе (+0xc), скорость по умолчанию (+0x40). */`);
  out('export const MESSAGES: readonly { interval: number; noChange: number; other: number; speed: number }[] = [');
  for (const m of j.messages.table as J[]) out(`  { interval: ${m.intervalSec}, noChange: ${m.soundIfNoChange}, other: ${m.soundOtherwise}, speed: ${m.speedDefault} }, // ${m.k} ${m.key} — ${m.src}`);
  out(`]; // проигрывает ${j.messages.play}`);
  // ---- люди
  out('');
  const cp = j.men.castePriority as Record<string, number>;
  const nc = Math.max(...Object.keys(cp).map(Number)) + 1;
  out(`/** Приоритет звука касты (FUN_081bf190, DAT_0865a160; каста ≥ ${nc} — 0). */`);
  out(`export const CASTE_PRIORITY: readonly number[] = ${q(Array.from({ length: nc }, (_, i) => cp[i] ?? 0))}; // ${j.men.priorityFn}`);
  out('/** Сэмплы людей по касте (массивы классов cMan_X, группы 1-based); группа кадров смерти и прочих (столбец 2 .idx). */');
  out('export const MEN: Readonly<Record<number, { groups: readonly (readonly string[])[]; die: number; act: number }>> = {');
  for (const c of j.men.classes as J[]) {
    const die = new Set<number>(), act = new Set<number>();
    for (const a of c.anims) for (const [, g] of a.soundRows) (/_die\.idx$/.test(a.idx) ? die : act).add(g);
    if (die.size > 1 || act.size > 1) throw new Error(`${c.class}: группа звука не однозначна по виду анимации`);
    out(`  ${c.caste}: { groups: ${q(c.groups.map((g: string[]) => g.map(file)))}, die: ${[...die][0] ?? 0}, act: ${[...act][0] ?? 0} }, // ${c.class} ${c.src.split(' ')[0]} ${c.array}`);
  }
  out(`}; // ${j.men.play}`);
  const bl = j.men.blind;
  out(`export const BLIND = { file: ${q(file(bl.sample))}, priority: ${bl.priority}, mask: ${j.codeFacts.blind.indexMask} } as const; // ${bl.src}; маска — ${j.codeFacts.blind.src}`);
  const rg = (j.groups as J[]).filter(g => g.kind === 'random');
  if (rg.length !== 1) throw new Error('случайная группа не одна');
  const oa = j.codeFacts.orderAck;
  out(`/** Отклик на приказ (FUN_081c1c30): случайная группа ${rg[0].list} (FUN_081a33f0 ${rg[0].where}), приоритет, немые касты, событие вне слышимости. */`);
  out(`export const ORDER_ACK = { files: ${q(rg[0].files.map(file))}, priority: ${oa.priority}, silent: ${q(oa.silentCastes)}, farEvent: ${oa.farEvent} } as const; // ${oa.src}`);
  // ---- фон
  out('');
  const amb = j.ambient;
  out(`/** Фон (FUN_081d5310): петля по типу местности DAT_0865a8e0[t]; тип клетки → местность (FUN_081e8b00). */`);
  out(`export const AMBIENT = { loops: ${q((amb.loops as J[]).map(l => file(l.file)))}, terrainOf: ${q(amb.tileTypeToTerrain)} as Readonly<Record<string, number>> } as const; // ${amb.src.init}; ${amb.src.process}; ${amb.src.count}`);
  // ---- логово ягуаров
  const lair = (j.groups as J[]).filter(g => /cBld_Jaguarlair/.test(g.where));
  if (!lair.length || lair.some(g => q(g.files) !== q(lair[0].files) || g.min !== lair[0].min || g.max !== lair[0].max)) throw new Error('очереди логова');
  const cls = /cBld_([A-Za-z0-9]+)::/.exec(lair[0].where)![1];
  out(`/** Логово ягуаров: очередь FUN_081a3150 (сэмплы, пауза min…max кадров; при создании — Rnd звука на сэмпл); имя типа (core BUILDING_TYPES). */`);
  out(`export const LAIR = { type: ${q(cls)}, files: ${q(lair[0].files.map(file))}, min: ${lair[0].min}, max: ${lair[0].max} } as const; // ${lair.map(g => g.where).join('; ')}`);
  // ---- заклинания
  out('');
  const sp = (j.spells.classes as J[]).filter(c => c.slots);
  const per = Math.max(...sp.map(c => Number(/(\d+)$/.exec(c.class)![1])));
  out(`/** Заклинания: номер (сфера·${per} + номер класса) → 5 ячеек сэмплов и флаги петли (cSpell::cSpell → FUN_08159380). */`);
  out('export const SPELLS: Readonly<Record<number, { slots: readonly (string | null)[]; loop: readonly number[] }>> = {');
  for (const c of sp) {
    const no = c.sphere * per + Number(/(\d+)$/.exec(c.class)![1]);
    out(`  ${no}: { slots: ${q(c.slots.map(file))}, loop: ${q(c.loop)} }, // ${c.class} ${c.src.split(' ')[0]} ячейки ${c.slotsAt}, петли ${c.loopAt}`);
  }
  out(`}; // ${j.spells.setPhase}; ${j.spells.play}`);
  out('');
  return L.join('\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = genTable(JSON.parse(readFileSync(JSON_PATH, 'utf8')));
  writeFileSync(OUT_PATH, text);
  console.log(`${OUT_PATH}: ${text.split('\n').length} строк`);
}
