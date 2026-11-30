// Этап 39, реализатор А (stages/39-province-enter/out/feedback-a.md): расстановка людей при входе в провинцию и выходе.
//   11. Копейщики 55 и 1458 «ходят» после входа: у оригинала при выходе cProvince::ReplaceToSmallMap FUN_081c98d0 (из
//       FUN_081c9da0, после ChangeToEmuMode каждого) переносит стоящих вне рамки «малой карты» ([0x14, W − 0x14) ×
//       [0x28, H − 0x28) клеток карты) в ближайшую клетку рамки (волна FUN_081529f0 с проверкой FUN_081c9700). БАГ ПОРТА: не
//       было ✅ init → Y.tsg эталона (новая партия, 2 с, выход), ✅ b36-*-reenter (всё племя 0 по клетке).
// Записи эталона — work/5-core/saves/init/Y.tsg, work/0-oracle/runs/b36-*; нет записи — сверка с ней пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, readSave, type Man, type Province, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode Escape, Return
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25; // число: Halls of Freedom
const HOME_ON_REALM = { x: 421, y: 352 }; // число: 25 на карте Realm
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march.txt эталона
const FAR_CLICK = { x: 450, y: 470 }, INSIDE_CLICK = { x: 200, y: 300 }; // число: правые щелчки сценариев эталона
const REENTER_FRAMES = 66; // число: 5,5 с в провинции после повторного входа (сценарии b36-*-reenter)
const Y_FRAMES = 24; // число: ≈ 2 с в провинции новой партии (С6 этапа 5)
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
function drag(app: AppSession, a: Pt, b: Pt) {
  app.input({ kind: 'move', ...a }); app.tick(0);
  app.input({ kind: 'down', ...a, button: 0 }); app.tick(0);
  app.input({ kind: 'move', ...b }); app.tick(0);
  app.input({ kind: 'up', ...b, button: 0 }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };
const frames = (app: AppSession, n: number) => { for (let k = 0; k < n; k++) app.tick(FRAME); };
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const at = (m: Man) => (m.building ? `b${m.building}` : `${m.x},${m.y},${m.unkF8 & 0xf}`); // число: подклетка — младшие 4 бита +0xf8
const read = (f: string): SaveData | null => (existsSync(f) ? readSave(new Uint8Array(readFileSync(f))) : null);
const runSave = (id: string) => read(join(workDir(), '0-oracle/runs', id, 'save/save00.tsg'));
/** Люди провинции 25, у которых место (клетка и подклетка; в постройке — постройка) не как в записи: «номер:порт≠эталон». */
function diff(p: Province, o: SaveData): string[] {
  const om = new Map(allMen(o.game.realm.provinces.items[HOME]).map(m => [m.index, m]));
  return allMen(p).filter(m => !om.has(m.index) || at(m) !== at(om.get(m.index)!)).map(m => `${m.index}:${at(m)}≠${om.has(m.index) ? at(om.get(m.index)!) : '-'}`);
}
async function newGame(): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  key(app, KEY_ENTER); // Ok заставки — вход в 25
  await app.settled(); app.tick(0);
  return app;
}
async function leave(app: AppSession) { key(app, KEY_ESC); await app.settled(); app.tick(0); expect(app.shell.screen).toBe('realm'); }
async function reenter(app: AppSession) { click(app, HOME_ON_REALM, 2); await app.settled(); app.tick(0); expect(app.shell.province).toBe(HOME); }

describe('строка 11: копейщики 55 и 1458 — ReplaceToSmallMap при выходе (FUN_081c98d0)', () => {
  it('новая партия, 2 с, Escape (вводом): 55 (71, 114) → (73, 120), 1458 (58, 332) → (60, 327); всё 25 = Y.tsg эталона', async () => {
    const app = await newGame();
    const m = (i: number) => allMen(prov(app)).find(x => x.index === i)!;
    expect([m(55).x, m(55).y, m(1458).x, m(1458).y]).toEqual([71, 114, 58, 332]); // число: после входа (✅ трасса этапа 32, кадр 74)
    frames(app, Y_FRAMES);
    await leave(app);
    expect([m(55).x, m(55).y, m(1458).x, m(1458).y]).toEqual([73, 120, 60, 327]); // число: до правки — на месте
    expect([m(55).voidPosReason, m(1458).voidPosReason]).toEqual([3, 3]); // число: «стоит»
    const Y = read(join(workDir(), '5-core/saves/init/Y.tsg'));
    if (Y) expect(diff(prov(app), Y)).toEqual([]); // до правки — 55, 1458
  }, 120_000);

  it.each([
    ['b36-march-reenter', FAR_CLICK],
    ['b36-inside-reenter', INSIDE_CLICK],
  ] as const)('%s (вводом, как эталон): после повторного входа и выхода всё племя 0 по клетке — 110 из 110', async (id, target) => {
    const app = await newGame();
    drag(app, MARCH[0], MARCH[1]);
    click(app, target, 2);
    frames(app, 6); // число: 0,5 с
    await leave(app);
    await reenter(app);
    frames(app, REENTER_FRAMES);
    await leave(app);
    const tribe0 = allMen(prov(app)).filter(m => m.tribe === 0);
    expect(tribe0.length).toBe(110); // число: всё племя 0 в 25
    const o = runSave(id);
    if (o) expect(diff(prov(app), o)).toEqual([]); // до правки — 55 и 1458 (108 из 110)
  }, 180_000);
});
