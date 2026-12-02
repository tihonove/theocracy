// Этап 41, кусок А (stages/41-verify-tails/out/part-a-annex.md): мелочи критерия 16.
// (а) BUILDING_GFX (вид, генератор stages/6-shell/src/province_tables.py) хранил w/h наоборот: FUN_081aff40(&рег, &маска, h, w)
//     — аргументы (h, w), как у CreateAt (+0xa0 = w, +0xa4 = h; FOOTPRINTS этапа 7). Потребитель размеров — призрак «в руке»
//     (ghostRect / paintGhost: buildingRect и maskOffset по w/h таблицы вида); у квадратных построек разницы нет.
// (б) Хвост валидатора этапа 35 (N2): игрок в провинции A, Realm меняет владельца B — шов боя (BattleOps.changeOwnerMen) для B
//     не зовётся, люди B переходят кодом Realm для закрытой провинции (Province_ChangeOwner 0x81d6570 не смотрит, где игрок;
//     «открыта» — только провинция кадра). Порядок палаток (N6) — feedback-39a «палатки — в конце» (мутация проверена этапом 41).
import { describe, expect, it } from 'vitest';
import { CASTES, menOf, type SimContext } from '../src/core/index.ts';
import { changeOwner, transferTribe } from '../src/realm/province.ts';
import { selap, start } from './lib/economy.ts';
import { FOOTPRINTS } from '../src/economy/index.ts';
import { BUILDING_GFX, buildingImagePos, ghostRect, NEAR } from '../src/view/province/index.ts';
import type { Resources } from '../src/view/resources.ts';

/** Ресурсы-заглушка: любой файл есть, кадр 0 — 10×10 в (0, 0). */
const RES = { has: () => true, sprite: () => ({ sprite: { frames: [{ x: 0, y: 0, width: 10, height: 10 }] }, pal: [] }) } as unknown as Resources;

describe('16а: BUILDING_GFX — размеры как у следа (FOOTPRINTS, CreateAt +0xa0/+0xa4) 📖', () => {
  it('w/h таблицы вида = w/h следа у всех 58 типов (Store1 3×2, Farm1 4×3)', () => {
    expect(BUILDING_GFX.length).toBe(FOOTPRINTS.length);
    for (const f of FOOTPRINTS) expect([BUILDING_GFX[f.type].w, BUILDING_GFX[f.type].h], f.name).toEqual([f.w, f.h]);
    expect(BUILDING_GFX.find(g => g.name === 'Store1')).toMatchObject({ w: 3, h: 2 });
    expect(BUILDING_GFX.find(g => g.name === 'Farm1')).toMatchObject({ w: 4, h: 3 });
  });
  it('призрак «в руке» неквадратной постройки встаёт туда же, где та же постройка, поставленная в ту же клетку', () => {
    const win = { x: 0, y: 0, w: 800, h: 600 }, view = { x: 0, y: 0 };
    for (const name of ['Store1', 'Farm1', 'Quarry']) {
      const f = FOOTPRINTS.find(x => x.name === name)!;
      for (const [x, y] of [[20, 40], [21, 41]]) {
        const g = ghostRect(RES, { type: f.type, tribe: 0, x, y, ok: true }, view, win, NEAR)!;
        const b = buildingImagePos({ type: f.type, x, y, w: f.w, h: f.h } as Parameters<typeof buildingImagePos>[0], NEAR);
        expect({ x: g.x, y: g.y }, `${name} (${x}, ${y})`).toEqual(b);
      }
    }
  });
});

describe('16б: шов боя при смене владельца чужой провинции (хвост N2 валидатора этапа 35)', () => {
  it('игрок в 25, владелец 19 (Pueblo) → игроку с флагом 1: шов боя не зовётся ни для 19, ни для 25; люди 19 — рабы кодом Realm', () => {
    const s = start(), HOME = 25, B = 19; // число: Halls of Freedom, «9 холмов» (М1)
    const calls: number[] = [];
    const ctx = { params: selap(), rng: s.rng.main, emit: () => {}, dispatch: () => {},
      battleOps: (_s: unknown, prov: number) => { calls.push(prov); return { changeOwnerMen: () => calls.push(-prov) }; } } as unknown as SimContext;
    const p = s.save.game.realm.provinces.items[B];
    const before = menOf(p.men[p.owner]).filter(m => m.cur[0] > 0).length;
    expect(before).toBeGreaterThan(0);
    s.screen = { kind: 'province', province: HOME } as never;
    changeOwner(s, B, 0, ctx, () => {}, true);
    expect(calls).toEqual([]);
    const alive = menOf(p.men[0]).filter(m => m.cur[0] > 0);
    expect(alive.length).toBe(before);
    const slave = CASTES.indexOf('Slave'), lama = CASTES.indexOf('Lama');
    expect(alive.every(m => m.caste === slave || m.caste === lama)).toBe(true); // понижение «до упора» закрытой провинции
  });
});

describe('кр. 9: Province_TransferTribe(…, 0) в закрытой провинции — выход из постройки и снятие с работы', () => {
  it('одиночка в постройке выходит (vslot 0x98: причина 2, +0x100 — постройка, место (−1, −1)); у всех снята работа (vslot45 → vslot61) 📖; касты те же', () => {
    const s = start(), p = s.save.game.realm.provinces.items[19]; // число: «9 холмов», племя 7
    const from = p.owner, men = menOf(p.men[from]).filter(m => m.cur[0] > 0);
    const b = p.buildings[0], w = p.buildings[1];
    const single = p.men[from].singles.find(m => m.cur[0] > 0)!;
    single.building = b.index; b.workers.push(single.index); b.menInside++;
    single.workBuilding = w.index; w.assignedMen[single.caste] = 1;
    const castes = men.map(m => m.caste);
    transferTribe(p, from, 0);
    expect(single.building).toBe(0);
    expect(b.workers).not.toContain(single.index);
    expect([single.voidPosReason, single.unk100, single.x, single.y]).toEqual([2, b.index, 0xffff, 0xffff]); // число: причина «вышел», (−1, −1)
    expect(single.workBuilding).toBe(0);
    expect(w.assignedMen[single.caste]).toBe(0);
    expect(men.map(m => m.caste)).toEqual(castes); // флаг 0 — без понижения
    expect(men.every(m => m.tribe === 0)).toBe(true);
  });
  it('с флагом 1 (закрытая, changeOwner chain) — тот же выход из постройки до понижения: работник 19 в постройке → раб вне её 📖', () => {
    const s = start(), p = s.save.game.realm.provinces.items[19]; // число: «9 холмов», племя 7
    const ctx = { params: selap(), rng: s.rng.main, emit: () => {}, dispatch: () => {} } as unknown as SimContext;
    const b = p.buildings[0], m = p.men[p.owner].singles.find(x => x.cur[0] > 0)!;
    m.building = b.index; b.workers = [m.index]; b.menInside = 1;
    const idx = m.index;
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, 19, 0, ctx, () => {}, true);
    const now = menOf(p.men[0]).find(x => x.index === idx && x.cur[0] > 0)!; // Man_CloneAsCaste: новый — с номером старого
    expect(b.workers).not.toContain(idx);
    expect([now.building, b.menInside]).toEqual([0, 0]); // поля места после Man_CloneAsCaste (+0xfc, +0x100) не сверены ❓
    expect(now.caste).toBe(CASTES.indexOf('Slave'));
  });
});
