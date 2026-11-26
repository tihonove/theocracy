// Этап 24, кусок В: подсказка под курсором в полосе сообщений провинции — что под курсором (app/hover-help.ts: GetHelpText
// объектов экрана провинции, cVOProvinceMap::GetHelpText 0x80bf450) и когда она в полосе (app/msgbar.ts: цикл FUN_080bb590,
// Process 0x818c640, Paint 0x818e4f0). Сверка с эталоном — tests/help-frames.test.ts.
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, loadGame, type GameState } from '../src/core/index.ts';
import { msgBarEmpty, msgBarHover, msgBarPost, msgBarShown, msgBarTick, NULL_HELP } from '../src/app/msgbar.ts';
import { helpCellAt, mapHelp, provinceHelp, tileHelpKey, TOP_HELP, type HelpScreen } from '../src/app/hover-help.ts';
import { AppSession } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { cellCenter, mapWindow, sceneMap, screenFiles, screenFromState, TOP_BUTTONS, worldToScreen } from '../src/view/province/index.ts';
import { gameFile } from './lib/data.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const PROV = 0x19; // число: провинция 25

async function setup() {
  const app = await AppSession.open(diskFiles());
  const st = init(), sc = screenFromState(st, PROV);
  await app.res.load(screenFiles(sc.province));
  const s: HelpScreen = { province: sc.province, view: sc.view, viewId: sc.viewId, panel: sc.panel, people: sc.people, mana: sc.top.mana };
  return { app, st, sc, s };
}

describe('полоса: подсказка под курсором (FUN_080bb590, Process 0x818c640, Paint 0x818e4f0)', () => {
  const H = { id: 'HTLE_ProvinceInfo', text: 'Province Info Panel (I)' };

  it('FUN_080bb590: курсор сдвинулся или сообщений нет — +0x78 = строка, +0x7c = 10; иначе полоса не меняется', () => {
    const b0 = msgBarEmpty();
    expect(msgBarHover(b0, H, false)).toMatchObject({ help: H.text, helpT: 10 }); // число: +0x7c = 10 (сообщений нет)
    const b1 = msgBarPost(b0, 'provmsg_1', 6000); // число: срок
    expect(msgBarHover(b1, H, false)).toBe(b1); // не сдвинулся, сообщение есть
    expect(msgBarHover(b1, H, true)).toMatchObject({ help: H.text, helpT: 10 }); // число: +0x7c
    expect(msgBarHover(b1, H, true, false)).toBe(b1); // фокуса нет (Intuition +0xac = 0)
    expect(msgBarHover(b1, null, true)).toMatchObject({ help: null, helpT: 10 }); // GetHelpText = 0 — +0x78 = 0
  });

  it('Process/Paint: подсказка поверх сообщения, пока +0x7c ≠ 0 (−1 за Process); без сообщений — всегда', () => {
    let b = msgBarHover(msgBarPost(msgBarEmpty(), 'provmsg_1', 6000), H, true); // число: срок
    expect(msgBarShown(b)).toEqual({ help: H.text });
    for (let i = 0; i < 9; i++) { b = msgBarTick(b); expect(msgBarShown(b)).toEqual({ help: H.text }); } // число: 9 Process — +0x7c 9…1
    b = msgBarTick(b);
    expect(b.helpT).toBe(0);
    expect(msgBarShown(b)).toEqual({ msg: b.msgs[0] });
    let e = msgBarHover(msgBarEmpty(), H, true);
    for (let i = 0; i < 30; i++) e = msgBarTick(e); // число: кадров
    expect(msgBarShown(e)).toEqual({ help: H.text });
    expect(e.same).toBe(29); // число: та же строка 30 Process подряд — +0x84 = 29
  });

  it('строка «NULL» (фон): рисуется сообщение, но +0x84 сбрасывается — для Process это другая строка (указатель)', () => {
    let b = msgBarPost(msgBarEmpty(), 'provmsg_1', 6000); // число: срок
    for (let i = 0; i < 40; i++) b = msgBarTick(b); // число: кадров
    expect(b.same).toBe(39); // число: 40 Process
    b = msgBarTick(msgBarHover(b, { id: 'HTLE_SidePanel', text: NULL_HELP }, true));
    expect(msgBarShown(b)).toEqual({ msg: b.msgs[0] });
    expect(b.same).toBe(0);
    expect(msgBarShown(msgBarHover(msgBarEmpty(), { id: 'HTLE_ProvinceMap', text: NULL_HELP }, true))).toBeNull();
  });

  it('разные объекты с одинаковым текстом — разные строки для +0x84 (id), один объект — та же', () => {
    let b = msgBarTick(msgBarHover(msgBarEmpty(), { id: 'a', text: 'x' }, true));
    b = msgBarTick(msgBarHover(b, { id: 'a', text: 'x' }, true)); expect(b.same).toBe(1);
    b = msgBarTick(msgBarHover(b, { id: 'b', text: 'x' }, true)); expect(b.same).toBe(0);
  });
});

describe('что под курсором (GetHelpText, app/hover-help.ts)', () => {
  it('кнопки верхней полосы — строки FUN_080bc060 (english.sdb)', async () => {
    const { app, s } = await setup();
    const texts: Record<string, string> = {};
    for (const b of TOP_BUTTONS) texts[b.id] = provinceHelp(app.res, s, null, { x: b.x + 4, y: b.y + 4 })?.text ?? ''; // число: точка внутри кнопки
    expect(texts).toEqual({
      exit: 'Back to Realm View (Esc)', sound: 'Game Settings (O)', near: 'Normal View (F1)', far: "Bird's-eye View (F2)", provmap: 'Strategic View (F3)',
      info: 'Province Info Panel (I)', form: 'Teamhandler Panel (T)', mo: 'Mission Objectives (M)', sator: 'Place Caravan Camp (L)', build: 'Building Panel (B)',
      sp: 'Show or Hide Side Panel (Space)',
    });
    expect(Object.keys(TOP_HELP).sort()).toEqual(TOP_BUTTONS.map(b => b.id).sort());
  }, 60_000);

  it('дата, драгоценности, кувшины маны (0x81a12c0: «%d mana of … sphere»), фоны — «NULL»', async () => {
    const { app, s } = await setup();
    const at = (x: number, y: number) => provinceHelp(app.res, { ...s, mana: [7, 0, 0, 0, 12] }, null, { x, y }); // число: мана для примера
    expect(at(0x19d + 5, 10)?.text).toBe('Actual date'); // число: cVODate (0x19d, 7)
    expect(at(0x20d + 5, 10)?.text).toBe('Total amount of jewels in all provinces'); // число: cVOJewel (0x20d, 5)
    expect(at(0x29a + 5, 10)?.text).toBe('7 mana of Sun sphere'); // число: кувшин 0
    expect(at(0x29a + 4 * 0x18 + 5, 10)).toMatchObject({ id: 'manajug:4', text: '12 mana of Soul sphere' }); // число: кувшин 4
    expect(at(5, 10)).toEqual({ id: 'HTLE_MenuBar', text: NULL_HELP }); // число: левый край верхней полосы
    expect(at(400, 0x240 + 10)).toEqual({ id: 'HTLE_MessageBar', text: NULL_HELP }); // число: нижняя полоса
    expect(provinceHelp(app.res, { ...s, panel: true }, null, { x: 700, y: 300 })).toEqual({ id: 'HTLE_SidePanel', text: NULL_HELP }); // число: боковая панель открыта (кнопок нет — null-контекст)
    expect(provinceHelp(app.res, { ...s, panel: true, slide: 0x50 }, null, { x: 700, y: 300 })?.id).not.toBe('HTLE_SidePanel'); // число: панель посреди выезда (сдвиг 0x50) — точка уже на карте
  }, 60_000);

  it('0x80bf450: тайлы 0x2aa/0x299 — HTLE_BirthPoint, 0x3e4…0x3e7 — HTLE_CircleOfMagic', () => {
    expect(tileHelpKey(0x2aa)).toBe('HTLE_BirthPoint'); // число: тайл
    expect(tileHelpKey(0x299)).toBe('HTLE_BirthPoint'); // число: тайл
    expect([0x3e3, 0x3e4, 0x3e7, 1000].map(tileHelpKey)).toEqual([null, 'HTLE_CircleOfMagic', 'HTLE_CircleOfMagic', null]); // число: границы 0x3e3 < t < 1000
  });

  it('клетка карты под точкой (0x80bf450): центр клетки карты — она сама', () => {
    for (const [x, y] of [[3, 4], [10, 11], [0, 2], [20, 7]]) { // число: клетки для примера
      const c = cellCenter(x, y);
      expect(helpCellAt(c), `${x},${y}`).toEqual({ x, y });
    }
  });

  it('карта: Circle of Birth провинции 25 и человек под курсором — имя касты (vslot44)', async () => {
    const { app, s, sc } = await setup();
    const pm = sceneMap(app.res, sc.province), win = mapWindow(s.panel);
    let birth: { x: number; y: number } | null = null;
    for (let y = 0; y < pm.grid.h && !birth; y++) for (let x = 0; x < pm.grid.w; x++) if (pm.tiles[pm.grid.w * y + x + (y >> 1)] === 0x2aa) { birth = { x, y }; break; } // число: тайл
    expect(birth).not.toBeNull();
    const c = cellCenter(birth!.x, birth!.y);
    const view = { x: c.x - (win.w >> 1), y: c.y - (win.h >> 1) };
    const p = worldToScreen(c, view, win);
    const h = mapHelp(app.res, { ...s, view, province: { ...sc.province, men: [] } }, p);
    expect(h.text).toBe('Circle of Birth - Here you find your newborn and your newly educated people');
    // человек: первый раб игрока — точка его рамки
    const slave = sc.province.men[0]?.singles[0];
    expect(slave).toBeDefined();
    const mc = cellCenter(slave!.x, slave!.y, 32, 20); // число: клетка людей MAN_W × MAN_H
    const v2 = { x: mc.x - (win.w >> 1), y: mc.y - (win.h >> 1) };
    const q = worldToScreen({ x: mc.x, y: mc.y - 10 }, v2, win); // число: чуть выше центра клетки — внутри рамки касты
    const hm = mapHelp(app.res, { ...s, view: v2 }, q);
    expect(hm.id.startsWith('manname_') || hm.id.startsWith('HTLE_GS_N_')).toBe(true);
  }, 60_000);
});

describe('ввод → полоса (AppSession): движение мыши задаёт подсказку, симуляция не меняется', () => {
  it('курсор над кнопкой Province Info — в полосе «Province Info Panel (I)» (small_black); ушёл на карту — снова пусто', async () => {
    const { memoryStore } = await import('../src/platform/store.ts');
    const { newGame } = await import('./lib/port-saves.ts');
    const { PROVINCE_FRAME_US } = await import('../src/core/index.ts');
    const app = await AppSession.open(diskFiles(), {}, {}, memoryStore());
    await newGame(app);
    const info = TOP_BUTTONS.find(b => b.id === 'info')!;
    app.input({ kind: 'move', x: info.x + 5, y: info.y + 5 }); // число: точка внутри кнопки
    const tick0 = app.game!.state.tick;
    app.tick(PROVINCE_FRAME_US);
    expect(msgBarShown(app.msgBar)).toEqual({ help: 'Province Info Panel (I)' });
    expect(app.msgBar.helpT).toBe(10); // число: +0x7c = 10 после Process кадра (как у эталона между кадрами)
    expect(app.game!.state.tick).toBe(tick0 + 1); // такт тот же, что без мыши: вид и ввод симуляцию не трогают
    app.input({ kind: 'move', x: 5, y: 10 }); // число: фон верхней полосы — «NULL»
    app.tick(PROVINCE_FRAME_US);
    expect(app.msgBar.help).toBe(NULL_HELP);
    expect(msgBarShown(app.msgBar)).toBeNull();
  }, 120_000);
});

describe('лаборатория: вид msgbar с курсором (at=, bld=) и состояния built/help-*', () => {
  it('адрес: at=x,y и bld=N разбираются; без at — как раньше', async () => {
    const { msgBarLabOpts } = await import('../src/app/msgbar-lab.ts');
    expect(msgBarLabOpts(new URLSearchParams('at=708,473&bld=481'), {})).toMatchObject({ at: { x: 708, y: 473 }, bld: 481 }); // число: из адреса
    expect(msgBarLabOpts(new URLSearchParams('msgs=provmsg_1'), {}).at).toBeUndefined();
  });

  it('состояния: не меньше 4; Circle of Birth, Ceremony NoPriest / NoXP / NoJewel — текст в полосе под курсором', async () => {
    const { HELP_STATES } = await import('../states/built/help.ts');
    const { msgBarLabRender, msgBarStatus } = await import('../src/app/msgbar-lab.ts');
    const { magicPanelValues } = await import('../src/app/magic-values.ts');
    expect(HELP_STATES.length).toBeGreaterThanOrEqual(4); // число: состояний куска
    const app = await AppSession.open(diskFiles());
    const env = { params: app.params } as Parameters<(typeof HELP_STATES)[number]['build']>[1];
    const values = magicPanelValues(app.params);
    const CER = { x: 708, y: 473 }; // число: кнопка Ceremony (640 + 0x12, 30 + 0x1b1) + середина — как кадры этапа 16
    const cases: [string, Record<string, unknown>, string][] = [
      ['help-birth', { at: { x: 320, y: 300 } }, 'Circle of Birth - Here you find your newborn and your newly educated people'], // число: точка состояния
      ['help-pyramid-nopriest', { at: CER, bld: 481, values }, 'No appropriate priest in the building'], // число: №481
      ['help-pyramid-noxp', { at: CER, bld: 481, values }, ' Inadequate experience of your priest'], // число: №481
      ['help-pyramid-nojewel', { at: CER, bld: 481, values }, 'You need 200 jewels for the ceremony'], // число: №481, EGY_DB_FOPAP_ARA
    ];
    for (const [id, o, text] of cases) {
      const st = HELP_STATES.find(x => x.id === id)!.build(init(), env);
      const r = await msgBarLabRender(diskFiles(), st, o);
      expect(msgBarShown(r.bar), id).toEqual({ help: text });
      expect(msgBarStatus(st, o, r.bar)).toContain(`подсказка «${text}»`);
    }
  }, 120_000);
});

describe('кнопки панели постройки с подсказкой (button.help)', () => {
  it('cVOBldMIB 0x80e0b00: −/+ касты — HTLE_GT_Bld_SubType / HTLE_GT_Bld_AddType; курсор на кнопке — она в полосе', async () => {
    const { panelLabCtx } = await import('../src/app/panels/lab.ts');
    const { provincePanelFiles, sidePanelOf } = await import('../src/view/panels/index.ts');
    const app = await AppSession.open(diskFiles());
    const st = init(), p = st.save.game.realm.provinces.items[PROV]!;
    const farm = p.buildings.find(b => b.tribe === 0 && b.type === BUILDING_TYPES.indexOf('Farm1'))!; // ферма игрока провинции 25
    expect(farm).toBeDefined();
    const c = panelLabCtx(app, st, 'panel-bld', { bld: farm.index });
    await app.res.load(provincePanelFiles(c, app.panels));
    const sc = screenFromState(st, PROV);
    await app.res.load(screenFiles(sc.province));
    const side = { open: true, child: 'bld' as const }, sp = sidePanelOf(side, app.panels)!;
    const btns = sp.elements(c).flatMap(e => (e.kind === 'button' && e.id.startsWith('mib-') ? [e] : []));
    expect(btns.length).toBeGreaterThanOrEqual(2); // число: −/+ хотя бы одной касты
    const texts = btns.map(e => {
      const pt = { x: sp.rect.x + e.x + 2, y: sp.rect.y + e.y + 2 }; // число: точка внутри кнопки
      return provinceHelp(app.res, { province: sc.province, view: sc.view, viewId: sc.viewId, panel: true, people: sc.people, mana: sc.top.mana }, { side, ctx: c, panels: app.panels }, pt)?.text;
    });
    expect(new Set(texts)).toEqual(new Set(['Send this type of unit into the building', 'Send this type of unit out of the building']));
  }, 60_000);
});

describe('модальное окно выхода (cVOProvExit): выключенная Emulate — exitvo_mission', () => {
  it('курсор на серой Emulate — «You must complete the mission!»; на включённой и на Cancel — строки нет', async () => {
    const { provExitPanel, exitFiles } = await import('../src/view/panels/windows/index.ts');
    const { windowCtx } = await import('../src/app/panels/windows.ts');
    const { app, s } = await setup();
    await app.res.load(exitFiles());
    for (const off of [true, false]) {
      const panel = provExitPanel(off), ctx = windowCtx(app.res);
      const btn = panel.elements(ctx).flatMap(e => (e.kind === 'button' ? [e] : []));
      const at = (id: string) => { const b = btn.find(e => e.id === id)!; return { x: panel.rect.x + b.x + 3, y: panel.rect.y + b.y + 3 }; }; // число: точка внутри кнопки
      expect(provinceHelp(app.res, s, null, at('pexit-emulate'), { panel, ctx })?.text ?? null).toBe(off ? 'You must complete the mission!' : null);
      expect(provinceHelp(app.res, s, null, at('pexit-cancel'), { panel, ctx })).toBeNull();
    }
  }, 60_000);
});

describe('лаборатория, кусок В2: подсказки элементов панелей (bld=, men=)', () => {
  it('ферма — блок людей «People in the Building» (+0x460 cVOBldProducer); один раб — «HP: v/max» (cVOManValue 0x80c56e0)', async () => {
    const { msgBarLabRender, msgBarLabOpts } = await import('../src/app/msgbar-lab.ts');
    const st = init(), p = st.save.game.realm.provinces.items[PROV]!;
    const farm = p.buildings.find(b => b.tribe === 0 && b.type === BUILDING_TYPES.indexOf('Farm1'))!;
    const r1 = await msgBarLabRender(diskFiles(), st, { bld: farm.index, at: { x: 0x280 + 0x50, y: 0x1e + 0x95 + 0x50 } }); // число: середина блока MIB (0, 0x95, 0xa0×0x74)
    expect(msgBarShown(r1.bar)).toEqual({ help: 'People in the Building' });
    const slave = p.men[0]!.singles.find(m => m.caste === 25 && (m.cur[0] ?? 0) > 0)!; // число: каста раба
    const o = msgBarLabOpts(new URLSearchParams(`men=${slave.index}&at=710,220`), {});
    expect(o.men).toEqual([slave.index]);
    const r2 = await msgBarLabRender(diskFiles(), st, o);
    const s2 = msgBarShown(r2.bar);
    expect(s2 && 'help' in s2 ? s2.help : null).toBe(`${(await AppSession.open(diskFiles())).res.str('manpanel_manvalue_hp_full')}: ${slave.cur[0]}/${slave.max[0]}`);
  }, 60_000);
});
