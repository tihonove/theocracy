// Этап 21, критерий 9 и интерфейсные точки (events-gap.md §3): звук страницы на AppSession (тот же код, что play.html).
//  - щелчок по провинции на карте Realm → button3 (FUN_081a9500 0x81a954a 📖): режимы 0/3 — правая кнопка, 1/2 — левая;
//  - кнопки дворца Governor / Upgrade → governor.wav, Ceremony → fopap.wav (Notify кнопки 📖); снос — по событию, не задвоен;
//  - громкость эффектов: без .gamesettings — 179 (FUN_0817b410 📖) и ползунок Settings показывает 179/204; ползунок Settings
//    Realm и провинции меняет мастер сразу (Notify id 2), OK пишет .gamesettings — новая сессия (перезагрузка страницы)
//    берёт громкость из файла (меню и партия);
//  - кадр в Node без звука считается (немой микшер: sound=original без WebAudio).
import { describe, expect, it } from 'vitest';
import { AppSession, GAMESETTINGS_PATH } from '../../src/app/session.ts';
import { realmClickSound, soundActions } from '../../src/app/sound.ts';
import { createShell, type ShellState } from '../../src/app/shell.ts';
import { MODE_INFO, MODE_STORAGE, MODE_UNIT, realmPanelsIdle } from '../../src/app/panels/realm.ts';
import { memoryStore, type FileStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { readGameSettings } from '../../src/core/index.ts';
import { originalSound, recordingMixer, type MixerCall } from '../../src/sound/index.ts';
import { DEFAULTS } from '../../src/sound/table.gen.ts';
import { DEFAULT_AMBIENT, DEFAULT_FX, SETTINGS_AT, SLIDERS, settingsUiOf } from '../../src/view/panels/index.ts';
import { sliderKnobDx } from '../../src/view/panels/realm/common.ts';
import { REGISTRY } from '../../src/registry.ts';
import { click, key, newGame, OWN_PROVINCE_AT, toRealm } from '../lib/port-saves.ts';

const RIGHT = 2; // число: правая кнопка мыши
const KEY_O = 0x1a, KEY_RETURN = 0x48; // число: eKeyCode o, Return

/** Приложение со звуком оригинала на записывающем микшере. */
async function openApp(saves: FileStore = memoryStore()): Promise<{ app: AppSession; rec: ReturnType<typeof recordingMixer> }> {
  const rec = recordingMixer();
  const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: rec }) } };
  return { app: await AppSession.open(diskFiles(), 'sound=original', reg, saves), rec };
}
const masters = (calls: readonly MixerCall[]) => calls.flatMap(c => (c.op === 'master' ? [c.fx] : []));
const played = (app: AppSession, file: RegExp) => app.sound!.log.filter(l => (l.ev === 'play' || l.ev === 'loop') && file.test(l.file));

/** Протащить бегунок Soundfx открытого окна Settings на dx пикселей (cVODragBox). */
function dragSfx(app: AppSession, dx: number): void {
  const u = app.shell.windows?.settings ?? app.shell.realmPanels?.settings;
  if (!u) throw new Error('окно Settings не открыто');
  const t = app.res.image(SLIDERS.sfx.track), k = app.res.image(SLIDERS.sfx.knob);
  const x = SETTINGS_AT.x + SLIDERS.sfx.x + sliderKnobDx(SLIDERS.sfx, u.settings.volume, t.width, k.width) + 1, y = SETTINGS_AT.y + SLIDERS.sfx.y + 1;
  app.input({ kind: 'move', x, y }); app.tick(0);
  app.input({ kind: 'down', x, y, button: 0, qualifier: 0 }); app.tick(0);
  app.input({ kind: 'move', x: x + dx, y }); app.tick(0);
  app.input({ kind: 'up', x: x + dx, y, button: 0, qualifier: 0 }); app.tick(0);
}

describe('щелчок по провинции на карте Realm → button3 (FUN_081a9500)', () => {
  const ctx = (prov: number | null, onMap = true) => ({ provinceAt: () => prov, onMap: () => onMap });
  const realm: ShellState = { ...createShell(1), screen: 'realm' };
  const down = (button: number) => ({ kind: 'down' as const, x: 400, y: 300, button, qualifier: 0 });
  it('режим 0 и 3 — правая кнопка; 1/2 — левая; мимо провинции, вне карты, окно открыто, не Realm — нет', () => {
    expect(realmClickSound(realm, down(RIGHT), ctx(25))).toBe(true);
    expect(realmClickSound(realm, down(0), ctx(25))).toBe(false); // левая в режиме 0 — выбор отрядов FUN_081a8f60
    expect(realmClickSound(realm, down(RIGHT), ctx(null))).toBe(false);
    expect(realmClickSound(realm, down(RIGHT), ctx(25, false))).toBe(false);
    expect(realmClickSound(realm, { kind: 'up', x: 1, y: 1, button: RIGHT, qualifier: 0 }, ctx(25))).toBe(false);
    for (const mode of [MODE_STORAGE, MODE_INFO] as const) {
      const s: ShellState = { ...realm, realmPanels: { ...realmPanelsIdle(), mode } };
      expect([realmClickSound(s, down(0), ctx(25)), realmClickSound(s, down(RIGHT), ctx(25))]).toEqual([true, false]);
    }
    const unit: ShellState = { ...realm, realmPanels: { ...realmPanelsIdle(), mode: MODE_UNIT } };
    expect(realmClickSound(unit, down(RIGHT), ctx(25))).toBe(true);
    const open: ShellState = { ...realm, realmPanels: { ...realmPanelsIdle(), info: 25 } };
    expect(realmClickSound(open, down(RIGHT), ctx(25))).toBe(false); // окно Realm съедает ввод
    expect(realmClickSound({ ...realm, windows: { menuExit: true } as ShellState['windows'] }, down(RIGHT), ctx(25))).toBe(false);
    expect(realmClickSound({ ...realm, screen: 'game' }, down(RIGHT), ctx(25))).toBe(false);
    expect(realmClickSound(realm, down(RIGHT), null)).toBe(false);
  });
  it('страница: правый щелчок по своей провинции — вход и button3 на сервере игры', async () => {
    const { app } = await openApp();
    await newGame(app); await toRealm(app);
    expect(app.shell.screen).toBe('realm');
    const before = played(app, /button3/).length;
    click(app, OWN_PROVINCE_AT, RIGHT); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    const b3 = played(app, /events\/button3\.wav/);
    expect(b3.length - before).toBe(1);
    expect(b3.at(-1)!.srv).toBe(1); // сервер игры (таблица событий FUN_081a3000)
  }, 120000);
});

describe('кнопки панелей построек → звук (Notify кнопки)', () => {
  const cmd = (type: string) => ({ type: 'command' as const, command: { type, tribe: 0, province: 25, building: 1 } as never });
  it('Governor / Upgrade → governor, Ceremony → ceremony; снос и прочие команды — нет (снос звучит по событию)', () => {
    expect(soundActions([cmd('buyGovernor'), cmd('upgradePalace'), cmd('ceremony')])).toEqual([{ kind: 'governor' }, { kind: 'governor' }, { kind: 'ceremony' }]);
    expect(soundActions([cmd('demolish'), cmd('sacrifice'), { type: 'quitGame' }])).toEqual([]);
  });
  it('модуль: governor → governor.wav, ceremony → fopap.wav (сервер игры, таблица событий 26 / 25)', () => {
    const s = originalSound();
    s.ui!({ kind: 'governor' }, null);
    s.ui!({ kind: 'ceremony' }, null);
    expect(s.log.map(l => `${l.ev} ${l.srv} ${l.file}`)).toEqual(['play 1 data/sounds/events/governor.wav', 'play 1 data/sounds/events/fopap.wav']);
  });
});

describe('критерий 9: громкость эффектов — Settings Realm и провинции, переживает перезагрузку', () => {
  it('без .gamesettings: звук на 179, ползунки Settings — 179 / 204 (FUN_0817b410 📖)', async () => {
    expect([DEFAULT_FX, DEFAULT_AMBIENT]).toEqual([DEFAULTS.fx, DEFAULTS.ambient]);
    const { app, rec } = await openApp();
    app.tick(1000); // меню: часы звука идут, мастер — умолчание
    expect(masters(rec.calls)).toEqual([179]);
    await newGame(app);
    expect(app.game!.state.settings).toBeNull();
    const u = settingsUiOf(app.game!.state);
    expect([u.settings.volume, u.settings.ambient]).toEqual([179, 204]);
  }, 120000);

  it('Settings Realm: ползунок Soundfx меняет мастер сразу; OK пишет .gamesettings; новая сессия берёт громкость из файла', async () => {
    const saves = memoryStore();
    const { app, rec } = await openApp(saves);
    await newGame(app); await toRealm(app);
    key(app, KEY_O); await app.settled(); app.tick(0);
    expect(app.shell.realmPanels?.settings).toBeTruthy();
    dragSfx(app, -40); // число: на 40 пикселей влево
    const v = app.game!.state.settings!.volume;
    expect(v).toBeLessThan(179);
    app.tick(83333); // такт — мастер из настроек партии
    expect(masters(rec.calls).at(-1)).toBe(v);
    expect(app.sound!.log.some(l => /slider3/.test(l.file))).toBe(false); // ползунки Settings без звука (нет сервера/AO у cVOSlider) ✅ settings-1
    expect(await saves.get(GAMESETTINGS_PATH)).toBeUndefined(); // до OK файла нет — как в оригинале
    key(app, KEY_RETURN); await app.settled(); app.tick(0);
    const file = await saves.get(GAMESETTINGS_PATH);
    expect(file && readGameSettings(file).volume).toBe(v);

    // «перезагрузка страницы»: новая сессия на том же хранилище — меню и новая партия берут громкость из файла
    const again = await openApp(saves);
    expect(masters(again.rec.calls)[0]).toBe(v);
    await newGame(again.app);
    expect(again.app.game!.state.settings!.volume).toBe(v);
    expect(settingsUiOf(again.app.game!.state).settings.volume).toBe(v);
  }, 180000);

  it('Settings провинции (o): ползунок Soundfx — мастер сразу; OK — в файл; новая сессия — из файла', async () => {
    const saves = memoryStore();
    const { app, rec } = await openApp(saves);
    await newGame(app);
    expect(app.shell.screen).toBe('game');
    app.input({ kind: 'move', x: 400, y: 300 }); app.tick(0);
    key(app, KEY_O); await app.settled(); app.tick(0);
    expect(app.shell.windows?.settings).toBeTruthy();
    dragSfx(app, 30); // число: на 30 пикселей вправо
    const v = app.game!.state.settings!.volume;
    expect(v).toBeGreaterThan(179);
    app.tick(83333);
    expect(masters(rec.calls).at(-1)).toBe(v);
    key(app, KEY_O); await app.settled(); app.tick(0); // o — закрыть с записью (Process 0x816a930)
    expect(app.shell.windows?.settings ?? null).toBeNull();
    const file = await saves.get(GAMESETTINGS_PATH);
    expect(file && readGameSettings(file).volume).toBe(v);
    const again = await openApp(saves);
    expect(masters(again.rec.calls)[0]).toBe(v);
  }, 180000);

  it('кадр в Node без звука: sound=original на немом микшере и без модуля звука — кадры одинаковые', async () => {
    const mute = await AppSession.open(diskFiles(), 'sound=original', REGISTRY, memoryStore());
    const none = await AppSession.open(diskFiles(), 'economy=stub', REGISTRY, memoryStore());
    expect(mute.sound).not.toBeNull();
    expect(none.sound).toBeNull();
    for (const a of [mute, none]) { await newGame(a); for (let i = 0; i < 6; i++) a.tick(83333); } // число: кадры провинции
    expect(Buffer.from(mute.render().px).equals(Buffer.from(none.render().px))).toBe(true);
  }, 180000);
});
