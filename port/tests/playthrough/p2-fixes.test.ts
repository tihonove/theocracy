// Этап 30, К4: исправления чужих модулей, найденные сквозной партией со звуком (без work/; полная сверка — p2-sound):
// (1) камера экрана при выходе из провинции — в саму провинцию (как у оригинала: c3 эталона, prespell.tsg — камера визита;
//     второй вход в 25 без смены камеры) — ядро (команда leaveProvince.camera), оболочка (shell.ts), приложение;
// (2) горячие клавиши кнопок заклинаний 0…5 (Insert, Delete, Home, End, PgUp, PgDn) — панель человека (man-extra.ts);
// (3) фон боя — по карте без рамки края (GameState.edgeFramed: бой) — runner.ts → звук (c2/b32: петли фона с кадра 1).
// К5 (автопрогон): (4) ползунок работ SetJobKeepSum — сдвиг веса при Σзапертых > 10000 в ushort, как у оригинала (economy).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../../src/app/session.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { spellElements } from '../../src/view/panels/province/index.ts';
import { apply, playWorld } from './lib/play.ts';
import { start } from '../lib/economy.ts';
import { key, newGame } from '../lib/port-saves.ts';
import { menOf } from './lib/control.ts';
import { setJobKeepSum } from '../../src/economy/governor.ts';
import type { Province } from '../../src/core/index.ts';

const HOME = 25, ESC = 1, F1 = 0x26; // число: Halls of Freedom; eKeyCode Escape, F1

describe('этап 30: исправления по сквозной партии', () => {
  it('leaveProvince.camera — камера в провинции (viewX/viewY, enterView, panelToggle); без camera — как было', async () => {
    const s = start();
    const w = await playWorld(s, [HOME]);
    const p = s.save.game.realm.provinces.items[HOME];
    const was = [p.viewX, p.viewY, p.enterView, p.panelToggle];
    apply(s, [{ type: 'enterProvince', province: HOME }], w);
    apply(s, [{ type: 'leaveProvince' }], w);
    expect([p.viewX, p.viewY, p.enterView, p.panelToggle]).toEqual(was);
    apply(s, [{ type: 'enterProvince', province: HOME }], w);
    apply(s, [{ type: 'leaveProvince', camera: { x: 3733, y: 1862, view: 0, panel: true } }], w); // число: камера c3 эталона (prespell.tsg)
    expect([p.viewX, p.viewY, p.enterView, p.panelToggle]).toEqual([3733, 1862, 0, 1]); // число: то же
  });

  it('приложение: Escape из провинции пишет камеру экрана; второй вход — с ней (как эталон c3)', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    key(app, F1); // вид 1 → вид 0 (ближний) — камера меняется
    const c = app.shell.prov!;
    const cam = [c.view.x, c.view.y, c.viewId, c.panel ? 1 : 0];
    key(app, ESC);
    await app.settled(); app.tick(0);
    const p = app.game!.state.save.game.realm.provinces.items[HOME];
    expect([p.viewX, p.viewY, p.enterView, p.panelToggle]).toEqual(cam);
  });

  it('кнопки заклинаний: горячие клавиши Insert, Delete, Home, End, PgUp, PgDn → кнопки 0…5', () => {
    const s = start();
    const priest = s.save.game.realm.provinces.items[HOME].men.flatMap(l => menOf(l))[0]!;
    const high = { ...priest, sphere: 0, isHighPriest: 1 } as typeof priest; // число: сфера Солнца, верховный — 6 кнопок
    const keys = spellElements(high).flatMap(e => (e.kind === 'button' ? [e.hotkey] : []));
    expect(keys).toEqual(['Insert', 'Delete', 'Home', 'End', 'PageUp', 'PageDown'].map(k => keyCodeOf(k)));
  });

  it('SetJobKeepSum 0x80b8e50: Σзапертых > 10000 — вес ползунка += (short)остаток в ushort (не отрицательный)', () => {
    const job = (type: number, value: number, flag = false) => ({ type, value, flag, unk14: 0, unk18: 0, unk10: 1 });
    const p = { jobs: [job(0, 6000, true), job(1, 6000, true), job(2, 0), job(3, 0)] } as unknown as Province; // число: веса (запертые 0, 1)
    expect(setJobKeepSum(p, 2, 1000)).toBe(true); // число: вес ползунка
    // left = 10000 − 6000 − 6000 − 1000 = −3000; (short)(1000 + −3000) = −2000 → ushort 63536 (*(short *)(+0x12) += (short)iVar6)
    expect(p.jobs.map(j => j.value)).toEqual([6000, 6000, 63536, 1]); // число: веса после; остальным — 1 (uVar5 = 0)
  });
});
