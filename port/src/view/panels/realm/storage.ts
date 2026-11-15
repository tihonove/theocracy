// Storage Limit Panel — cPricesPanel (этап 14, кусок Б). Чистый код. Разбор — stages/14-panels/src/notes/realm-storage.md.
//
// Открывается в Realm: кнопка 4.raw (0xc8, 3; сообщение 0xa5b4) или клавиша p (0x1b) → режим карты 1 «ePricePanel»
// (курсор data/8/priceinf.raw) → левый клик по СВОЕЙ провинции (FUN_081a9500) → построитель FUN_081ac4b0; ещё — кнопкой
// Limit экрана Province Info (сообщение 0x801). Время: конструктор — FUN_081f93f0 (запереть), деструктор 0x82d8590 — отпереть.
// Paint 0x82d8720: фон pricea.raw (AMask), заголовок HTLE_Price, «Stored» (FUN_081d45c0(prov, i, 1)) ×6; дети в порядке
// вставки: Cancel (0x1092), 6 × cVOValueBox (FUN_08080160: ▲ 0x2000, ▼ 0x2001, число cVONumberWindow), Ok (0x2a).
// Ok и клавиши p / Escape / Return (Process 0x82d86a0): prov+0x40f4c[i] = значение ящика i — команда setStoreLimit; Cancel — закрыть.

import { isStore, type GameState } from '../../../core/index.ts';
import type { Frame } from '../../frame.ts';
import type { Resources } from '../../resources.ts';
import { putText } from '../../text.ts';
import type { Element, Panel } from '../panel.ts';
import { BIG_BLACK, centered, G1, G1B, SMALL_BLACK } from './common.ts';

declare module '../../../core/command.ts' {
  interface TribeCommands {
    /** Лимиты складов провинции (cPricesPanel Ok: prov+0x40f4c[i] = значение, i = 0..5) — заготовка ❓ имя; исполнит этап 7/10. */
    setStoreLimit: { tribe: number; province: number; limits: number[] };
  }
}

export const STORAGE_BG = 'data/realm/trade/pricea.raw';
const PLUS = ['data/provinfo/plus0.raw', 'data/provinfo/plus1.raw'] as const;
const MINUS = ['data/provinfo/minus0.raw', 'data/provinfo/minus1.raw'] as const;
export const STORAGE_HOTKEY = 0x1b; // число: eKeyCode p (cRealmMenu: кнопка 4.raw, +0xbc)
/** Размер pricea.raw и место: MoveToCenter → (245, 119) ✅ кадры storage, info-limit (в заметке §3 — 244: ошибка на 1). */
export const STORAGE_SIZE = { w: 311, h: 362 }; // число: размер pricea.raw
export const STORAGE_AT = centered(STORAGE_SIZE.w, STORAGE_SIZE.h);
/** Ресурсов на панели (строк). */
export const STORAGE_ROWS = 6; // число: цикл FUN_081ac4b0 (i < 6)
const ROW = { y: 99, step: 29, stored: 0x76, box: 0xab }; // число: FUN_081ac4b0 (0x76, 99 + 29·i), ящик (0xab, …)
const BOX = { arrows: 0x31, down: 9, numY: 1, cell: 7, digits: 6 }; // число: FUN_08080160 — ▲ (0x31, 0), ▼ (0x31, 9); cVONumberWindow(шаг 7, 6 разрядов) в (0, 1)
/** Пределы ящика: DAT_084c8fa1[i] (u16) = 0, DAT_084c8fad[i] (u32) = 99999 — байты .data 📖. */
export const LIMIT_MIN = 0, LIMIT_MAX = 99999; // число: DAT_084c8fa1 / DAT_084c8fad
/** Автоповтор (cVOValueBox vslot2 0x8080740): начальная задержка d = 0x28, счётчик 4. */
const REPEAT = { d: 0x28, wait: 4 }; // число: vslot2 0x8080740

export interface StorageUi {
  province: number;
  limits: number[];
  /** Автоповтор зажатой стрелки (cVOValueBox +0x2d0 d, +0x2d4 счётчик). */
  hold: { row: number; dir: 1 | -1; d: number; wait: number } | null;
}

export function storageUiOf(s: GameState, province: number): StorageUi {
  const p = s.save.game.realm.provinces.items[province];
  return { province, limits: Array.from({ length: STORAGE_ROWS }, (_, i) => p?.storageLimit[i] ?? 0), hold: null };
}

/** «Stored» строки i: FUN_081d45c0(prov, i, 1) — Σ stock складов (vslot 0xa8; Store1/2/3, Mstore ❓), готовых (+0xb8 = 0) и +0xb9 = 0.
 *  ✅ s3-built пров. 25: 211, 105, 681, 680, 0, 0; s6-year: 0, 0, 743, 680, 0, 0. */
export function storedOf(s: GameState, province: number, i: number): number {
  const p = s.save.game.realm.provinces.items[province];
  let n = 0;
  if (p) for (const b of p.buildings) if (isStore(b) && !b.underConstruction && !b.unkB9) n += b.stock[i] ?? 0;
  return n;
}

/** FUN_081d4510(prov, 1): свободно в готовых складах — Σ(capacity − Σ запаса ресурсов 0…5) (окно Tharm1, Sum2; этап 16). */
export function storesFreeOf(s: GameState, province: number): number {
  const p = s.save.game.realm.provinces.items[province];
  let n = 0;
  if (p) for (const b of p.buildings) if (isStore(b) && !b.underConstruction && !b.unkB9) n += Math.max(0, b.capacity - b.stock.slice(0, STORAGE_ROWS).reduce((a, x) => a + x, 0));
  return n;
}

/** ▲/▼ ящика (Notify 0x80806a0): v+1, если v+1 < макс, иначе макс; v−1, если v−1 > мин, иначе мин. */
export function stepLimit(v: number, dir: 1 | -1, n = 1): number {
  if (dir > 0) return v + n < LIMIT_MAX ? v + n : LIMIT_MAX;
  return v - n > LIMIT_MIN ? v - n : LIMIT_MIN;
}

export function storageClick(u: StorageUi, id: string): StorageUi | null {
  const m = /^sto-(up|down)-(\d)$/.exec(id);
  if (!m) return null;
  const i = Number(m[2]), limits = [...u.limits];
  limits[i] = stepLimit(limits[i], m[1] === 'up' ? 1 : -1);
  return { ...u, limits };
}

/** Кадр при зажатой стрелке (vslot2, событие 0x40): счётчик −1; на 0 — d = max(1, ⌊9d/10⌋), счётчик = ⌊d/10⌋, шаг ⌊20/(d+1)⌋ + 1. */
export function storageHoldTick(u: StorageUi): StorageUi {
  const h = u.hold;
  if (!h) return u;
  if (h.wait > 0) return { ...u, hold: { ...h, wait: h.wait - 1 } };
  const d = Math.max(1, Math.floor((h.d * 9) / 10)); // число: vslot2 0x8080740 (·9/10)
  const n = Math.floor(20 / (d + 1)) + 1; // число: то же (20/(d+1) + 1)
  const limits = [...u.limits];
  limits[h.row] = stepLimit(limits[h.row], h.dir, n);
  return { ...u, limits, hold: { ...h, d, wait: Math.floor(d / 10) } }; // число: то же (d/10)
}
export const storageHoldStart = (u: StorageUi, row: number, dir: 1 | -1): StorageUi => ({ ...u, hold: { row, dir, d: REPEAT.d, wait: REPEAT.wait } });

/** Число cVONumberWindow (vslot1 0x8080000): цифры от младшей, разряд k в x = (6 − k)·7 − 7, без ведущих нулей. */
export function paintNumber(f: Frame, res: Resources, v: number, x: number, y: number): void {
  const font = res.font(SMALL_BLACK);
  let n = Math.max(0, Math.trunc(v)), k = 0;
  do {
    putText(f, font, String(n % 10), x + (BOX.digits - k) * BOX.cell - BOX.cell, y); // число: десятичные разряды
    n = Math.floor(n / 10); k++; // число: то же
  } while (n > 0 && k < BOX.digits);
}

/** Команда Ok: лимиты провинции. */
export const storageCommand = (u: StorageUi, tribe: number) => ({ type: 'setStoreLimit' as const, tribe, province: u.province, limits: [...u.limits] });

/** at — место окна: MoveToCenter (STORAGE_AT); открытое кнопкой Transportation Panel (0x2f5c / 0x2beb) — ребёнок окна
 *  торговли: MoveToCenter относительно него (FUN_081ac4b0 с родителем, этап 16). */
export function storagePanel(u: StorageUi, at: { x: number; y: number } = STORAGE_AT): Panel {
  return {
    id: 'storage',
    rect: { ...at, ...STORAGE_SIZE },
    source: 'cPricesPanel: FUN_081ac4b0 (построитель), Paint 0x82d8720, Process 0x82d86a0, Notify 0x82d8630; cVOValueBox FUN_08080160; cVONumberWindow 0x8080000',
    elements: () => {
      const out: Element[] = [{ kind: 'image', x: 0, y: 0, img: STORAGE_BG, mode: 'key' }];
      out.push({ kind: 'text', x: 0x9d, y: 0xd, align: 'mid', font: BIG_BLACK, text: x => x.res.str('HTLE_Price') }); // число: Paint 0x82d8720 (0x9d, 0xd)
      for (let i = 0; i < STORAGE_ROWS; i++) {
        out.push({ kind: 'text', x: ROW.stored, y: ROW.y + ROW.step * i, font: SMALL_BLACK, text: x => String(storedOf(x.state, u.province, i)) });
      }
      // Cancel (0x125, 0x14a) выходит за окно (293 + 55 > 311): отсечён окном ❓ — на кадре полоска 18 пикс. — резьба рамки (не рисуем)
      for (let i = 0; i < STORAGE_ROWS; i++) {
        const y = ROW.y + ROW.step * i;
        out.push({ kind: 'button', id: `sto-up-${i}`, x: ROW.box + BOX.arrows, y, img: PLUS[0], pressedImg: PLUS[1], msg: 0x2000, ui: 'storage-click' }); // число: сообщения ▲/▼ cVOValueBox (FUN_08080160)
        out.push({ kind: 'button', id: `sto-down-${i}`, x: ROW.box + BOX.arrows, y: y + BOX.down, img: MINUS[0], pressedImg: MINUS[1], msg: 0x2001, ui: 'storage-click' }); // число: сообщения ▲/▼ cVOValueBox (FUN_08080160)
        out.push({ kind: 'custom', paint: (f, x, at) => paintNumber(f, x.res, u.limits[i], at.x + ROW.box, at.y + y + BOX.numY) });
      }
      out.push({ kind: 'button', id: 'sto-ok', x: 0x89, y: 0x14b, img: G1, pressedImg: G1B, msg: 0x2a, ui: 'storage-ok', // число: FUN_081ac4b0 (0x89, 0x14b)
        label: { font: SMALL_BLACK, text: x => x.res.str('HTLE_OK') } });
      return out;
    },
  };
}

export const storageFiles = (): string[] => [STORAGE_BG, ...PLUS, ...MINUS, G1, G1B, BIG_BLACK, SMALL_BLACK];
