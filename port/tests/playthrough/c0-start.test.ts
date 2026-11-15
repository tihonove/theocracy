// Сквозная партия, кусок c0 (сценарий «а», стройка и обучение): новая партия → провинция 25 → эталон: лагерь (L) и 24 воина в
// него (отряд Realm), вид 2: лесопилка (Hut, тип 17) в (24, 75) и 8 рабов на стройку, казарма (№475) — 2 раба учиться → Realm
// → c0.tsg (518058). Порт: newGame (init.dat) → enterProvince 25 → лагерь теми же точками экрана, что у эталона (клавиша L —
// команда build Tent в клетке под (250, 450); рамка (160, 180)–(300, 365) — выделение порта; правый клик по лагерю — manToBuilding)
// → build + assignWorkers ×2 → leaveProvince. Лагерь — этап 20 (Р-1 этапа 13 закрыт): сравнение без фильтра отряда.
import { describe, expect, it } from 'vitest';
import { menOf } from './lib/control.ts';
import { control, diffPaths } from './lib/control.ts';
import { apply, chunkRecord, frames, hasPlay, playMeta, playSave, playWorld } from './lib/play.ts';
import { start } from '../lib/economy.ts';
import { BUILDING_TYPES, type Man } from '../../src/core/index.ts';
import { cellUnder, manCellUnder, mapWindow, menInRect, screenFromState } from '../../src/view/province/index.ts';
import { combatPose } from '../../src/app/combat-view.ts';

const HUT = 17, SLAVE = 25, BARRACK = 475; // число: тип Hut (Lumberyard), каста раба, №казармы 25 (c0.tsg)
const TENT = BUILDING_TYPES.indexOf('Tent');
// точки экрана эталона — stages/13-playthrough/src/play_oracle.py (CAMP_AT, CAMP_CLICK, WARRIORS_RECT)
const CAMP_AT = { x: 250, y: 450 }, CAMP_CLICK = { x: 240, y: 440 }; // число: щелчок «поставить» и правый клик по лагерю (play_oracle.py)
const WARRIORS = { x0: 160, y0: 180, x1: 300, y1: 365 }; // число: рамка вокруг войска (play_oracle.py WARRIORS_RECT)

describe.skipIf(!hasPlay('c0', 'c0.tsg'))('c0: новая партия → лагерь, стройка, рабы на стройку, обучение (казарма)', () => {
  it('лагерь + build + assignWorkers: постройки, назначения, запасы, люди, отряд Realm, ИИ, миссии = c0.tsg', async () => {
    const s = start();
    const w = await playWorld(s, [25]); // число: Halls of Freedom
    apply(s, [{ type: 'enterProvince', province: 25 }], w);
    // камера при входе — из сохранения (как «Coord1» эталона); окно карты — по боковой панели
    const sc = screenFromState(s, 25), win = mapWindow(sc.panel), view = sc.view;
    // журнал эталона (game.log c0): правый клик по лагерю — «[Caravan Camp] Actual position: TD(39,80) MM(118,238)»
    expect(cellUnder(CAMP_CLICK, view, win)).toEqual({ x: 39, y: 80 }); // число: TD(39,80) — game.log c0
    expect(manCellUnder(CAMP_CLICK, view, win)).toEqual({ x: 118, y: 238 }); // число: MM(118,238) — game.log c0
    // L + щелчок: палатка в клетке под курсором
    const at = cellUnder(CAMP_AT, view, win);
    const ev = apply(s, [{ type: 'build', tribe: 0, province: 25, building: TENT, x: at.x, y: at.y }], w);
    expect(ev.filter(e => e.type === 'buildRefused' || e.type === 'unhandled')).toEqual([]);
    const p25 = s.save.game.realm.provinces.items[25];
    const camp = p25.buildings.at(-1)!;
    expect([camp.type, camp.index, camp.underConstruction]).toEqual([TENT, playMeta('c0').steps[0].camp, 0]); // №629 — meta.json c0 (steps.camp)
    // рамка вокруг войска (выделение порта, province-input: menInRect по рамке в мире ближнего вида)
    const r = { x: WARRIORS.x0 - win.x + view.x, y: WARRIORS.y0 - win.y + view.y, w: WARRIORS.x1 - WARRIORS.x0, h: WARRIORS.y1 - WARRIORS.y0 };
    const sel = menInRect(r, p25, { x: r.x, y: r.y }, r, { pose: combatPose }).filter((m: Man) => m.tribe === 0 && m.cur[0] > 0);
    const o = playSave('c0', 'c0.tsg');
    const unitMen = menOf(o.game.realm.realmUnits.items[0].men).map(m => m.index);
    expect(sel.map(m => m.index).sort((a, b) => a - b)).toEqual([...unitMen].sort((a, b) => a - b)); // те же 24 воина
    // правый клик по лагерю: «в здание» (Man_CmdToBuilding, userCmd 2); эталон ждал 12 с — люди дошли и вошли
    apply(s, [{ type: 'manToBuilding', tribe: 0, province: 25, men: sel.map(m => m.index), building: camp.index }], w);
    const walk = frames(s, 600, w, undefined, () => camp.menInside === unitMen.length); // число: предел кадров (12 с эталона ≈ 144 кадра)
    expect(camp.menInside).toBe(playMeta('c0').steps[0].inCamp); // 24 — meta.json c0 (steps.inCamp)
    expect(walk.n).toBeLessThan(600); // число: дошли (порт — за 152 кадра ≈ 12,7 с; эталон проверял через «sleep 12» + задержки скрипта — точнее не сверить)
    apply(s, [{ type: 'build', tribe: 0, province: 25, building: HUT, x: 24, y: 75 }], w); // число: клетка лесопилки (c0.tsg)
    const b = p25.buildings.at(-1)!;
    expect([b.type, b.x, b.y, b.underConstruction, b.index]).toEqual([HUT, 24, 75, 1, 714]); // число: (24, 75), №714 — c0.tsg (629 занят лагерем)
    apply(s, [{ type: 'assignWorkers', tribe: 0, province: 25, building: b.index, caste: SLAVE, count: 8 }, // число: 8 рабов — c0.tsg
      { type: 'assignWorkers', tribe: 0, province: 25, building: BARRACK, caste: SLAVE, count: 2 }], w); // число: 2 раба — c0.tsg
    frames(s, 30, w); // число: кадров в провинции (у эталона — секунды; запасы и назначения от кадров не зависят)
    apply(s, [{ type: 'leaveProvince' }], w);
    expect(diffPaths(control(s.save), control(o))).toEqual([]);
    expect(control(s.save).units).toEqual([[0, 0, 24, 25]]); // число: отряд игрока 24 человека в 25
    expect(chunkRecord('c0').marks.find(m => m.file === 'c0.tsg')!.control.units).toEqual([[0, 0, 24, 25]]); // число: то же у эталона
    expect(menOf(s.save.game.realm.realmUnits.items[0].men).map(m => m.index).sort((a, b) => a - b)).toEqual([...unitMen].sort((a, b) => a - b));
    expect(p25.buildings.some(x => x.type === TENT)).toBe(false); // палатка убрана при выходе (FUN_081fa220)
  }, 120000);
});
