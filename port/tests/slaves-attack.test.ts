// Этап 73, замечание 44 «при нападении на провинцию рабы прячутся в здания, а не таскают» (stages/73-slaves-attack/out/
// research.md). Правка — economy/work.ts по флагу hostilesPresent (шов battleOps().hostiles(), модуль боя):
//   • Building_DispatchCarriers 0x81b6d70 — при флаге новых носильщиков нет;
//   • Building_DispatchCarriersFor 0x81b7110 — раб пришёл в своё здание при флаге: входит и остаётся;
//   • cMan_Slave::vslot52 0x8250a90 → vslot61 0x8251e20 — при флаге команда носильщика и картинка груза сброшены, раб идёт к
//     месту работы.
// Записи эталона — tests/slaves-attack-oracle.test.ts. Здесь — по правке, на новой партии порта (25, стройка, 8 рабов).
import { describe, expect, it } from 'vitest';
import { CASTES, loadGame, menOf, readSave, saveGame, stepInPlace, type Man } from '../src/core/index.ts';
import { createMan } from '../src/economy/index.ts';
import { ctxOf, selap } from './lib/economy.ts';
import { frame, hostiles, newGameSite, portMen, prov, SLAVE, type PortSim } from './lib/slaves-attack.ts';

const FOE_AT: readonly [number, number][] = [[129, 204], [130, 205], [130, 203]]; // число: клетки мечников консоли эталона a-newgame
/** Чужие в дальнем углу карты 25 — свои бойцы их не видят, тревога держится (подмостки теста). */
const FOE_FAR: readonly [number, number][] = [[12, 12], [14, 12], [12, 14]]; // число: клетки людей у угла карты
const SWORD = CASTES.indexOf('Swordsman');

/** Чужие консолью (как `man swordsman 1 3` эталона); `far` — в дальнем углу (тревога держится). */
function foes(p: PortSim, far = false, caste = SWORD, tribe = 1): Man[] {
  return (far ? FOE_FAR : FOE_AT).map(([x, y]) => {
    const m = createMan(p.s, prov(p), caste, tribe, 3, ctxOf(p.s, selap())); // число: причина 3 — на карте
    m.x = x; m.y = y;
    return m;
  });
}
const siteMen = (p: PortSim, site: number): Man[] => [...portMen(p).values()].filter(m => m.caste === SLAVE && m.workBuilding === site);
const frames = (p: PortSim, n: number, each?: () => void) => { for (let k = 0; k < n; k++) { frame(p); each?.(); } };

describe('замечание 44: рабы при нападении на провинцию (economy/work.ts по hostilesPresent)', () => {
  it('мир: носильщики стройки ходят (контроль — без врагов)', async () => {
    const { p, site } = await newGameSite();
    let carried = 0;
    frames(p, 300, () => { carried = Math.max(carried, siteMen(p, site).filter(m => m.work?.cmd).length); }); // число: кадров
    expect(hostiles(p)).toBe(false);
    expect(carried).toBeGreaterThan(0);
  }, 120_000);

  it('DispatchCarriers при тревоге: новых носильщиков нет, внутри остаются (✅ a-newgame: за тревогу никто не вышел)', async () => {
    const { p, site } = await newGameSite();
    foes(p, true);
    let carried = 0, alarm = 0;
    frames(p, 200, () => { if (hostiles(p)) { alarm++; carried = Math.max(carried, siteMen(p, site).filter(m => m.work?.cmd).length); } }); // число: кадров
    expect(alarm).toBe(200); // число: кадров
    expect(carried).toBe(0);
    expect(siteMen(p, site).every(m => !m.unkB1)).toBe(true);
  }, 120_000);

  it('vslot61 по флагу: носильщик с грузом — команда и картинка сброшены, идёт к месту работы (✅ a-newgame 1390…1392)', async () => {
    const { p, site } = await newGameSite();
    frames(p, 400, () => undefined); // число: кадров — носильщики разошлись
    const car = siteMen(p, site).filter(m => m.work?.cmd && !m.building);
    expect(car.length).toBeGreaterThan(0);
    foes(p);
    frames(p, 6); // число: кадров — флаг (шаг 4) и ворота логики (≤ 4 кадров)
    expect(hostiles(p)).toBe(true);
    for (const m of car) {
      expect(m.work?.cmd ?? null, `${m.index}: команда`).toBeNull();
      expect(m.unkB1, `${m.index}: картинка груза`).toBe(0);
      const g = m.work?.goal;
      if (!m.building) expect(g && 'building' in g ? g.building : 0, `${m.index}: идёт к месту работы`).toBe(site);
    }
  }, 120_000);

  it('DispatchCarriersFor при тревоге: дошедший домой входит и остаётся; отбой — снова носят', async () => {
    const { p, site } = await newGameSite();
    frames(p, 400); // число: кадров
    const enemies = foes(p, true);
    let inside = 0;
    frames(p, 600, () => { inside = Math.max(inside, siteMen(p, site).filter(m => m.building === site).length); }); // число: кадров
    const all = siteMen(p, site);
    expect(all.filter(m => m.work?.cmd).length).toBe(0);
    expect(inside).toBeGreaterThan(all.length / 2); // больше квоты «остаются внутри» — вернувшиеся вошли
    // отбой: чужие убиты (menKill — Man_Die) — флаг 0 в следующем кадре, DispatchCarriers снова выпускает рабов сверх квоты
    stepInPlace(p.s, { dtUs: 0, commands: [{ type: 'menKill', tribe: 1, province: 25, men: enemies.map(m => m.index) }] }, p.mods, selap(), p.world); // число: племя 1, провинция 25
    let carried = 0;
    frames(p, 40, () => { if (!hostiles(p)) carried = Math.max(carried, siteMen(p, site).filter(m => m.work?.cmd).length); }); // число: кадров (< 50 — до конца боя)
    expect(hostiles(p)).toBe(false);
    expect(carried).toBeGreaterThan(0);
  }, 120_000);

  it('рабы без работы при тревоге стоят (✅ K1 этапа 17, a-newgame: ни один не вошёл в здание)', async () => {
    const { p } = await newGameSite();
    const free = [...portMen(p).values()].filter(m => m.caste === SLAVE && !m.workBuilding && m.tribe === 0);
    foes(p, true);
    frames(p, 120); // число: кадров
    expect(free.every(m => m.building === 0)).toBe(true); // никто не прячется (места работы нет — cWorker::vslot52 никуда не ведёт)
    expect(free.filter(m => m.work?.goal).map(m => m.index)).toEqual([]); // и экономика никого никуда не ведёт
  }, 120_000);

  it('тот же ввод — то же состояние; сохранение в тревогу читается обратно без потерь', async () => {
    const run = async () => {
      const { p } = await newGameSite(); frames(p, 300); foes(p, true); frames(p, 150); // число: кадров
      const snap = JSON.stringify([...portMen(p).values()].filter(m => m.caste === SLAVE).map(m => [m.index, m.x, m.y, m.building, m.unkB1, m.work?.cmd ?? null, m.work?.goal ?? null]));
      stepInPlace(p.s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, p.mods, selap(), p.world);
      return { snap, bytes: saveGame(p.s) };
    };
    const a = await run(), b = await run();
    expect(a.snap).toBe(b.snap);
    expect(Buffer.from(a.bytes).equals(Buffer.from(b.bytes))).toBe(true);
    const back = loadGame(a.bytes); // формат .tsg: живых полей тревоги в нём нет — читается обратно
    expect(menOf(back.save.game.realm.provinces.items[25].men[0]).filter(m => m.caste === SLAVE && m.workBuilding).length).toBe(8); // число: провинция 25, 8 назначенных
    expect(readSave(a.bytes).game.realm.provinces.items[25].men[1].singles.length).toBe(FOE_AT.length); // число: провинция 25, племя 1
  }, 240_000);
});
