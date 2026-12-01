// Сверка порта с записями эталона куска Б2 и концом партии (stages/12-missions/out/scenarios.md, «Сверка порта»):
// сохранение эталона «до» (work/12-missions/scenarios/<id>/*.tsg) → те же действия портом (missions=original, realm=original,
// остальное — заглушки) → обработчик миссий против памяти оригинала в тех же точках срезов out/records/<id>.json:
//   mhInside — после входа (Start), покадрово frames.rows — от кадра исхода до развязки (endDelay, finished, complete, active),
//   mhAtOutcome — кадр перед развязкой, mhAfterExit — после выхода на Realm; ownersAfter — владельцы 44 провинций.
// Миссия в срезе: [день, complete, active, initialized, timeIsActive, endDelay, finished, firstTime]; таймер: [день, missionNo,
// fired, armed, landingsLeft]. Подмостки консоли эталона `win` / `killtribe N` повторены тестом (как в missions-province).
// Конец партии: defeat-aztec (killed.tsg → сутки → GAME OVER AZTEC на 518069), defeat-spain (before.tsg с правкой →
// GAME OVER SPAIN в первом кадре), after-win (L6-pre.tsg → сутки → YOU WIN на 1519/15/14; высадок после нет).
// Нет файлов work/ — тесты пропускаются (срезы в git, сохранения — нет).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseTextFile } from '@loaders/formats/rsa4096.ts';
import {
  PROVINCE_FRAME_US, formatDay, loadGame, menOf, resolveModules, stepInPlace,
  type Command, type GameEvent, type GameState, type World,
} from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { M, landingsLeft, liveMission, timer } from '../src/missions/index.ts';
import { gameFile, readAbs, workDir } from './lib/data.ts';
import { gridFor, moveCtx, transferTribe } from '../src/combat/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { selap } from './lib/missions.ts';

const P = selap();
const RECORDS = resolve(dirname(fileURLToPath(import.meta.url)), '../../stages/12-missions/out/records');
const SCEN = join(workDir(), '12-missions/scenarios');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>;
const record = (id: string): Rec => JSON.parse(readFileSync(join(RECORDS, `${id}.json`), 'utf8')) as Rec;
const tsg = (id: string, f: string) => join(SCEN, id, f);
const have = (id: string, f: string) => existsSync(tsg(id, f));
const load = (id: string, f: string): GameState => loadGame(readAbs(tsg(id, f)));

const world: World = { terrain: () => null, gameText: p => parseTextFile(gameFile(p)).data };
const MODS = 'missions=original,realm=original';
const tick = (s: GameState, commands: Command[] = [], dtUs = 0): GameEvent[] =>
  stepInPlace(s, { dtUs, commands }, resolveModules(MODS, REGISTRY), P, world);
const frame = (s: GameState) => tick(s, [], PROVINCE_FRAME_US);
const enter = (s: GameState, p: number) => tick(s, [{ type: 'enterProvince', province: p }]);
const leave = (s: GameState) => tick(s, [{ type: 'leaveProvince' }]);
/** Сутки Realm: пуск и ровно мс_на_сутки (если игрок не в провинции). */
const day = (s: GameState) => { tick(s, [{ type: 'resume' }]); return tick(s, [], s.save.game.realm.msPerDay * 1000); }; // число: мкс в мс
const prov = (s: GameState, i: number) => s.save.game.realm.provinces.items[i];

/** Обработчик порта в формате среза. */
function mh(s: GameState) {
  const h = s.save.game.missions;
  return {
    cur: h.day,
    missions: h.missions.map((m, i) => {
      const l = liveMission(s, P, i + 1);
      return [m.day, m.flags[0], m.flags[1], m.flags[2], m.flags[3], l.endDelay, l.finished ? 1 : 0, m.flags[4]];
    }),
    timers: h.timers.map((t, k) => [t.day, ...t.flags, t.extra.length ? landingsLeft(timer(s, k)) : null]),
    spainEntered: s.save.game.realm.unk838,
  };
}
const owners = (s: GameState) => s.save.game.realm.provinces.items.map(p => p.owner);

/** Подмостки `killtribe N` (N = 'all' — все, кроме игрока): HP 0. */
function killtribe(s: GameState, i: number, n: number | 'all'): void {
  prov(s, i).men.forEach((l, t) => { if (n === 'all' ? t !== s.save.game.playerTribe : t === n) for (const m of menOf(l)) m.cur[0] = 0; });
}
/** Подмостки `win` — только здания (обработчику миссий хватает): здания чужих — игроку. Людей переводит winPeople (ниже). */
function win(s: GameState, i: number): void {
  for (const b of prov(s, i).buildings) if (b.tribe !== s.save.game.playerTribe) b.tribe = s.save.game.playerTribe;
}

const TRIBES_ALL = 11, ITEMS_TRIBE = 9; // число: племена 0…10; 9 — предметы на земле (консоль `win` их не трогает)
const ALLIED = 5; // число: relation «союз» (cTribe +8)
/** Консоль провинции `win` (cProvinceShell, 0x81f3108…0x81f3199) 📖: для каждого племени t = 0…10, кроме игрока и 9, если t
 *  не знакомо игроку или знакомо и не союзник (relation[t] ≠ 5), — Province_TransferTribe(prov, t, игрок, 1) (`pushw $0x1`
 *  0x81f316e, вызов 0x81f318c): люди t → игроку с распадом отрядов и понижением «до упора», здания t → игроку. Провинция
 *  открыта (игрок внутри) — у порта это код модуля боя (combat/capture.ts transferTribe над картой провинции). */
async function winPeople(s: GameState, i: number): Promise<void> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, i).province));
  const terrain = (k: number) => provinceTerrain(res, prov(s, k));
  const c = moveCtx(s, i, gridFor(s, i, terrain)!, { params: P, rng: s.rng.main, emit: () => {}, dispatch: () => {}, terrain } as never);
  const g = s.save.game, pl = g.playerTribe, rel = g.tribes[pl].relation;
  for (let t = 0; t < TRIBES_ALL; t++) {
    if (t === pl || t === ITEMS_TRIBE) continue;
    if ((rel[t] ?? 0) !== 0 && rel[t] === ALLIED) continue; // знаком и союзник (Tribe_IsKnown 0x815a1b0, +8 + t·4)
    transferTribe(c, t, pl, true);
  }
}

/** Состояния миссии n покадрово от кадра исхода до развязки (finished) — без повторов подряд. Срез снят опросом памяти
 *  (номера кадров с пропусками и повторами), поэтому сравнивается последовательность различных состояний, а число кадров —
 *  с outcomeFrame − (первый кадр с исходом) записи. */
const dedup = (a: number[][]) => a.filter((x, i) => i === 0 || JSON.stringify(x) !== JSON.stringify(a[i - 1]));
function portToResult(s: GameState, n: number): { seq: number[][]; frames: number; before: ReturnType<typeof mh> } {
  const seq: number[][] = [mh(s).missions[n - 1]];
  let frames = 0, before = mh(s);
  while (seq[seq.length - 1][6] !== 1 && frames < 2 * P.MISSION_END_SHOW_DELAY) { // число: предел
    before = mh(s);
    frame(s); frames++; seq.push(mh(s).missions[n - 1]);
  }
  return { seq: dedup(seq), frames, before };
}
function recToResult(rec: Rec): { seq: number[][]; frames: number } {
  const rows = rec.frames.rows as [number, number[]][];
  const i0 = rows.findIndex(r => r[1][1] !== 0), i1 = rows.findIndex(r => r[1][6] === 1 && r[1][1] !== 0);
  return { seq: dedup(rows.slice(i0, i1 + 1).map(r => r[1])), frames: rec.outcomeFrame - rows[i0][0] };
}
/** Люди отряда у ворот (enterPositions) — в списки провинции: в эталоне они входят в первых кадрах (cProvince::Do); в порте
 *  на заглушке боя ворота не опустошает никто (подмостки теста; scenarios.md «Сверка порта», Д-Д-1). */
function walkIn(s: GameState, i: number): void {
  for (const e of prov(s, i).enterPositions) {
    for (const g of e.men.groups) prov(s, i).men[g.leader.tribe].groups.push(g);
    for (const m of e.men.singles) prov(s, i).men[m.tribe].singles.push(m);
    e.men = { groups: [], singles: [] };
  }
}

const B2 = [
  { id: 'enter-19-win', target: 19, n: M.mountainVillage, act: (s: GameState) => win(s, 19) },
  { id: 'enter-23-win', target: 23, n: M.vampire, act: (s: GameState) => { killtribe(s, 23, 'all'); win(s, 23); } },
  { id: 'enter-11-fail', target: 11, n: M.twoRings, act: (s: GameState) => killtribe(s, 11, 0) },
] as const;

describe('вход отрядом в провинцию миссии: обработчик против памяти эталона (Б2: С12, С13, С14)', () => {
  for (const c of B2) {
    it.skipIf(!have(c.id, 'arrived.tsg'))(`${c.id}: вход → mhInside; исход → покадрово до развязки; выход → mhAfterExit, владельцы`, () => {
      const rec = record(c.id);
      const s = load(c.id, 'arrived.tsg');
      expect(mh(s)).toEqual(rec.mhBefore);
      walkIn(s, c.target);
      enter(s, c.target);
      expect(s.screen.kind).toBe('province');
      expect(mh(s)).toEqual(rec.mhInside);
      frame(s);
      expect(mh(s)).toEqual(rec.mhInside); // до команды консоли исхода нет
      c.act(s);
      frame(s); // кадр исхода
      const mine = portToResult(s, c.n), theirs = recToResult(rec);
      expect(mine.seq).toEqual(theirs.seq); // endDelay 25 … 0, затем Finish: active 0, finished 1
      expect(mine.frames).toBe(theirs.frames); // 26 кадров ✅
      expect(mine.before).toEqual(rec.mhAtOutcome); // кадр перед развязкой: endDelay 0, весь обработчик
      leave(s);
      expect(mh(s)).toEqual(rec.mhAfterExit);
      expect(owners(s)).toEqual(rec.ownersAfter);
    });
  }
});

/** Срез этапа 41 (stages/41-verify-tails/src/part_a.py slice-win): люди провинции при входе и в кадре исхода — списки племён
 *  (номера отрядов и одиночек по порядку) и люди [племя, каста, жив]. */
const REC41 = resolve(dirname(fileURLToPath(import.meta.url)), '../../stages/41-verify-tails/out/records-a');
type Snap = { lists: Record<string, { groups: number[][]; singles: number[] }>; men: Record<string, number[]> };
function snapOf(s: GameState, i: number): Snap {
  const lists: Snap['lists'] = {}, men: Snap['men'] = {};
  prov(s, i).men.forEach((l, t) => {
    const all = menOf(l);
    if (!all.length) return;
    lists[t] = { groups: l.groups.map(gr => [gr.leader.index, ...gr.members.map(m => m.index)]), singles: l.singles.map(m => m.index) };
    for (const m of all) men[m.index] = [m.tribe, m.caste, m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 ? 1 : 0]; // число: doing 2, 10 — мёртв, призрак
  });
  return { lists, men };
}

describe('консольное `win`: люди против памяти эталона (этап 41, кр. 10; С12 enter-19-win, С13 enter-23-win)', () => {
  for (const c of B2.slice(0, 2)) {
    it.skipIf(!have(c.id, 'arrived.tsg'))(`${c.id}: вход — люди = кадру 1 эталона; \`win\` (TransferTribe(…, 1)) → кадр исхода — списки и люди = эталону`, async () => {
      const rec = JSON.parse(readFileSync(join(REC41, `win-${c.id}.json`), 'utf8')) as { enter: Snap; outcome: Snap };
      const s = load(c.id, 'arrived.tsg');
      // эталон arrived.tsg не загружал (сеанс шёл дальше из памяти) — члены отрядов в порядке памяти = файла; loadGame же
      // переворачивает их, как cManList::Load (core/save/normalize.ts, Д-1) — вернуть порядок памяти
      for (const l of prov(s, c.target).men) for (const gr of l.groups) gr.members.reverse();
      walkIn(s, c.target);
      enter(s, c.target);
      expect(snapOf(s, c.target).men).toEqual(rec.enter.men);
      expect(snapOf(s, c.target).lists).toEqual(rec.enter.lists);
      frame(s);
      if (c.id === 'enter-23-win') killtribe(s, c.target, 'all');
      win(s, c.target);
      await winPeople(s, c.target);
      frame(s);
      portToResult(s, c.n);
      const got = snapOf(s, c.target);
      // С13: у эталона `killtribe all` (ManList_KillAll — Man_Die) роняет предмет убитого (№350, племя 9 — scenarios.md этапа 28,
      // «сдвиг предметов М5»); подмостки теста только обнуляют здоровье — предметы на земле (племя 9) здесь не сверяются
      const noItems = <T,>(o: Record<string, T>, f: (k: string, v: T) => boolean) => Object.fromEntries(Object.entries(o).filter(([k, v]) => f(k, v)));
      const want = c.id === 'enter-23-win'
        ? { men: noItems(rec.outcome.men, (_k, v) => v[0] !== ITEMS_TRIBE), lists: noItems(rec.outcome.lists, k => +k !== ITEMS_TRIBE) }
        : rec.outcome;
      const mine = c.id === 'enter-23-win'
        ? { men: noItems(got.men, (_k, v) => v[0] !== ITEMS_TRIBE), lists: noItems(got.lists, k => +k !== ITEMS_TRIBE) }
        : got;
      expect(mine.men).toEqual(want.men);
      expect(mine.lists).toEqual(want.lists);
    }, 120_000);
  }
});

/** Сутки, пока партия не окажется в провинции (вход по требованию миссии) — не больше n суток. */
function daysUntilProvince(s: GameState, n: number): GameEvent[] {
  const all: GameEvent[] = [];
  for (let i = 0; i < n && s.screen.kind !== 'province'; i++) all.push(...day(s));
  return all;
}
const alive = (s: GameState, i: number, t: number) => menOf(prov(s, i).men[t]).filter(m => m.cur[0] > 0 && m.doing !== 10).length; // число: призрак

describe('миссия 3 с сохранения own.tsg (С2 m3-scroll, С15 m3-win): сутки → брифинг → автовход в 28', () => {
  const M3_DAYS = 45; // число: предел суток (брифинг через 40)
  it.skipIf(!have('m3-scroll', 'own.tsg'))('m3-scroll: автовход в день брифинга, 39 человек Teotitlan; выход без исхода → провал, М4 = день + 10 лет', () => {
    const rec = record('m3-scroll');
    const s = load('m3-scroll', 'own.tsg');
    const ev = daysUntilProvince(s, M3_DAYS);
    expect(s.screen).toMatchObject({ kind: 'province', province: 28 }); // число: провинция 28
    expect(ev.filter(e => e.type === 'missionInfo').map(e => (e as { text: string }).text)).toContain('mission03_text_s0');
    expect(mh(s)).toEqual(rec.mhInside);
    expect(alive(s, 28, 5)).toBe(39); // число: 38 + вор ✅ «Put 38 man»
    leave(s);
    expect(mh(s)).toEqual(rec.mhAfterExit);
  });
  it.skipIf(!have('m3-win', 'own.tsg'))('m3-win: killtribe 5 → исход покадрово; выход → Dragon0 = день брифинга + 10 лет (mhAfterExit)', () => {
    const rec = record('m3-win');
    const s = load('m3-win', 'own.tsg');
    daysUntilProvince(s, M3_DAYS);
    expect(mh(s)).toEqual(rec.mhInside);
    frame(s);
    killtribe(s, 28, 5); // число: Teotitlan
    frame(s);
    const mine = portToResult(s, M.scroll), theirs = recToResult(rec);
    expect(mine.seq).toEqual(theirs.seq);
    expect(mine.frames).toBe(theirs.frames);
    expect(mine.before).toEqual(rec.mhAtOutcome);
    leave(s);
    expect(mh(s)).toEqual(rec.mhAfterExit);
    expect(owners(s)).toEqual(rec.ownersAfter);
  });
  it.skipIf(!have('enter-23', 'own.tsg'))('enter-23 (подмостки владения): вход в 23 → mhInside; выход → провал М5 (mhAfterExit)', () => {
    const rec = record('enter-23');
    const s = load('enter-23', 'own.tsg');
    enter(s, 23);
    expect(mh(s)).toEqual(rec.mhInside);
    leave(s);
    expect(mh(s)).toEqual(rec.mhAfterExit);
  });
});

/** Сутки (с модулями mods), пока партия идёт; возврат — событие исхода и дата Realm в его момент. */
function untilOutcome(s: GameState, mods: string, n: number): { ev: GameEvent | undefined; day: number } {
  const t = (cmds: Command[], dt: number) => stepInPlace(s, { dtUs: dt, commands: cmds }, resolveModules(mods, REGISTRY), P, world);
  let ev: GameEvent | undefined;
  ev = t([{ type: 'resume' }], 0).find(e => e.type === 'outcome');
  for (let i = 0; i < n && !ev; i++) ev = t([], s.save.game.realm.msPerDay * 1000).find(e => e.type === 'outcome'); // число: мкс в мс
  return { ev, day: s.save.game.realm.day };
}

describe('конец партии против записей (С10 defeat-aztec, С16 defeat-spain, С17 after-win)', () => {
  it.skipIf(!have('defeat-aztec', 'killed.tsg'))('defeat-aztec: в 25 никого → через 10 суток 25 нейтралам → GAME OVER (AZTEC), код 1, на 1419/07/15', () => {
    const rec = record('defeat-aztec');
    const s = load('defeat-aztec', 'killed.tsg');
    const { ev, day: d } = untilOutcome(s, `${MODS},economy=original`, 20); // число: предел суток
    expect(ev).toMatchObject({ type: 'outcome', result: 'lost', code: 1 }); // число: AZTEC
    expect(d).toBe(rec.gameEnd);
    expect(prov(s, 25).owner).toBe(7); // число: «You have lost the Halls of Freedom» — нейтралам
  });
  it.skipIf(!have('defeat-spain', 'before.tsg'))('defeat-spain: 25 испанцам (правка .tsg) → в первом кадре GAME OVER (SPAIN), код 0', () => {
    const rec = record('defeat-spain');
    const s = load('defeat-spain', 'before.tsg');
    expect(owners(s)).toEqual(rec.ownersEnd);
    const { ev, day: d } = untilOutcome(s, MODS, 0);
    expect(ev).toMatchObject({ type: 'outcome', result: 'lost', code: 0 }); // число: SPAIN
    expect(d).toBe(rec.gameEnd);
    expect(mh(s)).toEqual({ ...rec.mhEnd, cur: s.save.game.missions.day }); // обработчик не тронут
  });
  it.skipIf(!have('after-win', 'before.tsg'))('after-win: L6-pre → 6-я высадка → YOU WIN (код 2) на 1519/15/14; дальше партия стоит — высадок 7–8 нет', () => {
    const rec = record('after-win');
    const s = load('after-win', 'before.tsg');
    const { ev, day: d } = untilOutcome(s, MODS, 10); // число: предел суток
    expect(ev).toMatchObject({ type: 'outcome', result: 'won', code: 2 }); // число: YOU WIN
    expect(formatDay(d)).toBe(rec.winDay);
    expect(s.save.game.realm.unk838).toBe(2 * P.SPAIN_UNITS_BY_PROV);
    const left = mh(s).timers.map(t => t[4]);
    const ev2 = untilOutcome(s, MODS, 400).ev; // число: суток больше, чем до 7-й высадки (D+270)
    expect(ev2).toBeUndefined();
    expect(s.save.game.realm.day).toBe(d); // сутки не идут
    expect(mh(s).timers.map(t => t[4])).toEqual(left);
  });
});
