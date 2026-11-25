// Сценарии цикла Wonderbow (Hall of Wonders, cBld_Armourer::vslot12 0x827ec70) против эталона — этап 23.
// «До» собирает ПОРТ из сохранения эталона a4-s3 (оружейная 921 поставлена консолью эталона `building armoury` готовой —
// этап 14, frames_buildings.py create a4-s3): назначение рабов — функция экономики assign (как стрелка панели / команда
// assignWorkers), остальное — подмостки (правка полей, у игрока команды нет) — сказано у сценария. Эталон грузит «до»
// (stages/23-mechanics/src/wonderbow/oracle.py), пускает время Realm, сохраняет вехи t1…tN и в конце снимает панель
// оружейной. Порт идёт по тем же суткам и сравнивается срезом экономики этапа 7 + поля оружейной (Building.armoury).
// Записи — work/23-mechanics/wonderbow/<id>/ (манифест stages/23-mechanics/out/manifest-wonderbow.sha256).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadGame, menOf, saveGame, readSave, type GameState, type Man, type Params, type SaveData } from '../../src/core/index.ts';
import { assign, putInBuilding, unassign, ARM, C, R, producedOf } from '../../src/economy/index.ts';
import { workDir } from './data.ts';
import {
  compareEconomy, food0Candidates, newbornsSeen, playerProvinces, provinceMen, runDaysWithBirths, selapParams, type Seen,
} from './economy-oracle.ts';

export const WB_DIR = (id = ''): string => join(workDir(), '23-mechanics/wonderbow', id);
export const WB_SOURCE = '14-panels/a4/saves/a4-s3/X.tsg'; // сохранение эталона с готовой оружейной 921 (этап 14)
export const WB_RECREATE = 'cd port && WB_RECREATE=1 npx vitest run tests/wonderbow-oracle.test.ts; python3 -I stages/23-mechanics/src/wonderbow/oracle.py all';
export const HOME = 25; // число: Halls of Freedom — провинция игрока
export const ARMOURER = 921; // число: хэндл оружейной в a4-s3 (консоль эталона)

export interface WbScenario {
  id: string;
  title: string;
  /** Сколько свободных рабов назначить (первые одиночки-рабы без работы по порядку списка). */
  slaves: number;
  /** Сколько из назначенных поставить внутрь здания (подмостки: как будто дошли в открытой провинции). */
  inside?: number;
  /** woodUsed «до» (подмостки: поле +0x188). */
  woodUsed?: number;
  /** Убрать дерево провинции и снять работников лесопилок (подмостки + снятие с работы). */
  noWood?: boolean;
  /** Вехи — сутки от загрузки. */
  marks: number[];
}

export const WB_SCENARIOS: readonly WbScenario[] = [
  { id: 'wb-cycle', title: 'полный цикл: 10 рабов (2 внутри), 50 дерева → Wonderbow, 5 рабов гибнут; второй цикл', slaves: 10, inside: 2, marks: [2, 50, 100, 104, 120] }, // число: рабов, внутри, сутки вех (своё)
  { id: 'wb-nowood', title: 'нет дерева: 10 рабов, дерева в провинции 0, лесопилки сняты — цикл стоит', slaves: 10, noWood: true, marks: [2, 10, 30] }, // число: рабов, сутки вех (своё)
  { id: 'wb-short', title: 'рабов меньше рецепта: 3 раба, woodUsed 48 → дерево набрано, 3 гибнут, изделия нет — цикл стоит', slaves: 3, woodUsed: 48, marks: [7, 14, 30] }, // число: рабов, woodUsed, сутки вех (своё)
];

const bytes = (p: string): Uint8Array => { const b = readFileSync(p); return new Uint8Array(b.buffer, b.byteOffset, b.byteLength); };

/** «До» сценария: порт правит сохранение эталона a4-s3. */
export function wbBefore(sc: WbScenario, params: Params = selapParams()): GameState {
  const s = loadGame(bytes(join(workDir(), WB_SOURCE)));
  const p = s.save.game.realm.provinces.items[HOME];
  const b = p.buildings.find(x => x.index === ARMOURER);
  if (!b) throw new Error(`нет оружейной ${ARMOURER} в ${WB_SOURCE}`);
  const free = p.men[b.tribe].singles.filter(m => m.caste === C.Slave && !m.workBuilding && !m.building);
  const got: Man[] = [];
  for (const m of free) { if (got.length === sc.slaves) break; if (assign(p, m, b, params)) got.push(m); }
  if (got.length !== sc.slaves) throw new Error(`назначено ${got.length} из ${sc.slaves}`);
  for (const m of got.slice(got.length - (sc.inside ?? 0))) putInBuilding(b, m);
  if (sc.woodUsed !== undefined) b.armoury![ARM.woodUsed] = sc.woodUsed;
  if (sc.noWood) {
    for (const x of p.buildings) {
      x.stock[R.wood] = 0;
      if (producedOf(x) === R.wood) for (const m of [...p.men[x.tribe].singles]) if (m.workBuilding === x.index) unassign(p, m);
    }
    for (const l of p.men) for (const m of menOf(l)) m.cargo[R.wood] = 0;
  }
  return s;
}

/** Записать «до» всех сценариев (WB_RECREATE=1): work/23-mechanics/wonderbow/<id>/before.tsg. */
export function writeBefores(): string[] {
  return WB_SCENARIOS.map(sc => {
    const d = WB_DIR(sc.id);
    mkdirSync(d, { recursive: true });
    writeFileSync(join(d, 'before.tsg'), saveGame(wbBefore(sc)));
    writeFileSync(join(d, 'scenario.json'), JSON.stringify(sc, null, 1) + '\n');
    return join(d, 'before.tsg');
  });
}

/** meta.json эталона: вехи и числа панели оружейной (OCR в конце). */
export interface WbMeta {
  id: string;
  saves: { file: string; mark: number; ocrDay?: number }[];
  panel?: { nums: [number, number, string, string][]; png: string } | null;
  log?: string[];
  error?: string | null;
}
export const hasWb = (id: string): boolean => existsSync(join(WB_DIR(id), 'meta.json'));
export const wbMeta = (id: string): WbMeta => JSON.parse(readFileSync(join(WB_DIR(id), 'meta.json'), 'utf8')) as WbMeta;
export const wbSave = (id: string, f: string): SaveData => readSave(bytes(join(WB_DIR(id), f)));
export const wbFile = (id: string, f: string): Uint8Array => bytes(join(WB_DIR(id), f));

/** Поля оружейных провинций игрока: путь → [порт, эталон]. */
export function compareArmoury(port: SaveData, oracle: SaveData): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  for (const pi of playerProvinces(oracle)) {
    const a = port.game.realm.provinces.items[pi], o = oracle.game.realm.provinces.items[pi];
    for (const ob of o.buildings) {
      if (!ob.armoury) continue;
      const pb = a.buildings.find(x => x.index === ob.index);
      if (JSON.stringify(pb?.armoury) !== JSON.stringify(ob.armoury)) out[`.p${pi}.b${ob.index}.armoury`] = [pb?.armoury, ob.armoury];
      if (JSON.stringify(pb?.workers) !== JSON.stringify(ob.workers)) out[`.p${pi}.b${ob.index}.workers`] = [pb?.workers, ob.workers];
    }
  }
  return out;
}

/** Первое появление Wonderbow (каста 40) по номеру в записях эталона. */
export function wonderbowsSeen(afters: SaveData[]): Map<number, Seen> {
  const out = new Map<number, Seen>();
  for (const a of afters)
    for (const pi of playerProvinces(a))
      for (const m of provinceMen(a.game.realm.provinces.items[pi]))
        if (m.caste === C.Dragonkiller && !out.has(m.index)) out.set(m.index, { food: m.food, dir: m.dir, day: a.game.realm.day });
  return out;
}

/** Порт по суткам до toDay (runDaysWithBirths — новорождённым ГСЧ эталона); новому Wonderbow — направление и начальная
 *  сытость эталона (cMan::cMan: два Rnd, как у новорождённого — номер вызова ГСЧ у эталона не восстановить, scenarios.md
 *  этапа 7): сытость — первая совместимая с наблюдением (food0Candidates). Возвращает созданных портом Wonderbow. */
export function runDaysWb(s: GameState, toDay: number, seen: Map<number, Seen[]>, wb: Map<number, Seen>, params: Params,
  log: string[], at: Map<number, SaveData>): { index: number; day: number; food0: number }[] {
  const made: { index: number; day: number; food0: number }[] = [];
  const known = new Set<Man>();
  for (const p of s.save.game.realm.provinces.items) for (const m of provinceMen(p)) known.add(m);
  while (s.save.game.realm.day < toDay) {
    runDaysWithBirths(s, s.save.game.realm.day + 1, seen, params, log, at);
    const day = s.save.game.realm.day;
    for (const pi of playerProvinces(s.save))
      for (const m of provinceMen(s.save.game.realm.provinces.items[pi])) {
        if (known.has(m)) continue;
        known.add(m);
        if (m.caste !== C.Dragonkiller) continue;
        const o = wb.get(m.index);
        if (!o) { log.push(`порт сделал Wonderbow №${m.index} ${day}: у эталона такого нет`); continue; }
        m.dir = o.dir;
        m.food = food0Candidates(o, day, [params.CORNSTRENGTH, params.MEATSTRENGTH])[0] ?? m.food;
        made.push({ index: m.index, day, food0: m.food });
      }
  }
  return made;
}

export interface WbStep { file: string; day: number; diff: Record<string, [unknown, unknown]>; made: { index: number; day: number; food0: number }[] }

/** Сценарий: «до» эталона (= «до» порта) → вехи эталона → разница по каждой. */
export function runWb(id: string, params: Params = selapParams()): WbStep[] {
  const meta = wbMeta(id);
  const before = wbSave(id, 'before.tsg');
  const afters = meta.saves.map(sv => wbSave(id, sv.file));
  const seen = newbornsSeen(before, afters), wb = wonderbowsSeen(afters);
  const at = new Map(afters.map(a => [a.game.realm.day, a]));
  const s = loadGame(wbFile(id, 'before.tsg'));
  return afters.map((after, k) => {
    const log: string[] = [];
    const made = runDaysWb(s, after.game.realm.day, seen, wb, params, log, at);
    const diff = { ...compareEconomy(s.save, after), ...compareArmoury(s.save, after) };
    for (const l of log) diff[`!${l}`] = ['', ''];
    return { file: meta.saves[k].file, day: after.game.realm.day, diff, made };
  });
}

/** Люди касты в провинции (живые). */
export const aliveOf = (s: SaveData, caste: number): Man[] =>
  provinceMen(s.game.realm.provinces.items[HOME]).filter(m => m.caste === caste && m.cur[0] > 0 && m.doing !== 10); // число: doing 10 — призрак
