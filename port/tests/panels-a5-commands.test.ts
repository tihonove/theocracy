// Кусок А5 (критерий 11): кнопки доп. панелей одного человека и окна наместника → команды-заготовки ядра; партия без
// исполнителя не меняется. Раскладка — по коду (man-extra.ts, info-windows.ts), кадры — tests/panels-a5-frames.test.ts.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { defaultParams, loadGame, menOf, saveGame, type GameEvent, type GameState } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import {
  canUngroupOne, FORMATION_AT, infoFiles, FORMATION_SWITCHES, INFO_PANEL, ITEMS_AT, itemImg, JOB_WIN, jobKnobX, lamaCargo, menPanel, panelAction,
  panelUiIdle, SIDE_RECT, spellImg, STUB_VALUES, type PanelCtx,
} from '../src/view/panels/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { gameFile } from './lib/data.ts';
import { PROVINCE } from './lib/panel-frames.ts';
import { provRes } from './lib/province-frames.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const HERO = 768; // число: Spearman_Hero init.dat — ведёт строй, два предмета (типы 9, 32)
const click = (app: AppSession, p: { x: number; y: number }) => {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
};

describe('строй и предметы героя → formation, dropItem в такте', () => {
  it('щелчок по переключателю строя 2 и по предмету 1; партия не меняется', async () => {
    const app = await AppSession.open(diskFiles());
    click(app, (r => ({ x: r.x + 5, y: r.y + 5 }))(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки
    await app.settled(); app.tick(0);
    const before = saveGame(app.game!.state);
    app.input({ kind: 'key', code: 0x51, qualifier: 0 }); app.tick(0); restSide(app); // число: пробел — боковая панель
    app.shell.prov!.selectedMen = [HERO]; // выделение — состояние оболочки (щелчок по герою на карте — не предмет теста)
    app.tick(0);
    const at = (x: number, y: number) => ({ x: SIDE_RECT.x + x + 10, y: SIDE_RECT.y + y + 10 }); // число: внутри кнопки
    const sw = FORMATION_SWITCHES[2]!;
    click(app, at(FORMATION_AT.x + sw.x, FORMATION_AT.y + sw.y));
    click(app, at(ITEMS_AT.x + 0x46 + 3, ITEMS_AT.y + 3)); // число: рамка второго предмета (0x46, 0), кнопка (3, 3)
    app.tick(100_000);
    const got = app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled').map(e => e.command)
      .filter(c => c.type === 'formation' || c.type === 'dropItem');
    // этап 50 (п. 12): строй — трубой (cVOFormationPanel::Notify, 0x2f) — ядро получает его в начале кадра провинции; у
    // предмета писателя трубы нет (сообщение 0xeb в cVOSelectedMan::Notify не разбирается) — ядру сразу. Порядок — предмет, строй
    expect(got).toEqual([
      { type: 'dropItem', tribe: 0, province: PROVINCE, man: HERO, slot: 1 },
      { type: 'formation', tribe: 0, province: PROVINCE, man: HERO, formation: 2, code: 0x2f },
    ]);
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});

async function ctx(state: GameState, men: number[]): Promise<PanelCtx> {
  const { res, params } = await provRes();
  return { state, province: PROVINCE, tribe: 0, res, values: STUB_VALUES, params: params ?? undefined, ui: { ...panelUiIdle(), selectedMen: men } };
}

describe('панель по коду: заклинания, UNGROUP, лама, окно работ', () => {
  const init = () => loadGame(gameFile('data/campaign/init.dat'));
  const prov = (s: GameState) => s.save.game.realm.provinces.items[PROVINCE]!;
  it('жрец сферы 1: 4 кнопки moon1…4 (верховному — 6), нажата 0; кнопка → cast (Notify 0x80d1c80)', async () => {
    const s = init();
    const m = menOf(prov(s).men[0]!).find(x => x.caste === 25)!; // число: любой свой — делаем жрецом сферы 1
    m.sphere = 1;
    const p = menPanel(defaultParams());
    const c = await ctx(s, [m.index]);
    const ids = p.elements(c).flatMap(e => (e.kind === 'button' && e.id.startsWith('spell-') ? [[e.id, e.img, e.msg]] : []));
    expect(ids).toEqual([['spell-0', spellImg(1, 0, true), 0xa0], ['spell-1', spellImg(1, 1), 0xa1], ['spell-2', spellImg(1, 2), 0xa2], ['spell-3', spellImg(1, 3), 0xa3]]);
    expect(spellImg(1, 0)).toBe('data/panel/moon1.raw');
    expect(panelAction(p, c, 'spell-3')!.command).toEqual({ type: 'cast', tribe: 0, province: PROVINCE, spell: 3 });
    m.isHighPriest = 1;
    expect(p.elements(c).filter(e => e.kind === 'button' && e.id.startsWith('spell-')).length).toBe(6); // число: верховному 0…5
  });
  it('UNGROUP одного: член отряда / лидер с подчинёнными; не ягуар / не MoJaguar → leaveSquad (сообщение 8)', async () => {
    const s = init();
    const p = prov(s), own = menOf(p.men[0]!);
    const hero = own.find(x => x.index === HERO)!, archer = own.find(x => x.caste === 6)!;
    expect(canUngroupOne(await ctx(s, [hero.index]), hero)).toBe(false);
    const g = p.men[0]!.groups.find(x => x.leader.index === HERO)!;
    g.members.push(archer);
    const c = await ctx(s, [archer.index]);
    expect(canUngroupOne(c, archer)).toBe(true);
    expect(canUngroupOne(c, hero)).toBe(true);
    expect(panelAction(menPanel(defaultParams()), c, 'man-ungroup')!.command).toEqual({ type: 'leaveSquad', tribe: 0, province: PROVINCE, men: [archer.index] });
    const ch = await ctx(s, [hero.index]);
    expect(panelAction(menPanel(defaultParams()), ch, 'man-ungroup')!.command).toEqual({ type: 'leaveSquad', tribe: 0, province: PROVINCE, men: [archer.index] });
  });
  it('лама — свой груз; погонщик — Σ груза подчинённых (FUN_080d4980)', async () => {
    const s = init();
    const p = prov(s), own = menOf(p.men[0]!);
    const [a, b] = own.filter(x => x.caste === 25);
    a!.caste = 0x1c; b!.caste = 0x1c; a!.cargo = [1, 2, 3, 4, 5, 6, 0]; b!.cargo = [10, 0, 0, 0, 0, 1, 0]; // число: груз проб
    const d = own.find(x => x.caste === 6)!;
    d.caste = 0x1e;
    p.men[0]!.groups.push({ leader: d, members: [a!, b!] });
    const c = await ctx(s, [d.index]);
    expect(lamaCargo(c, a!)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(lamaCargo(c, d)).toEqual([11, 2, 3, 4, 5, 7]);
  });
  it('предмет: mitem/small/<код>.raw; без флага — Alfa (Paint 0x80d1e20)', () => {
    expect(itemImg(1)).toBe('data/mitem/small/masl.raw');
    expect(itemImg(14, true)).toBe('data/mitem/small/axefb.raw');
    expect(itemImg(0)).toBe('data/mitem/mi_none.raw');
  });
  it('окно работ: ползунки включённых работ (y = 0x11b + k·0x1d), бегунок по keepSum (FUN_08084180)', async () => {
    expect(jobKnobX(0, 12)).toBe(0);
    expect(jobKnobX(10000, 12)).toBe(0x52 - 12); // число: 100 % — край дорожки
    expect(jobKnobX(2000, 12)).toBe(Math.trunc((Math.trunc((20 * 0xffff) / 100) & 0xffff) * (0x52 - 12) / 0xffff)); // число: 20 %
    const s = init();
    const p = prov(s);
    p.men[0]!.singles.push({ ...menOf(p.men[0]!)[0]!, caste: 7, index: 4000 }); // число: наместник (каста 7)
    p.governorOn = 1;
    const c = await ctx(s, []);
    await c.res.load(infoFiles());
    const tracks = INFO_PANEL.elements(c).filter(e => e.kind === 'image' && e.img === 'data/provinfo/csik.raw').map(e => (e as { y: number }).y);
    expect(tracks).toEqual(p.jobs.filter(j => j.unk10).map(j => JOB_WIN.y + j.type * JOB_WIN.dy));
  });
});
