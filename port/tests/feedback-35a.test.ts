// Этап 35, замечание человека 13 (stages/35-feedback-5/out/feedback.md, «Строка 13»): М1 «Mystery of Nine Hills» — после
// захвата 5 Lamal Finish зовёт Province_ChangeOwner(19, игрок, 1) (0x8218383, флаг 1) → Province_TransferTribe с понижением
// «до упора» (FUN_081bf000 / Man_CloneAsCaste): воины и погонщики Pueblo (племя 7) — рабы игрока, ламы — ламы. Игрок в этот
// момент внутри провинции; до правки Realm в открытой провинции понижение пропускал — воины оставались воинами игрока.
// Тем же кодом страницы игры (AppSession, ввод — события мыши), как играет человек: Load → правый клик по 19 → Ok окна
// миссии → кадры → Ok окна итога → окно Victory → Ok → Realm.
// Эталон — work/0-oracle/runs/e35-capture (сценарий stages/35-feedback-5/src/oracle/capture.txt, «до» — work/35-feedback-5/
// e35-capture/save00.tsg из src/make-saves.ts; манифест stages/35-feedback-5/out/manifest-oracle-a.sha256): нет — сверка с
// записью пропускается (числа записи — в таблице ниже ✅).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { CASTES, loadGame, menOf, saveGame, type Province, type SimContext } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { changeOwner } from '../src/realm/province.ts';
import { liveOf } from '../src/combat/live.ts';
import { workDir } from './lib/data.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { playLabFrame } from '../src/app/playthrough-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB35A_STATES, NINE_HILLS } from '../states/built/feedback-35a.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const RIGHT = 2; // число: правая кнопка мыши
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: кнопки меню и слота (stages/0-oracle/out/scenarios/load.txt)
const TOWN19 = { x: 400, y: 327 }; // число: город 19 на карте Realm (С12 enter-19-win, src/oracle/capture.txt)
const WIN_OK = { x: 463, y: 537 }, STAT_OK = { x: 400, y: 424 }; // число: Ok окна миссии/итога, Ok окна Victory (capture.txt)
const MAX_FRAMES = 600; // число: предел кадров провинции
const STOP = 0xd; // число: userCmd «стоп» (Man_CmdStop 📖)
const ORACLE_BEFORE = join(workDir(), '35-feedback-5/e35-capture/save00.tsg');
const ORACLE_AFTER = join(workDir(), '0-oracle/runs/e35-capture/save/save01.tsg');

/** Живые жители провинции: племя → каста → число. */
function census(p: Province): Record<number, Record<string, number>> {
  const o: Record<number, Record<string, number>> = {};
  p.men.forEach((l, t) => {
    for (const m of menOf(l ?? { groups: [], singles: [] })) {
      if (!(m.cur[0] > 0 && m.doing !== 10)) continue; // число: doing 10 — призрак
      const k = String(CASTES[m.caste]);
      (o[t] ??= {})[k] = (o[t][k] ?? 0) + 1;
    }
  });
  return o;
}
/** ✅ e35-capture: «до» — жители 19 (Pueblo, племя 7) и отряд игрока у ворот; «после» (save01.tsg, Realm) — всё у игрока. */
const BEFORE_7 = { LamaDriver: 4, Lama: 16, Spearman: 23, Archer: 56, Slave: 35 }; // число: запись эталона
const AFTER_0 = { Comm1: 2, Spearman_Hero: 1, Archer: 8, Spearman: 7, Swordsman: 6, Slave: 118, Lama: 16 }; // число: запись эталона

function click(app: AppSession, p: Pt, button = 0) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button }); app.tick(0);
  app.input({ kind: 'up', ...p, button }); app.tick(0);
}
/** Как человек: слот 1 → Load → правый клик по 19 → кадры, Ok окон миссии и Victory → Realm. Возврат — снимки по ходу. */
async function playM1(bytes: Uint8Array) {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  click(app, TOWN19, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell).toMatchObject({ screen: 'game', province: NINE_HILLS });
  const p = () => app.game!.state.save.game.realm.provinces.items[NINE_HILLS];
  const inside = census(p());
  let stat: unknown = null, windows = 0;
  for (let k = 0; k < MAX_FRAMES && (app.shell.screen !== 'realm' || app.shell.windows?.battleStat); k++) { // окно Victory — уже над Realm
    if (app.missionWins.modal) { windows++; click(app, WIN_OK); await app.settled(); continue; }
    if (app.shell.windows?.battleStat) { stat = app.shell.windows.battleStat; click(app, STAT_OK); await app.settled(); continue; }
    app.tick(FRAME);
  }
  expect(app.shell.windows?.battleStat ?? null).toBeNull();
  return { app, inside, after: census(p()), owner: p().owner, stat, windows };
}

describe('строка 13: М1 «9 холмов» — Finish → Province_ChangeOwner(19, игрок, 1): жители — рабы', () => {
  it.skipIf(!existsSync(ORACLE_BEFORE))('сохранение «до» эталона e35-capture → Load → вход вводом → итог = записи эталона (118 рабов)', async () => {
    const r = await playM1(new Uint8Array(readFileSync(ORACLE_BEFORE)));
    expect(r.inside[7]).toEqual(BEFORE_7);
    expect(r.app.shell.screen).toBe('realm');
    expect(r.owner).toBe(0);
    expect(r.after).toEqual({ 0: AFTER_0 }); // до правки: {0: {… Spearman 30, Archer 64, LamaDriver 4, Slave 35 …}}
    // окно Victory эталона (work/0-oracle/runs/e35-capture/battlestat.png): строки Hero, Priest, Warrior, Worker, Slave, Animals,
    // Governor; столбцы — ваши до/после, враги до/после
    expect(r.stat).toEqual({ victory: true, cols: [[1, 0, 23, 0, 0, 0, 0], [1, 0, 23, 0, 118, 16, 0], [0, 0, 79, 4, 35, 16, 0], [0, 0, 0, 0, 0, 0, 0]] }); // число: кадр эталона
    if (existsSync(ORACLE_AFTER)) expect(census(loadGame(new Uint8Array(readFileSync(ORACLE_AFTER))).save.game.realm.provinces.items[NINE_HILLS])).toEqual(r.after);
  }, 180_000);

  it('built/fb35-m1-won (новая партия, поход 25 → 19 командами, 5 Lamal у игрока) → тот же путь вводом: воины Pueblo — рабы', async () => {
    const s0 = await buildCatalog(readOracleDescs()).find(e => e.id === 'built/fb35-m1-won')!.load(src);
    expect(census(s0.save.game.realm.provinces.items[NINE_HILLS])[7]).toEqual(BEFORE_7);
    const r = await playM1(saveGame(s0));
    expect(r.owner).toBe(0);
    expect(r.after[7]).toBeUndefined();
    const own = r.after[0];
    expect(own.Slave).toBe(BEFORE_7.Slave + BEFORE_7.Spearman + BEFORE_7.Archer + BEFORE_7.LamaDriver); // 118 ✅ e35-capture
    expect(own.Lama).toBe(BEFORE_7.Lama);
    expect(own.LamaDriver).toBeUndefined();
    expect((own.Spearman ?? 0) + (own.Archer ?? 0) + (own.Swordsman ?? 0)).toBeLessThanOrEqual(24); // число: только свой отряд (24)
  }, 240_000);

  it('Finish М1 (Province_ChangeOwner шаг 4): своим людям в 19 — Man_CmdStop(1) (userCmd 0xd) в кадре смены владельца', async () => {
    const s0 = await buildCatalog(readOracleDescs()).find(e => e.id === 'built/fb35-m1-won')!.load(src);
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    await app.importSave(saveGame(s0), 0);
    click(app, LOAD); await app.settled(); app.tick(0);
    click(app, SLOT1); await app.settled(); app.tick(0);
    click(app, TOWN19, RIGHT); await app.settled(); app.tick(0);
    const p = () => app.game!.state.save.game.realm.provinces.items[NINE_HILLS];
    const own = new Set(menOf(p().men[0]).map(m => m.index)); // свой отряд у входа (24)
    expect(own.size).toBeGreaterThan(0);
    let stops: number[] | null = null;
    for (let k = 0; k < MAX_FRAMES && stops === null && app.shell.screen === 'game'; k++) {
      if (app.missionWins.modal) { click(app, WIN_OK); await app.settled(); continue; }
      app.tick(FRAME);
      if (p().owner === 0) stops = menOf(p().men[0]).filter(m => own.has(m.index) && m.cur[0] > 0).map(m => liveOf(m).mv.userCmd?.cmd ?? -1); // число: игрок 0
    }
    expect(stops).not.toBeNull();
    expect(stops!.length).toBeGreaterThan(0);
    expect(new Set(stops)).toEqual(new Set([STOP])); // до правки строки 13 (Realm без шва) — стопа не было
  }, 240_000);

  it('шов: Realm changeOwner открытой провинции отдаёт людей модулю боя (BattleOps.changeOwnerMen с флагом); закрытой — нет', async () => {
    const s = await buildCatalog(readOracleDescs()).find(e => e.id === 'built/new-game')!.load(src);
    const calls: [number, number, boolean][] = [];
    const ctx = { params: {} as never, rng: { x: 1, count: 0 } as never, emit: () => {}, dispatch: () => {},
      battleOps: (_s: unknown, prov: number) => ({ changeOwnerMen: (to: number, chain: boolean) => calls.push([prov, to, chain]) }) as never } as unknown as SimContext;
    s.screen = { kind: 'province', province: NINE_HILLS } as never;
    changeOwner(s, NINE_HILLS, 0, ctx, () => {}, true);
    expect(calls).toEqual([[NINE_HILLS, 0, true]]); // до правки шов не звался — люди переходили без понижения
    expect(s.save.game.realm.provinces.items[NINE_HILLS].owner).toBe(0);
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, 32, 0, ctx, () => {}, false); // число: другая провинция, закрытая — Realm сам
    expect(calls.length).toBe(1);
  });
});

const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
describe('состояния воспроизведения (каталог, лаборатория)', () => {
  const cat = buildCatalog(readOracleDescs());
  it('в каталоге', () => { for (const b of FB35A_STATES) expect(BUILT_STATES).toContain(b); });
  it('лаборатория: built/fb35-m1-won + вход в 19 + 60 тактов — 19 у игрока, жители Pueblo — рабы', async () => {
    const addr = `view=play&state=built/fb35-m1-won&modules=${PLAY_MODULES}&cmd=enterProvince:province=${NINE_HILLS}&t=60`;
    const s = await openSession(cat, src, parseAddress(addr));
    const p = s.state.save.game.realm.provinces.items[NINE_HILLS];
    expect(p.owner).toBe(0);
    const c = census(p);
    expect(c[7]).toBeUndefined();
    expect(c[0].Slave).toBe(118); // число: 35 + 23 + 56 + 4 ✅ e35-capture
    process.stderr.write(`\nадрес строки 13: ${addr}\n`);
  }, 180_000);
  it.each(FB35A_STATES.map(b => b.id))('view=play&state=built/%s открывается (модули игры), кадр не пуст', async id => {
    const s = await openSession(cat, src, parseAddress(`view=play&state=built/${id}&modules=${PLAY_MODULES}&t=2`));
    const f = await playLabFrame(s.files, s.state);
    expect(f.px.reduce((a, v) => a + (v ? 1 : 0), 0)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
  }, 120_000);
});
