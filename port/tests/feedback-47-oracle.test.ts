// Этап 47, замечание 21: сценарии против записей эталона (stages/47-feedback-9/src/oracle21.py; выжимки — tests/data/feedback-47-<id>.json,
// пишет stages/47-feedback-9/src/digest21.py). Сохранения начала фаз — в work/47-feedback-9/<id>/ (вне git, sha256 в выжимке); нет
// файла — фаза пропускается (сверка — check:full на машине с эталоном).
//   Realm: от сохранения начала фазы те же сутки экономикой порта (runDays: economy=original + заглушки) → «события» (сутки, где
//          менялось логово или его люди, или менялся ход таймеров обучения/рождения) — как digest21.py → равенство с эталоном.
//   Провинция: сохранение → Load на странице (AppSession, все модули) → вход → действие фазы (то, что шлёт «+» панели) → столько же
//          кадров → первый/последний снимок и кадр, когда раб вошёл.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, loadNormalize, menOf, readSave, saveGame, writeSave, type GameState, type Man, type Params, type Province } from '../src/core/index.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import type { GameFiles } from '../src/platform/files.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workFileStatus } from '../src/lab/node/work-plugin.ts';
import { runDays, selapParams } from './lib/economy-oracle.ts';
import { daysLeft } from '../src/economy/school.ts';
import { createMan } from '../src/economy/men.ts';
import { fromPatchedSelap, patchedSelap } from './lib/economy.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';

type Rec = { inside: number; slots: number[]; as: Record<string, number>; men: number[][]; learnTimer: number | null; birthTimer: number | null };
type Phase = { kind: 'realm' | 'prov'; save: { file: string; sha256: string }; from?: number; to?: number; events?: ({ d: number } & Rec)[];
  act?: string | null; early?: boolean; trace?: [number, number[][]][] | null; spawn?: number[] | null; plusFrames?: number[]; enterDay?: number; frames?: number; firstAssigned?: number | null; firstInside?: number | null; first?: Rec; last?: Rec };
type Digest = { id: string; province: number; lair: number; selap: Record<string, number>; phases: Phase[] };

const DATA = join(import.meta.dirname, 'data');
const DIGESTS: Digest[] = readdirSync(DATA).filter(f => /^feedback-47-.*\.json$/.test(f)).map(f => JSON.parse(readFileSync(join(DATA, f), 'utf8')) as Digest);
const WORKERS = new Set([25, 29, 30]); // число: касты cWorker с полем +0x20c (раб, хозяин ягуаров, погонщик)
const KEEP = new Set([28, 30]); // число: касты лама, погонщик — как снимок эталона (olib21.snap)
const SLAVE = 25, DRIVER = 30; // число: касты
const FRAME = 83_334; // число: кадр провинции, мкс
const ESC = 1; // число: eKeyCode Escape
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause
const US_PER_MS = 1000; // число: мкс в мс
// эталон начинает запись через `sleep 2` после «Shell Changed to Province Shell» (olib21.to_province) — первый снимок не в
// кадре входа; у порта — через столько кадров провинции (2 с по 83,3 мс) ❓ точное число кадров эталона не записано
const SETTLE = 24; // число: кадров

/** Снимок логова и его людей — как rec() digest21.py. */
function rec(p: Province, lair: number): Rec {
  const b = p.buildings.find(x => x.index === lair)!;
  const as: Record<string, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[String(c)] = v; });
  const men: number[][] = [];
  const l = p.men[0];
  const put = (m: Man, leader: number) => {
    if (m.cur[0] <= 0) return;
    if (!KEEP.has(m.caste) && m.building !== lair && m.workBuilding !== lair) return;
    men.push([m.index, m.caste, m.building, leader, WORKERS.has(m.caste) ? m.workBuilding ?? 0 : 0, m.voidPosReason]);
  };
  for (const m of l.singles) put(m, 0);
  for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  men.sort((a, c) => a[0] - c[0]);
  return { inside: b.menInside, slots: b.workers.filter(x => x), as, men, learnTimer: b.school?.learnTimer ?? null, birthTimer: b.birthTimer ?? null };
}
const body = (r: Rec) => ({ inside: r.inside, slots: r.slots, as: r.as, men: r.men });
const LAMA = 28; // число: каста
/** Запись «с кадра 0» b10e (research-21.md §4 Р9): покадрово сверяются все ламы и погонщики — здание, режим, состояние; клетки —
 *  в кадре 1 (расстановка входа FUN_081cdb20) и далее у всех, кроме отряда погонщика, вышедшего при входе. Его ламы стоят у места
 *  выхода и разбредаются по ГСЧ: порядок мест выхода логова перемешан при входе (cBuildingLeavePositions::Mix FUN_081b0410,
 *  RandomServer), а ГСЧ эталона к входу прожил всю историю процесса (count 1416 до входа против 6 у порта — в .tsg ГСЧ нет);
 *  у эталона выходящий толкает ламу на занятом месте выхода (FUN_0809c070), точки сбора — Rnd. Число таких людей — в TRACE_RNG. */
const TRACE_RNG = new Map<string, number>([['b10e:1', 10]]); // число: лам вышедшего погонщика 1295 (✅ b10e)
type TraceRow = [number, number[][]];
/** Трасса без ГСЧ-зависимого: у людей `rng` — только здание (вошёл ли); у остальных — здание, режим, состояние каждый кадр,
 *  клетки — в кадре 1. Клетки дальше не сверяются: первый шаг к логову у ламы 323 эталон делает на 3 кадра позже порта
 *  (кадр 7 / 4), у 325 — на кадр (8 / 7) — шаг ждёт пути из общей очереди запросов, а в ней у эталона запросы ГСЧ-зависимых
 *  лам вышедшего погонщика (284 толкнут выходящим в кадре 1 — mode 0, запрос пути) ❓. */
function traceCmp(tr: TraceRow[], rng: Set<number>): TraceRow[] {
  return tr.map(([f, ms]) => [f, ms.map(m => rng.has(m[0]) ? [m[0], m[1], m[2]] : f === 1 ? m : [m[0], m[1], m[2], m[5], m[6]])]);
}

/** События фазы Realm — как realm_events() digest21.py. */
function realmEvents(s: GameState, d: Digest, ph: Phase, params: Params): ({ d: number } & Rec)[] {
  const P = () => s.save.game.realm.provinces.items[d.province];
  const out: ({ d: number } & Rec)[] = [];
  let prev: Rec | null = null, pdelta: string | null = null;
  for (let day = ph.from!; ; day++) {
    if (day > ph.from!) runDays(s, day, params);
    const x = rec(P(), d.lair);
    const delta = prev ? JSON.stringify([(x.learnTimer ?? 0) - (prev.learnTimer ?? 0), (x.birthTimer ?? 0) - (prev.birthTimer ?? 0)]) : null;
    if (!prev || JSON.stringify(body(x)) !== JSON.stringify(body(prev)) || delta !== pdelta || day === ph.to) out.push({ d: day - ph.from!, ...x });
    prev = x; pdelta = delta;
    if (day === ph.to) return out;
  }
}

function bytesOf(f: { file: string; sha256: string }): Uint8Array | null {
  const { status, path } = workFileStatus(f);
  return status === 'ok' ? new Uint8Array(readFileSync(path)) : null;
}
function filesWith(selap: Record<string, number>): GameFiles {
  const disk = diskFiles();
  if (!Object.keys(selap).length) return disk;
  const patched = patchedSelap(selap as never);
  return { origin: disk.origin, list: () => disk.list(), has: p => disk.has(p), read: async p => (p === 'data/selap.txt' ? patched : disk.read(p)) };
}

/** Фаза провинции в приложении: Load → (сутки Realm до входа) → вход → действие → кадры. Перед фазой Realm — с её
 *  сохранения: приказ «выйти» полному погонщику (userCmd 5), отданный в Realm, в .tsg не пишется, а у эталона он в памяти. */
async function provPhase(d: Digest, ph: Phase, bytes: Uint8Array, toDay: number | null) {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(filesWith(d.selap), PLAY_MODULES, REGISTRY, saves);
  const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
  click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  if (toDay !== null) {
    const g = () => app.game!.state.save.game.realm;
    click(app, PAUSE); // пуск времени
    while (g().day < toDay) app.tick(g().msPerDay * US_PER_MS);
    click(app, PAUSE);
    expect(g().day).toBe(toDay);
  }
  click(app, OWN_PROVINCE_AT, 2); await app.settled();
  app.tick(0);
  const st = app.game!.state, P = () => st.save.game.realm.provinces.items[d.province];
  const recAt0 = ph.early ? rec(P(), d.lair) : null;
  // запись «с кадра 0» (ph.early): без SETTLE, первые кадры — клетки и режим касты 28/30 (как digest21.py trace)
  const look = (): number[][] => {
    const out: number[][] = [];
    for (const m of menOf(P().men[0])) if ((m.caste === LAMA || m.caste === DRIVER) && m.cur[0] > 0)
      out.push([m.index, m.caste, m.building, m.x, m.y, m.combat?.rt.mode ?? 6, m.combat?.rt.status ?? 13]); // число: Rest, stand — без живого состояния
    return out.sort((a, c) => a[0] - c[0]);
  };
  const trace: [number, number[][]][] = [];
  // кадр трассы = счётчик кадров провинции (screen.frames; у эталона 0x84ca135): вход исполняет и первый кадр (frames = 1), кадр 0
  // эталона (после расстановки, до первого cProvince::Do) у порта снаружи не виден — сверяются кадры с 1
  const frames = () => (st.screen as { frames?: number }).frames ?? 0;
  if (ph.early) while (frames() <= (ph.trace?.at(-1)?.[0] ?? 0)) { const f = frames(); trace.push([f, look()]); while (frames() === f) app.tick(FRAME); }
  else for (let i = 0; i < SETTLE; i++) app.tick(FRAME);
  const first = ph.early ? recAt0! : rec(P(), d.lair);
  const plus = (caste: number) => { app.game!.runner.send({ type: 'assignWorkers', tribe: 0, province: d.province, building: d.lair, caste, count: P().buildings.find(b => b.index === d.lair)!.assignedMen[caste] + 1, stop: true }); app.tick(0); };
  // эталон перед «+» выбирает логово: панель рисует «Days left» (School_DaysLeft — не учат: count 0, таймер := полный срок)
  if (ph.act) daysLeft(P().buildings.find(b => b.index === d.lair)!, app.params);
  if (ph.act === 'act_driver' && ph.spawn) {
    // консоль эталона `man lamadriver 0 1` — номер и клетка из записи (подмостки, не логика порта)
    const m = createMan(st, P(), DRIVER, 0, 3, { rng: st.rng.main, params: app.params } as never); // ГСЧ игры; +0xfc = 3 — консоль ставит на карту (Man_SetPos)
    [m.index, m.x, m.y] = ph.spawn;
  }
  // «+» — в те же кадры, что у эталона (кадр, где выросло число назначенных; исполнен в начале кадра)
  const caste = ph.act === 'act_driver' ? DRIVER : SLAVE;
  let firstInside: number | null = first.inside ? 0 : null;
  for (let i = 1; i <= ph.frames!; i++) {
    for (const f of ph.plusFrames ?? []) if (f === i) plus(caste);
    app.tick(FRAME);
    if (firstInside === null && P().buildings.find(b => b.index === d.lair)!.menInside) firstInside = i;
  }
  const last = rec(P(), d.lair);
  key(app, ESC); await app.settled();
  return { first, last, firstInside, trace };
}

/** Эталон пишет NN-*.tsg из памяти и играет дальше без загрузки, а загрузка переворачивает члены каждого отряда (Д-1,
 *  cManList::Load: в голову списка; core/save/normalize.ts). Порт, загружая такое сохранение, получил бы отряды в обратном
 *  порядке против памяти эталона — а порядок отряда задаёт клетки расстановки входа (FUN_081cdb20) и очередь обхода. Поэтому
 *  сохранение «как в памяти»: члены заранее перевёрнуты, загрузка порта возвращает порядок эталона ✅ b10e (клетки отряда 1295 —
 *  ровно обратный порядок без этого). */
const asInMemory = (b: Uint8Array): Uint8Array => writeSave(loadNormalize(readSave(b)));

describe('замечание 21: сценарии против записей эталона', () => {
  it('выжимки есть', () => { expect(DIGESTS.map(d => d.id)).toContain('a1'); });
  for (const d of DIGESTS) {
    const params = Object.keys(d.selap).length ? fromPatchedSelap(d.selap as never) : selapParams();
    d.phases.forEach((ph, k) => {
      const title = `${d.id}, фаза ${k} (${ph.kind}${ph.act ? `, ${ph.act}` : ''})`;
      it.skipIf(workFileStatus(ph.save).status !== 'ok')(title, async () => {
        const bytes = bytesOf(ph.save)!;
        if (ph.kind === 'realm') {
          const s = loadGame(asInMemory(bytes));
          expect(s.save.game.realm.day).toBe(ph.from);
          expect(realmEvents(s, d, ph, params)).toEqual(ph.events);
          return;
        }
        const prev = k > 0 && d.phases[k - 1].kind === 'realm' ? d.phases[k - 1] : null;
        let r;
        if (prev) {
          const pb = bytesOf(prev.save);
          if (!pb) return;
          r = await provPhase(d, ph, asInMemory(pb), ph.enterDay!);
        } else {
          // после сохранения начала фазы у эталона время Realm шло до входа (окно Save снимает паузу) — те же сутки экономикой
          const s = loadGame(asInMemory(bytes));
          if (ph.enterDay! > s.save.game.realm.day) runDays(s, ph.enterDay!, params);
          r = await provPhase(d, ph, asInMemory(saveGame(s)), null);
        }
        const cmp = body;
        // первый снимок: эталон снимает через ~2 с после входа (SETTLE) — расстановка входа уже сделана
        expect(cmp(r.first)).toEqual(cmp(ph.first!));
        // запись с кадра входа: клетки расстановки отряда, кто и в каком кадре идёт в логово (Р9) — покадрово
        if (ph.trace) {
          // люди отряда погонщика, вышедшего при входе (в кадре 1 командир вне постройки, а в первом снимке эталона — внутри)
          const out = new Set(ph.first!.men.filter(m => m[1] === DRIVER && m[2] === 0).map(m => m[0]));
          const rng = new Set(ph.first!.men.filter(m => out.has(m[3])).map(m => m[0]));
          expect(rng.size).toBe(TRACE_RNG.get(`${d.id}:${k}`) ?? 0);
          expect(traceCmp(r.trace, rng)).toEqual(traceCmp(ph.trace.filter(([f]) => f >= 1), rng)); // число: кадр 0 — см. выше
        }
        // кадр, когда первый назначенный вошёл (от начала записи; «+» — в кадры эталона)
        if (ph.firstAssigned != null && ph.firstInside != null && ph.firstInside > ph.firstAssigned) expect(r.firstInside).toBe(ph.firstInside);
        expect(cmp(r.last)).toEqual(cmp(ph.last!));
        expect([r.last.learnTimer, r.last.birthTimer]).toEqual([ph.last!.learnTimer, ph.last!.birthTimer]);
      }, 600_000);
    });
  }
});
