// Этап 39, реализатор А: состояния воспроизведения (states/built/feedback-39a.ts) в каталоге и лаборатории, и проверки,
// которые не укладываются в сценарии tests/feedback-39a.test.ts (матрица людей при выходе, работники при входе — трасса s6).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB39A_EDGE, FB39A_EDGE_MEN, FB39A_HUT, FB39A_HUT_SLAVES, FB39A_LEADER, FB39A_MEMBERS, FB39A_STATES } from '../states/built/feedback-39a.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
const HOME = 25; // число: Halls of Freedom
const FRAME = 83_334; // число: кадр провинции, мкс
const KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode Escape, Return
const VOID = 0xffff; // число: места нет
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (id: string, cmd = `&cmd=enterProvince:province=${HOME}`) => openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}${cmd}&t=1`));
function click(app: AppSession, p: { x: number; y: number }, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
const key = (app: AppSession, code: number) => { app.input({ kind: 'key', code, qualifier: 0 }); app.tick(0); };

describe('состояния воспроизведения (каталог, лаборатория)', () => {
  it('в каталоге — пять', () => { expect(FB39A_STATES.length).toBe(5); for (const b of FB39A_STATES) expect(BUILT_STATES).toContain(b); }); // число: состояний этапа
  it('fb39-hut-carriers: в Realm 8 внутри; адрес со входом — внутри n − q, остальные на карте носильщиками', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb39-hut-carriers')!.load(src);
    const hut0 = s0.save.game.realm.provinces.items[HOME].buildings.find(b => b.index === FB39A_HUT)!;
    expect(hut0.workers.length).toBe(FB39A_HUT_SLAVES);
    const s = await open('fb39-hut-carriers');
    const p = s.state.save.game.realm.provinces.items[HOME], hut = p.buildings.find(b => b.index === FB39A_HUT)!;
    const n = hut.assignedMen[25], q = Math.min(Math.trunc(n * s.params.WOOD_TRANSPORT_PERCENT / 100), n); // число: каста раба, проценты
    expect(hut.workers.length).toBe(n - q);
    const out = allMen(p).filter(m => m.workBuilding === FB39A_HUT && m.building === 0);
    expect(out.length).toBe(q);
    expect(out.every(m => m.x !== VOID && m.work?.cmd)).toBe(true);
  }, 300_000);
  it('fb39-worker-away: раб с работой в другой провинции — при входе снят с работы и на карте', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb39-worker-away')!.load(src);
    const here = new Set(s0.save.game.realm.provinces.items[HOME].buildings.map(b => b.index));
    const away = allMen(s0.save.game.realm.provinces.items[HOME]).find(m => m.workBuilding && !here.has(m.workBuilding))!;
    expect(away).toBeDefined();
    const s = await open('fb39-worker-away');
    const m = allMen(s.state.save.game.realm.provinces.items[HOME]).find(x => x.index === away.index)!;
    expect([m.workBuilding, m.building]).toEqual([0, 0]);
    expect(m.x).not.toBe(VOID);
  }, 300_000);
  it('fb39-inferiors: три подчинённых командира 768 — при входе на карте рядом с ним, ни двух в клетке', async () => {
    const s = await open('fb39-inferiors');
    const p = s.state.save.game.realm.provinces.items[HOME], g = p.men[0].groups.find(x => x.leader.index === FB39A_LEADER)!;
    expect(g.members.length).toBe(FB39A_MEMBERS);
    for (const m of g.members) {
      expect(m.x).not.toBe(VOID);
      expect(Math.abs(m.x - g.leader.x) + Math.abs(m.y - g.leader.y)).toBeLessThan(24); // число: рядом с командиром (строй)
    }
    const cells = allMen(p).filter(m => m.tribe === 0 && m.building === 0 && m.x !== VOID).map(m => `${m.x},${m.y}`);
    expect(new Set(cells).size).toBe(cells.length);
  }, 300_000);
  it('fb39-school-site: стройка — внутрь по квоте BUILD_TRANSPORT_PERCENT, остальные носильщики', async () => {
    const s = await open('fb39-school-site');
    const p = s.state.save.game.realm.provinces.items[HOME], b = p.buildings.find(x => x.underConstruction)!;
    const n = b.assignedMen[25], q = Math.min(Math.trunc((n + b.assignedMen[8]) * s.params.BUILD_TRANSPORT_PERCENT / 100), n); // число: рабы, строители, проценты
    expect(b.workers.length).toBe(n - q);
    expect(allMen(p).filter(m => m.workBuilding === b.index && m.building === 0 && m.work?.cmd).length).toBe(q);
  }, 300_000);
  it('fb39-edge-stack (вводом: вход, Escape): все восемь — в (73, 120)', async () => {
    const s0 = await cat.find(e => e.id === 'built/fb39-edge-stack')!.load(src);
    const ids = allMen(s0.save.game.realm.provinces.items[HOME]).filter(m => m.x === FB39A_EDGE.x && m.y === FB39A_EDGE.y).map(m => m.index);
    expect(ids.length).toBe(FB39A_EDGE_MEN);
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await app.importSave(new Uint8Array((await import('../src/core/index.ts')).saveGame(s0)), 0);
    click(app, { x: 43, y: 291 }); await app.settled(); app.tick(0); // Load
    click(app, { x: 400, y: 156 }); await app.settled(); app.tick(0); // слот 1
    click(app, { x: 421, y: 352 }, 2); await app.settled(); app.tick(0); // 25
    key(app, KEY_ESC); await app.settled(); app.tick(0);
    const p = app.game!.state.save.game.realm.provinces.items[HOME];
    expect(allMen(p).filter(m => ids.includes(m.index)).map(m => `${m.x},${m.y}`)).toEqual(ids.map(() => '73,120')); // число: клетка (24, 40)
  }, 300_000);
  it.each(FB39A_STATES.map(b => b.id))('view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 300_000);
});

describe('матрица людей при выходе и работники при входе (трассы эталона)', () => {
  it('выход: ушедший в emu снят с матрицы (ChangeToEmuMode) — переносимый встаёт в клетку рамки, хоть её и окружают уже вышедшие', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    click(app, (r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }))(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
    key(app, KEY_ENTER); await app.settled(); app.tick(0);
    const p = app.game!.state.save.game.realm.provinces.items[HOME], l = p.men[0];
    const ring = [[0, 0], [0, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 1], [-1, 0], [0, -1]]; // число: (73, 120) и 8 соседей (DAT_085c1060, чётная строка)
    const blockers = l.singles.filter(m => m.building === 0 && m.cur[0] > 0).slice(0, ring.length);
    blockers.forEach((m, i) => { m.x = 73 + ring[i][0]; m.y = 120 + ring[i][1]; }); // число: клетка (24, 40) рамки
    const edge = l.singles.filter(m => m.building === 0 && m.cur[0] > 0 && !blockers.includes(m)).at(-1)!; // последним по списку
    edge.x = FB39A_EDGE.x; edge.y = FB39A_EDGE.y;
    app.tick(FRAME);
    key(app, KEY_ESC); await app.settled(); app.tick(0);
    expect([edge.x, edge.y]).toEqual([73, 120]); // число: до снятия с матрицы — другая клетка (эти девять ещё «стояли»)
  }, 300_000);

  it('s6-year, кадр 1: люди в постройках — та же постройка и место (вернувшиеся проходом рабов — (−1, −1)) = трассе эталона', async () => {
    const tf = join(workDir(), '39-province-enter/a/s6/trace.jsonl');
    if (!existsSync(tf)) return;
    const o = readFileSync(tf, 'utf8').trim().split('\n').map(l => JSON.parse(l)).find(r => r.f === 1).men as Record<string, { x: number; y: number; building: number }>;
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await app.importSave(new Uint8Array(readFileSync(join(workDir(), '5-core/saves/s6-year/X.tsg'))), 0);
    click(app, { x: 43, y: 291 }); await app.settled(); app.tick(0);
    click(app, { x: 400, y: 156 }); await app.settled(); app.tick(0);
    click(app, { x: 421, y: 352 }, 2); await app.settled(); app.tick(FRAME);
    const inB = Object.entries(o).filter(([, q]) => q.building);
    expect(inB.length).toBe(3); // число: 1616, 1632, 1633 в 629
    const short = (v: number) => (v === VOID ? -1 : v);
    const men = new Map(allMen(app.game!.state.save.game.realm.provinces.items[HOME]).map(m => [String(m.index), m]));
    expect(inB.filter(([i, q]) => { const m = men.get(i)!; return m.building !== q.building || short(m.x) !== q.x || short(m.y) !== q.y; }).map(([i]) => i)).toEqual([]);
  }, 300_000);
});
