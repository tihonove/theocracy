// Этап 47, замечание 21: состояния воспроизведения логова лам (states/built/feedback-47.ts) в каталоге и лаборатории, и цепочка
// оригинала на них (research-21.md §1): сутки Realm экономикой порта (runDays: economy=original + заглушки).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { menOf, type GameState, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB47_SLAVES, FB47_STATES } from '../states/built/feedback-47.ts';
import { runDays, selapParams } from './lib/economy-oracle.ts';

const files = diskFiles();
const HOME = 25; // число: Halls of Freedom
const SLAVE = 25, LAMA = 28, DRIVER = 30; // число: касты
const P = selapParams();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const load = (id: string): Promise<GameState> => cat.find(e => e.id === `built/${id}`)!.load(src);
const prov = (s: GameState): Province => s.save.game.realm.provinces.items[HOME];
const lairOf = (s: GameState) => prov(s).buildings.find(b => b.type === 12)!; // число: тип Lamal (BUILDING_TYPES)
const all = (s: GameState): Man[] => menOf(prov(s).men[0]);
const days = (s: GameState, n: number) => runDays(s, s.save.game.realm.day + n);
const squad = (s: GameState, d: Man): Man[] => prov(s).men[0].groups.find(g => g.leader.index === d.index)?.members ?? [];
const drivers = (s: GameState): Man[] => prov(s).men[0].groups.map(g => g.leader).filter(m => m.caste === DRIVER && m.workBuilding === lairOf(s).index);

describe('замечание 21: состояния логова лам', () => {
  it('в каталоге — семь, все открываются в лаборатории (вид play, вход в 25)', async () => {
    expect(FB47_STATES.length).toBe(7); // число: состояний этапа
    for (const b of FB47_STATES) expect(BUILT_STATES).toContain(b);
    for (const b of FB47_STATES) {
      const s = await openSession(cat, src, parseAddress(`view=play&state=built/${b.id}&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`));
      expect(s.state.screen.kind).toBe('province');
    }
  }, 600_000);

  it('fb47-lair: логово 629 готово, таймеры полные', async () => {
    const s = await load('fb47-lair'), b = lairOf(s);
    expect([b.index, b.x, b.y, b.underConstruction]).toEqual([629, 33, 103, 0]); // число: как у эталона x21a
    expect(b.school!.learnTimer).toBe(P.LAMADRIVER_LEARN_IN_DAYS * 86400);
    expect(b.birthTimer).toBe(P.LLAIR_LAMA_BIRTH * 86400);
  }, 120_000);

  it('fb47-lair-slave: через LAMADRIVER_LEARN_IN_DAYS суток — погонщик, назначен, снаружи; лам нет', async () => {
    const s = await load('fb47-lair-slave');
    const idx = all(s).find(m => m.caste === SLAVE && m.workBuilding === lairOf(s).index)!.index;
    days(s, P.LAMADRIVER_LEARN_IN_DAYS);
    const d = drivers(s);
    expect(d.map(m => [m.index, m.building])).toEqual([[idx, 0]]); // Man_CloneAsCaste: номер прежний
    expect(lairOf(s).assignedMen[DRIVER]).toBe(1);
    days(s, P.LLAIR_LAMA_BIRTH * 2);
    expect(all(s).filter(m => m.caste === LAMA).length).toBe(0);
  }, 120_000);

  it('fb47-lair-slaves10: по погонщику за срок обучения, все снаружи, лам нет', async () => {
    const s = await load('fb47-lair-slaves10');
    expect(lairOf(s).assignedMen[SLAVE]).toBe(FB47_SLAVES);
    days(s, P.LAMADRIVER_LEARN_IN_DAYS * 3);
    expect(drivers(s).length).toBe(3); // число: три срока — три погонщика
    expect(drivers(s).every(m => m.building === 0)).toBe(true);
    expect(lairOf(s).assignedMen[SLAVE]).toBe(FB47_SLAVES - 3); // число: то же
    expect(all(s).filter(m => m.caste === LAMA).length).toBe(0);
  }, 120_000);

  it('fb47-lair-driver: лама через LLAIR_LAMA_BIRTH суток — внутри, в его отряде', async () => {
    const s = await load('fb47-lair-driver'), d = drivers(s)[0];
    expect(d.building).toBe(lairOf(s).index);
    days(s, P.LLAIR_LAMA_BIRTH);
    expect(squad(s, d).map(m => [m.caste, m.building])).toEqual([[LAMA, lairOf(s).index]]);
  }, 120_000);

  it('fb47-lair-driver9: десятая лама — снаружи; погонщик полный, дальше лам нет', async () => {
    const s = await load('fb47-lair-driver9'), d = drivers(s)[0], b = lairOf(s);
    expect([squad(s, d).length, b.menInside]).toEqual([P.LAMADRIVER_INFERIORS - 1, P.LLAIR_ROOM_FOR_PEOPLE]);
    const before = new Set(squad(s, d));
    days(s, 1);
    const sq = squad(s, d);
    expect(sq.length).toBe(P.LAMADRIVER_INFERIORS);
    // новорождённая — в начале отряда (Man_AddInferior: firstInferior := новый; ✅ b10 фазы 4/6 — номер ламы, занявшей место)
    const born = sq.filter(m => !before.has(m));
    expect(born.length).toBe(1);
    expect(sq[0]).toBe(born[0]);
    expect([sq[0].building, sq[0].voidPosReason, sq[0].unk100]).toEqual([0, 2, b.index]); // число: +0xfc = 2
    days(s, P.LLAIR_LAMA_BIRTH * 2);
    expect(all(s).filter(m => m.caste === LAMA).length).toBe(P.LAMADRIVER_INFERIORS);
  }, 120_000);

  it('fb47-lair-full2: ламу получает второй погонщик (по порядку мест), снаружи', async () => {
    const s = await load('fb47-lair-full2'), [d1, d2] = drivers(s), b = lairOf(s);
    expect(b.workers.indexOf(d1.index)).toBeLessThan(b.workers.indexOf(d2.index));
    days(s, 1);
    expect([squad(s, d1).length, squad(s, d2).length]).toEqual([P.LAMADRIVER_INFERIORS, 1]);
    expect(squad(s, d2)[0].building).toBe(0);
  }, 120_000);

  it('fb47-lair-full2, все модули: приказ «выйти» полному погонщику в Realm держится в памяти — при входе он выходит с отрядом, снят с работы', async () => {
    // FUN_080a8b60 в закрытой провинции: userCmd 5 в памяти (в .tsg не пишется); вход (Man_ResetRuntime) его не стирает —
    // первый кадр: LeaveBuilding, снять с работы (prov vslot61), ламы — за командиром ✅ эталон b1 (фаза 4: погонщик и 10 лам
    // снаружи, назначенных 0). До правки — шов боя без карты (battleOps = null) приказ терял, погонщик оставался внутри.
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/fb47-lair-full2&modules=${PLAY_MODULES}&game=run&scale=100&t=0`));
    const st = s.state, [d1] = drivers(st), b = lairOf(st);
    s.stepDay(100_000); // число: предел тактов — сутки: попытка рождения, полный пропущен
    expect(squad(st, d1).length).toBe(P.LAMADRIVER_INFERIORS);
    expect(d1.building).toBe(b.index);
    expect(d1.combat?.mv.userCmd?.cmd).toBe(5); // число: userCmd 5 — «выйти»
    await s.send({ type: 'enterProvince', province: HOME });
    for (let k = 0; k < 30; k++) s.step(); // число: кадров
    expect([d1.building, d1.workBuilding ?? 0, b.assignedMen[DRIVER]]).toEqual([0, 0, 1]); // второй погонщик назначен
    expect(squad(st, d1).every(m => m.building === 0)).toBe(true);
    // место полного заняла лама второго погонщика: подчинённый снаружи, командир в постройке — Rest → «сесть» → Rest 0x10 →
    // Man_CmdToBuilding(постройка командира) ✅ b10 (фаза 4). До правки (combat/frame.ts: «вслед — не сделано») — стояла.
    const d2 = drivers(st).find(m => m !== d1) ?? prov(st).men[0].groups.map(g => g.leader).find(m => m.caste === DRIVER && m !== d1)!;
    let k = 0;
    for (; k < 600 && !squad(st, d2).some(m => m.building === b.index); k++) s.step(); // число: предел кадров
    expect(squad(st, d2).filter(m => m.building === b.index).length).toBe(1);
    expect(b.menInside).toBe(2); // число: второй погонщик и его лама (полный ушёл со всеми своими)
  }, 300_000);

  it('fb47-lair-free-driver: «+» погонщика в открытой провинции — назначен и сам идёт в логово (cWorker::vslot52)', async () => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/fb47-lair-free-driver&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}&t=1`));
    const d = drivers(s.state).length ? drivers(s.state)[0] : prov(s.state).men[0].groups.map(g => g.leader).find(m => m.caste === DRIVER)!;
    expect(d.building).toBe(0);
    await s.send({ type: 'assignWorkers', tribe: 0, province: HOME, building: lairOf(s.state).index, caste: DRIVER, count: 1, stop: true });
    let k = 0;
    for (; k < 3000 && d.building !== lairOf(s.state).index; k++) s.step(); // число: предел кадров
    expect(d.workBuilding).toBe(lairOf(s.state).index);
    expect(d.building).toBe(lairOf(s.state).index); // до правки — стоял: кадр работников обходил только одиночек
  }, 300_000);
});
