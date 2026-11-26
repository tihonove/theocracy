// Выделения сцен набора a5-new / a5-s6-year этапа 14 по признакам (копия picks из tests/panels-a5-frames.test.ts — тест-файл
// импортировать нельзя: его describe выполнились бы второй раз). Этап 24, кусок В2: tests/help-panels.test.ts.
import { menOf, type GameState, type Man } from '../../src/core/index.ts';
import { PROVINCE } from './panel-frames.ts';

const COMM = 10, ARCHER = 6, SWORD = 26, SPEAR = 1, FARMER = 15, SLAVE = 25, BUILDER = 8, DRIVER = 0x1e, LAMA = 0x1c; // число: касты (CASTES)
const PRIESTS = [21, 22]; // число: Moon / Star priest (консоль: moonpriest, starpriest)

/** Выделения кадров по признакам (сохранение — конец прогона). */
export function picks(st: GameState): Record<string, number[]> {
  const p = st.save.game.realm.provinces.items[PROVINCE]!;
  const groups = p.men[0]!.groups;
  const inGroup = new Set(groups.flatMap(g => [g.leader.index, ...g.members.map(m => m.index)]));
  const used = new Set<number>();
  const fresh = (caste: number): number => { // новый человек из консоли: полные HP/ST, без опыта, не в отряде
    const m = menOf(p.men[0]!).filter(x => x.caste === caste && !used.has(x.index) && !inGroup.has(x.index) && x.xp === 0 && x.cur[0] === x.max[0] && x.cur[1] === x.max[1])
      .sort((a, b) => b.index - a.index)[0];
    if (!m) throw new Error(`нет нового человека касты ${caste}`);
    used.add(m.index);
    return m.index;
  };
  const sq = groups.find(g => g.leader.caste === COMM && g.members.map(m => m.caste).sort((a, b) => a - b).join() === [ARCHER, ARCHER, SWORD, SWORD].join());
  const drv = groups.find(g => g.leader.caste === DRIVER && g.members.length === 2 && g.members.every(m => m.caste === LAMA)); // число: две ламы
  const items = menOf(p.men[0]!).find((m: Man) => m.caste === COMM && m.items.length > 0); // Comm1 из консоли с предметами (a5-s6-year — подобран один)
  if (!sq || !drv || !items) throw new Error('нет отряда / погонщика / Comm1 с предметами');
  const L = sq.leader.index;
  const priest = menOf(p.men[0]!).filter(m => PRIESTS.includes(m.caste) && m.sphere !== 5).sort((a, b) => b.index - a.index)[0]!; // число: сфера 5 — не жрец
  return {
    'grp3': [L, ...sq.members.map(m => m.index)],
    'lead-sq': [L],
    'grp-sq': [L, fresh(SPEAR), fresh(FARMER)],
    'grp5': [fresh(ARCHER), fresh(SPEAR), fresh(FARMER), fresh(SLAVE), fresh(BUILDER)],
    'priest': [priest.index],
    'drv-grp': [drv.leader.index, ...drv.members.map(m => m.index)],
    'driver': [drv.leader.index],
    'items': [items.index],
  };
}

