// Этап 16, кусок В1: хвосты ввода провинции — клик → команда в такте (AppSession, /play.html PLAY_MODULES) и разбор логики.
//   замок работы — app/panels/job-lock.ts (cVOLittleSlider::vslot2 0x8083360, cVOJobWindow::Notify 0x8084370, FUN_080b9020);
//   окно «понизить» — cVOSelectedMan::Notify 0x80c8c00 / cVOSelectedMen::Notify 0x80cfb10 (сообщение 0xe, cConfirmVO);
//   Limit Province Info — FUN_0807b7e0, сообщение 0x801 → FUN_081ac4b0 (Storage Limit);
//   patrol — cVOCommandPanel::Notify 0x80c76f0 (0x12 → mouseState 1), FUN_081e0510 (правая — труба 0x18, mouseState 0);
//   «только каста» — cVOManPic::Process 0x80d6910 (4/3), cVOManBar::Notify 0x80cc880 (параметр ≠ 1);
//   ползунок блока значков — FUN_080cd200 (app/panels/input.ts menSliderStep).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, type Command, type GameState, type Job, type Province } from '../src/core/index.ts';
import { R } from '../src/economy/index.ts';
import { AppSession } from '../src/app/session.ts';
import { INFO_HOTKEY, infoStorageFrame, menSliderStep, panelRightUp, panelsIdle, panelUi } from '../src/app/panels.ts';
import { JOB_NONE, jobLockIdle, jobLockToggle } from '../src/app/panels/job-lock.ts';
import { MOUSE_PATROL, patrolCell, patrolCommandAt } from '../src/app/panels/patrol.ts';
import { windowsOpen } from '../src/app/panels/windows.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { BLD_PANEL, INFO_PANEL, JOB_WIN, jobKnobAt, jobKnobX, JOB_FILES, MAN_BUTTONS, MAN_AT, panelRegions, sidePanels, storageUiOf, type PanelCtx } from '../src/view/panels/index.ts';
import { mapWindow, VIEW_FAR, VIEW_MAP } from '../src/view/province/index.ts';
import { defaultParams } from '../src/core/index.ts';

const files = diskFiles();
const PROV = 25; // число: Halls of Freedom — провинция новой партии
const RIGHT = 2; // число: правая кнопка мыши
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0); restSide(app);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); restSide(app); };
const prov = (st: GameState): Province => st.save.game.realm.provinces.items[PROV]!;
const commands = (app: AppSession) => app.log.filter((a): a is { type: 'command'; command: Command } => a.type === 'command').map(a => a.command);
const regionOf = (app: AppSession, panel: typeof INFO_PANEL, id: string) => panelRegions(panel, app.panelCtx()!).find(r => r.id === id)!;

async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
  key(app, 0x48); // число: Enter — Ok заставки
  await app.settled(); app.tick(0);
  return app;
}
/** Новая партия → дворец → Governor → Province Info → наместник включён (как economy-job-slider.test.ts). */
async function governed(): Promise<AppSession> {
  const app = await newGame();
  click(app, { x: 320, y: 282 }); // число: храм (дворец) новой партии — targets.json panels-new этапа 14
  const p = prov(app.game!.state);
  const store = p.buildings.find(b => b.stock[R.jewel] > 0) ?? p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('Store1'))!;
  store.stock[R.jewel] += app.params.EGY_DB_GOVERNOR_ARA;
  click(app, center(panelRegions(BLD_PANEL, app.panelCtx()!).find(r => r.id === 'bld-governor')!.rect)); app.tick(0);
  key(app, INFO_HOTKEY);
  click(app, center(regionOf(app, INFO_PANEL, 'info-governor').rect)); app.tick(0);
  expect(p.governorOn).toBeTruthy();
  return app;
}
const sliderPt = (k: number) => ({ x: JOB_WIN.x + 50, y: JOB_WIN.y + k * JOB_WIN.dy + 6 }); // число: точка на дорожке ползунка k

describe('замок работы: логика cVOJobWindow::Notify (0xffff)', () => {
  const jobs = (en: number[], locked: number[] = []): Job[] => Array.from({ length: 9 }, (_, t) => ({ type: t, value: 0, flag: locked.includes(t), unk14: 0, unk18: 0, unk10: en.includes(t) ? 1 : 0 })); // число: 9 работ
  it('запереть одну из многих — только она; память окна не трогается', () => {
    const r = jobLockToggle(jobs([0, 1, 2, 8]), 0, jobLockIdle());
    expect(r.toggle).toEqual([0]);
    expect(r.ui).toEqual({ shown: [0], last: JOB_NONE, auto: JOB_NONE });
  });
  it('незапертой осталась одна — запирается и она (+0x94 = k, +0x98 = она); снова отпереть k — отпирается +0x98', () => {
    const r = jobLockToggle(jobs([0, 1, 8], [0]), 1, { shown: [0], last: JOB_NONE, auto: JOB_NONE });
    expect(r.toggle).toEqual([1, 8]);
    expect(r.ui).toEqual({ shown: [0, 1, 8], last: 1, auto: 8 });
    const back = jobLockToggle(jobs([0, 1, 8], [0, 1, 8]), 1, r.ui);
    expect(back.toggle).toEqual([1, 8]);
    expect(back.ui.shown).toEqual([0]);
  });
  it('отпереть при всех запертых: +0x98 нет — первая включённая запертая; если она уже отперта — +0x94 или первая запертая', () => {
    const a = jobLockToggle(jobs([2, 5], [2, 5]), 5, jobLockIdle()); // +0x98 = 9 → первая запертая — 2
    expect(a.toggle).toEqual([5, 2]);
    expect(a.ui.auto).toBe(2);
    // +0x98 указывает на работу, которая уже отперта: +0x94 (выключена) — ищется первая запертая (3)
    const b = jobLockToggle(jobs([3, 4, 6], [3, 4, 6]), 6, { shown: [3, 4, 6], last: 7, auto: 4 }); // число: +0x98 = 4 включена и заперта — отпереть её
    expect(b.toggle).toEqual([6, 4]);
    expect(b.ui.shown).toEqual([3]);
    const c = jobLockToggle(jobs([3, 4, 6], [3, 6]), 6, { shown: [], last: 7, auto: 4 }); // число: +0x98 (4) уже отперта
    expect(c.toggle).toEqual([6]); // незапертых после 6 — две (4, 6): ничего больше
    const d = jobLockToggle(jobs([3, 6], [3, 6]), 6, { shown: [], last: 7, auto: 8 }); // число: +0x98 (8) выключена → первая запертая (3)
    expect(d.toggle).toEqual([6, 3]);
    const e = jobLockToggle(jobs([3, 6, 8], [3, 6]), 6, { shown: [], last: JOB_NONE, auto: 8 }); // число: +0x98 = 8 отперта; +0x94 нет — первая запертая (3)
    expect(e.toggle).toEqual([6]); // после 6 незапертых две (6, 8)
    const f = jobLockToggle(jobs([3, 6], [3, 6]), 6, { shown: [], last: JOB_NONE, auto: 6 }); // число: +0x98 = 6 — отперта самим щелчком
    expect(f.toggle).toEqual([6, 3]); // +0x94 нет → первая включённая запертая (3)
    const g = jobLockToggle(jobs([6], [6]), 6, jobLockIdle()); // одна работа: запертых других нет
    expect(g.toggle).toEqual([6]);
  });
});

describe('замок работы на AppSession: правая кнопка по ползунку → jobLock в такте → Job.flag; бегунок не тянется', () => {
  it('правая кнопка: команда jobLock исполнена экономикой; запертый бегунок — Alfa и не берётся; выключить наместника — вид снят', async () => {
    const app = await governed();
    const p = prov(app.game!.state);
    const en = p.jobs.filter(j => j.unk10).map(j => j.type);
    expect(en.length).toBeGreaterThanOrEqual(3); // число: работ для сцены
    const n0 = commands(app).length;
    click(app, sliderPt(en[0]!), RIGHT);
    const sent = commands(app).slice(n0);
    expect(sent).toEqual([{ type: 'jobLock', tribe: 0, province: PROV, jobs: [en[0]] }]);
    expect(p.jobs.find(j => j.type === en[0])!.flag).toBe(true);
    expect(app.log.filter(e => e.type === 'unhandled' && (e as { command: Command }).command.type === 'jobLock')).toEqual([]);
    const ctx = app.panelCtx()!;
    expect(ctx.ui.jobLocked).toEqual([en[0]]);
    const kw = ctx.res.image(JOB_FILES.knob).width;
    const j0 = p.jobs.find(j => j.type === en[0])!;
    expect(jobKnobAt(ctx, JOB_WIN.x + jobKnobX(j0.value, kw) + 1, JOB_WIN.y + j0.type * JOB_WIN.dy + 2)).toBeNull(); // число: точка на бегунке
    app.render(); // бегунок запертого — Alfa (кадры v1-new lock-*)
    // правая вне ползунков — ничего
    const n1 = commands(app).length;
    click(app, { x: 400, y: 300 }, RIGHT); // число: середина окна, не ползунок
    expect(commands(app).length).toBe(n1);
    // выключить наместника: FUN_08084130 — вид снят; UnlockAll — Job.flag (экономика)
    click(app, center(regionOf(app, INFO_PANEL, 'info-governor').rect)); app.tick(0);
    expect(app.panelCtx()!.ui.jobLocked).toBeUndefined();
    expect(p.jobs.every(j => !j.flag)).toBe(true);
    // закрыть Province Info — окно работ уничтожено
    click(app, center(regionOf(app, INFO_PANEL, 'info-ok').rect));
    expect(app.shell.prov?.panels?.jobLock ?? null).toBeNull();
  });
  it('исполнитель: чужая провинция — отказ; нет работы — без изменений', async () => {
    const app = await governed();
    const p = prov(app.game!.state);
    const before = p.jobs.map(j => j.flag);
    app.game!.runner.send({ type: 'jobLock', tribe: 3, province: PROV, jobs: [0] }); // число: чужое племя
    app.game!.runner.send({ type: 'jobLock', tribe: 0, province: PROV, jobs: [42] }); // число: работы нет
    app.game!.runner.stepBy(0);
    expect(p.jobs.map(j => j.flag)).toEqual(before);
  });
});

describe('окно «понизить» и Storage Limit на AppSession', () => {
  it('понизить одного: окно BLDTEXT_DemoteConfirm; No — ничего; Yes — menOrder demote в такте', async () => {
    const app = await newGame();
    key(app, 0x51); // число: пробел — боковая панель
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [prov(app.game!.state).men[0]!.singles.find(m => m.caste === 6)!.index] } }; // число: лучник — понижается в раба
    app.tick(0);
    const r = panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-demote')!;
    expect(r.rect.x).toBe(0x280 + MAN_BUTTONS.demote.x); // число: боковая панель (640, 30)
    const n0 = commands(app).length;
    click(app, center(r.rect));
    expect(app.shell.windows?.confirm?.kind).toBe('demote');
    expect(commands(app).length).toBe(n0);
    key(app, 1); // число: Escape — No
    expect(windowsOpen(app.shell.windows)).toBe(false);
    click(app, center(r.rect));
    key(app, 0x48); // число: Return — Yes
    const sent = commands(app).slice(n0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'menOrder', order: 'demote', code: 0x24 }); // число: труба 0x24
    expect(MAN_AT.y).toBe(0x89); // число: cVOSelectedMan в панели людей
  });
  it('Limit Province Info → Storage Limit по провинции; ▲ — +1 (автоповтор при удержании); Ok — setStoreLimit; клавиши p / Escape / Return — Ok', async () => {
    const app = await newGame();
    key(app, INFO_HOTKEY);
    click(app, center(regionOf(app, INFO_PANEL, 'info-limit').rect));
    const s0 = app.shell.prov!.panels!.storage!;
    expect(s0.province).toBe(PROV);
    expect(s0.limits).toEqual(storageUiOf(app.game!.state, PROV).limits);
    const up = panelRegions(storagePanelOf(app), app.panelCtx()!).find(g => g.id === 'sto-up-0')!;
    click(app, center(up.rect));
    expect(app.shell.prov!.panels!.storage!.limits[0]).toBe(s0.limits[0]! + 1);
    // удержание: кадры с зажатой ▲ — автоповтор (cVOValueBox vslot2)
    const pt = center(up.rect);
    app.input({ kind: 'move', ...pt }); app.tick(0);
    app.input({ kind: 'down', ...pt, button: 0 });
    for (let i = 0; i < 12; i++) app.tick(0); // число: кадров удержания
    app.input({ kind: 'up', ...pt, button: 0 }); app.tick(0);
    expect(app.shell.prov!.panels!.storage!.limits[0]).toBeGreaterThan(s0.limits[0]! + 2);
    expect(app.shell.prov!.panels!.storage!.hold).toBeNull();
    app.render(); // Info под окном — фокус застыл на Limit
    const n0 = commands(app).length;
    key(app, 0x1b); // число: p — Ok
    expect(app.shell.prov!.panels!.storage ?? null).toBeNull();
    expect(app.shell.prov!.panels!.info).toBe(true);
    const sent = commands(app).slice(n0);
    expect(sent[0]).toMatchObject({ type: 'setStoreLimit', tribe: 0, province: PROV });
    expect(prov(app.game!.state).storageLimit[0]).toBe((sent[0] as { limits: number[] }).limits[0]);
    // кнопка Ok окна
    click(app, center(regionOf(app, INFO_PANEL, 'info-limit').rect));
    const ok = panelRegions(storagePanelOf(app), app.panelCtx()!).find(g => g.id === 'sto-ok')!;
    click(app, center(ok.rect));
    expect(app.shell.prov!.panels!.storage ?? null).toBeNull();
    // прочие клавиши при открытом окне — ничего
    click(app, center(regionOf(app, INFO_PANEL, 'info-limit').rect));
    key(app, 0x20); // число: u
    expect(app.shell.prov!.panels!.storage).toBeTruthy();
    expect(infoStorageFrame(panelsIdle(true), null)).toEqual(panelsIdle(true));
  });
});
const storagePanelOf = (app: AppSession) => { const { storagePanel } = STORAGE; return storagePanel(app.shell.prov!.panels!.storage!); };
import * as STORAGE from '../src/view/panels/index.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

describe('patrol: кнопка → mouseState 1 → указатель patrol → правая — manPatrol, mouseState 0; левая — сброс', () => {
  it('на AppSession (копейщик новой партии)', async () => {
    const app = await newGame();
    key(app, 0x51); // число: пробел — боковая панель
    const sp = prov(app.game!.state).men[0]!.singles.find(m => m.caste === 1)!; // число: копейщик
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [sp.index] } };
    app.tick(0);
    const r = panelRegions(sidePanels(defaultParams()).men, app.panelCtx()!).find(g => g.id === 'man-patrol')!;
    click(app, center(r.rect));
    expect(app.shell.prov!.input!.mouse).toBe(MOUSE_PATROL);
    app.input({ kind: 'move', x: 300, y: 300 }); app.tick(0); // число: точка карты
    expect(app.shell.provPointer).toBe('patrol');
    const n0 = commands(app).length;
    click(app, { x: 300, y: 300 }, RIGHT); // число: то же
    const sent = commands(app).slice(n0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ type: 'manPatrol', tribe: 0, province: PROV, men: [sp.index] });
    expect(app.shell.prov!.input!.mouse).toBe(0);
    expect(app.log.some(e => e.type === 'unhandled' && (e as { command: Command }).command.type === 'manPatrol')).toBe(false); // исполнитель — бой (этап 17, combat/patrol.ts): приказ userCmd 0x11
    // снова patrol, левая по карте — сброс
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: [sp.index] } };
    app.tick(0);
    click(app, center(r.rect));
    click(app, { x: 300, y: 300 }); // число: точка карты
    expect(app.shell.prov!.input!.mouse).toBe(0);
  });
  it('клетка: ближний — как приказ «идти»; дальний — мир ×cellW1/cellW2; карта и вне окна — нет команды', () => {
    const cam = { view: { x: 100, y: 200 }, viewId: 0, panel: true, selectedMen: [5] }; // число: камера
    const win = mapWindow(true);
    expect(patrolCommandAt(cam, { x: win.x + 10, y: win.y + 10 }, { tribe: 0, province: 1 })).toMatchObject({ type: 'manPatrol', men: [5] }); // число: точка
    expect(patrolCommandAt({ ...cam, viewId: VIEW_MAP }, { x: 10, y: 50 }, { tribe: 0, province: 1 })).toBeNull(); // число: точка
    expect(patrolCommandAt(cam, { x: 700, y: 300 }, { tribe: 0, province: 1 })).toBeNull(); // число: на боковой панели
    const far = patrolCell({ ...cam, viewId: VIEW_FAR }, { x: 50, y: 80 }); // число: точка
    const near = patrolCell(cam, { x: 50, y: 80 }); // число: то же
    expect(far).not.toEqual(near);
  });
});

describe('блок значков группы: «только каста» и ползунок (menSliderStep)', () => {
  it('отпускание правой на портрете — остаётся только эта каста; не портрет — null', async () => {
    const app = await newGame();
    key(app, 0x51); // число: пробел — боковая панель
    const l = prov(app.game!.state).men[0]!.singles;
    const sel = [l.find(m => m.caste === 1)!, l.find(m => m.caste === 6)!, l.find(m => m.caste === 26)!].map(m => m.index); // число: копейщик, лучник, мечник
    app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: sel } };
    app.tick(0);
    const pn = app.shell.prov!.panels!, ph = { ctx: app.panelCtx()!, panels: app.panels };
    const icon = panelRegions(app.panels.men, ph.ctx).find(g => g.id === 'men-caste-6')!; // число: лучник
    expect(panelRightUp(pn, ph.ctx, ph.panels, 10, 10)).toBeNull(); // число: не портрет
    app.input({ kind: 'move', ...center(icon.rect) }); app.tick(0);
    app.input({ kind: 'down', ...center(icon.rect), button: RIGHT }); app.input({ kind: 'up', ...center(icon.rect), button: RIGHT }); app.tick(0);
    expect(app.shell.prov!.selectedMen).toEqual([sel[1]]);
  });
  it('правило: при входе помечен (первая группа ≤ 3 видна), консоль/Info снимают, группа после одиночки снимает, > 3 — подключает', async () => {
    const app = await newGame();
    const c: PanelCtx = app.panelCtx()!;
    const l = prov(app.game!.state).men[0]!.singles;
    const three = [1, 6, 26].map(k => l.find(m => m.caste === k)!.index); // число: копейщик, лучник, мечник
    const four = [...three, l.find(m => ![1, 6, 26].includes(m.caste))!.index]; // число: четвёртая каста
    const gone = (p: ReturnType<typeof panelsIdle>) => !!panelUi(p, { selectedMen: [], selectedBuilding: null }, null).menSliderGone;
    let p = menSliderStep(panelsIdle(true), c, three, false);
    expect(gone(p)).toBe(false); // кадры men этапа 14 (первая группа после входа)
    expect(gone(menSliderStep(p, c, three, true))).toBe(true); // Province Info / консоль — снят (кадры a5)
    p = menSliderStep(p, c, [three[0]!], false);
    p = menSliderStep(p, c, three, false);
    expect(gone(p)).toBe(true); // группа после одиночки (кадры v1-new ms-a, ms-b)
    p = menSliderStep(p, c, four, false);
    expect(gone(p)).toBe(false); // > 3 — подключён (кадр grp5)
    p = menSliderStep(p, c, [], false);
    expect(p.menSlider?.kind).toBe('none');
    expect(menSliderStep(p, c, [], false)).toBe(p); // без изменений — тот же объект
  });
});
