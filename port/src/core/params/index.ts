// Модуль параметров баланса: единственный источник чисел баланса для симуляции (критерий 2 этапов реализации).
// Список параметров, тип и значение по умолчанию — таблица table.gen.ts (из stages/4-balance/out/balance/params.tsv);
// значение = строка из data/selap.txt (секция cls, ключ), разобранная как strtol (int) или strtod (double) —
// так делает загрузчик игры Selap_Load 0x80b3e70 📖; ключа нет — значение по умолчанию из .data.
// Разбор selap.txt (RSA4096 + ini движка) — загрузчик этапа 2 (@loaders/formats/ini.ts).

import { iniGet, parseIni } from '@loaders/formats/ini.ts';
import { PARAM_DEFS } from './table.gen.ts';

export { PARAM_DEFS };
export type ParamKey = (typeof PARAM_DEFS)[number][0];
export type ParamType = 'int' | 'double';
/** Статус по коду: P — читает функция Prophecy, p — Prophecy по классу, x — вне Prophecy, '-' — не читается. */
export type ParamStatus = 'P' | 'p' | 'x' | '-';
export interface ParamInfo { key: ParamKey; cls: string; type: ParamType; def: number; status: ParamStatus }

/** Значения всех параметров по имени: `params.CORNSTRENGTH`. Простые данные — часть состояния/настроек прогона. */
export type Params = Readonly<Record<ParamKey, number>>;

export const PARAM_INFO: Readonly<Record<ParamKey, ParamInfo>> = Object.fromEntries(
  PARAM_DEFS.map(([key, cls, type, def, status]) => [key, { key, cls, type, def, status }]),
) as Record<ParamKey, ParamInfo>;

export const PARAM_KEYS: readonly ParamKey[] = PARAM_DEFS.map(d => d[0]);

const SPACE = /^[ \t\n\v\f\r]*/;
const INT32_MAX = 0x7fffffff; // число: предел long на i386
const INT32_MIN = -0x80000000; // число: предел long на i386

/** strtol(s, 0, 10) glibc на i386 (long = 32 бита): пробелы, знак, цифры; нет цифр — 0; переполнение — LONG_MAX/LONG_MIN. */
export function strtol(s: string): number {
  const m = /^([+-]?)(\d+)/.exec(s.replace(SPACE, ''));
  if (!m) return 0;
  const v = Number((m[1] === '-' ? '-' : '') + m[2]);
  return v > INT32_MAX ? INT32_MAX : v < INT32_MIN ? INT32_MIN : v;
}

/** strtod(s, 0): самый длинный десятичный префикс числа; нет — 0. (inf/nan/hex в selap.txt не встречаются.) */
export function strtod(s: string): number {
  const m = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.replace(SPACE, ''));
  return m ? Number(m[0]) : 0;
}

/** Все параметры со значениями по умолчанию (как до чтения selap.txt). */
export function defaultParams(): Params {
  return Object.fromEntries(PARAM_DEFS.map(d => [d[0], d[3]])) as Params;
}

/** Значения из selap.txt (байты файла как есть, RSA4096) поверх умолчаний. */
export function paramsFromSelap(selap: Uint8Array): Params {
  const ini = parseIni(selap);
  const out: Record<string, number> = {};
  for (const [key, cls, type, def] of PARAM_DEFS) {
    const s = iniGet(ini, cls, key);
    out[key] = s === undefined ? def : type === 'int' ? strtol(s) : strtod(s);
  }
  return out as Params;
}

/** Путь файла параметров в каталоге игры. */
export const SELAP_PATH = 'data/selap.txt';
