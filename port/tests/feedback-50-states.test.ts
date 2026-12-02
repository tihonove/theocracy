// Этап 50, реализатор К: состояния воспроизведения (states/built/feedback-50.ts) в каталоге и лаборатории — открываются по
// адресу с командами (как в description) и дают то, что описано.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB50_CARRIERS, FB50_DOOR, FB50_HUT, FB50_SOLDIER, FB50_STATES, FB50_WOODC } from '../states/built/feedback-50.ts';
import { insideOf } from '../src/core/index.ts';
import { liveOf } from '../src/combat/index.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { saveGame } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { memoryStore } from '../src/platform/store.ts';
import { panelRegions } from '../src/view/panels/panel.ts';
import { BLD_PANEL } from '../src/view/panels/province/index.ts';
import { restSide } from './lib/side-rest.ts';

const files = diskFiles();
const HOME = 25; // число: Halls of Freedom
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (id: string, cmd: string, t: number) => openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}${cmd}&t=${t}`));

describe('состояния воспроизведения этапа 50 (К): каталог и лаборатория', () => {
  it('в каталоге — пять (К — два, Н — два, Т — одно)', () => { expect(FB50_STATES.length).toBe(5); for (const b of FB50_STATES) expect(BUILT_STATES).toContain(b); }); // число: состояний
  it('fb50-hut-soldier: «в хижину» — вошёл, через кадр после шага вышел сам (на клетку до входа), к 40-му такту снаружи', async () => {
    const cmd = `&cmd=1@manToBuilding:tribe=0,province=${HOME},men=${FB50_SOLDIER}.,building=${FB50_HUT}`;
    let inside = -1;
    for (let t = 2; t <= 40 && inside < 0; t++) { // число: такты
      const s = await open('fb50-hut-soldier', cmd, t);
      if (allMen(s.state.save.game.realm.provinces.items[HOME]).find(m => m.index === FB50_SOLDIER)!.building === FB50_HUT) inside = t;
    }
    expect(inside).toBeGreaterThan(0); // вошёл
    const s = await open('fb50-hut-soldier', cmd, 40); // число: такты
    const m = allMen(s.state.save.game.realm.provinces.items[HOME]).find(x => x.index === FB50_SOLDIER)!;
    expect([m.building, m.combat?.rt.mode]).toEqual([0, 6]); // число: снаружи, Rest (Man_GoToWork после vslot36)
    expect([m.x, m.y]).toEqual([FB50_DOOR.x, FB50_DOOR.y]); // FUN_081b4360: клетка до входа свободна — она
  }, 300_000);
  it('fb50-hut-woodc: вход, 300 тактов — внутри хижины 8 (мест 8), двое её лесорубов снаружи; до этапа 50 — 10', async () => {
    const s = await open('fb50-hut-woodc', '', 300); // число: такты
    const p = s.state.save.game.realm.provinces.items[HOME];
    const hut = p.buildings.find(b => b.index === FB50_HUT)!;
    const mine = allMen(p).filter(m => m.workBuilding === FB50_HUT && m.caste === 19); // число: Woodc
    expect(mine.length).toBe(FB50_WOODC);
    expect([hut.menInside, mine.filter(m => m.building === FB50_HUT).length]).toEqual([8, 8]); // число: HUT_ROOM_FOR_PEOPLE
  }, 300_000);
  it('fb50-carriers (Н, п. 13): после входа носильщик получает приказ только в кадр ворот ((номер + кадр) & 3 = 0), status 3 → 2 через кадр, шаг — после', async () => {
    const s = await open('fb50-carriers', '', 0);
    const p = () => s.state.save.game.realm.provinces.items[HOME];
    const mine = () => allMen(p()).filter(m => m.workBuilding === FB50_HUT && m.caste === 25); // число: Slave
    expect(mine().length).toBe(FB50_CARRIERS);
    const order = new Map<number, number>(), walk = new Map<number, number>(), s2 = new Map<number, number>();
    const at0 = new Map<number, string>();
    for (let t = 1; t <= 24; t++) { // число: такты
      s.step();
      const f = s.state.screen.kind === 'province' ? s.state.screen.frames : -1;
      for (const m of mine()) {
        if (m.building) continue;
        if (!at0.has(m.index)) at0.set(m.index, `${m.x},${m.y}`);
        const rt = liveOf(m).rt;
        if (rt.mode === 1 && rt.status === 3 && !order.has(m.index)) order.set(m.index, f); // число: mode 1 status 3 — приказ, запрос пути
        if (rt.mode === 1 && rt.status === 2 && !s2.has(m.index)) s2.set(m.index, f); // число: status 2 — путь есть
        if (`${m.x},${m.y}` !== at0.get(m.index) && !walk.has(m.index)) walk.set(m.index, f);
      }
    }
    expect(order.size).toBeGreaterThan(0); // носильщики снаружи есть
    expect([...order.values()].some(f => f > 1)).toBe(true); // до этапа 50 — кадр 1 у всех
    for (const [i, f] of order) {
      expect(((i + f) & 3) === 0 || f > 20, `${i}: приказ в кадре ${f}`).toBe(true); // число: & 3 — ворота; > 20 — конец анимации стояния
      if (s2.has(i)) expect(s2.get(i)).toBe(f + 1);
      if (walk.has(i)) expect(walk.get(i)!).toBeGreaterThanOrEqual(f + 2);
    }
  }, 300_000);
  it('fb50-school-slots (Н, п. 16): «−» — вышел первый по слоту, слот — дыра; «+» — новый в первую дыру', async () => {
    const s = await open('fb50-school-slots', '', 0);
    const p = () => s.state.save.game.realm.provinces.items[HOME];
    const school = () => p().buildings.find(b => b.workers.length && b.assignedMen[25] > 0)!; // число: Slave
    s.step();
    const before = [...school().workers];
    expect(before.length).toBe(3); // число: 3 ученика (fb37-school-students)
    await s.send({ type: 'manDismiss', tribe: 0, province: HOME, man: before[0] } as never);
    for (let t = 0; t < 40 && school().workers[0] !== 0; t++) s.step(); // число: такты
    expect(school().workers).toEqual([0, before[1], before[2]]); // дыра в слоте 0 (до этапа 50 — [b, c])
    const b = school();
    await s.send({ type: 'assignWorkers', tribe: 0, province: HOME, building: b.index, caste: 25, count: b.assignedMen[25] + 1, stop: true } as never); // число: Slave
    for (let t = 0; t < 400 && b.workers[0] === 0; t++) s.step(); // число: такты
    expect(b.workers[0]).not.toBe(0); // вошедший — в первую дыру, не в конец
    expect(insideOf(b).slice(1)).toEqual([before[1], before[2]]);
  }, 300_000);
  it('fb50-pipe-school (Т, п. 12): «+» раба и Escape без кадра — в Realm не назначен; повторный вход — назначен первым кадром', async () => {
    const FRAME = 83_334, ESC = 1, SCHOOL1 = 19, SLAVE = 25; // число: кадр провинции, мкс; eKeyCode Escape; тип School1; каста раба
    const click = (app: AppSession, p: { x: number; y: number }, button = 0) => {
      app.input({ kind: 'move', ...p }); app.tick(0);
      app.input({ kind: 'down', ...p, button }); app.tick(0);
      app.input({ kind: 'up', ...p, button }); app.tick(0);
    };
    const st = await cat.find(e => e.id === 'built/fb50-pipe-school')!.load(src);
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), saveGame(st)]]);
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
    const r = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
    click(app, { x: r.x + 5, y: r.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    const TOWN = { x: 421, y: 352 }; // число: 25 на карте Realm
    click(app, TOWN, 2); await app.settled(); app.tick(0);
    expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
    const school = () => app.game!.state.save.game.realm.provinces.items[HOME].buildings.find(b => b.type === SCHOOL1)!;
    const b = school();
    for (let k = 0; k < 4 && app.shell.prov!.selectedBuilding !== b.index; k++) { // число: попытки (щелчок мог попасть в человека)
      const v = app.shell.prov!.view, cx = b.x + 1, cy = b.y + 1; // число: клетка следа School1 (3 × 2)
      click(app, { x: cx * 96 - (cy & 1 ? 48 : 0) + 48 - v.x, y: cy * 30 - v.y + 30 - 10 * k }); // число: центр клетки ближнего вида
    }
    expect(app.shell.prov!.selectedBuilding).toBe(b.index);
    for (let k = 0; k < 3; k++) app.tick(FRAME); // число: кадры
    const a0 = school().assignedMen[SLAVE];
    restSide(app);
    const pr = panelRegions(BLD_PANEL, app.panelCtx()!).find(g => g.id === 'mib-202')!.rect, p = { x: pr.x + (pr.w >> 1), y: pr.y + (pr.h >> 1) }; // число: «+» раба
    app.input({ kind: 'move', ...p }); app.tick(0);
    app.input({ kind: 'down', ...p, button: 0 });
    app.input({ kind: 'up', ...p, button: 0 });
    app.input({ kind: 'key', code: ESC, qualifier: 0 });
    app.tick(0); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    expect(school().assignedMen[SLAVE]).toBe(a0); // до этапа 50 — a0 + 1
    click(app, TOWN, 2); await app.settled(); app.tick(0);
    expect(school().assignedMen[SLAVE]).toBe(a0); // вход (без кадра)
    app.tick(FRAME);
    expect(school().assignedMen[SLAVE]).toBe(a0 + 1); // первый кадр входа
  }, 300_000);
});
