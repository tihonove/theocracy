// Province Info: список людей (FUN_0807b7e0 стр. 700–830: живые люди владельца по местам FUN_0807f4a0, кадр vtable+0xac /
// highpriests.spn) и таблицы из кода (panel_tables.py). Кадры — tests/panels-frames.test.ts (info, info-button: списки
// построек и людей, полосы прокрутки).
import { describe, expect, it } from 'vitest';
import { loadGame, menOf } from '../src/core/index.ts';
import { INFO_HIGHPRIEST_FRAME, INFO_MAN_SLOT, infoMen, MAN_CLASSES, panelUiIdle, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
import { gameFile } from './lib/data.ts';
import { PROVINCE } from './lib/panel-frames.ts';

describe('таблицы списка людей', () => {
  it('FUN_0807f4a0: раб — 0, копейщик — 0xc, жрецы — [обычный, верховный], предмет-человек — нет', () => {
    expect(INFO_MAN_SLOT[0x19]).toBe(0);
    expect(INFO_MAN_SLOT[1]).toBe(0xc);
    expect(INFO_MAN_SLOT[0]).toEqual([0x1b, 0x1a]);
    expect(INFO_MAN_SLOT[0x15]).toEqual([0x15, 0x14]);
    expect(INFO_MAN_SLOT[5]).toBe(0x2a);
    expect(INFO_HIGHPRIEST_FRAME).toEqual({ 0: 0, 0x15: 1, 0x16: 2, 0x17: 3, 0x18: 4 });
    expect(MAN_CLASSES[1]!.infoFrame).toBe(0x10); // cMan_Spearman vslot41
  });
});

describe('список людей новой партии', () => {
  it('число по местам = живые люди владельца; места по возрастанию', () => {
    const state = loadGame(gameFile('data/campaign/init.dat'));
    const c = { state, province: PROVINCE, tribe: 0, res: {} as never, values: STUB_VALUES, ui: panelUiIdle() } as PanelCtx;
    const p = state.save.game.realm.provinces.items[PROVINCE]!;
    const alive = menOf(p.men[p.owner]!).filter(m => (m.cur[0] ?? 0) > 0 && m.doing !== 2 && m.doing !== 10 && INFO_MAN_SLOT[m.caste] !== 0x2a);
    const list = infoMen(c);
    expect(list.reduce((a, x) => a + x.count, 0)).toBe(alive.length);
    expect(list.map(x => x.slot)).toEqual([...list.map(x => x.slot)].sort((a, b) => a - b));
    expect(new Set(list.map(x => x.slot)).size).toBe(list.length);
  });
});
