// Этап 66, замечание 34 «ламами без своего погонщика можно управлять — выделить и отправить, идут» (stages/66-feedback-14/
// out/research-34.md). У оригинала cMan_Lama::vslot52 0x8240240 (cMan::Process, до приказов) каждый кадр: лама без командира
// (+0xc == 0; каста ламы не командирская) и не в простое (mode ≠ 6) — Man_GoToWork(0): приказ «идти»/«в здание» гаснет,
// лама стоит 📖. Запись эталона x34-lamas (stages/66-feedback-14/src/oracle34.py; выжимка — tests/data/feedback-66-34.json,
// пишет stages/66-feedback-14/src/digest34.py): ламы консолью без погонщика — рамка и правый щелчок по земле — стоят; с
// погонщиком (группа, G) — отряд рамкой идёт ✅; одна лама отряда — 📖 (в записи щелчок по ней не попал). Порт до правки: первая часть vslot52 ламы не была перенесена
// (этап 48, допущение 5) — ламы-одиночки шли.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type GameState, type Man } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { MODE, STATUS } from '../src/combat/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB66_LAMAS, FB66_STATES } from '../states/built/feedback-66.ts';
import { field, frame, put } from './lib/move.ts';

type Phase = {
  tag: string; moved: number[]; still: number[]; ordered: number[]; men: Record<string, { modeEnd: number; statusEnd: number }>;
  trace: [number, Record<string, [number, number, number, number]>][]; // [кадр, {номер: [mode, status, x, y]}]
};
const REC = JSON.parse(readFileSync(new URL('./data/feedback-66-34.json', import.meta.url), 'utf8')) as {
  id: string; lamas: number[]; driver: number; grouped: number[]; phases: Phase[];
};

const HOME = 25, LAMA = 28, DRIVER = 30, PLAYER = 0; // число: провинция, касты лама и погонщик, племя игрока
const STORE = 468; // число: Small Store провинции 25 (хэндл новой партии, этап 48)
const T = 200; // число: кадров после приказа (у эталона — WAIT 10 с ≈ 120 кадров; ламы с погонщиком отходят на клетки)
const src: StateSource = {
  files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const own = (s: GameState): Man[] => menOf(s.save.game.realm.provinces.items[HOME].men[PLAYER]);
const lamasOf = (s: GameState) => own(s).filter(m => m.caste === LAMA);
const at = (ms: readonly Man[]) => ms.map(m => [m.index, m.x, m.y]);
const addr = (id: string, cmd = '', t = 1) =>
  parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}${cmd}&t=${t}`);
const list = (ms: readonly Man[]) => ms.map(m => m.index).join('.') + '.';

describe('замечание 34: ламы без погонщика на приказ не идут (cMan_Lama::vslot52)', () => {
  it('состояния fb66-lamas-alone и fb66-lamas-driver — в каталоге, открываются в лаборатории (вход в 25)', async () => {
    for (const id of ['fb66-lamas-alone', 'fb66-lamas-driver']) {
      const b = FB66_STATES.find(x => x.id === id)!;
      expect(BUILT_STATES).toContain(b);
      const s = await openSession(cat, src, addr(id));
      expect(s.state.screen.kind).toBe('province');
      expect(lamasOf(s.state).length).toBe(FB66_LAMAS);
    }
    const alone = (await openSession(cat, src, addr('fb66-lamas-alone'))).state;
    expect(own(alone).some(m => m.caste === DRIVER)).toBe(false);
    expect(alone.save.game.realm.provinces.items[HOME].men[PLAYER].singles.filter(m => m.caste === LAMA).length).toBe(FB66_LAMAS);
    const drv = (await openSession(cat, src, addr('fb66-lamas-driver'))).state;
    const g = drv.save.game.realm.provinces.items[HOME].men[PLAYER].groups.find(x => x.leader.caste === DRIVER)!;
    expect(g.members.map(m => m.caste)).toEqual(Array(FB66_LAMAS).fill(LAMA));
  }, 300_000);

  it('без погонщика: рамкой все ламы — «идти» в клетку: стоят, mode 6 (Rest) ✅ x34 A', async () => {
    const s0 = (await openSession(cat, src, addr('fb66-lamas-alone'))).state, l0 = lamasOf(s0);
    const to = { x: l0[0].x - 10, y: l0[0].y + 10 }; // число: клетка в стороне от лам
    const s = (await openSession(cat, src, addr('fb66-lamas-alone', l0.map(m => `&cmd=1@manMove:tribe=0,province=${HOME},men=${m.index}.,x=${to.x},y=${to.y}`).join(''), T))).state;
    expect(at(lamasOf(s))).toEqual(at(l0));
    expect(lamasOf(s).map(m => m.combat!.rt.mode)).toEqual(Array(FB66_LAMAS).fill(MODE.rest));
  }, 120_000);

  it('без погонщика: «в здание» (склад 468) — не идут, внутри никого (как запись storefull этапа 50 ✅)', async () => {
    const s0 = (await openSession(cat, src, addr('fb66-lamas-alone'))).state, l0 = lamasOf(s0);
    const s = (await openSession(cat, src, addr('fb66-lamas-alone', `&cmd=1@manToBuilding:tribe=0,province=${HOME},men=${list(l0)},building=${STORE}`, T))).state;
    expect(at(lamasOf(s))).toEqual(at(l0));
    expect(lamasOf(s).every(m => m.building === 0)).toBe(true);
  }, 120_000);

  it('с погонщиком: одна лама (📖) и отряд целиком (✅ x34 C) — идут', async () => {
    const s0 = (await openSession(cat, src, addr('fb66-lamas-driver'))).state, l0 = lamasOf(s0);
    const to = { x: l0[0].x - 10, y: l0[0].y + 10 }; // число: клетка в стороне от лам
    const one = l0[2];
    const s1 = (await openSession(cat, src, addr('fb66-lamas-driver', `&cmd=1@manMove:tribe=0,province=${HOME},men=${one.index}.,x=${to.x},y=${to.y}`, T))).state;
    const m1 = lamasOf(s1).find(m => m.index === one.index)!;
    expect([m1.x, m1.y]).not.toEqual([one.x, one.y]);
    const d = own(s0).find(m => m.caste === DRIVER)!;
    const s2 = (await openSession(cat, src, addr('fb66-lamas-driver', `&cmd=1@manMove:tribe=0,province=${HOME},men=${d.index}.,x=${to.x},y=${to.y}`, T))).state;
    expect(lamasOf(s2).filter((m, k) => m.x !== l0[k].x || m.y !== l0[k].y).length).toBe(FB66_LAMAS);
  }, 120_000);

  it('кадр за кадром (📖 vslot52): одиночка-лама с приказом «идти» — на следующем кадре в простое; член отряда — идёт', () => {
    const f = field(40, 80); // число: клеток карты
    const lone = put(f, 'Lama', 30, 60); // число: клетка
    frame(f, [{ type: 'manMove', tribe: 0, province: f.province, men: [lone.index], x: 20, y: 60 }]); // число: клетка цели
    expect([lone.combat!.rt.mode, lone.combat!.rt.status]).toEqual([MODE.move, STATUS.needRoute]); // кадр приказа: mode 0 ✅ x34 A (кадр 838: mode 0, status 1)
    frame(f);
    expect([lone.combat!.rt.mode, lone.combat!.rt.status]).toEqual([MODE.rest, STATUS.stand]); // следующий кадр: Man_GoToWork — mode 6 ✅ x34 A (кадр 839: mode 6, status 13)
    expect([lone.x, lone.y]).toEqual([30, 60]); // число: клетка — не сдвинулась
    const f2 = field(40, 80); // число: клеток карты
    const d = put(f2, 'LamaDriver', 32, 60), m = put(f2, 'Lama', 30, 60); // число: клетки
    const l = f2.s.save.game.realm.provinces.items[f2.province].men[0];
    l.singles.splice(l.singles.indexOf(m), 1);
    l.groups.find(g => g.leader === d)!.members.push(m);
    frame(f2, [{ type: 'manMove', tribe: 0, province: f2.province, men: [m.index], x: 20, y: 60 }]); // число: клетка цели
    frame(f2);
    expect(m.combat!.rt.mode).toBe(MODE.move);
  });

  it('запись эталона x34-lamas: без погонщика — приказ принят на кадр и погашен, ни шага; с погонщиком отряд пошёл ✅', () => {
    expect(REC.grouped.slice().sort()).toEqual(REC.lamas.slice().sort());
    const ph = (tag: string) => REC.phases.find(p => p.tag === tag)!;
    const a = ph('A-lamas-alone');
    expect(a.moved).toEqual([]);
    expect(a.still.slice().sort()).toEqual(REC.lamas.slice().sort());
    // кадр, где приказ лёг (mode 0 status 1 у всех), и следующий — снова Rest (mode 6 status 0xd): vslot52 → Man_GoToWork
    const k = a.trace.findIndex(([, men]) => Object.values(men).some(v => v[0] === MODE.move));
    expect(k).toBeGreaterThan(0);
    const [f1, m1] = a.trace[k], [f2, m2] = a.trace[k + 1];
    expect(f2).toBe(f1 + 1);
    expect(Object.values(m1).map(v => [v[0], v[1]])).toEqual(Array(REC.lamas.length).fill([MODE.move, STATUS.needRoute]));
    expect(Object.values(m2).map(v => [v[0], v[1]])).toEqual(Array(REC.lamas.length).fill([MODE.rest, STATUS.stand]));
    expect(Object.values(a.men).map(v => v.modeEnd)).toEqual(Array(REC.lamas.length).fill(MODE.rest));
    // B (одна лама отряда) в записи не сложился: после G ламы сошлись к погонщику, щелчок по старой клетке ламы пришёлся мимо —
    // приказа (mode 0) не было ни у кого; «одна лама с погонщиком идёт» — 📖 (тест кадр за кадром выше), research-34.md
    const b = ph('B-one-lama-with-driver'), c = ph('C-group');
    expect(b.ordered).toEqual([]);
    // C: рамкой ламы и погонщик — все в mode 0 и все сдвинулись
    expect(c.ordered.slice().sort()).toEqual([...REC.lamas, REC.driver].sort());
    expect(c.moved.slice().sort()).toEqual([...REC.lamas, REC.driver].sort());
  });
});
