// Реестр: путь файла игры → загрузчик формата, пометка «не нужен для Prophecy» или «не ресурс».
// Путь — относительный от каталога игры, как в prophecy-files.txt (`data/fonts/menu.mft`, `mvos.cfg`);
// сравнение без учёта регистра. Правила проверяются по порядку — частные (по пути) ставить ВЫШЕ общих (по расширению).
//
// Как добавить формат: файл src/formats/<имя>.ts с readX(r) и parseX(bytes), затем ОДНА строка в RULES ниже.

import type { ReadFn } from './reader.ts';
import { readMft } from './formats/mft.ts';
import { readMhwanh } from './formats/mhwanh.ts';   // A1: графика
import { readSprite } from './formats/sprite.ts';   // A1
import { readMapAnim } from './formats/mapanim.ts'; // A1
import { readIco } from './formats/ico.ts';         // A1
import { readGreen } from './formats/green.ts';     // A1
import { readIdx } from './formats/idx.ts';                         // A2: тексты RSA4096 и прочее
import { readTdAnim } from './formats/tdanim.ts';                   // A2
import { readDsc, readDscForms, readDscTribe } from './formats/dsc.ts'; // A2
import { readIni } from './formats/ini.ts';                         // A2
import { readMenuCfg } from './formats/menucfg.ts';                 // A2
import { readRollDemo } from './formats/rolldemo.ts';               // A2
import { readNumTable } from './formats/numtable.ts';               // A2
import { readPathList, readRsaTextDoc } from './formats/textdoc.ts'; // A2
import { readSdb } from './formats/sdb.ts';                         // A2
import { readWav } from './formats/wav.ts';                         // A2
import { readMap } from './formats/map.ts';                         // A2
import { readSaveState } from './formats/initdat.ts';               // A2

export interface LoaderEntry { kind: 'loader'; format: string; read: ReadFn<unknown>; note?: string }
export interface NotNeededEntry { kind: 'not-needed'; format: string; reason: string }
export type Entry = LoaderEntry | NotNeededEntry;

export interface Rule { match: RegExp; entry: Entry }

/** Правило по расширению (`ext('mft')` → `*.mft` в любом каталоге). */
export const ext = (e: string): RegExp => new RegExp(`\\.${e.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
/** Правило по каталогу и расширению: `under('data/8/visible', 'raw')`. */
export const under = (dir: string, e = '[^/.]+'): RegExp => new RegExp(`^${dir.replace(/[.+?^${}()|[\]\\]/g, '\\$&')}/(.*/)?[^/]*\\.${e}$`, 'i');

export const loader = (format: string, read: ReadFn<unknown>, note?: string): Entry => ({ kind: 'loader', format, read, note });
export const notNeeded = (format: string, reason: string): Entry => ({ kind: 'not-needed', format, reason });

export const RULES: Rule[] = [
  // --- по пути (частные случаи) ---
  // A2: тексты RSA4096 с особым содержимым (контейнер — formats/rsa4096.ts)
  { match: /^mvos\.cfg$/i, entry: loader('ini', readIni, 'настройки движка, открытый текст') },
  { match: /^data\/selap\.txt$/i, entry: loader('ini', readIni, 'игровые константы, RSA4096') },
  { match: /^data\/menu\/menu\.cfg$/i, entry: loader('menucfg', readMenuCfg) },
  { match: /^data\/rd\/rd\.txt$/i, entry: loader('rolldemo', readRollDemo) },
  { match: under('data/tdanim', 'txt'), entry: loader('tdanim', readTdAnim) },
  { match: /^data\/locale\/help\/[^/]+\/tutorial\d+\.txt$/i, entry: loader('pathlist', readPathList) },
  { match: under('data/descr/tribe', 'dsc'), entry: loader('dsc-tribe', readDscTribe) },
  { match: under('data/descr/forms', 'dsc'), entry: loader('dsc-forms', readDscForms, 'в Prophecy не открывается') },
  { match: /^data\/(hero|mitem)\.cfg$/i, entry: loader('numtable', readNumTable, 'открытый текст; в Prophecy не открывается, строк с именем в theocracy.real нет') },
  { match: /(^|\/)init\.dat$/i, entry: loader('savestate', readSaveState, 'формат сохранения: поток разобран структурно по родному загрузчику (formats.md)') },
  // --- по расширению ---
  { match: ext('mft'), entry: loader('mft', readMft) },
  // A1 (графика): спрайты различаются по сигнатуре внутри readSprite (SPN / SPR\0 / SPR1 / SPR2 / SPR3)
  { match: /\.(raw|pic|pal)$/i, entry: loader('mhwanh', readMhwanh) },
  { match: /\.(spn|sp0|sp1)$/i, entry: loader('sprite', readSprite) },
  { match: ext('anim'), entry: loader('mapanim', readMapAnim) },
  { match: ext('ico'), entry: loader('ico', readIco, 'значок окна Windows; Linux-версия не открывает') },
  { match: /(^|\/)anim\/Green$/, entry: loader('green', readGreen, 'игра не открывает') },
  // A2: прочее
  { match: ext('idx'), entry: loader('idx', readIdx) },
  { match: ext('dsc'), entry: loader('dsc', readDsc) },
  { match: ext('man'), entry: loader('numtable', readNumTable, 'RSA4096; в Prophecy не открывается') },
  { match: /\.(txt|cfg|drn)$/i, entry: loader('text', readRsaTextDoc, 'RSA4096, свободный текст по строкам') },
  { match: ext('sdb'), entry: loader('sdb', readSdb) },
  { match: ext('wav'), entry: loader('wav', readWav) },
  { match: ext('map'), entry: loader('map', readMap) },
];

export function lookup(path: string): Entry | undefined {
  const p = path.replace(/\\/g, '/').replace(/^\.\//, '');
  return RULES.find(r => r.match.test(p))?.entry;
}

// --- Не ресурсы игры: записи prophecy-files.txt, которые не грузятся загрузчиками этого этапа ---
const NON_RESOURCES: [RegExp, string][] = [
  [/^\/(lib|usr\/X11R6\/lib)\/.*\.so(\.\d+)*$/, 'системная библиотека (libc, X11) — среда эталона'],
  [/^\/etc\/ld\.so\.cache$/, 'кэш динамического компоновщика — среда эталона'],
  [/^\/usr\/local\/lib\/dspshim\.so$/, 'наша подменная библиотека эталона (этап 0), не файл игры'],
  [/^\/dev\//, 'устройство (CD-привод, звук) — не файл'],
  [/^\/cdimage\//, 'образ диска: игра проверяет наличие CD (защита/CD-audio), данных не грузит'],
  [/^\/etc\/cdtracks\.txt$/, 'таблица CD-дорожек для эмуляции CD-audio в эталоне (этап 0), не файл игры'],
  [/^\/mnt\/cdrom\/cd\.key$/, 'метка/ключ диска для проверки CD (9 байт "Theocracy"), не ресурс'],
  [/^lib[^/]*\.so(\.\d+)*$/, 'библиотека движка/игры (libmvos*, libsmpeg) — код, не данные'],
  [/^gmon\.out$/, 'профиль gprof, пишется при выходе — служебный файл эталона'],
  [/^mvos\.log$/, 'журнал движка — пишется игрой'],
  [/^save\/.*\.tsg$/i, 'сохранение — создаёт сама игра; формат сохранений — отдельная задача, не ресурс данных'],
];

/** Если путь — не ресурс игры, вернуть причину; иначе null. */
export function nonResourceReason(path: string): string | null {
  for (const [re, why] of NON_RESOURCES) if (re.test(path)) return why;
  return null;
}
