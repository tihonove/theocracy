// Этап 86, часть Б: звук нажатия у кнопок без сервера звука (cVOAButton без SetSoundSrv — libmvos Press 0x46570 звучит, только
// если +0xcc задан). Продолжение этапа 83 (замечание 54): Governor панели дворца, верхняя полоса Realm (Settings, Diplomacy),
// окно Settings (флажки, радио), Province Info (Exit, Limit), письмо Realm, Transportation Panel, TeamHandler.
// Разбор и таблица — stages/86-panel-tails/out/research-b.md; эталон b86-sound-1 (журнал звуков, --soundlog) ✅:
// Governor — только governor.wav (без button1 srv 0); Settings / Diplomacy / флажки / радио / Exit и Limit Province Info — без
// звука нажатия; контроль — Ok Settings, Close дипломатии, Info и Storage полосы Realm — button1 srv 0.
// Тем же кодом страницы (AppSession, ввод — события мыши), классика.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { regionsOf } from '../src/app/shell.ts';
import { buttonSounds } from '../src/app/sound.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { originalSound, recordingMixer } from '../src/sound/index.ts';
import type { SoundLogLine } from '../src/sound/log.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';
import { restSide } from './lib/side-rest.ts';

const files = diskFiles();
const FRAME = 83_334; // число: кадр провинции, мкс (PROVINCE_FRAME_US + 1)
const BUTTON1 = 'data/sounds/events/button1.wav', GOVERNOR = 'data/sounds/events/governor.wav';
const UI = 0; // число: сервер интерфейса DAT_084c9304 (журнал эталона srv=0)
const KEY_ESCAPE = 1, KEY_RETURN = 0x48, KEY_P = 0x1b; // число: eKeyCode Escape / Return (KeyTableConvert)

const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
const plays = (app: AppSession, from: number): SoundLogLine[] => app.sound!.log.slice(from).filter(l => l.ev === 'play');
const ui = (ls: SoundLogLine[]) => ls.filter(l => l.srv === UI && l.file === BUTTON1).length;
/** Щелчок в точке (как сценарий эталона: down, up), затем `n` кадров; запуски сэмплов с нажатия. */
async function press(app: AppSession, x: number, y: number, n = 6): Promise<SoundLogLine[]> {
  ev(app, { kind: 'move', x, y });
  const m = app.sound!.log.length;
  ev(app, { kind: 'down', x, y, button: 0 }); ev(app, { kind: 'up', x, y, button: 0 });
  await app.settled(); frames(app, n);
  return plays(app, m);
}
/** Центр кнопки `id` среди кнопок текущего экрана (раскладка оболочки). */
function at(app: AppSession, id: string): { x: number; y: number } {
  const r = regionsOf(app.shell, app.lay, (app as unknown as { hit(): Parameters<typeof regionsOf>[2] }).hit()).find(g => g.id === id);
  expect(r, id).toBeDefined();
  return { x: r!.rect.x + (r!.rect.w >> 1), y: r!.rect.y + (r!.rect.h >> 1) };
}
const pressId = (app: AppSession, id: string) => { const p = at(app, id); return press(app, p.x, p.y); };

describe('этап 86 Б: кнопки без SetSoundSrv — список', () => {
  it('без звука нажатия: Governor дворца, Settings/Diplomacy Realm, флажки и радио Settings, Exit/Limit Province Info, письмо, Trade, TeamHandler', () => {
    for (const id of ['bld-governor', 'settings', 'diplomacy', 'letter', 'set-trap', 'set-cd', 'set-msg-0-0', 'set-msg-14-2', 'info-ok', 'info-limit',
      'trade-pinfo', 'trade-pinfo2', 'trade-price1', 'trade-price2', 'trade-eat1', 'trade-eat2', 'trade-dump-0', 'trade-dump-5', 'trade-here-0',
      'trade-there-5', 'th-form0', 'th-form3', 'th-tpl0', 'th-tpl5'])
      expect(buttonSounds(id), id).toBe(false); // до правки — true
  });
  it('со звуком (SetSoundSrv есть): Upgrade, Ceremony/Sacrifice, полоса Realm, Ok Settings, дипломатия, Exit окон, ящики, отряды', () => {
    for (const id of ['bld-upgrade', 'bld-ceremony', 'bld-sacrifice', 'exit', 'save', 'info', 'storage', 'set-ok', 'dip-close', 'dip-ok', 'dip-cancel',
      'dip-answer-ok', 'dip-act-0', 'dip-tribe-1', 'dip-j-up', 'trade-exit', 'trade-up-0', 'trade-down-5', 'th-exit', 'msghist-ok', 'sto-ok', 'sto-up-0',
      'unitcmd-go', 'unitcmd-cancel', 'bstat-ok', 'pause-resume', 'info-trash-0-plus'])
      expect(buttonSounds(id), id).toBe(true);
  });
});

describe('этап 86 Б: щелчки в игре — число звуков нажатия как у эталона b86-sound-1 ✅', () => {
  it('классика: Governor дворца; Realm — Settings, флажки, Ok, Diplomacy, Close, Info, Province Info Limit / Exit, Storage', async () => {
    const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } };
    const app = await AppSession.open(files, PLAY_MODULES, reg, memoryStore(), muteMusicPlayer(), { mode: 'classic' });
    const s = app.lay.menu.buttons.find(b => b.id === 'single')!.rect;
    await press(app, s.x + (s.w >> 1), s.y + (s.h >> 1), 0);
    ev(app, { kind: 'key', code: KEY_RETURN, qualifier: 0 }); await app.settled(); app.tick(0); // Ok заставки
    frames(app, 12); // число: кадров — звуки входа

    // дворец → панель; Governor: только governor.wav (Notify 0xdf), звука нажатия нет (до правки — ещё button1 srv 0)
    await press(app, 320, 282); restSide(app); frames(app, 2); // число: дворец провинции 25 (сценарий эталона)
    const gov = await pressId(app, 'bld-governor');
    expect(ui(gov), 'Governor: нажатие').toBe(0);
    expect(gov.filter(l => l.file === GOVERNOR).length, 'governor.wav').toBe(1);

    // в Realm: Escape (как сценарий эталона)
    ev(app, { kind: 'key', code: KEY_ESCAPE, qualifier: 0 }); await app.settled(); frames(app, 30); await app.settled(); frames(app, 3); // число: кадров
    expect(app.shell.screen).toBe('realm');

    expect(ui(await pressId(app, 'settings')), 'Settings полосы Realm').toBe(0); // до правки — 1
    expect(ui(await pressId(app, 'set-cd')), 'флажок CD').toBe(0);
    expect(ui(await pressId(app, 'set-trap')), 'флажок ловушек').toBe(0);
    expect(ui(await pressId(app, 'set-msg-0-1')), 'радио сообщений').toBe(0);
    expect(ui(await pressId(app, 'set-ok')), 'Ok Settings — со звуком').toBe(1);
    expect(ui(await pressId(app, 'diplomacy')), 'Diplomacy полосы Realm').toBe(0); // до правки — 1
    expect(ui(await pressId(app, 'dip-close')), 'Close дипломатии — со звуком').toBe(1);
    expect(ui(await pressId(app, 'info')), 'Info полосы Realm — со звуком').toBe(1);
    await press(app, 420, 355); // число: своя провинция на карте (сценарий эталона)
    expect(app.shell.realmPanels?.info ?? null).not.toBeNull();
    expect(ui(await pressId(app, 'info-limit')), 'Limit Province Info').toBe(0); // до правки — 1
    ev(app, { kind: 'key', code: KEY_P, qualifier: 0 }); frames(app, 6); // этап 89: p — только Storage Limit (Escape закрыл бы и Province Info)
    expect(ui(await pressId(app, 'info-ok')), 'Exit Province Info').toBe(0); // до правки — 1
    expect(ui(await pressId(app, 'storage')), 'Storage полосы Realm — со звуком').toBe(1);
  }, 600_000);
});
