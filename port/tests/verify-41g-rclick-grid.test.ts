// Этап 41, кусок Г, критерий 15: сетка правых щелчков по стройке и вокруг неё — эталон против порта. У оригинала (FUN_081e0510,
// событие 2, mouseState 0) без человека под курсором (+0x40e44) постройка в клетке карты под точкой (FUN_0813bde0, клетка
// local_6c — та же, что у левой кнопки) — посылка 0x1a «в здание» (печать «NAME:(%p)[имя]»), иначе 0x12 «идти» («Press
// forced»). Запись — stages/41-verify-tails/src/g_oracle.py start (новая партия, 25, лесопилка в (320, 500) как у этапа 36;
// никто не выделен — люди не идут): ближний вид (шаг 12 × 10), дальний (F2, 3 × 2). Порт — combat-orders.ts ordersAt тем же
// камерой и точкой (выделен свой раб): manToBuilding(b) ↔ «B<b>», manMove ↔ «G». Точки, где под курсором человек (у эталона —
// «@», у порта — manAtNear/manAtFar), не сравниваются: люди эталона ходят, порт стоит.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { ordersAt, rightClickTarget, type OrderCtx } from '../src/app/combat-orders.ts';
import { BUILDING_TYPES, type Command } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { mapWindow, menOnMap, sceneMap } from '../src/view/province/index.ts';
import { click, key, newGame } from './lib/port-saves.ts';
import { hasRec, readRec } from './lib/g41-fog.ts';

type Grid = { xs: number[]; rows: { wy: number; row: string[] }[] };
type View = { viewX: number; viewY: number };
type Rec = { site: { building: number; x: number; y: number; w: number; h: number }; afterPlace: View; nearGrid: Grid; farView: View;
  farGrid: Grid; doneGrid?: Grid; done?: { building: number } };
const BUILD_PANEL = { x: 371, y: 13 }, HUT_ICON = { x: 672, y: 58 }, PLACE_AT = { x: 320, y: 500 }; // число: как у эталона (oracle_bld.py этапа 36)
const OFF = { x: 330, y: 560 }; // число: «увести курсор»
const WIN_Y = 30; // число: окно карты — с y = 30
const F2 = 0x27; // число: eKeyCode F2
const PROV = 25; // число: провинция новой партии

function portGrid(app: AppSession, g: Grid, far: boolean): Grid {
  const cam = app.shell.prov!, s = app.game!.state, p = s.save.game.realm.provinces.items[PROV];
  const res = app.res;
  const c: OrderCtx = { res, province: p, index: PROV, playerTribe: 0, grid: sceneMap(res, p).grid };
  const slave = menOnMap(p).find(m => m.tribe === 0 && m.caste === 0x19)!; // число: свой раб (каста 25) — выделенный
  const win = mapWindow(false);
  return { xs: g.xs, rows: g.rows.map(({ wy, row }) => ({ wy, row: g.xs.map((wx, k) => {
    if (row[k] === 'x') return 'x';
    const pt = { x: wx - cam.view.x, y: wy - cam.view.y + WIN_Y };
    if (rightClickTarget(c, pt, cam.view, win, far).man) return '@';
    const o: Command[] = ordersAt(c, [slave.index], pt, cam.view, win, far);
    const t = o[0] as (Command & { building?: number }) | undefined;
    return !t ? '-' : t.type === 'manToBuilding' ? `B${t.building}` : t.type === 'manMove' ? 'G' : t.type;
  }) })) };
}

function compare(port: Grid, oracle: Grid): { same: number; diff: string[]; b: number } {
  let same = 0, b = 0;
  const diff: string[] = [];
  oracle.rows.forEach(({ wy, row }, r) => row.forEach((o, k) => {
    const p = port.rows[r].row[k];
    if (o === 'x' || o === '?' || o.startsWith('@') || p === '@') return;
    if (o.startsWith('B')) b++;
    if (p === o) same++; else diff.push(`(${oracle.xs[k]}, ${wy}): эталон ${o}, порт ${p}`);
  }));
  return { same, diff, b };
}

describe.skipIf(!hasRec('rclick.json'))('verify-41g: правая кнопка по стройке — сетка эталона (0x1a / 0x12) против ordersAt', () => {
  it('ближний и дальний вид: «в здание» / «идти» точка в точку', async () => {
    const rec = readRec<Rec>('rclick.json');
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    click(app, BUILD_PANEL); click(app, HUT_ICON);
    expect(app.shell.prov!.panels!.placing).toBe(BUILDING_TYPES.indexOf('Hut'));
    click(app, PLACE_AT);
    app.input({ kind: 'move', ...OFF }); app.tick(0);
    const p = app.game!.state.save.game.realm.provinces.items[PROV];
    const nb = p.buildings.at(-1)!;
    expect({ index: nb.index, x: nb.x, y: nb.y }).toEqual({ index: rec.site.building, x: rec.site.x, y: rec.site.y });
    expect(app.shell.prov!.view).toEqual({ x: rec.afterPlace.viewX, y: rec.afterPlace.viewY });
    const near = compare(portGrid(app, rec.nearGrid, false), rec.nearGrid);
    expect(near.diff).toEqual([]);
    expect(near.b).toBeGreaterThan(50); // число: попаданий «в здание» у эталона — сетка задевает стройку
    if (rec.doneGrid) expect(compare(portGrid(app, rec.doneGrid, false), rec.doneGrid).diff).toEqual([]);
    app.input({ kind: 'move', x: 300, y: 300 }); app.tick(0); // число: курсор над картой — как у эталона перед F2
    key(app, F2);
    expect(app.shell.prov!.view).toEqual({ x: rec.farView.viewX, y: rec.farView.viewY });
    const far = compare(portGrid(app, rec.farGrid, true), rec.farGrid);
    expect(far.diff).toEqual([]);
    expect(far.same).toBeGreaterThan(150); // число: точек дальнего вида
  }, 300_000);
});
