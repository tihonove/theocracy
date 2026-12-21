// Панели Realm (этап 14, кусок Б; критерии 1, 8, 10, 11): раскладка по коду вида (адреса — в тестах), открытие кнопкой
// и горячей клавишей как в оригинале, команды кнопок (клик → команда в такте; модуль-заглушка отвечает unhandled;
// saveGame не меняется), запись настроек. Разбор — stages/14-panels/src/notes/realm-*.md.
import { valueBoxFrame, valueBoxIdle } from '../src/input/index.ts';
import { describe, expect, it } from 'vitest';
import { AppSession, GAMESETTINGS_PATH, slotPath } from '../src/app/session.ts';
import { MODE_INFO, MODE_STORAGE, realmPanelFiles, realmPanelsIdle, realmStackFiles, type RealmPanelsState } from '../src/app/panels/realm.ts';
import { readGameSettings, saveGame, type GameEvent } from '../src/core/index.ts';
import { memoryStore } from '../src/platform/store.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame, frameToRgba, Resources, LOCALE_SDB, putText } from '../src/view/index.ts';
import {
  boxTextLength, centered, colToSpeed, defaultSettings, DIP_AT, knownTribes, MSG_ROWS, paintNumber, paintTextBox, SETTINGS_AT, SLIDERS,
  sliderKnobDx, sliderValueAt, speedToCol, stepLimit, storageClick, STORAGE_AT, storedOf, storageUiOf, visibleActions, LIMIT_MAX,
  BIG_BLACK, SMALL_BLACK, TRADE_AT, TRADE_EXIT,
} from '../src/view/panels/index.ts';
import { catalogState } from './lib/realm-data.ts';
import { REPEAT_CLOCK } from '../src/app/web-mode.ts';
import { workFile } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
const TOP: Record<string, Pt> = { settings: { x: 145, y: 13 }, info: { x: 185, y: 13 }, storage: { x: 210, y: 13 }, diplomacy: { x: 237, y: 13 } }; // середины кнопок cRealmMenu (0x85/0xaf/0xc8/0xe1, 3)
const OWN = { x: 421, y: 352 }, FOREIGN = { x: 160, y: 260 }; // Halls of Freedom; чужая (сценарий play этапа 0, frames_realm.py)
const K = { o: 0x1a, p: 0x1b, d: 0xf, i: 0x14, esc: 1, enter: 0x48 }; // eKeyCode (KeyTableConvert)

/** Сессия на сохранении каталога: Load → слот 0 (как сценарий эталона), Realm на паузе. */
async function realmApp(st = 's3-built', settings?: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), workFile(`5-core/saves/${st}/X.tsg`)], ...(settings ? [[GAMESETTINGS_PATH, settings] as [string, Uint8Array]] : [])]);
  const app = await AppSession.open(files, {}, {}, saves);
  click(app, { x: 43, y: 291 }); await app.settled(); // Load (сценарий menu этапа 0)
  click(app, { x: 400, y: 156 }); await app.settled(); // слот 0
  app.tick(0);
  if (app.shell.screen !== 'realm') throw new Error('не Realm');
  return app;
}
const rp = (app: AppSession): RealmPanelsState => app.shell.realmPanels ?? realmPanelsIdle();
const cmds = (app: AppSession) => app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled').map(e => e.command);
const locks = (app: AppSession) => app.game!.state.timer.locks;
const step = (app: AppSession) => app.game!.runner.stepBy(0);

describe('раскладка по коду вида', () => {
  it('MoveToCenter: (400 − ⌊w/2⌋, 300 − ⌊h/2⌋) — Settings 563×397 → (119, 102), Storage 311×362 → (245, 119) ✅ кадры', () => {
    expect(SETTINGS_AT).toEqual({ x: 119, y: 102 });
    expect(STORAGE_AT).toEqual({ x: 245, y: 119 });
    expect(centered(471, 362)).toEqual({ x: 165, y: 119 });
    expect(DIP_AT).toEqual({ x: 164, y: 119 }); // Diplomacy — точка из конструктора 0x815bf30 (0xa4, 0x77), не центр
  });
  it('ползунок cVOSlider (vslot1 0x82cef60): бегунок по значению ✅ scroll 80 → 13, FX 179 → 47, Ambient 204 → 27; обратное', () => {
    const W = 81, KW = 14; // csik.raw 81, gomboc.raw 14 (заметка §3.3)
    expect(sliderKnobDx(SLIDERS.scroll, 80, W, KW)).toBe(13);
    expect(sliderKnobDx(SLIDERS.sfx, 179, W, KW)).toBe(47);
    expect(sliderKnobDx(SLIDERS.ambient, 204, W, KW)).toBe(27);
    expect(sliderKnobDx(SLIDERS.sfx, 0, W, KW)).toBe(0);
    expect(sliderKnobDx(SLIDERS.scroll, 200, W, KW)).toBe(W - KW);
    for (const v of [50, 80, 125, 200]) expect(Math.abs(sliderValueAt(SLIDERS.scroll, sliderKnobDx(SLIDERS.scroll, v, W, KW), W, KW) - v)).toBeLessThanOrEqual(3);
    expect(sliderValueAt(SLIDERS.sfx, -5, W, KW)).toBe(0);
    expect(sliderValueAt(SLIDERS.sfx, 999, W, KW)).toBe(255);
  });
  it('строки сообщений: DAT_084c95c0 и FUN_08166900/FUN_081668b0 (скорость ↔ столбец)', () => {
    expect([...MSG_ROWS]).toEqual([2, 3, 4, 5, 17, 7, 8, 9, 10, 11, 14, 15, 16, 13, 6]);
    expect([0, 1, -1, 0xffffffff].map(speedToCol)).toEqual([0, 1, 2, 2]);
    expect([0, 1, 2].map(colToSpeed)).toEqual([0, 1, -1]);
    const d = defaultSettings(80);
    expect(d.slots[2]).toBe(0); // «Starving» — стоп ✅ .gamesettings эталона
    expect(d.slots.filter(x => x === 0xffffffff)).toHaveLength(16);
  });
  it('ящик лимита cVOValueBox (Notify 0x80806a0, vslot2 0x8080740): пределы 0…99999, автоповтор', () => {
    expect(stepLimit(0, -1)).toBe(0);
    expect(stepLimit(100, 1)).toBe(101);
    expect(stepLimit(LIMIT_MAX - 1, 1)).toBe(LIMIT_MAX);
    expect(stepLimit(LIMIT_MAX, 1, 5)).toBe(LIMIT_MAX);
    // этап 38: разгон — общий М2 (input/repeat.ts valueBoxFrame); кадр нажатия — первый (первый шаг на 5-м ✅ research-20 §2)
    let u = storageUiOf(catalogState('s3-built'), 25), h = valueBoxIdle();
    const seq: number[] = [];
    for (let i = 0; i < 40; i++) { const o = valueBoxFrame(h, true); h = o.st; if (o.step) u = storageClick(u, 'sto-up-0', o.step)!; seq.push(u.limits[0]); }
    expect(seq.slice(0, 5)).toEqual([100, 100, 100, 100, 101]); // 4 кадра ожидания, на 5-м d = 36 → шаг ⌊20/37⌋ + 1 = 1
    expect(seq[39]).toBeGreaterThan(seq[20]); // ускоряется
  });
  it('«Stored» Storage Limit = Σ stock складов (FUN_081d45c0(prov, i, 1)) ✅ s3-built и s6-year — как на кадрах', () => {
    const s3 = catalogState('s3-built'), s6 = catalogState('s6-year');
    expect([0, 1, 2, 3, 4, 5].map(i => storedOf(s3, 25, i))).toEqual([211, 105, 681, 680, 0, 0]);
    expect([0, 1, 2, 3, 4, 5].map(i => storedOf(s6, 25, i))).toEqual([0, 0, 743, 680, 0, 0]);
    expect(storageUiOf(s3, 25).limits).toEqual([100, 100, 100, 100, 100, 100]);
  });
  it('Diplomacy: видимые державы (relation ≠ 0 и есть провинция) и кнопки по отношению (FUN_0815f450)', () => {
    const s = catalogState('s3-built');
    expect(knownTribes(s, 0)).toEqual([1]); // Axocopan ✅ кадр
    expect(knownTribes(s, 1)).toEqual([3]); // Axocopan знает Huatepec (консоль tribe 1)
    expect(knownTribes(s, 5)).toEqual([]); // «You have no contact with other tribes»
    expect(visibleActions(null)).toEqual([]);
    expect(visibleActions(5)).toEqual(['breakAlliance', 'declareWar']);
    expect(visibleActions(4)).toEqual(['offerAlliance', 'terminateTradeTreaty', 'declareWar']);
    expect(visibleActions(3)).toEqual(['offerAlliance', 'declareWar']);
    expect(visibleActions(2)).toEqual(['openBorders', 'declareWar']);
    expect(visibleActions(1)).toEqual(['requestPeace']);
  });
  it('cVONumberWindow (vslot1 0x8080000): разряды справа налево по 7 пикс., без ведущих нулей; cTextBox — по центру как ((w − (длина + 2)) >> 1) + 1', async () => {
    const res = new Resources(files);
    await res.load([LOCALE_SDB, SMALL_BLACK, BIG_BLACK]);
    const font = res.font(SMALL_BLACK);
    const a = createFrame(), b = createFrame();
    paintNumber(a, res, 100, 10, 10);
    putText(b, font, '1', 10 + 35 - 14, 10); putText(b, font, '0', 10 + 35 - 7, 10); putText(b, font, '0', 10 + 35, 10);
    expect(frameToRgba(a)).toEqual(frameToRgba(b));
    const c = createFrame(), d = createFrame(), big = res.font(BIG_BLACK);
    paintTextBox(c, big, 'Diplomacy', { x: 0, y: 0, w: 391, h: 30 }, 0);
    putText(d, big, 'Diplomacy', ((391 - (boxTextLength(big, 'Diplomacy') + 2)) >> 1) + 1, 0);
    expect(frameToRgba(c)).toEqual(frameToRgba(d));
  });
});

describe('открытие, закрытие, команды (AppSession, заглушки модулей)', () => {
  it('файлы всех окон предзагружаются (realmPanelFiles)', async () => {
    const app = await realmApp();
    const all = new Set(realmPanelFiles());
    const c = (app as unknown as { realmPanelCtx(): never }).realmPanelCtx();
    const st: RealmPanelsState = { ...realmPanelsIdle(), settings: null };
    expect(realmStackFiles(st, c)).toEqual([]);
    click(app, TOP.settings); click(app, { x: 500, y: 500 });
    for (const f of realmStackFiles(rp(app), c)) expect(all.has(f), f).toBe(true);
  });

  it('Settings: кнопка 3.raw и клавиша o; timeLock/timeUnlock; OK, o, Escape, Return — запись настроек (+0x51, .gamesettings)', async () => {
    const app = await realmApp('s3-built', workFile('14-panels/frames/realm-s3-built/gamesettings'));
    const before = saveGame(app.game!.state), l0 = locks(app);
    click(app, TOP.settings); step(app);
    expect(rp(app).settings).not.toBeNull();
    expect(locks(app)).toBe(l0 + 1);
    // CD Tracks (157,287 + 7) и кружок строки 0, левый (354,167) — сразу в настройки (Notify 0x816a990)
    click(app, { x: 164, y: 294 });
    expect(app.game!.state.settings!.unkLast).toBe(0);
    click(app, { x: 360, y: 173 });
    expect(app.game!.state.settings!.slots[1]).toBe(0); // строка 0 — сообщение 2 → слот 1
    // перетащить бегунок Scroll (207 + 13, 256): до OK значение живёт в окне
    const kx = SETTINGS_AT.x + SLIDERS.scroll.x + 13 + 5, ky = SETTINGS_AT.y + SLIDERS.scroll.y + 5;
    app.input({ kind: 'move', x: kx, y: ky }); app.tick(0);
    app.input({ kind: 'down', x: kx, y: ky, button: 0 }); app.tick(0);
    app.input({ kind: 'move', x: kx + 67, y: ky }); app.tick(0);
    app.input({ kind: 'up', x: kx + 67, y: ky, button: 0 }); app.tick(0);
    expect(rp(app).settings!.scroll).toBe(200);
    expect(app.game!.state.save.game.settings51).toBe(80);
    key(app, K.enter); await app.settled(); step(app);
    expect(rp(app).settings).toBeNull();
    expect(locks(app)).toBe(l0);
    expect(app.game!.state.save.game.settings51).toBe(200);
    const file = await app.saves.get(GAMESETTINGS_PATH);
    expect(readGameSettings(file!)).toMatchObject({ value51: 200, unkLast: 0 });
    // клавиша o открывает и закрывает (Process 0x816a930: o, Escape, Return = OK)
    key(app, K.o); expect(rp(app).settings).not.toBeNull();
    key(app, K.o); expect(rp(app).settings).toBeNull();
    key(app, K.o); key(app, K.esc); expect(rp(app).settings).toBeNull();
    expect(app.shell.screen).toBe('realm'); // Escape закрыл окно, а не открыл выход
    void before;
  });

  it('Storage: кнопка 4.raw / p → режим 1 (курсор priceinf), чужая — ничего; своя — окно; ▲▼ и Ok → setStoreLimit; saveGame не меняется', async () => {
    const app = await realmApp();
    const before = saveGame(app.game!.state), l0 = locks(app);
    click(app, TOP.storage);
    expect(rp(app).mode).toBe(MODE_STORAGE);
    click(app, FOREIGN);
    expect(rp(app)).toMatchObject({ mode: 0, storage: null });
    key(app, K.p); expect(rp(app).mode).toBe(MODE_STORAGE);
    click(app, OWN, 2); // правый — отмена режима, в провинцию не входит
    expect(rp(app).mode).toBe(0);
    expect(app.shell.screen).toBe('realm');
    key(app, K.p); click(app, OWN); step(app);
    expect(rp(app).storage?.province).toBe(25);
    expect(locks(app)).toBe(l0 + 1);
    click(app, { x: STORAGE_AT.x + 0xab + 0x31 + 5, y: STORAGE_AT.y + 99 + 4 }); // ▲ строки 0
    click(app, { x: STORAGE_AT.x + 0xab + 0x31 + 5, y: STORAGE_AT.y + 99 + 29 * 2 + 9 + 4 }); // ▼ строки 2
    expect(rp(app).storage!.limits).toEqual([101, 100, 99, 100, 100, 100]);
    click(app, { x: STORAGE_AT.x + 0x89 + 27, y: STORAGE_AT.y + 0x14b + 12 }); step(app); // Ok
    expect(rp(app).storage).toBeNull();
    expect(locks(app)).toBe(l0);
    expect(cmds(app)).toContainEqual({ type: 'setStoreLimit', tribe: 0, province: 25, limits: [101, 100, 99, 100, 100, 100] });
    expect(saveGame(app.game!.state)).toEqual(before); // панель сама ничего не исполняет
    key(app, K.p); click(app, OWN); key(app, K.esc); step(app); // Escape тоже записывает (Process 0x82d86a0)
    expect(cmds(app).filter(c => c.type === 'setStoreLimit')).toHaveLength(2);
  });

  it('Info: кнопка 5.raw / i → режим 2; чужая — timeLock без окна; своя — Province Info + openProvinceInfo; Limit поверх; OK — closeProvinceInfo, без timeUnlock', async () => {
    const app = await realmApp();
    const l0 = locks(app);
    click(app, TOP.info);
    expect(rp(app).mode).toBe(MODE_INFO);
    click(app, FOREIGN); step(app);
    expect(rp(app)).toMatchObject({ mode: 0, info: null });
    expect(locks(app)).toBe(l0 + 1); // построитель запирает время до проверки владельца (0x807b7f9)
    key(app, K.i); click(app, OWN); step(app);
    expect(rp(app).info).toBe(25);
    expect(cmds(app)).toContainEqual({ type: 'openProvinceInfo', tribe: 0, province: 25 });
    click(app, { x: 520, y: 14 }); step(app); // Limit (0x1de, 2)
    expect(rp(app).storage?.province).toBe(25);
    expect(locks(app)).toBe(l0 + 3);
    click(app, { x: STORAGE_AT.x + 0x89 + 27, y: STORAGE_AT.y + 0x14b + 12 }); step(app);
    expect(rp(app).storage).toBeNull();
    expect(rp(app).info).toBe(25);
    key(app, K.i); step(app); // i — OK (FUN_0807b7e0: Enter, i, Escape)
    expect(rp(app).info).toBeNull();
    expect(cmds(app)).toContainEqual({ type: 'closeProvinceInfo', tribe: 0, province: 25 });
    expect(locks(app)).toBe(l0 + 2); // 📖 timeUnlock у Info нет
  });

  it('Diplomacy: кнопка 1.raw / d; выбор державы; Declare War → SureBox → Yes — diplomacy; Offer Alliance → JewelBox ▲ → OK — diplomacyOffer; Close/d', async () => {
    const app = await realmApp();
    const before = saveGame(app.game!.state), l0 = locks(app);
    key(app, K.d); step(app);
    expect(rp(app).diplomacy).toMatchObject({ tribes: [1], sel: -1 });
    expect(locks(app)).toBe(l0 + 1);
    const sw = { x: DIP_AT.x + 0x76 + 6 + 7, y: DIP_AT.y + 0x38 + 6 + 6 };
    click(app, sw);
    expect(rp(app).diplomacy!.sel).toBe(1);
    click(app, { x: DIP_AT.x + 178, y: DIP_AT.y + 299 }); // Declare War (168, 290)
    expect(rp(app).diplomacy!.dialog).toMatchObject({ action: 'declareWar', jewels: 0 });
    click(app, { x: DIP_AT.x + 105 + 72 + 27, y: DIP_AT.y + 120 + 78 + 12 }); step(app); // Yes
    expect(cmds(app)).toContainEqual({ type: 'diplomacy', tribe: 0, other: 1, action: 'declareWar' });
    expect(rp(app).diplomacy!.answer).toBe('diplomacy_declarewar_answer_neutral_1'); // ответ cDipTextBox — по отношению до объявления
    click(app, { x: DIP_AT.x + 32 + 181 + 27, y: DIP_AT.y + 50 + 225 + 12 }); // OK ответа
    expect(rp(app).diplomacy!.answer).toBeNull();
    click(app, { x: DIP_AT.x + 178, y: DIP_AT.y + 279 }); // Offer Alliance (168, 270)
    const up = { x: DIP_AT.x + 32 + 165 + 0x31 + 5, y: DIP_AT.y + 50 + 125 + 4 + 4 };
    // этап 83: поле JewelBox шагает по часам кадров окна (REPEAT_CLOCK) — щелчок длится кадр, между щелчками — несколько кадров
    const tap = (p: Pt) => { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button: 0 }); app.tick(REPEAT_CLOCK.windowFrameUs); app.input({ kind: 'up', ...p, button: 0 }); app.tick(4 * REPEAT_CLOCK.windowFrameUs); }; // число: 4 кадра — задержка поля (w = 3) прошла
    tap(up); tap(up);
    click(app, { x: DIP_AT.x + 32 + 122 + 27, y: DIP_AT.y + 50 + 226 + 12 }); step(app); // OK
    expect(cmds(app)).toContainEqual({ type: 'diplomacyOffer', tribe: 0, other: 1, action: 'offerAlliance', jewels: 2 });
    click(app, { x: DIP_AT.x + 178, y: DIP_AT.y + 299 });
    click(app, { x: DIP_AT.x + 105 + 139 + 27, y: DIP_AT.y + 120 + 78 + 12 }); step(app); // No — ничего
    expect(cmds(app).filter(c => c.type === 'diplomacy')).toHaveLength(1);
    expect(saveGame(app.game!.state)).toEqual(before);
    key(app, K.d);
    expect(rp(app).diplomacy).toBeNull();
    expect(locks(app)).toBe(l0 + 1); // 📖 timeUnlock у Diplomacy нет
    key(app, K.d); click(app, { x: 398, y: 462 }); // Close
    expect(rp(app).diplomacy).toBeNull();
  });

  it('пока окно открыто, кнопки и клавиши Realm молчат; правый клик не входит в провинцию', async () => {
    const app = await realmApp();
    key(app, K.d);
    key(app, 0x19); // n — клавиша скорости Realm
    click(app, OWN, 2);
    expect(app.shell.screen).toBe('realm');
    expect(app.log.some(a => 'type' in a && a.type === 'speedKey')).toBe(false);
  });
});

describe('отряд Realm: выделение и Transportation Panel (cBigMap 0x1143)', () => {
  it('первый левый клик по своему отряду — выделить, второй — окно торговли (timeLock); клик мимо — снять выделение', async () => {
    const { REALM_PANEL_STATES } = await import('../states/built/realm-panels.ts');
    const { loadGame: load } = await import('../src/core/index.ts');
    const { gameFile } = await import('./lib/data.ts');
    const st = REALM_PANEL_STATES.find(b => b.id === 'realm-caravan')!.build(load(gameFile('data/campaign/init.dat')));
    const app = await AppSession.open(files);
    app.startGame(saveGame(st));
    app.shell = { ...app.shell, screen: 'realm' };
    app.tick(0);
    const u = app.game!.state.save.game.realm.realmUnits.items[0].fields;
    const at = { x: u[10], y: u[11] + 30 - 10 }; // точка отряда + начало карты (высота ff.raw 30), чуть выше — на фигурке
    const l0 = locks(app);
    click(app, at);
    expect(rp(app)).toMatchObject({ sel: [0], mode: 3 }); // число: режим 3 eUnitCMD (этап 16)
    click(app, { x: 600, y: 450 }); // мимо — снять, режим 0
    expect(rp(app)).toMatchObject({ sel: [], mode: 0 });
    click(app, at); click(app, at);
    expect(rp(app).trade).toMatchObject({ unit: 0 });
    expect(locks(app)).toBe(l0 + 1);
    expect(rp(app).trade).toMatchObject({ mode: 0, subject: 25 }); // без лам — Tharm0; subject = провинция отряда
    const f = app.render();
    expect(f.px.some((v, i) => v !== 0 && i > 0)).toBe(true);
    click(app, { x: TRADE_AT.x + TRADE_EXIT.x + 27, y: TRADE_AT.y + TRADE_EXIT.y + 12 }); // Exit
    expect(rp(app).trade).toBeNull();
    expect(locks(app)).toBe(l0); // ~cTradeVOCore — timeUnlock
  });
});
