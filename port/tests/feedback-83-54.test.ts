// Этап 83, замечание 54: «когда добавляешь юнитов или удаляешь их в группу, они как будто 2 раза кликаются, я звук слышу».
// Причина: порт давал звук нажатия (button1 на сервере интерфейса, srv 0) КАЖДОЙ кнопке, а у оригинала cVOAButton::Press
// (libmvos 0x46570) звучит, только если кнопке задан сервер (SetSoundSrv). «−» касты в панели выделенных людей (cVOManIcon) и
// значок касты (cVOManPic) его не получают; звук щелчка у оригинала — один, от команды выбора 0x10 («выбор», button1 на
// сервере игры, srv 1) ✅ эталон f83-54-drop-1. Порт давал два button1 на кадр подряд (srv 0 нажатие + srv 1 выбор).
// Так же без сервера 📖: «выгнать» epm в списке людей постройки, переключатели обучения, снос dem, верх form/sp, окно выбора
// касты постройки (app/sound.ts SILENT_BUTTONS; разбор — stages/83-feedback-20/out/research-54.md).
// Тем же кодом страницы (AppSession, ввод — события мыши), классика и веб (широкая провинция W 1066: панель справа, сдвиг W − 800).
import { describe, expect, it, beforeAll } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { KEY_SPACE } from '../src/app/panels.ts';
import { buttonSounds, soundInput } from '../src/app/sound.ts';
import { createShell, type ShellState } from '../src/app/shell.ts';
import { centerShift } from '../src/app/web-mode.ts';
import { BUILDING_TYPES, menOf, saveGame, type Building, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { originalSound, recordingMixer } from '../src/sound/index.ts';
import type { SoundLogLine } from '../src/sound/log.ts';
import { muteMusicPlayer } from '../src/sound/music.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL } from '../src/view/panels/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { restSide } from './lib/side-rest.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс (PROVINCE_FRAME_US + 1)
const HOME = 25, SLAVE = 25; // число: Halls of Freedom, каста раба
const WEB_W = 1066; // число: ширина кадра веб-режима (окно 1280×720)
const BUTTON1 = 'data/sounds/events/button1.wav';
const UI = 0, GAME = 1; // число: сервер интерфейса DAT_084c9304 и сервер игры (журнал эталона srv=0 / srv=1)

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
function click(app: AppSession, p: Pt, button = 0) { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
/** Щелчок или удержание кнопки мыши в точке: нажатие, `held` кадров провинции, отпускание, 6 кадров на звуки команд. */
function press(app: AppSession, p: Pt, held = 1): void {
  ev(app, { kind: 'move', ...p });
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  frames(app, held);
  ev(app, { kind: 'up', ...p, button: 0 });
  frames(app, 6); // число: кадров — команда трубы исполняется в ближайший кадр
}
/** Запуски сэмплов (ev=play) журнала звуков с отметки `from`. */
const plays = (app: AppSession, from: number): SoundLogLine[] => app.sound!.log.slice(from).filter(l => l.ev === 'play');
const on = (ls: SoundLogLine[], srv: number) => ls.filter(l => l.srv === srv && l.file === BUTTON1).length;

async function open(web: boolean): Promise<AppSession> {
  const reg = { ...REGISTRY, sound: { original: () => originalSound({ mixer: recordingMixer() }) } };
  const app = await AppSession.open(files, PLAY_MODULES, reg, memoryStore(), muteMusicPlayer(), { mode: web ? 'web' : 'classic' });
  if (web) app.resize(WEB_W);
  return app;
}

describe('кнопки без звука нажатия (cVOAButton без SetSoundSrv) — список', () => {
  it('без звука: «−» и значок касты, выбор касты постройки, epm, обучение, снос, form/sp, строй, заклинания, предметы, Governor Info; со звуком — прочие', () => {
    for (const id of ['men-drop-10', 'men-caste-25', 'bldsel-19', 'bld-men-out-0', 'bld-men-out-8', 'bld-edu-14', 'bld-demolish', 'prov-form', 'prov-sp',
      'form-j', 'form-b', 'form-0', 'form-3', 'spell-0', 'spell-29', 'item-0', 'info-governor'])
      expect(buttonSounds(id), id).toBe(false);
    for (const id of ['mib-202', 'mib-203', 'bld-men', 'bld-tkhg', 'bld-men-next', 'bld-men-back', 'man-stop', 'man-holdpos', 'man-patrol', 'man-promote',
      'man-demote', 'men-group', 'men-ungroup', 'prov-info', 'prov-mo', 'prov-build', 'prov-near', 'prov-exit', 'sto-up-0', 'info-trash-0-plus'])
      expect(buttonSounds(id), id).toBe(true);
  });
  it('soundInput: нажатие «−» касты — пусто; нажатие Stop — button', () => {
    const a: ShellState = { ...createShell(1), screen: 'game' };
    const at = (id: string): ShellState => ({ ...a, buttons: { focus: id, armed: id } });
    expect(soundInput({ ...a, buttons: { focus: 'men-drop-25', armed: null } }, at('men-drop-25'))).toEqual([]); // до правки — [{ button }]
    expect(soundInput({ ...a, buttons: { focus: 'man-stop', armed: null } }, at('man-stop'))).toEqual([{ kind: 'button', id: 'man-stop' }]);
  });
});

describe('панель выделенных людей: один щелчок — один button1 (выбор, сервер игры), как эталон f83-54-drop-1 ✅', () => {
  for (const web of [false, true]) {
    it(`${web ? `веб W ${WEB_W}` : 'классика'}: «−» касты, удержание, значок касты; контроль — Stop`, async () => {
      const app = await open(web);
      const cx = centerShift(app.frameWidth());
      click(app, { x: center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect).x + cx, y: center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect).y });
      ev(app, { kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); app.tick(0); // число: eKeyCode Return — Ok заставки
      frames(app, 12); // число: кадров — звуки входа
      const own = app.game!.state.save.game.realm.provinces.items[HOME]!.men[0]!, all = menOf(own).map(m => m.index);
      app.shell = { ...app.shell, prov: { ...app.shell.prov!, selectedMen: all, selSlots: all } };
      ev(app, { kind: 'key', code: KEY_SPACE, qualifier: 0 }); restSide(app); frames(app, 2); // число: кадров
      expect(app.shell.prov!.panel).toBe(true);
      const dx = web ? app.frameWidth() - 800 : 0; // широкая провинция: панель у правого края (этап 53)
      const regs = panelRegions(app.panels.men, app.panelCtx()!);
      const pt = (id: string) => { const r = regs.find(g => g.id === id); expect(r, id).toBeDefined(); const c = center(r!.rect); return { x: c.x + dx, y: c.y }; };
      const drop = regs.find(g => /^men-drop-\d+$/.test(g.id))!.id, caste = regs.filter(g => /^men-caste-\d+$/.test(g.id)).at(-1)!.id;
      const sel = () => app.shell.prov!.selectedMen.length;

      let m = app.sound!.log.length, n0 = sel();
      press(app, pt(drop));
      let p = plays(app, m);
      expect(sel()).toBe(n0 - 1);
      expect(on(p, UI), `нажатие ${drop}: сервер интерфейса`).toBe(0); // до правки — 1 (второй щелчок)
      expect(on(p, GAME), 'выбор').toBe(1);

      m = app.sound!.log.length; n0 = sel();
      press(app, pt(drop), 8); // число: кадров удержания — cVOManIcon (4, 50, 20, 10000): 1 + 3 сообщения (feedback-38b)
      p = plays(app, m);
      expect(sel()).toBe(n0 - 4); // число: сообщений
      expect(on(p, UI)).toBe(0);
      expect(on(p, GAME), 'звук на каждый повтор — команда выбора').toBe(4); // число: сообщений

      m = app.sound!.log.length; n0 = sel();
      press(app, pt(caste));
      p = plays(app, m);
      expect(sel()).toBeLessThan(n0);
      expect(on(p, UI), `нажатие ${caste}`).toBe(0); // до правки — 1
      expect(on(p, GAME)).toBe(1);

      m = app.sound!.log.length;
      press(app, pt('man-stop'));
      p = plays(app, m);
      expect(on(p, UI), 'Stop (SetSoundSrv FUN_080c6dc0) — звук нажатия есть').toBe(1);
    }, 600_000);
  }
});

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
let schoolBytes: Uint8Array;
beforeAll(async () => { schoolBytes = saveGame(await cat.find(e => e.id === 'built/fb37-school-built')!.load(src)); }, 600_000);
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME]!;
const schoolOf = (p: Province): Building => p.buildings.find(b => b.type === BUILDING_TYPES.indexOf('School1'))!;

describe('панель постройки (школа, классика): «+/−» людей — один звук нажатия; epm и снос — без звука нажатия', () => {
  it('fb37-school-built: «+» раба ×3 — по одному button1 (srv 0), звука команды нет; снос — без звука нажатия', async () => {
    const app = await open(false);
    await app.importSave(schoolBytes, 0);
    click(app, { x: 43, y: 291 }); await app.settled(); app.tick(0); // число: Load
    click(app, { x: 400, y: 156 }); await app.settled(); app.tick(0); // число: слот 1
    click(app, { x: 421, y: 352 }, 2); await app.settled(); app.tick(0); // число: провинция 25 на карте Realm, правая кнопка
    const v = app.shell.prov!.view, b = schoolOf(prov(app));
    click(app, { x: b.x * 96 + 48 - (b.y & 1 ? 48 : 0) + 96 - v.x, y: (b.y + 1) * 30 - v.y + 30 }); // число: центр клетки следа (feedback-38b)
    restSide(app); frames(app, 2); // число: кадров
    const reg = (id: string) => { const r = panelRegions(BLD_PANEL, app.panelCtx()!).find(g => g.id === id); expect(r, id).toBeDefined(); return center(r!.rect); };
    for (let k = 0; k < 3; k++) { // число: щелчков
      const m = app.sound!.log.length, a0 = schoolOf(prov(app)).assignedMen[SLAVE] ?? 0;
      press(app, reg('mib-202')); // число: «+» раба (0xc6 + 2·2)
      const p = plays(app, m);
      expect(schoolOf(prov(app)).assignedMen[SLAVE]).toBe(a0 + 1);
      expect(on(p, UI), '«+» (cVOBldMIB: SetSoundSrv) — один звук нажатия').toBe(1);
      expect(on(p, GAME), 'команда назначения 0x1d звука не даёт').toBe(0);
    }
    let m: number;
    // снос dem 0xc3 (FUN_080e3ab0 +0x78 — без сервера): окно cConfirmVO открывается молча
    m = app.sound!.log.length;
    press(app, reg('bld-demolish'));
    expect(app.shell.windows?.confirm, 'окно «снести?»').toBeTruthy();
    expect(on(plays(app, m), UI), 'dem — без звука нажатия').toBe(0); // до правки — 1
  }, 600_000);
});

const PYR = join(workDir(), '16-panels-rest/a/saves/a-pyr/X.tsg');
describe('список людей постройки (пирамида a-pyr, классика): epm «выгнать» — без звука нажатия, emv/next — со звуком', () => {
  it.runIf(existsSync(PYR))('epm: команда manLeave, ни одного button1; emv (назад) — один', async () => {
    const MOON = 714; // число: Building.index пирамиды Луны (этап 16)
    const app = await open(false);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    ev(app, { kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); app.tick(0); // число: eKeyCode Return
    app.startGame(readFileSync(PYR));
    app.game!.runner.send({ type: 'enterProvince', province: HOME }); app.tick(0); // как «Load → провинция» (feedback-38b)
    frames(app, 12); // число: кадров — звуки входа
    const pv = app.shell.prov!;
    app.shell = { ...app.shell, prov: { ...pv, panel: true, selectedBuilding: MOON, panels: { ...pv.panels!, side: { open: true, child: 'bld' }, bldMenPage: 0 } } };
    app.tick(0);
    const reg = (id: string) => { const r = panelRegions(BLD_PANEL, app.panelCtx()!).find(g => g.id === id); expect(r, id).toBeDefined(); return center(r!.rect); };
    const pyr = () => prov(app).buildings.find(b => b.index === MOON)!;
    expect(pyr().workers.length).toBeGreaterThan(0);
    const leaves = () => app.log.filter(a => a.type === 'command' && 'command' in a && (a.command as { type: string }).type === 'manLeave').length;
    const l0 = leaves();
    let m = app.sound!.log.length;
    press(app, reg('bld-men-out-0'));
    const p = plays(app, m);
    expect(leaves()).toBe(l0 + 1); // команда «выйти» (выход — модуль боя, feedback-38b)
    expect(on(p, UI), 'epm (FUN_080f5020, цикл 0xc6 + i — без SetSoundSrv)').toBe(0); // до правки — 1
    m = app.sound!.log.length;
    press(app, reg('bld-men-back'));
    expect(on(plays(app, m), UI), 'emv 0xea — со звуком').toBe(1);
  }, 600_000);
});
