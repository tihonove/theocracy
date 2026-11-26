// Этап 31, кусок Б: полоса подсказок экрана Province Info — что под курсором (дерево объектов построителя FUN_0807b7e0,
// view/panels/province/info-help.ts), какая строка (+0x50 / GetHelpText) и когда она в полосе (app/info-help.ts: своя
// cVOProvMsgBar на время экрана, цикл FUN_0807b7e0 стр. 4180…4205 — то же правило, что FUN_080bb590 провинции).
// Сверка с эталоном — tests/info-help-frames.test.ts.
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState, type Man } from '../src/core/index.ts';
import { infoFocusPath, infoHelpKeyAt, infoHelpTree, infoManHelpKey, infoManHelpKeys, INFO_EDU_KEYS, INFO_JOB_KEYS } from '../src/view/panels/province/info-help.ts';
import { infoBarFrame, infoBarOpen, infoHelpAt } from '../src/app/info-help.ts';
import { infoHelpLabBar, infoHelpLabOpts, infoHelpLabRender, infoHelpStatus, withGovernor } from '../src/app/info-help-lab.ts';
import { msgBarShown, NULL_HELP } from '../src/app/msgbar.ts';
import { MEN_EXTRA_STATES } from '../states/built/men-extra.ts';
import { MSGBAR_STATES } from '../states/built/msgbar.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { AppSession } from '../src/app/session.ts';
import { gameFile } from './lib/data.ts';
import { panelCtx } from './lib/panel-frames.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const PROV = 0x19; // число: провинция 25
const menExtra = (id: string) => MEN_EXTRA_STATES.find(x => x.id === id)!.build(init());
const msgbar = (id: string) => MSGBAR_STATES.find(x => x.id === id)!.build(init());

describe('объекты Province Info и их строки (FUN_0807b7e0)', () => {
  it('новая партия, провинция 25: строки объектов по конструкторам (адреса — в info-help.ts)', async () => {
    const c = await panelCtx(init());
    const at = (x: number, y: number) => infoHelpKeyAt(c, x, y);
    expect(at(100, 70)).toBe('provinfo_help_health'); // число: cVOSum FUN_08086cc0 (0x2e, 0x2d, 0x96×0x32)
    expect(at(720, 290)).toBe('provinfo_edu_farmer'); // число: cVOEducationBox 0 (0x2a2, 0x117) — недоступно (FUN_08081380, param_4 = 0)
    expect(at(172, 290)).toBe('provinfo_corn_slave'); // число: cVOStatHelp (0x23, 3) строки 0 (0x7f, 0x104 + 0x13)
    expect(at(600, 320)).toBe('provinfo_manfoodline'); // число: cVOFoodEntry (0, 0x1e) окна еды (0x226, 0x115) — ctor 0x808a140 +0x148
    expect(at(600, 520)).toBe('provinfo_help_storestore'); // число: cVOStoreHelp (200, 3) склада (0x154, 0x1fe)
    expect(at(705, 72)).toBe('provinfo_birthht'); // число: cVONumberWindow (0xcd, 0) cVOBirthPanel (0x1ea, 0x44) — +0xc0
    expect(at(498, 10)).toBe('provinfo_limithelp'); // число: Limit (0x1de, 2) — local_ee0
    expect(at(703, 12)).toBeNull(); // число: OK (0x2a1, 2) — строки нет, у корня тоже
    expect(at(150, 20)).toBeNull(); // число: cVOHeader — +0x50 = 0
    expect(at(400, 590)).toBe('HTLE_MessageBar'); // число: полоса FUN_0818c8f0 — «NULL»
    expect(at(5, 300)).toBeNull(); // число: фон cVOBitmapProvinf
  }, 60_000);

  it('таблица работ: строки по виду (6 — без Stored/Trash, 7 — Slaves/Workers/Capacity, 8 — Slaves); значок строки', async () => {
    const c = await panelCtx(init());
    const y = (j: number) => 0x104 + 0x13 + j * 0x1d + 8; // число: cVOStatisticPanel (0x7f, 0x104), строка (0, 0x13 + j·0x1d), середина cVOStatHelp
    const X = { icon: 0x7f + 3 + 8, slave: 0x7f + 0x23 + 8, worker: 0x7f + 0x5f + 8, building: 0x7f + 0x9a + 8, monthly: 0x7f + 0xe7 + 8, stored: 0x7f + 0x121 + 8, trash: 0x7f + 0x158 + 8 }; // число: столбцы cVOStatisticWindow ctor 0x80819c0
    INFO_JOB_KEYS.forEach((k, j) => {
      expect(infoHelpKeyAt(c, X.icon, y(j))).toBe(`provinfo_${k}_icon`);
      expect(infoHelpKeyAt(c, X.slave, y(j))).toBe(`provinfo_${k}_slave`);
      expect(infoHelpKeyAt(c, X.worker, y(j))).toBe(j < 8 ? `provinfo_${k}_worker` : null); // число: строка 8 — только Slaves
      expect(infoHelpKeyAt(c, X.building, y(j))).toBe(j < 8 ? `provinfo_${k}_building` : null); // число: строка 8
      expect(infoHelpKeyAt(c, X.monthly, y(j))).toBe(j < 7 ? `provinfo_${k}_monthly` : null); // число: строки 7, 8 — без Monthly
      expect(infoHelpKeyAt(c, X.stored, y(j))).toBe(j < 6 ? `provinfo_${k}_stored` : null); // число: строки 6…8 — без Stored
      expect(infoHelpKeyAt(c, X.trash, y(j))).toBe(j < 6 ? `provinfo_${k}_trash` : null); // число: и без Trash
    });
  }, 60_000);

  it('кнопка наместника: GetHelpText 0x807fc40 — нажата (governorOn) ? Disable : Enable; окно работ — provinfo_help_sliders', async () => {
    const on = await panelCtx(menExtra('panels-info-governor'));
    expect(infoHelpKeyAt(on, 55, 257)).toBe('provinfo_disablegovernor'); // число: cVOGovernorEnabler (0x2d, 0xf7)
    expect(infoHelpKeyAt(on, 60, 330)).toBe('provinfo_help_sliders'); // число: cVOJobWindow (0x1e, 0x11b, 0x55×0xf7)
    const off = await panelCtx(withGovernor(menExtra('panels-info-governor'), PROV, 0));
    expect(infoHelpKeyAt(off, 55, 257)).toBe('provinfo_enablegovernor');
    expect(infoHelpKeyAt(off, 60, 330)).toBeNull(); // окна работ нет (подключается только при governorOn)
    const none = await panelCtx(init());
    expect(infoHelpKeyAt(none, 55, 257)).toBeNull(); // наместника нет — кнопки нет (FUN_081d8610)
    const g = await panelCtx(msgbar('msgbar-governor'));
    expect(infoHelpKeyAt(g, 55, 257)).toBe('provinfo_enablegovernor');
  }, 60_000);

  it('обучение: доступно — provinfo_educenter_*, иначе provinfo_edu_* (FUN_08081380); строки по касте FUN_08081310', async () => {
    const c = await panelCtx(init());
    INFO_EDU_KEYS.forEach((k, i) => expect(infoHelpKeyAt(c, 720, 0x117 + i * 0x1d + 10)).toBe(`provinfo_edu_${k}`)); // число: cVOEducationBox (0, i·0x1d)
    expect(infoHelpKeyAt(c, 720, 0x117 + 7 * 0x1d + 0x19 + 1)).toBeNull(); // число: между коробками — cVOEducation без строки
  }, 60_000);

  it('списки: строка — первая постройка места / первый человек места; лидер-герой 0x21…0x23 — manname_hero_*', async () => {
    const st = init(), c = await panelCtx(st);
    const keys = infoManHelpKeys(st.save.game.realm.provinces.items[PROV]!);
    expect([...keys.values()]).toContain('manname_hero_spearman'); // герой 768 (Spearman_Hero) ведёт строй — лидер: имя по касте
    expect(infoHelpKeyAt(c, 80, 123)).toBe('building_quarry'); // число: первый элемент списка построек (0x29 + 0x13, 100 + 4)
    expect(infoHelpKeyAt(c, 456, 123)).toBe('manname_slave'); // число: первый элемент списка людей (0x1a1 + 0x13, 104)
    const hero = { caste: 0x22, casteField: 0x22, heroId: 3 } as unknown as Man; // число: Spearman_Hero с героем 3
    expect(infoManHelpKey(hero, true)).toBe('manname_hero_spearman');
    expect(infoManHelpKey(hero, false)).toBe('manname_hero3'); // не лидер — vslot44 cHero: имя по heroId
    const path = infoFocusPath(infoHelpTree(c), 456, 123).map(n => n.id); // число: точка
    expect(path).toEqual(['root', 'men', 'men:area', 'men:0']);
  }, 60_000);
});

describe('полоса Province Info (app/info-help.ts)', () => {
  it('открытие — пустая полоса (часы общие); кадр — Process, затем подсказка: +0x7c = 10, строка «NULL» не рисуется', async () => {
    const c = await panelCtx(init());
    let b = infoBarOpen(500); // число: часы сообщений
    expect(b).toMatchObject({ msgs: [], current: -1, clock: 500 }); // число: часы
    b = infoBarFrame(b, infoHelpAt(c, { x: 100, y: 70 }), true); // число: точка здоровья
    expect(msgBarShown(b)).toEqual({ help: 'Health status of your villagers and army' });
    expect(b.helpT).toBe(10); // число: +0x7c
    expect(b.clock).toBe(510); // число: Process — часы += 10
    b = infoBarFrame(b, infoHelpAt(c, { x: 400, y: 590 }), true); // число: полоса
    expect(b.help).toBe(NULL_HELP);
    expect(msgBarShown(b)).toBeNull();
    b = infoBarFrame(b, infoHelpAt(c, { x: 5, y: 300 }), true); // число: фон — GetHelpText = 0
    expect(b.help).toBeNull();
    const kept = infoBarFrame(b, infoHelpAt(c, { x: 100, y: 70 }), true, false); // число: фокус у окна поверх (Storage) — полоса не меняется
    expect(kept.help).toBeNull();
  }, 60_000);

  it('ввод → полоса (AppSession): Province Info из провинции — своя полоса; закрыт — полосы нет, часы провинции не отстают', async () => {
    const { memoryStore } = await import('../src/platform/store.ts');
    const { newGame } = await import('./lib/port-saves.ts');
    const { PROVINCE_FRAME_US } = await import('../src/core/index.ts');
    const app = await AppSession.open(diskFiles(), {}, {}, memoryStore());
    await newGame(app);
    app.input({ kind: 'key', code: 0x14, qualifier: 0 }); await app.settled(); // число: клавиша i (eKeyCode 0x14)
    app.input({ kind: 'move', x: 720, y: 290 }); // число: коробка обучения 0
    app.tick(PROVINCE_FRAME_US);
    expect(app.infoBar && msgBarShown(app.infoBar.bar)).toEqual({ help: 'Number of Farmers being educated' });
    app.tick(PROVINCE_FRAME_US); app.tick(PROVINCE_FRAME_US);
    expect(app.infoBar!.bar.same).toBe(1); // та же строка: второй Process её уже видел (+0x80), третий — +0x84 = 1
    const clock = app.infoBar!.bar.clock;
    app.input({ kind: 'key', code: 1, qualifier: 0 }); await app.settled(); // число: Escape — выход из Info
    app.tick(PROVINCE_FRAME_US);
    expect(app.infoBar).toBeNull();
    expect(app.msgBar.clock).toBeGreaterThanOrEqual(clock);
  }, 120_000);
});

describe('лаборатория: вид info-help (at=, ticks=, gov=)', () => {
  it('адрес разбирается; кадр — Info с полосой; строка состояния называет объект', async () => {
    const o = infoHelpLabOpts(new URLSearchParams('at=55,257&ticks=30&gov=0&prov=25'));
    expect(o).toMatchObject({ at: { x: 55, y: 257 }, ticks: 30, gov: 0, prov: 25 }); // число: из адреса
    expect(infoHelpLabOpts(new URLSearchParams('')).at).toBeUndefined();
    const states: [string, GameState, string, { x: number; y: number }, string][] = [ // число: точки — из комментария вида
      ['init', init(), 'health', { x: 100, y: 70 }, 'Health status of your villagers and army'],
      ['init', init(), 'edu:0', { x: 720, y: 290 }, 'Number of Farmers being educated'],
      ['built/panels-info-governor', menExtra('panels-info-governor'), 'governor', { x: 55, y: 257 }, 'Disable governor'],
      ['built/panels-info-governor', menExtra('panels-info-governor'), 'jobs', { x: 60, y: 330 }, 'Setting production rates'],
      ['built/msgbar-governor', msgbar('msgbar-governor'), 'governor', { x: 55, y: 257 }, 'Enable governor'],
      ['built/panels-man-squads', menExtra('panels-man-squads'), 'men:0', { x: 456, y: 123 }, 'Slave'],
    ];
    for (const [id, st, obj, at, text] of states) {
      const r = await infoHelpLabRender(diskFiles(), st, { at, ticks: 1 });
      expect(msgBarShown(r.bar), id).toEqual({ help: text });
      expect(infoHelpStatus(r.ctx, { at }, r.bar), id).toContain(obj);
      expect(r.f.px.length).toBe(800 * 600); // число: кадр 800×600
    }
    const c = await panelCtx(init());
    expect(infoHelpLabBar(c, { at: { x: 600, y: 320 }, ticks: 40 }).same).toBe(39); // число: 1 + 40 Process — первый ещё без строки (подсказка ставится после Process)
  }, 120_000);
});
