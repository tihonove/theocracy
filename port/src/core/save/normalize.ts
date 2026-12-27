// Д-1 (stages/3-cross-check/out/discrepancies.md#d-1): оригинал после «загрузка → сохранение» меняет ~4266 байт с периодом 2.
// Причина 📖 (cManList::Load FUN_08147540, work/4-balance/readable/theocracy.real/_other/08140000-0814ffff.c):
//   лидеры и одиночки добавляются в конец списка (FUN_08147b60), а члены отряда — В ГОЛОВУ списка подчинённых лидера
//   (`*man = leader->inferiors; leader->inferiors = man`); запись (FUN_081476b0) идёт по списку от головы.
//   Итог: порядок членов каждого отряда при загрузке переворачивается; два цикла — снова исходный порядок (период 2).
// ✅ эталон: writeSave(loadNormalize(readSave(S0))) = S1 побайтно с 0x40 на всех парах work/5-core (port/tests/save-oracle.test.ts).
// Заголовок 0x00–0x3f (имя позиции; после \0 — неинициализированная память) оригинал пишет заново при каждом сохранении —
// повторить нельзя (и не нужно — загрузка его не читает, кроме имени в списке слотов); см. withTitle ниже и
// stages/5-core/out/scenarios.md. Порт пишет имя + \0 + нули.

import type { EmpireAI, ManList, Province, RealmUnit, SaveData } from './types.ts';
import { TITLE_SIZE } from './codec.ts';

function reverseMembers(l: ManList): ManList {
  return { ...l, groups: l.groups.map(g => ({ ...g, members: [...g.members].reverse() })) };
}

function province(p: Province): Province {
  return {
    ...p,
    men: p.men.map(reverseMembers),
    enterPositions: p.enterPositions.map(e => ({ ...e, men: reverseMembers(e.men) })),
  };
}

const unit = (u: RealmUnit): RealmUnit => ({ ...u, men: reverseMembers(u.men) });
const ai = (a: EmpireAI | null): EmpireAI | null => (a ? { ...a, men: reverseMembers(a.men) } : a);

/** Что делает с моделью загрузка в оригинале (Д-1): члены каждого отряда — в обратном порядке. Вход не меняется.
 *  Касается всех cManList потока: люди провинций, точки входа, отряды Realm, cEmpireAI (все грузятся FUN_08147540 📖). */
export function loadNormalize(s: SaveData): SaveData {
  const r = s.game.realm;
  return {
    ...s,
    game: {
      ...s.game,
      realm: {
        ...r,
        provinces: { ...r.provinces, items: r.provinces.items.map(province) },
        realmUnits: { ...r.realmUnits, items: r.realmUnits.items.map(unit) },
      },
      empireAI: s.game.empireAI.map(ai),
    },
  };
}

/** Сохранения порта до этапа 105 (замечание 71): у повышенного бойца отряда номер оставался в клетках сеток прежнего командира
 *  (combat/capture.ts cloneAsCaste). У оригинала живой человек командирской касты в чужой сетке не бывает (подчинённый —
 *  только не командир, Man_AddInferior; выход из отряда обнуляет клетки, FUN_080a7870 📖), поэтому такие клетки — пустые.
 *  Клетка самого командира и сетки призраков-командиров не трогаются. Меняет `s` на месте. */
export function freePromotedCells(s: SaveData): SaveData {
  const r = s.game.realm;
  const lists = [...r.provinces.items.flatMap(p => [...p.men, ...p.enterPositions.map(e => e.men)]), ...r.realmUnits.items.map(u => u.men),
    ...s.game.empireAI.flatMap(a => (a ? [a.men] : []))];
  const leaders = new Set<number>();
  for (const l of lists) for (const g of l.groups) if (g.leader.doing !== GHOST) leaders.add(g.leader.index);
  for (const l of lists) for (const { leader } of l.groups) {
    if (!leader.grids || leader.doing === GHOST) continue;
    const { cells, w } = leader.grids;
    cells.forEach((c, i) => {
      const own = leader.unk1be[2 * i]! + leader.unk1be[2 * i + 1]! * w; // число: место командира в сетке i — пара (x, y)
      for (let k = 0; k < c.length; k++) if (k !== own && c[k] !== leader.index && leaders.has(c[k]!)) c[k] = 0;
    });
  }
  return s;
}
const GHOST = 10; // число: doing 10 — призрак

/** Имя позиции в заголовке, как его пишет окно сохранения: текст (latin1) + \0, остаток — нули (у оригинала — мусор памяти ✅,
 *  его не повторяем). По умолчанию оригинал предлагает дату «ГГГГ/ММ/ДД» ✅ (кадр save-name). */
export function withTitle(s: SaveData, text: string): SaveData {
  const title = new Array<number>(TITLE_SIZE).fill(0);
  for (let i = 0; i < Math.min(text.length, TITLE_SIZE - 1); i++) title[i] = text.charCodeAt(i) & 0xff;
  return { ...s, title };
}
