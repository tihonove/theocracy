// Этап 68 (замечание 35): событие такта → сообщение полосы (FUN_0806a170 / FUN_08069fd0 → FUN_08069f40). Чистый код оболочки.
// Разбор — stages/68-realm-events/out/research.md §1.1.
//
// Симуляция порождает события realmMessage / economyMessage ровно там, где оригинал зовёт FUN_0806a170 / FUN_08069fd0 (этапы 7,
// 10, 21). Здесь — то, чего симуляция не знает:
//   • интервал DAT_0859b900 +4 (0 или 60 с) между сообщениями одного номера — по системному времени (cDayTime::SetBySys): меньше
//     интервала — сообщения нет вообще; последнее время номера пишет FUN_08069f40. Время — шов «время» оболочки (сумма dt кадров),
//     в тестах детерминировано (MsgInterval);
//   • текст: sprintf строки message_* (english.sdb) с именем провинции (FUN_081d4ee0 → provincename_<номер>), здания (vslot8 —
//     building_*) и племени (FUN_08159f70 — TribeName_<номер>); порядок аргументов в декомпиляте потерян — по смыслу строк ❓,
//     ✅ журнал эталона «Halls of Freedom: Unemployed workers», «A Lumberyard has built in the Halls of Freedom»;
//   • класс: cProvMsg (провинция, x/y здания, режим входа 1/2/4), cUnitMsg (отряд; только отряд игрока — FUN_0812c1e0 = племя
//     игрока), cMsg «караван умер» (флаг истории 1), иначе отладочное cMsg «Warinig!! : fura uzenet : %d» (small_black, без флага).
// Готовое сообщение уходит в ядро командой realmMsgPost (очередь — часть .tsg, core/msgbar.ts) — или, пока игрок в провинции, в
// полосу провинции (FUN_08069f40 кладёт в текущую полосу DAT_084c912c; research.md §1.7).

import { BAR_MSG, BUILDING_TYPES, msgCurrent, type BarMsg, type GameEvent, type GameState, type Realm } from '../core/index.ts';
import type { Frame, Resources } from '../view/index.ts';
import { LETTER_IMG, paintLetterButton } from '../view/index.ts';
import { FONT_RED, msgFont } from '../view/panels/index.ts';
import { paintMsgBar, type MsgBar } from './msgbar.ts';
import { MESSAGES } from '../sound/table.gen.ts';
import { BLD_NAME_KEYS } from '../view/panels/province/tables.gen.ts';

/** Срок жизни сообщения — таблица DAT_0859b900 +0 (FUN_0806b1a0): 6000 у всех номеров; отладочное cMsg — 6000. */
export const MSG_LIFE = 6000; // число: FUN_0806b1a0 (+0 = 6000 для k = 0…0x11), FUN_0806a170 default (cMsg(…, 6000, …))
const SEC_US = 1e6; // число: мкс в секунде (cDayTime — секунды системного времени)

/** Номер сообщения → класс, строка .sdb, режим входа cProvMsg (+0x30), аргументы %s по порядку. */
interface MsgKind { cls: 'prov' | 'unit' | 'die'; key: string; mode?: 1 | 2 | 4; // число: режимы входа cProvMsg +0x30 (FUN_081fa470)
  args: readonly ('prov' | 'bld' | 'tribe')[]; atBuilding?: boolean }
/** FUN_0806a170 (switch) и FUN_08069fd0 (0xc…0xe, 0x10 — cUnitMsg) 📖. */
export const MSG_KINDS: Readonly<Record<number, MsgKind>> = {
  0: { cls: 'prov', key: 'message_attack', mode: 4, args: ['prov', 'tribe'] }, // число: FUN_081ca000(…, 0, 0, 4, …)
  1: { cls: 'prov', key: 'message_unitattack', mode: 1, args: ['prov'] }, // число: режим 1
  2: { cls: 'prov', key: 'message_build_complette', mode: 2, args: ['bld', 'prov'], atBuilding: true }, // число: режим 2, x/y здания (+0x98/+0x9c)
  3: { cls: 'prov', key: 'message_starving', mode: 1, args: ['prov'] }, // число: режим 1
  4: { cls: 'prov', key: 'message_storefull', mode: 1, args: ['prov'] }, // число: режим 1
  5: { cls: 'prov', key: 'message_manrest', mode: 1, args: ['prov'] }, // число: режим 1
  6: { cls: 'prov', key: 'message_noresource', mode: 2, args: ['prov', 'bld'], atBuilding: true }, // число: режим 2
  7: { cls: 'prov', key: 'message_notenoughresource', mode: 2, args: ['prov', 'bld'], atBuilding: true }, // число: режим 2
  8: { cls: 'prov', key: 'message_noslaveresource', mode: 2, args: ['prov', 'bld'], atBuilding: true }, // число: режим 2
  9: { cls: 'prov', key: 'message_noworkerbuild', mode: 2, args: ['prov', 'bld'], atBuilding: true }, // число: режим 2
  10: { cls: 'prov', key: 'message_chnatural', mode: 1, args: ['prov'] }, // число: режим 1
  0xb: { cls: 'prov', key: 'message_unitarrive', mode: 1, args: [] }, // число: режим 1 (строка без %s)
  0xd: { cls: 'unit', key: 'message_unitstarving', args: [] }, // число: номер сообщения (FUN_08069fd0 / FUN_0806a170)
  0xe: { cls: 'unit', key: 'message_unitwait', args: [] }, // число: номер сообщения (FUN_08069fd0 / FUN_0806a170)
  0xf: { cls: 'die', key: 'message_unitdie', args: [] }, // число: номер сообщения (FUN_08069fd0 / FUN_0806a170)
  0x10: { cls: 'unit', key: 'message_unitnores', args: [] }, // число: номер сообщения (FUN_08069fd0 / FUN_0806a170)
  0x11: { cls: 'prov', key: 'message_mineempty', mode: 2, args: ['prov'], atBuilding: true }, // число: режим 2, x/y шахты
};
/** Отладочная строка FUN_0806a170 default / FUN_08069fd0 (номер вне таблицы). */
export const MSG_DEBUG = 'Warinig!! : fura uzenet : %d';
const UNIT_TRIBE = 4; // число: поле 4 записи cRealmUnit — племя (FUN_0812c1e0; view/realm/realm.ts UNIT_TRIBE)

/** Интервал между сообщениями одного номера (DAT_0859b900 +4, секунды системного времени): последнее время номера пишет
 *  FUN_08069f40; первое сообщение номера проходит всегда (у оригинала «последнее» = 0 с запуска — системное время больше). */
export class MsgInterval {
  private last = new Map<number, number>();
  /** Пропустить ли сообщение k в момент nowUs (мкс времени оболочки); пропущенное — запомнить. */
  pass(k: number, nowUs: number): boolean {
    const iv = MESSAGES[k]?.interval ?? 0, l = this.last.get(k);
    if (l !== undefined && iv && nowUs - l < iv * SEC_US) return false;
    this.last.set(k, nowUs);
    return true;
  }
  reset(): void { this.last.clear(); }
}

/** Источник строк (Resources.str). */
export interface MsgText { str(key: string): string }

/** sprintf с %s / %d по порядку. */
export function sprintf(fmt: string, args: readonly (string | number)[]): string {
  let i = 0;
  return fmt.replace(/%[sd]/g, () => String(args[i++] ?? ''));
}

/** Событие такта → номер сообщения и его предмет (null — не сообщение панели). */
export function msgEventOf(e: GameEvent): { code: number; province?: number; unit?: number; tribe?: number; building?: number } | null {
  if (e.type === 'realmMessage') return { code: e.code, province: e.province, unit: e.unit, tribe: e.tribe };
  if (e.type === 'economyMessage') return { code: e.code, province: e.province, building: e.building };
  return null;
}

/**
 * Сообщение по событию (FUN_0806a170 / FUN_08069fd0), без интервала: готовый текст, класс, поля. null — сообщения нет
 * (cUnitMsg чужого отряда: FUN_08069fd0 проверяет племя отряда до всего).
 */
export function realmMsgOf(ev: NonNullable<ReturnType<typeof msgEventOf>>, s: GameState, t: MsgText): BarMsg | null {
  const g = s.save.game, kind = MSG_KINDS[ev.code];
  const base = { flag: 0, left: MSG_LIFE, history: 1 };
  if (!kind) return { ...base, type: BAR_MSG.msg, flag: 0, history: 0, text: sprintf(MSG_DEBUG, [ev.code]), extra: [] }; // cMsg(…, 6000, small_black)
  if (kind.cls === 'unit') {
    const u = ev.unit !== undefined ? g.realm.realmUnits.items[ev.unit] : undefined;
    if (!u || u.fields[UNIT_TRIBE] !== g.playerTribe) return null;
    return { ...base, type: BAR_MSG.unit, text: t.str(kind.key), extra: [0, ev.unit!] };
  }
  if (kind.cls === 'die') return { ...base, type: BAR_MSG.msg, text: t.str(kind.key), extra: [] }; // case 0xf: cMsg, +8 = 1, small_red (msgFont — по флагу)
  const p = ev.province ?? 0;
  const prov = g.realm.provinces.items[p];
  const b = ev.building !== undefined ? prov?.buildings.find(x => x.index === ev.building) : undefined;
  const name = (a: 'prov' | 'bld' | 'tribe'): string => {
    if (a === 'prov') return t.str(`provincename_${p}`);
    if (a === 'tribe') return t.str(`TribeName_${ev.tribe ?? 0}`);
    const k = b ? BLD_NAME_KEYS[b.type] : null;
    return k ? t.str(k) : (b ? BUILDING_TYPES[b.type] ?? '' : '');
  };
  const at = kind.atBuilding && b ? [b.x >>> 0, b.y >>> 0] : [0, 0];
  return { ...base, type: BAR_MSG.prov, text: sprintf(t.str(kind.key), kind.args.map(name)), extra: [0, p, at[0], at[1], kind.mode ?? 1] };
}

/** Полоса Realm для вида: подсказка и часы — из base (оболочка), сообщения и текущее — из очереди ядра (realm.msgBar);
 *  id — по объекту (idOf; «та же строка» +0x80 сравнивает указатели), срок не считается — сообщения убирает ядро. */
export function realmQueueBar(r: Realm, base: MsgBar, idOf: (m: BarMsg) => number): MsgBar {
  const msgs = (r.msgBar.lists[0] ?? []).map(m => ({ id: idOf(m), key: '', text: m.text, red: msgFont(m) === FONT_RED, expire: Number.MAX_SAFE_INTEGER }));
  return { ...base, msgs, current: msgCurrent(r), letter: r.msgBar.letterButton !== 0 };
}

/** Нарисовать полосу Realm: кнопка письма (если видна; нажата / фокус) и текст. */
export function paintRealmBar(f: Frame, res: Resources, bar: MsgBar, pressed = false, focus = false): void {
  if (bar.letter && res.has(LETTER_IMG)) paintLetterButton(f, res, pressed, focus);
  paintMsgBar(f, res, bar);
}
