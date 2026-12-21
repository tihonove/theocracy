// Этап 87 (Б): cProvince::Appear вне входа против записей эталона (stages/87-commanders-battle/src/oracle87b.py; выжимки —
// tests/data/appear-87-<сцена>.json, src/digest87b.py; сами записи — work/87-commanders-battle/oracle-b/, в git — манифест
// stages/87-commanders-battle/out/manifest-oracle-b.sha256).
//   hut — сцена c/hut-wait этапа 39/50 (новая партия, рамка march — 41 воин, «в хижину 462», хижина у леса): солдаты входят,
//         FUN_081b4140 их выставляет, LeaveBuilding vslot36 → Appear. ✅ У эталона в кадре выхода +0xe8 = (клетка выхода — лес) и
//         hideTime 1 в лесу у всех 31 выходов; во всей записи у людей на карте +0xe8 = клетке (0 нарушений). Порт до этапа 87
//         оставлял признак от клетки входа в хижину (лес): у 6 вышедших на траву — 1, у вышедших в лес hideTime 0.
//   win — сцена enter-19-win этапа 12 (arrived.tsg → вход в 19 → консоль `win` = Province_TransferTribe(19, t, игрок, 1)).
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

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25, HUT = 462; // число: Halls of Freedom, хижина записи
const KEY_ENTER = 0x48; // число: eKeyCode Return
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march.txt эталона
const F_ORDER = 2004, F_EXIT = 3370; // число: кадры трассы этапа 39 (tests/feedback-50-hutwait.test.ts)
const OUT50 = join(__dirname, '../../stages/50-province-enter-2/out');
const DATA = join(__dirname, 'data');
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
