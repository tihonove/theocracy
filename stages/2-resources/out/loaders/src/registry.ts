// Реестр: путь файла игры → загрузчик формата, пометка «не нужен для Prophecy» или «не ресурс».
// Путь — относительный от каталога игры, как в prophecy-files.txt (`data/fonts/menu.mft`, `mvos.cfg`);
// сравнение без учёта регистра. Правила проверяются по порядку — частные (по пути) ставить ВЫШЕ общих (по расширению).
//
// Как добавить формат: файл src/formats/<имя>.ts с readX(r) и parseX(bytes), затем ОДНА строка в RULES ниже.

import type { ReadFn } from './reader.ts';
import { readMft } from './formats/mft.ts';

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
  // --- по расширению ---
  { match: ext('mft'), entry: loader('mft', readMft) },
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
