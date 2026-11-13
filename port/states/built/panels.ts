// Состояния каталога этапа 14 (панели провинции): правки именованных полей провинции 25 (Halls of Freedom) стартового
// состояния. Смотреть в видах panel-* лаборатории (src/app/panel-lab.ts). Правил игры здесь нет.
import { menOf, type GameState, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Ok заставки, Halls of Freedom)
const TRIBE = 0; // число: племя игрока Prophecy
const BOSS = 38; // число: тип Bossbld (BUILDING_TYPES)
const HUT = 17; // число: тип Hut — Lumberyard (BUILDING_TYPES; панель построек — рамка 0)
const EXTRA = 5; // число: сколько лесопилок добавить (своё — для списка Province Info)
const HP = 0, ST = 1; // число: Man.cur — индексы HP, ST
const XP_HALF = 500; // число: половина предела опыта 0..1000 (structs.md)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25];

export const PANEL_STATES: readonly BuiltState[] = [
  {
    id: 'panels-all-enabled',
    title: 'панели: все постройки разрешены',
    description: 'Province.globalTable провинции 25 (0x3a байт — таблица DAT_0865a760 «постройка разрешена», cProvince 39630 📖) = 1: ' +
      'в сетке построек заняты все рамки обеих страниц (FUN_080de8b0).',
    build(s) { const p = p25(s); p.globalTable = p.globalTable.map(() => 1); return s; },
  },
  {
    id: 'panels-none-enabled',
    title: 'панели: ни одна постройка не разрешена',
    description: 'Province.globalTable провинции 25 (DAT_0865a760 📖) = 0: в сетке только пустые рамки и переключатель страниц.',
    build(s) { const p = p25(s); p.globalTable = p.globalTable.map(() => 0); return s; },
  },
  {
    id: 'panels-side-open',
    title: 'панели: боковая открыта при входе',
    description: 'Province.panelToggle (+0x400f9 📖) провинции 25 = 1 — при входе боковая панель видна (окно карты 640).',
    build(s) { p25(s).panelToggle = 1; return s; },
  },
  {
    id: 'panels-construction',
    title: 'панели: храм строится',
    description: 'У храма (Bossbld) провинции 25 underConstruction (+0xb8 📖) = 1: в панели постройки — картинка храма ' +
      'с надписью Under Construction, полоса готовности — место расчёта (цена — правила этапа 7), подпанель стройки cVOBldConstr.',
    build(s) { const b = p25(s).buildings.find(x => x.type === BOSS && x.tribe === TRIBE); if (b) b.underConstruction = 1; return s; },
  },
  {
    id: 'panels-many-lumberyards',
    title: 'панели: ещё 5 лесопилок',
    description: 'В провинцию 25 добавлены 5 копий своей постройки типа Hut (Lumberyard) с новыми Building.index (+0x17 📖): число в списке ' +
      'построек Province Info растёт (готовые по типу, FUN_0807b7e0).',
    build(s) {
      const p = p25(s), src = p.buildings.find(x => x.type === HUT && x.tribe === TRIBE) ?? p.buildings.find(x => x.tribe === TRIBE);
      if (!src) return s;
      let next = Math.max(...p.buildings.map(b => b.index)) + 1;
      for (let i = 0; i < EXTRA; i++) p.buildings.push({ ...structuredClone(src), type: HUT, index: next++ });
      return s;
    },
  },
  {
    id: 'panels-wounded',
    title: 'панели: свои ранены и устали',
    description: 'Свои люди провинции 25: текущие HP и ST (Man.cur[0], [1] ✅) — половина максимума, опыт (Man.xp ✅) = 500: ' +
      'полосы HP/ST/XP панели группы (cVOSelectedSumLine) — на половину.',
    build(s) {
      for (const l of p25(s).men) for (const m of menOf(l)) if (m.tribe === TRIBE) {
        m.cur[HP] = Math.trunc((m.max[HP] ?? 0) / 2); m.cur[ST] = Math.trunc((m.max[ST] ?? 0) / 2); m.xp = XP_HALF; // число: половина максимума
      }
      return s;
    },
  },
];
