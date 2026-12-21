// Этап 86, часть А (stages/86-panel-tails/out/research-a.md): Province Info из провинции у оригинала — модальный цикл
// FUN_0807b7e0 (`do { BeginRefresh … EndRefresh } while (!выход)`) без cProvince::Do 📖: под окном провинция стоит — ✅ эталон
// (tests/data/fb86a-oracle.json: 10 с под окном — счётчик кадров провинции и счётчик ГСЧ не сдвинулись, до и после окна —
// ~30 кадров/с). Порт до правки продолжал кадры провинции под окном (люди, бой, ГСЧ) и рисовал их. Теперь: такт ядра под
// окном — без времени (команды окна исполняются, кадра провинции нет), часы окна (М2) и микшер идут; музыку цикл окна не трогает.
// Тем же кодом страницы игры (AppSession, ввод — мышь и клавиши), классика и веб-режим.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { AppSession } from '../src/app/session.ts';
import { REPEAT_CLOCK, type ModeId } from '../src/app/web-mode.ts';
import { loadGame, saveGame, type GameState } from '../src/core/index.ts';
import { readSave, writeSave } from '../src/core/save/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { INFO_HOTKEY, INFO_PANEL, storagePanel } from '../src/view/panels/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const HOME = 25, RIGHT = 2; // число: Halls of Freedom (своя провинция fb37), правая кнопка
const HOME_ON_REALM = { x: 421, y: 352 }, LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: 25 на карте Realm, Load, слот 1 (как feedback-83-53)
const ESC = 1; // число: eKeyCode Escape
const TICK = 16_667; // число: такт 60 Гц, мкс
const RAGGED = [5000, 120000, 16667, 47000, 8000, 90000, 33000]; // число: мкс — рваные такты (большая провинция под нагрузкой)
const ORACLE = JSON.parse(readFileSync(new URL('./data/fb86a-oracle.json', import.meta.url), 'utf8')) as { hold: number; points: { at: string; t: number; pf: number; rnd: number }[] };

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
let bytes: Uint8Array;
beforeAll(async () => { bytes = saveGame(await cat.find(e => e.id === 'built/fb37-school-built')!.load(src)); }, 600_000);

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
function click(app: AppSession, p: Pt, button = 0) { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }
const pframes = (app: AppSession) => { const sc = app.game!.state.screen; return sc.kind === 'province' ? sc.frames : -1; };
const ticks = (app: AppSession, us: number, dt: (i: number) => number = () => TICK) => { for (let t = 0, i = 0; t < us; i++) { const d = Math.min(dt(i), us - t); app.tick(d); t += d; } };
/** Состояние партии целиком (живые поля людей и построек — JSON; .tsg — байты), без счётчика тактов ядра (s.tick — номер вызова). */
const snap = (s: GameState) => { const { tick: _, ...rest } = s; return JSON.stringify(rest) + '|' + Buffer.from(saveGame(s)).toString('base64'); };
const S = 1_000_000; // число: мкс в секунде

async function atHome(mode: ModeId): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('game');
  ticks(app, S); await app.settled();
  return app;
}
const openInfo = (app: AppSession) => { ev(app, { kind: 'key', code: INFO_HOTKEY, qualifier: 0 }); expect(app.shell.prov?.panels?.info).toBeTruthy(); expect(app.infoStill()).toBe(true); };
const closeInfo = (app: AppSession) => { ev(app, { kind: 'key', code: ESC, qualifier: 0 }); expect(app.shell.prov?.panels?.info).toBeFalsy(); expect(app.infoStill()).toBe(false); };

describe('эталон: под Province Info провинция стоит (запись fb86a-oracle.json)', () => {
  it('запись: до окна и после — кадры провинции и ГСЧ идут; под окном (hold с) — ни кадра, ни числа ГСЧ', () => {
    const at = (k: string) => ORACLE.points.find(p => p.at === k)!;
    expect(at('province+3s').pf - at('province').pf).toBeGreaterThan(30); // число: 3 с провинции — десятки кадров
    expect(at('province+3s').rnd).toBeGreaterThan(at('province').rnd);
    const a = at('info+1s'), b = ORACLE.points.find(p => p.at.startsWith('info+') && p !== a)!;
    expect(b.t - a.t).toBeGreaterThanOrEqual(ORACLE.hold);
    expect([b.pf - a.pf, b.rnd - a.rnd]).toEqual([0, 0]);
    expect(at('closed+4s').pf - at('closed+1s').pf).toBeGreaterThan(30); // число: то же — после закрытия провинция снова идёт
  });
});

for (const mode of ['classic', 'web'] as const) {
  describe(`${mode}: Province Info из провинции — провинция стоит, окно живёт`, () => {
    it('hold с под окном (такты 60 Гц и рваные): кадров провинции 0, состояние партии и ГСЧ — как при открытии; после закрытия — снова идёт', async () => {
      const app = await atHome(mode);
      const f0 = pframes(app); ticks(app, S); expect(pframes(app) - f0).toBe(12); // число: кадр провинции 83,3 мс — 12/с
      openInfo(app);
      app.tick(TICK); // такт открытия: команда openProvinceInfo (догон Emulate) исполнена — без кадра провинции
      const f1 = pframes(app), s1 = snap(app.game!.state), rng1 = JSON.stringify(app.game!.state.rng), w1 = app.windowFrames, acc1 = app.windowAccUs;
      ticks(app, ORACLE.hold * S);
      ticks(app, 3 * S, i => RAGGED[i % RAGGED.length]!);
      expect(pframes(app)).toBe(f1); // эталон: Δpf = 0
      expect(JSON.stringify(app.game!.state.rng)).toBe(rng1); // эталон: Δrnd = 0
      expect(snap(app.game!.state)).toBe(s1);
      expect(app.windowFrames - w1).toBe(Math.floor((acc1 + (ORACLE.hold + 3) * S) / REPEAT_CLOCK.windowFrameUs)); // часы окна (этап 83) идут
      const v = app.frameVersion(); ticks(app, S); expect(app.frameVersion()).toBe(v); // кадр не перерисовывается без ввода
      closeInfo(app);
      const f2 = pframes(app); ticks(app, S); expect(pframes(app) - f2).toBeGreaterThanOrEqual(11); // число: 12 ± фаза
    });

    it('тот же ввод команд — то же состояние: окно на 10 с и окно на один такт дают одно состояние после закрытия', async () => {
      const run = async (holdUs: number) => {
        const app = await atHome(mode);
        openInfo(app); app.tick(TICK); ticks(app, holdUs); closeInfo(app);
        ticks(app, 2 * S);
        return snap(app.game!.state);
      };
      expect(await run(10 * S)).toBe(await run(0));
    });

    it('команды окна исполняются под окном: Storage Limit ▲ → OK — лимит в провинции сразу, кадров провинции нет', async () => {
      const app = await atHome(mode);
      openInfo(app);
      const f1 = pframes(app);
      click(app, center(panelRegions(INFO_PANEL, app.panelCtx()!).find(r => r.id === 'info-limit')!.rect));
      const st = () => app.shell.prov!.panels!.storage!;
      const reg = (id: string) => center(panelRegions(storagePanel(st()), app.panelCtx()!).find(g => g.id === id)!.rect);
      const before = app.game!.state.save.game.realm.provinces.items[HOME]!.storageLimit[0]!;
      click(app, reg('sto-up-0'));
      const want = st().limits[0]!;
      expect(want).not.toBe(before);
      click(app, reg('sto-ok')); app.tick(TICK);
      expect(app.shell.prov?.panels?.info).toBeTruthy();
      expect(app.game!.state.save.game.realm.provinces.items[HOME]!.storageLimit[0]).toBe(want);
      expect(pframes(app)).toBe(f1);
    });

    it('сохранение: состояние под окном — то же, что при открытии; после окна выход в Realm — .tsg читается и пишется байт в байт, как без окна', async () => {
      const run = async (holdUs: number | null) => {
        const app = await atHome(mode);
        let under: Uint8Array | null = null;
        if (holdUs !== null) {
          openInfo(app); app.tick(TICK);
          const a = saveGame(app.game!.state); ticks(app, holdUs);
          under = saveGame(app.game!.state);
          expect(under).toEqual(a); // под окном .tsg не меняется
          expect(writeSave(readSave(under))).toEqual(under);
          expect(loadGame(under).save.game.realm.provinces.items.length).toBe(app.game!.state.save.game.realm.provinces.items.length);
          closeInfo(app);
        }
        ev(app, { kind: 'key', code: ESC, qualifier: 0 }); ticks(app, S); await app.settled();
        expect(app.shell.screen).toBe('realm');
        const b = saveGame(app.game!.state);
        expect(writeSave(readSave(b))).toEqual(b); // формат: чтение-запись .tsg — те же байты (как feedback-71-save-io)
        expect(loadGame(b).save.game.realm.provinces.items.length).toBe(app.game!.state.save.game.realm.provinces.items.length);
        return b;
      };
      const withInfo = await run(5 * S), plain = await run(null);
      expect(withInfo.length).toBe(plain.length); // формат тот же (содержимое разное: открытие окна — догон Emulate)
    });

    it('музыка: цикл окна FUN_0807b7e0 не зовёт FUN_081a3a70 — экран музыки null под окном, провинция — после', async () => {
      const app = await atHome(mode);
      expect(app.musicScreen()).not.toBeNull();
      openInfo(app);
      expect(app.musicScreen()).toBeNull();
      closeInfo(app);
      expect(app.musicScreen()).not.toBeNull();
    });
  });
}
