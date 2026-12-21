// Этап 87 (Б): cProvince::Appear вне входа против записей эталона (stages/87-commanders-battle/src/oracle87b.py; выжимки —
// tests/data/appear-87-<сцена>.json, src/digest87b.py; сами записи — work/87-commanders-battle/oracle-b/, в git — манифест
// stages/87-commanders-battle/out/manifest-oracle-b.sha256).
//   hut — сцена c/hut-wait этапа 39/50 (новая партия, рамка march — 41 воин, «в хижину 462», хижина у леса): солдаты входят,
//         FUN_081b4140 их выставляет, LeaveBuilding vslot36 → Appear. ✅ У эталона в кадре выхода +0xe8 = (клетка выхода — лес) и
//         hideTime 1 в лесу у всех 31 выходов; во всей записи у людей на карте +0xe8 = клетке (0 нарушений). Порт до этапа 87
//         оставлял признак от клетки входа в хижину (лес): у 6 вышедших на траву — 1, у вышедших в лес hideTime 0.
//   win — сцена enter-19-win этапа 12 (arrived.tsg → вход в 19 → консоль `win` = Province_TransferTribe(19, t, игрок, 1)): 134
//         перешедших (vslot45 + понижение Man_CloneAsCaste); ✅ у эталона 44 клона, стоящих в лесу, сразу +0xe8 1 и hideTime 1,
//         90 на траве — 0. Порт до этапа 87: у 44 клонов «в лесу» 0 (resetLive), теперь 134 из 134 = эталону.
// Ввод hut — как tests/feedback-50-hutwait.test.ts (направления до приказа — из записи этапа 50, приказ — командой).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { liveOf } from '../src/combat/live.ts';
import { createRunner, loadGame, resolveModules } from '../src/core/index.ts';
import { labWorld } from '../src/lab/world.ts';
import { loadParams } from '../src/lab/session.ts';
import { gridFor, mapByteAt } from '../src/combat/grid.ts';
import { moveCtx } from '../src/combat/frame.ts';
import { transferTribe } from '../src/combat/capture.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25, HUT = 462; // число: Halls of Freedom, хижина записи
const KEY_ENTER = 0x48; // число: eKeyCode Return
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march.txt эталона
const F_ORDER = 2004, F_EXIT = 3370; // число: кадры трассы этапа 39 (tests/feedback-50-hutwait.test.ts)
const OUT50 = join(__dirname, '../../stages/50-province-enter-2/out');
const DATA = join(__dirname, 'data');
const P19 = 19, TRIBES_ALL = 11, ITEMS_TRIBE = 9, ALLIED = 5; // число: провинция миссии 1; племена 0…10; 9 — предметы; отношение «союз»
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0); }
function drag(app: AppSession, a: Pt, b: Pt) { app.input({ kind: 'move', ...a }); app.tick(0); app.input({ kind: 'down', ...a, button: 0 }); app.tick(0); app.input({ kind: 'move', ...b }); app.tick(0); app.input({ kind: 'up', ...b, button: 0 }); app.tick(0); }
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));

type Exit = { f: number; man: number; x: number; y: number; e8: number; hide: number; cell: number };
const hutRec = JSON.parse(readFileSync(join(DATA, 'appear-87-hut.json'), 'utf8')) as { exits: Exit[]; lawViolationFrames: number };

describe('этап 87 (Б): выход из постройки — cProvince::LeaveBuilding → Appear, «в лесу» сразу (✅ запись hut)', () => {
  it('запись эталона: +0xe8 в кадре выхода = (клетка выхода — лес), в лесу hideTime 1; во всей записи +0xe8 = клетке', () => {
    expect(hutRec.exits.length).toBeGreaterThanOrEqual(27); // число: выходов за запись
    for (const e of hutRec.exits) expect([e.man, e.e8, e.hide]).toEqual([e.man, e.cell === 3 ? 1 : 0, e.cell === 3 ? 1 : 0]); // число: байт 3 — лес
    expect(hutRec.exits.filter(e => e.cell === 3).length).toBeGreaterThan(0);
    expect(hutRec.exits.filter(e => e.cell !== 3).length).toBeGreaterThan(0);
    expect(hutRec.lawViolationFrames).toBe(0);
  });

  it.skipIf(!existsSync(join(OUT50, 'hut-wait-dirs.json')))('порт: те же люди выходят в те же клетки, «в лесу» и hideTime в кадре выхода = эталону', async () => {
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
    app.input({ kind: 'key', code: KEY_ENTER, qualifier: 0 }); app.tick(0);
    await app.settled(); app.tick(0);
    const dirs = (JSON.parse(readFileSync(join(OUT50, 'hut-wait-dirs.json'), 'utf8')) as { dirs: Record<string, number> }).dirs;
    for (const m of allMen(prov(app))) if (dirs[m.index] !== undefined) m.dir = dirs[m.index];
    drag(app, MARCH[0], MARCH[1]);
    const sel = [...app.shell.prov!.selectedMen];
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: sel, building: HUT });
    const was = new Map(allMen(prov(app)).map(m => [m.index, m.building]));
    const got: Omit<Exit, 'f' | 'cell'>[] = [];
    for (let f = F_ORDER; f < F_EXIT; f++) {
      app.tick(FRAME);
      for (const m of allMen(prov(app))) {
        if (was.get(m.index) === HUT && m.building === 0) got.push({ man: m.index, x: m.x, y: m.y, e8: liveOf(m).rt.inForest, hide: liveOf(m).rt.hideTime });
        was.set(m.index, m.building);
      }
    }
    const want = hutRec.exits.slice(0, got.length).map(({ man, x, y, e8, hide }) => ({ man, x, y, e8, hide }));
    expect(got.length).toBe(27); // число: выходов до Escape записи этапа 39
    expect(got).toEqual(want);
  }, 300_000);
});

// ---------------------------------------------------------------- win: смена племени (Province_TransferTribe, флаг 1)
type Changed = { man: number; from: [number, number]; tribe: number; caste: number; x: number; y: number; bld: number; e8: number; hide: number; cell: number; hp: number; do: number };
const WIN = join(DATA, 'appear-87-win.json');
const ARRIVED = join(workDir(), '12-missions/scenarios/enter-19-win/arrived.tsg');
const winRec = existsSync(WIN) ? JSON.parse(readFileSync(WIN, 'utf8')) as { changed: Changed[]; lawViolationFrames: number } : null;
const onMapRec = (c: Changed) => !c.bld && c.do !== 10 && c.cell >= 0; // число: doing 10 — призрак

describe.skipIf(!winRec)('этап 87 (Б): смена племени — vslot45 Disappear/Appear, клоны Man_CloneAsCaste в лесу (✅ запись win)', () => {
  it('запись эталона: перешедшие на карте — +0xe8 = (клетка — лес), в лесу hideTime ≥ 1; во всей записи +0xe8 = клетке', () => {
    const on = winRec!.changed.filter(onMapRec);
    expect(on.length).toBeGreaterThan(0);
    for (const c of on) expect([c.man, c.e8]).toEqual([c.man, c.cell === 3 ? 1 : 0]); // число: байт 3 — лес
    for (const c of on.filter(x => x.cell === 3)) expect(c.hide).toBeGreaterThanOrEqual(1);
    expect(on.filter(c => c.cell === 3 && c.from[1] !== c.caste).length).toBeGreaterThan(0); // клоны (понижены) в лесу есть
    expect(winRec!.lawViolationFrames).toBe(0);
  });

  it.skipIf(!existsSync(ARRIVED))('порт: arrived.tsg → вход в 19 → TransferTribe(…, 1) чужим — «в лесу» перешедших по клетке, совпавшие клетки = эталону', async () => {
    const params = await loadParams({ files, async work() { return null; } });
    const play = resolveModules(PLAY_MODULES, REGISTRY);
    const state = loadGame(new Uint8Array(readFileSync(ARRIVED)));
    const world = labWorld(files, state); await world.ready;
    const runner = createRunner(state, play, params, undefined, world);
    await world.prepare(P19);
    runner.send({ type: 'enterProvince', province: P19 }); runner.stepBy(0);
    for (let k = 0; k < 3; k++) runner.stepBy(FRAME); // число: кадры до консоли
    const p = state.save.game.realm.provinces.items[P19], pl = state.save.game.playerTribe, t = world.terrain(P19)!;
    const map = { W: t.w, H: t.h, map: t.flags };
    const c = moveCtx(state, P19, gridFor(state, P19, world.terrain)!, { params, rng: state.rng.main, emit: () => {}, dispatch: () => {}, terrain: world.terrain } as never);
    const rel = state.save.game.tribes[pl].relation;
    for (let tr = 0; tr < TRIBES_ALL; tr++) { // консоль `win` (cProvinceShell 0x81f3108…): чужим не союзникам — TransferTribe(19, t, игрок, 1)
      if (tr === pl || tr === ITEMS_TRIBE || ((rel[tr] ?? 0) !== 0 && rel[tr] === ALLIED)) continue;
      transferTribe(c, tr, pl, true);
    }
    const men = new Map(allMen(p).map(m => [m.index, m]));
    let same = 0;
    for (const r of winRec!.changed.filter(onMapRec)) {
      const m = men.get(r.man);
      if (!m || m.building || m.tribe !== pl) continue;
      expect([m.index, liveOf(m).rt.inForest]).toEqual([m.index, mapByteAt(map, m.x, m.y) === 3 ? 1 : 0]); // число: байт 3 — лес
      if (m.x === r.x && m.y === r.y) { same++; expect([m.index, liveOf(m).rt.inForest]).toEqual([m.index, r.e8]); }
    }
    process.stderr.write(`\nwin: перешедших на карте у эталона ${winRec!.changed.filter(onMapRec).length}, в той же клетке у порта ${same}\n`);
    expect(same).toBe(winRec!.changed.filter(onMapRec).length); // ✅ 134 из 134: те же клетки, «в лесу» = эталону (44 клона в лесу — 1)
  }, 300_000);
});
