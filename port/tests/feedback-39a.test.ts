// Этап 39, реализатор А (stages/39-province-enter/out/feedback-a.md): расстановка людей при входе в провинцию и выходе.
//   11. Копейщики 55 и 1458 «ходят» после входа: у оригинала при выходе cProvince::ReplaceToSmallMap FUN_081c98d0 (из
//       FUN_081c9da0, после ChangeToEmuMode каждого) переносит стоящих вне рамки «малой карты» ([0x14, W − 0x14) ×
//       [0x28, H − 0x28) клеток карты) в ближайшую клетку рамки (волна FUN_081529f0 с проверкой FUN_081c9700). БАГ ПОРТА: не
//       было ✅ init → Y.tsg эталона (новая партия, 2 с, выход), ✅ b36-*-reenter (всё племя 0 по клетке).
//    9. Расстановка при входе — полный FUN_081ca040 (core/placemen.ts): выселение всех из построек, проходы по кастам без
//       работников этой провинции, PlaceInferior FUN_081cdb20, работники: FUN_081b78e0 / Building_CanTakeWorker (носильщик на
//       пути FUN_081b7c40 — ГСЧ), prov.vslot35; начальный порядок мест выхода — статическая инициализация процесса.
//       ✅ place-s3-built R 112 из 112, place-s6-year R 98 из 98 (этап 7: вход → ≈110 кадров → выход), ✅ rndshim этапа 39
//       (work/39-province-enter/a/s3, s6: кадр 0 — все люди по клетке и постройке, команды носильщиков; after.tsg).
// Записи эталона — work/5-core/saves/init/Y.tsg, work/0-oracle/runs/b36-*, work/7-economy/port-saves/place-*,
// work/39-province-enter/a/*; нет записи — сверка с ней пропускается.
import { bldDiffs, showBld } from './lib/bld-fields.ts';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import {
  BUILDING_TYPES, menOf, paramsFromSelap, placeVoidMen, readSave, rngInit, saveGame, SELAP_PATH, type Building, type EnterCells,
  type GameState, type Man, type Province, type ProvinceTerrain, type SaveData, type SimContext,
} from '../src/core/index.ts';
import { addMan, initialLeaveOrders, LEAVE_STATIC_INIT, leaveOrder, leavePositions, mixLeaveOrder, placeBuildingsOnEnter, resetWork, takeWorker } from '../src/economy/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { loadSave, provRes } from './lib/province-frames.ts';
import { stage7File } from './lib/newgame-oracle.ts';
import { gameFile } from './lib/data.ts';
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

// ------------------------------------------------------------------ строка 9: FUN_081ca040 целиком

const PLACE_FRAMES = 110; // число: кадров в 25 у записей place-* этапа 7 (≈ 3,5 с; у эталона ≈ 30 кадров/с — подбор 100…125 даёт то же)
const params = paramsFromSelap(gameFile(SELAP_PATH));
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1
const s39 = (f: string) => join(workDir(), '39-province-enter/a', f);
async function loadAndEnter(bytes: Uint8Array): Promise<AppSession> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  await reenter(app);
  return app;
}
const xBytes = (st: string) => new Uint8Array(readFileSync(join(workDir(), `5-core/saves/${st}/X.tsg`)));
/** Кадр трассы эталона (rndshim этапа 39): люди 25 — {номер: поля}. */
function traceFrame(run: string, f: number): Record<string, Record<string, number>> | null {
  const p = s39(`${run}/trace.jsonl`);
  if (!existsSync(p)) return null;
  const row = readFileSync(p, 'utf8').trim().split('\n').map(l => JSON.parse(l)).find(r => r.f === f);
  return row ? row.men : null;
}
const short = (v: number) => (v === 0xffff ? -1 : v); // число: «нет места» u16 → −1 (как short эталона)

describe('строка 9: расстановка при входе — FUN_081ca040 целиком', () => {
  it.each(['s3-built', 's6-year'] as const)('%s (вводом: Load, вход, ≈3,5 с, Escape): все люди 25 = записи place-* R этапа 7', async st => {
    const app = await loadAndEnter(xBytes(st));
    frames(app, PLACE_FRAMES);
    await leave(app);
    const R = readSave(stage7File(`place-${st}`, 'R.tsg'));
    expect(showBld(bldDiffs(app.game!.state.save, R))).toBe(''); /* все поля построек — этап 95 */
    expect(diff(prov(app), R)).toEqual([]); // до правки: s3-built — 976, 1634, 1636, 1637; s6-year — 1636, 1637, 326…328
  }, 180_000);

  it.each([['s3-built', 's3'], ['s6-year', 's6']] as const)('%s: вход → выход в тот же кадр, что эталон (rndshim, %s/after.tsg) — все люди 25', async (st, run) => {
    const after = read(s39(`${run}/after.tsg`)), meta = existsSync(s39(`${run}/meta.json`)) ? JSON.parse(readFileSync(s39(`${run}/meta.json`), 'utf8')) : null;
    if (!after || !meta) return;
    const app = await loadAndEnter(xBytes(st));
    // кадров в провинции — по трассе (этап 50, п. 13): последний кадр, где все люди ещё в реальном режиме (cMan +0x94 = 1;
    // следующий — уже после ChangeToEmuMode). meta.fEsc − meta.fEnter (124) — кадры скрипта съёмки, не провинции: при нём выход
    // попадал в простой 976 (s3; 1636 — s6) между касанием склада 468 (кадр 123) и новым приказом к 629 (кадр 128, ✅ трасса
    // mode 6/13 → 1/3) — сходилось только при старом ходе порта (приказы без ворот cMan::Process)
    const rows = readFileSync(s39(`${run}/trace.jsonl`), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { f: number; men?: Record<string, { realMode: number }> })
      .filter(r => r.men && r.f > 0);
    const last = rows.filter(r => Object.values(r.men!).every(m => m.realMode === 1)).pop()!.f;
    frames(app, last - 1); // число: после входа порт уже в кадре 1 провинции
    await leave(app);
    expect(showBld(bldDiffs(app.game!.state.save, after))).toBe(''); /* все поля построек — этап 95 */
    expect(diff(prov(app), after)).toEqual([]);
  }, 180_000);

  it('s3-built, кадр 0 после входа = трассе эталона: место (x, y) и постройка всех 112; носильщики — команда раба (цель, ресурсы, стадия)', async () => {
    const o = traceFrame('s3', 0);
    const app = await loadAndEnter(xBytes('s3-built'));
    const men = allMen(prov(app));
    expect(men.length).toBe(112); // число: людей в 25 у s3-built
    if (!o) return;
    const bad = men.filter(m => { const q = o[String(m.index)]; return !q || q.x !== short(m.x) || q.y !== short(m.y) || q.building !== m.building; });
    expect(bad.map(m => `${m.index}:${m.building}@${short(m.x)},${short(m.y)}≠${o[String(m.index)]?.building}@${o[String(m.index)]?.x},${o[String(m.index)]?.y}`)).toEqual([]);
    const carriers = men.filter(m => m.work?.cmd);
    expect(carriers.map(m => m.index).sort((a, b) => a - b)).toEqual([976, 1634, 1636, 1637]); // число: Man.index носильщиков на пути (у эталона sTarget ≠ 0)
    for (const m of carriers) {
      const q = o[String(m.index)], c = m.work!.cmd!;
      expect([c.target, c.res1, c.res2, c.stage]).toEqual([q.sTarget, q.sRes1, q.sRes2, q.sStage]);
    }
  }, 180_000);
});

async function terrainOf(s: GameState): Promise<ProvinceTerrain> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, HOME).province));
  return provinceTerrain(res, s.save.game.realm.provinces.items[HOME]);
}
const byIdx = (s: GameState, i: number) => allMen(s.save.game.realm.provinces.items[HOME]).find(m => m.index === i)!;

describe('строка 9: части FUN_081ca040 (ядро — placeVoidMen с подставными швами)', () => {
  it('одиночка в клетке будущего места подчинённого: одиночка (проходы) стоит, подчинённый (PlaceInferior, позже) — в ближайшей свободной', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0]; // командир 768
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== 25)!; // число: не раб
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    const shared = (m: Man) => allMen(p).some(x => x !== m && x.x === m.x && x.y === m.y);
    const lone = l.singles.find(m => !m.workBuilding && !m.building && m !== member && m.x !== 0xffff && !shared(m))!;
    const cell = { x: lone.x, y: lone.y };
    let asked = 0;
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, formPos: m => { expect(m).toBe(member); asked++; return cell; }, menReach: () => true });
    expect(asked).toBe(1); // число: GetFormPosOnMap — один раз, подчинённому
    expect([lone.x, lone.y]).toEqual([cell.x, cell.y]); // одиночка на месте
    expect([member.x, member.y]).not.toEqual([cell.x, cell.y]); // подчинённый — FUN_08151160 от клетки строя
    expect(Math.abs(member.x - cell.x) + Math.abs(member.y - cell.y)).toBeLessThan(6); // число: рядом
    expect(member.voidPosReason).toBe(3); // число: «стоит»
  });

  it('PlaceInferior: нет точного пути от командира (FUN_0814fd20) — место у командира (FUN_08151160 от его клетки)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0];
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== 25)!; // число: не раб
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    const far = { x: 60, y: 300 }; // число: клетка строя далеко от командира
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, formPos: () => far, menReach: () => false });
    expect(Math.abs(member.x - g.leader.x)).toBeLessThan(4); // число: у командира
    expect(Math.abs(member.y - g.leader.y)).toBeLessThan(6); // число: у командира
    placeVoidMen(loadSave('5-core/saves/s3-built/X.tsg').save, HOME, t); // без швов — по-старому (подчинённых нет)
  });

  it('prov.vslot35 в конце: подчинённые командира в постройке входят туда же (AddMan)', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0], b = p.buildings.find(x => x.index === 629)!; // число: лесопилка
    const member = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== 25)!; // число: не раб
    l.singles.splice(l.singles.indexOf(member), 1); g.members.push(member);
    g.leader.workBuilding = b.index; // командир-работник (vslot 0xf4) — prov.vslot35 в постройку работы
    const added: number[] = [];
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, addMan: (_b, m) => { added.push(m.index); return true; }, menReach: () => true });
    expect(added).toEqual([g.leader.index, member.index]);
    expect([g.leader.building, member.building]).toEqual([b.index, b.index]);
  });

  it('работник с постройкой работы в другой провинции снимается с работы (prov.vslot61) и ставится как все', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const away = s.save.game.realm.provinces.items.find((q, i) => i !== HOME && q.buildings.length)!.buildings[0];
    const m = p.men[0].singles.find(x => x.workBuilding === 629)!; // число: раб лесопилки
    m.workBuilding = away.index;
    away.assignedMen[m.caste] = 3; // число: пример — назначено трое
    const asked: Man[] = [];
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: (_b, x) => { asked.push(x); return true; }, menReach: () => true });
    expect(asked).not.toContain(m); // не работник этой провинции — проходы работников его не берут
    expect(m.workBuilding).toBe(0);
    expect(away.assignedMen[m.caste]).toBe(2); // число: cBuilding::UnassignMan — на одного меньше
  });

  it('работники: сначала не рабы (FUN_081b78e0), потом рабы (Building_CanTakeWorker); не взят — у постройки (FUN_081ce810), +0x100 = 0, причина 3', async () => {
    const s = loadSave('5-core/saves/s6-year/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const free = p.men[0].singles.filter(m => m.caste !== 25 && !m.workBuilding && !m.building).slice(-2); // число: двое не рабов — последними по списку
    for (const m of free) m.workBuilding = 629; // число: лесопилка — работники-не-рабы (пример)
    const seen: number[] = [];
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: (_b, m) => { seen.push(m.caste); return false; }, menReach: () => true });
    const firstSlave = seen.indexOf(25); // число: каста раба
    expect(firstSlave).toBe(2); // число: сначала двое не рабов, хоть они и последние в списке
    expect(seen.slice(firstSlave).every(c => c === 25)).toBe(true); // число: после первого раба — только рабы
    const ws = allMen(p).filter(m => m.workBuilding === 629); // число: работники лесопилки
    expect(ws.every(m => m.building === 0 && m.x !== 0xffff && m.voidPosReason === 3 && m.unk100 === 0)).toBe(true); // число: 3 — «стоит»
  });
});

describe('строка 9: Man_PlaceOnMap после возврата работника', () => {
  it('вошедший в постройку (x, y остаются) клетку на матрице не занимает — следующий встаёт в неё', async () => {
    const run = async (at: { x: number; y: number } | null) => {
      const s = loadSave('5-core/saves/s6-year/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
      const w = p.men[0].singles.filter(m => m.caste !== 25 && !m.workBuilding && !m.building).at(-1)!; // число: не раб, последний
      if (at) w.workBuilding = 629; // число: лесопилка
      const first = p.men[0].singles.find(m => m.caste === 25 && m.workBuilding === 629)!; // число: первый раб лесопилки
      placeVoidMen(s.save, HOME, t, undefined, {
        menReach: () => true,
        takeWorker: (b, m) => { if (m !== w || !at) return false; m.building = b.index; m.x = at.x; m.y = at.y; return true; },
      });
      return { w, cell: { x: first.x, y: first.y } };
    };
    const base = await run(null); // без него: первый раб лесопилки — в клетке T у неё
    const r = await run(base.cell); // он вошёл в лесопилку, его место — T
    expect(r.w.building).toBe(629); // число: лесопилка
    expect(r.cell).toEqual(base.cell); // T не занята: Man_PlaceOnMap не ставит на матрицу того, кто в постройке
  });
});

describe('строка 9: Building_CanTakeWorker / FUN_081b78e0 (экономика)', () => {
  const cellsAll: EnterCells = { inMen: () => true, free: () => true, search: (x, y) => ({ x: x + 1, y }) };
  const ctxOf = (route: number[] | null): SimContext => ({ params, rng: rngInit(), emit: () => {}, battleOps: () => ({ bldRoute: () => route }) } as unknown as SimContext);
  function hut(): { s: GameState; b: Building; slaves: Man[] } {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), p = s.save.game.realm.provinces.items[HOME];
    const b = p.buildings.find(x => x.index === 629)!; // число: лесопилка (Hut)
    for (const m of allMen(p)) if (m.building === b.index) m.building = 0;
    b.workers = []; b.menInside = 0;
    resetWork(p);
    return { s, b, slaves: allMen(p).filter(m => m.workBuilding === b.index) };
  }
  it('раб: внутрь, пока q + рабов внутри < назначенных (q = ⌊рабы·WOOD_TRANSPORT_PERCENT/100⌋); дальше — носильщик на пути (2 Rnd)', () => {
    const { s, b, slaves } = hut(), ctx = ctxOf([3, 3, 3, 3]); // число: путь — 4 шага направлением 3
    const n = b.assignedMen[25], q = Math.min(Math.trunc(n * params.WOOD_TRANSPORT_PERCENT / 100), n); // число: каста раба 25, проценты
    const res = slaves.map(m => takeWorker(s, HOME, b, m, cellsAll, ctx));
    expect(res.every(Boolean)).toBe(true);
    expect(b.workers.length).toBe(n - q); // внутри — n − q
    const outside = slaves.filter(m => m.building === 0);
    expect(outside.length).toBe(slaves.length - (n - q));
    for (const m of outside) expect(m.work?.cmd).toMatchObject({ target: b.work!.store, res1: 2, res2: 7 }); // число: дерево (2) на склад, обратно — ничего (7)
  });
  it('не раб: FUN_081b78e0 — внутрь только при menInside + 1 < room', () => {
    const { s, b, slaves } = hut(), m = slaves[0], ctx = ctxOf(null);
    m.caste = 20; // число: не раб (пример)
    const room = params.HUT_ROOM_FOR_PEOPLE;
    b.menInside = room - 1; // одно место осталось — FUN_081b78e0 его не берёт (строго меньше)
    expect(takeWorker(s, HOME, b, m, cellsAll, ctx)).toBe(false);
    b.menInside = room - 2;
    expect(takeWorker(s, HOME, b, m, cellsAll, ctx)).toBe(true);
    expect(m.building).toBe(b.index);
  });
  it('курсор переноски: ++ до проверки (0 → 1 → …), у стройки — первый недостающий материал после курсора', () => {
    const { s, b, slaves } = hut(), ctx = ctxOf([3, 3, 3]); // число: путь — 3 шага
    b.underConstruction = 1;
    b.needLeft = [5, 5, 5, 5, 5, 5, 5]; b.stock = [0, 0, 0, 0, 0, 0, 0]; // число: нужно всего, запаса нет
    b.work!.sources = [460, 461, 462, 463, 464, 465, 466]; b.work!.cursor = 0; // число: источники по ресурсам (хэндлы — пример)
    const p = s.save.game.realm.provinces.items[HOME];
    for (const h of [460, 461, 462, 463, 464, 465, 466]) if (!p.buildings.find(x => x.index === h)) p.buildings.push({ ...b, index: h, underConstruction: 0 }); // число: хэндлы-источники
    b.assignedMen[25] = 0; // число: назначенных нет — внутрь не берут, сразу носильщиком
    const m = slaves[0];
    expect(takeWorker(s, HOME, b, m, cellsAll, ctx)).toBe(true);
    expect(m.work!.cmd).toMatchObject({ target: 461, res1: 7, res2: 1 }); // число: курсор 0 → 1: материал 1 у источника 461
  });
});

describe('строка 9: ветки Building_CanTakeWorker / FUN_081b7c40 / AddMan / PlaceInferior', () => {
  const cellsAll: EnterCells = { inMen: () => true, free: () => true, search: (x, y) => ({ x: x + 1, y }) };
  const ctxOf = (route: number[] | null): SimContext => ({ params, rng: rngInit(), emit: () => {}, battleOps: () => ({ bldRoute: () => route }) } as unknown as SimContext);
  function hut(): { s: GameState; b: Building; m: Man } {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), p = s.save.game.realm.provinces.items[HOME];
    const b = p.buildings.find(x => x.index === 629)!; // число: лесопилка
    for (const m of allMen(p)) if (m.building === b.index) m.building = 0;
    b.workers = []; b.menInside = 0;
    resetWork(p);
    b.assignedMen[25] = 0; // число: каста раба — квота: внутрь не берут, сразу носильщиком
    return { s, b, m: allMen(p).find(x => x.workBuilding === b.index)! };
  }
  it('нужное сырьё без запаса — за ним к источнику (vslot 0x50), раньше своей продукции', () => {
    const { s, b, m } = hut();
    b.type = BUILDING_TYPES.indexOf('Goldsmith1'); // потребляет золото (4) и нефрит (5), производит драгоценности (6)
    b.stock = [0, 0, 0, 0, 0, 0, 0]; b.work!.sources = [0, 0, 0, 0, 470, 471, 0]; b.work!.store = 468; b.work!.cursor = 0; // число: источники, склад
    expect(takeWorker(s, HOME, b, m, cellsAll, ctxOf([3, 3, 3]))).toBe(true); // число: путь — 3 шага
    expect(m.work!.cmd).toMatchObject({ target: 470, res1: 7, res2: 4 }); // число: курсор 0 → 4: золото у источника 470
  });
  it('восемь попыток без дела — AddMan (вошёл) и false', () => {
    const { s, b, m } = hut();
    b.work!.sources = [0, 0, 0, 0, 0, 0, 0]; b.work!.store = 0; // число: ни источников, ни склада
    expect(takeWorker(s, HOME, b, m, cellsAll, ctxOf([3, 3, 3]))).toBe(false); // число: путь
    expect([m.building, b.workers]).toEqual([b.index, [m.index]]);
    expect(m.work?.cmd ?? null).toBeNull();
  });
  it('FUN_081b7c40: путь короче 2 шагов или нет свободного места выхода — не носильщик', () => {
    for (const [route, cells] of [[[3], cellsAll], [[3, 3, 3], { ...cellsAll, free: () => false }]] as const) { // число: пути
      const { s, b, m } = hut();
      const x0 = m.x;
      expect(takeWorker(s, HOME, b, m, cells, ctxOf([...route]))).toBe(false);
      expect([m.x, m.work?.cmd ?? null]).toEqual([x0, null]);
    }
  });
  it('AddMan (cBuilding::vslot7): menInside < room — иначе не впускает', () => {
    const { b, m } = hut();
    b.menInside = params.HUT_ROOM_FOR_PEOPLE;
    expect(addMan(b, m, { params } as unknown as SimContext)).toBe(false);
    b.menInside = params.HUT_ROOM_FOR_PEOPLE - 1;
    expect(addMan(b, m, { params } as unknown as SimContext)).toBe(true);
  });
  it('PlaceInferior: мёртвый подчинённый не ставится; снятие с работы не уводит назначенных ниже 0', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const l = p.men[0], g = l.groups[0];
    const dead = l.singles.find(m => !m.workBuilding && !m.building && m.caste !== 25)!; // число: не раб
    l.singles.splice(l.singles.indexOf(dead), 1); g.members.push(dead);
    dead.cur[0] = 0; const was = { x: dead.x, y: dead.y };
    const away = s.save.game.realm.provinces.items.find((q, i) => i !== HOME && q.buildings.length)!.buildings[0];
    const w = l.singles.find(m => m.workBuilding === 629)!; // число: раб лесопилки
    w.workBuilding = away.index; away.assignedMen[w.caste] = 0;
    const ghost = l.singles.find(m => m.workBuilding === 629 && m !== w)!; // число: второй раб лесопилки
    ghost.workBuilding = 0x1fff; // число: хэндл, которого нет ни в одной провинции (vslot 0xf0 = 0) — с работы не снимается
    placeVoidMen(s.save, HOME, t, undefined, { takeWorker: () => true, formPos: () => ({ x: 60, y: 300 }), menReach: () => true }); // число: клетка строя
    expect({ x: dead.x, y: dead.y }).toEqual(was);
    expect([w.workBuilding, away.assignedMen[w.caste]]).toEqual([0, 0]);
    expect(ghost.workBuilding).toBe(0x1fff); // число: как был
  });
});

describe('строка 9: порядок мест выхода', () => {
  it('начальный — статическая инициализация: 55 списков в порядке конструкторов, длины = вызовам ГСЧ эталона до Load ✅ rndshim', () => {
    expect(LEAVE_STATIC_INIT.length).toBe(55); // число: списков (дорожные камни — один)
    const lens = LEAVE_STATIC_INIT.map(n => leavePositions(BUILDING_TYPES.indexOf(n)).length);
    // ряд серий FUN_081b0410 < FUN_081b0060 до Load у эталона (a/s3/rnd.jsonl, по конструкторам cBldReg_* в порядке вызова)
    expect(lens).toEqual([28, 40, 88, 16, 16, 16, 16, 46, 52, 100, 76, 64, 88, 76, 106, 76, 64, 64, 88, 76, 64, 46, 52, 64, 40, 58, 40, // число: длины серий эталона
      34, 52, 40, 46, 58, 52, 34, 28, 28, 64, 52, 64, 34, 46, 34, 28, 34, 28, 28, 34, 46, 34, 28, 64, 16, 28, 34, 46]); // число: длины серий эталона
    expect(lens.reduce((a, b) => a + b, 0)).toBe(2674); // число: вызовов RandomServer до Load у эталона (rnd.jsonl: count 1…2674)
    const o = initialLeaveOrders(), rng = rngInit();
    for (const n of LEAVE_STATIC_INIT) { const t = BUILDING_TYPES.indexOf(n), a = leavePositions(t).map((_, i) => i); mixLeaveOrder(a, rng); expect(o.get(t)).toEqual(a); }
    expect(rng.count).toBe(2674); // число: то же
  });
  it('дорожные камни N, S, W, E — один список (cBld_RoadStone, DAT_08671f68): перемешивание одного видно у всех', () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg');
    const t = (n: string) => BUILDING_TYPES.indexOf(n);
    const n0 = leaveOrder(s, t('RoadStone_N'));
    expect(leaveOrder(s, t('RoadStone_E'))).toBe(n0);
    mixLeaveOrder(leaveOrder(s, t('RoadStone_S')), rngInit());
    expect(leaveOrder(s, t('RoadStone_W'))).toBe(n0);
  });
  it('вход: Place построек по списку (FUN_0813c120), палатки — в конце (FUN_0813c010) — порядки нескольких типов = их перемешиванию в этом порядке', async () => {
    const s = loadSave('5-core/saves/s3-built/X.tsg'), t = await terrainOf(s), p = s.save.game.realm.provinces.items[HOME];
    const TENT = BUILDING_TYPES.indexOf('Tent');
    const hut = p.buildings.find(b => b.index === 629)!; // число: лесопилка
    p.buildings.splice(1, 0, { ...hut, index: 4000, type: TENT, x: 0, y: 0, w: 2, h: 2, workers: [], menInside: 0 }); // число: палатка вторым в списке
    const ctx = { params, rng: rngInit(), terrain: () => t } as unknown as SimContext;
    const want = new Map<number, number[]>(), rng = { ...ctx.rng };
    const cur = (ty: number) => (want.has(ty) ? want : want.set(ty, [...initialLeaveOrders().get(ty)!])).get(ty)!;
    for (const b of p.buildings) if (b.type !== TENT) mixLeaveOrder(cur(b.type), rng);
    mixLeaveOrder(cur(TENT), rng); // палатка — после всех
    placeBuildingsOnEnter(s, HOME, ctx);
    for (const [ty, o] of want) expect(leaveOrder(s, ty), BUILDING_TYPES[ty]).toEqual(o);
    expect(ctx.rng).toEqual(rng);
  });
});
