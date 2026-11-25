// Сквозная партия, кусок c0 (сценарий «а», стройка и обучение): новая партия → провинция 25 → эталон: лагерь (L) и 24 воина в
// него (отряд Realm), вид 2: лесопилка (Hut, тип 17) в (24, 75) и 8 рабов на стройку, казарма (№475) — 2 раба учиться → Realm
// → c0.tsg (518058). Порт: newGame (init.dat) → действия c0 (`lib/c0.ts`: лагерь теми же точками экрана, что у эталона —
// клавиша L — команда build Tent в клетке под (250, 450); рамка (160, 180)–(300, 365) — выделение порта; правый клик по лагерю —
// manToBuilding → build + assignWorkers ×2 → leaveProvince). Лагерь — этап 20 (Р-1 этапа 13 закрыт): сравнение без фильтра отряда.
import { loadGame, saveGame } from '../../src/core/index.ts';
import { describe, expect, it } from 'vitest';
import { control, diffPaths, menOf } from './lib/control.ts';
import { apply, chunkRecord, hasPlay, playMeta, playSave, playWorld } from './lib/play.ts';
import { BARRACK, c0Actions, CAMP_CLICK, HOME, HUT, TENT } from './lib/c0.ts';
import { start } from '../lib/economy.ts';
import { cellUnder, manCellUnder, mapWindow, screenFromState } from '../../src/view/province/index.ts';

describe.skipIf(!hasPlay('c0', 'c0.tsg'))('c0: новая партия → лагерь, стройка, рабы на стройку, обучение (казарма)', () => {
  it('лагерь + build + assignWorkers: постройки, назначения, запасы, люди, отряд Realm, ИИ, миссии = c0.tsg', async () => {
    const s = start();
    const w = await playWorld(s, [HOME]);
    // журнал эталона (game.log c0): правый клик по лагерю — «[Caravan Camp] Actual position: TD(39,80) MM(118,238)»
    const probe = structuredClone(s);
    apply(probe, [{ type: 'enterProvince', province: HOME }], w);
    const sc = screenFromState(probe, HOME), win = mapWindow(sc.panel);
    expect(cellUnder(CAMP_CLICK, sc.view, win)).toEqual({ x: 39, y: 80 }); // число: TD(39,80) — game.log c0
    expect(manCellUnder(CAMP_CLICK, sc.view, win)).toEqual({ x: 118, y: 238 }); // число: MM(118,238) — game.log c0
    const r = c0Actions(s, w);
    expect(r.ev.filter(e => e.type === 'buildRefused' || e.type === 'unhandled')).toEqual([]);
    expect([r.camp.type, r.camp.index, r.camp.underConstruction]).toEqual([TENT, playMeta('c0').steps[0].camp, 0]); // №629 — meta.json c0 (steps.camp)
    expect([r.camp.x, r.camp.y]).toEqual([39, 78]); // число: клетка лагеря — курсор (250, 450) со сдвигом рамки 2×2 (placeCellUnder; ✅ W0 этапа 26: люди входят из клеток над ним)
    const o = playSave('c0', 'c0.tsg');
    const unitMen = menOf(o.game.realm.realmUnits.items[0].men).map(m => m.index).sort((a, b) => a - b);
    expect(r.sel.map(m => m.index).sort((a, b) => a - b)).toEqual(unitMen); // те же 24 воина
    expect(r.inCamp).toBe(playMeta('c0').steps[0].inCamp); // 24 — meta.json c0 (steps.inCamp)
    expect(r.walk).toBeLessThan(600); // число: дошли (порт — за 152 кадра ≈ 12,7 с; эталон проверял через «sleep 12» + задержки скрипта — точнее не сверить)
    expect([r.hut.type, r.hut.x, r.hut.y, r.hut.underConstruction, r.hut.index]).toEqual([HUT, 24, 75, 1, 714]); // число: (24, 75), №714 — c0.tsg (629 занят лагерем)
    expect(diffPaths(control(s.save), control(o))).toEqual([]);
    expect(control(s.save).units).toEqual([[0, 0, 24, 25]]); // число: отряд игрока 24 человека в 25
    expect(chunkRecord('c0').marks.find(m => m.file === 'c0.tsg')!.control.units).toEqual([[0, 0, 24, 25]]); // число: то же у эталона
    expect(menOf(s.save.game.realm.realmUnits.items[0].men).map(m => m.index).sort((a, b) => a - b)).toEqual(unitMen);
    // этап 26: люди отряда вышли из палатки вне реального режима (cProvince::vslot36 0x81d2ca0) — место (−1, −1),
    // voidPosReason 2, подклетка 0; tribeMask (+0x1a0) с битами 18/19 из cMan::Process — как в c0.tsg у каждого
    // и выносливость: при выходе cMan::ChangeToEmuMode 0x80965a0 (FUN_081c9da0 в cProvince::vslot2) — st = maxSt
    const fields = (m: { x: number; y: number; voidPosReason: number; unkF8: number; unk1a0: number; index: number; cur: number[] }) => [m.index, m.x, m.y, m.voidPosReason, m.unkF8 & 0xf, m.unk1a0, m.cur[1]]; // число: младшие 4 бита +0xf8 — подклетка; cur[1] — ST
    const byIdx = (l: ReturnType<typeof menOf>) => l.map(fields).sort((a, b) => a[0] - b[0]);
    expect(byIdx(menOf(s.save.game.realm.realmUnits.items[0].men))).toEqual(byIdx(menOf(o.game.realm.realmUnits.items[0].men)));
    // порядок людей отряда (порядок входа в лагерь) и люди целиком (направление, ST, …) — как в c0.tsg при кадрах действий
    // C0_AT (этап 26: поход кадр в кадр с W0, кадры c0 — подбор по плато, notes-rng.md §5)
    const order = (u: typeof o.game.realm.realmUnits.items[0]) => [u.men.groups.map(g => g.leader.index), u.men.singles.map(m => m.index)];
    expect(order(s.save.game.realm.realmUnits.items[0])).toEqual(order(o.game.realm.realmUnits.items[0]));
    expect(loadGame(saveGame(s)).save.game.realm.realmUnits.items[0].men).toEqual(o.game.realm.realmUnits.items[0].men); // как в .tsg (без живых полей)
    const p25 = s.save.game.realm.provinces.items[HOME];
    expect(p25.buildings.some(x => x.type === TENT)).toBe(false); // палатка убрана при выходе (FUN_081fa220)
    expect(p25.buildings.some(x => x.index === BARRACK)).toBe(true);
  }, 120000);
});
