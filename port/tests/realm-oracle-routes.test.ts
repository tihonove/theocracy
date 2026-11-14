// Сверка походов Realm с эталоном (этап 10, критерии 3 и 7; stages/10-realm/out/scenarios.md «Походы и караваны»).
// Состояние «до» (R0/army.tsg — Load эталона) → команда порта (как кнопка Caravan Command Panel) → сутки Realm по одной
// (realm=original, economy=original — еда в пути берётся из складов провинции, а там живут люди; остальное — заглушки) →
// каждые сутки: отряды игрока против trace.jsonl эталона (город, провинция, выход, +0x48, +0x49, точка, люди, вместимость)
// и позиции на дорогах; на вехах tK.tsg / after.tsg — отряды целиком (команды, поля, склад, люди: сытость, HP, груз),
// запасы провинций, казна.
// Не сравниваются (объяснено в scenarios.md, «Сверка порта»): отряды ИИ (Yaxuna, этап 11 — у порта заглушка) и запасы
// провинции после первого новорождённого в ней (сытость новорождённого — ГСЧ RandomServer, который у эталона тратят кадры
// Realm и ИИ; экономика этапа 7 сверяет это отдельно — runDaysWithBirths).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseManifest } from '../src/platform/files.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { workFile } from './lib/data.ts';
import { BUILDING_TYPES, stepInPlace, type Command, type GameEvent, type GameState, type SaveData } from '../src/core/index.ts';
import { realmMods, selap, world } from './lib/realm.ts';
import { F } from '../src/realm/index.ts';
import {
  diff, flat, hasScen, portTraceView, provinceStock, records, roadUnits, runOracleDays, scenJson, scenLines, scenSave, scenState, show, traceView,
  tribeUnits, unitView, type TraceUnit,
} from './lib/realm-oracle.ts';

interface RouteRec {
  cmds: [number, number, number, string][];
  units: Record<string, { departDay: number; arrive: { day: number; town: number; exit: number }; townStops: { day: number; town: number }[]; unitGoneDay: number | null; daysInTransit: number }>;
  milestones: { file: string; day: number }[];
}
const R = records<RouteRec>('routes');
const SPEC = 'realm=original,economy=original';
const KIND: Record<string, Command['type']> = { wait: 'unitGo', enter: 'unitTent', attack: 'unitEnter' };
const PROVS = [19, 22, 25, 31]; // число: провинции маршрутов (25 — дом, 19/31/22 — цели)

/** Номера людей сохранения «до» — новорождённых (номер не встречался) после этого не сверяем запасы их провинции. */
const menIds = (s: SaveData): Set<number> => new Set(s.game.realm.provinces.items.flatMap(p => p.men.flatMap(flat)).map(m => m.index)
  .concat(s.game.realm.realmUnits.items.flatMap(u => flat(u.men)).map(m => m.index)));

interface Run { problems: string[]; days: number; checked: number; skipped: string[]; arrival: Map<number, number>; gone: Map<number, number> }

/** Прогнать сценарий маршрута и собрать расхождения. */
function replay(id: string, cmds: Command[], before: string, extra: { file: string; day: number }[] = [], prep?: (s: GameState) => void): Run {
  const s = scenState(id, before), b0 = scenSave(id, before), known = menIds(b0);
  prep?.(s);
  const trace = scenLines<{ day: number; units: TraceUnit[]; roadUnits: { road: number; unit: number; pos: number; dir: number }[] }>(id, 'trace.jsonl');
  const byDay = new Map(trace.map(t => [t.day, t]));
  const saves = new Map<number, string[]>();
  const add = (day: number, f: string) => saves.set(day, [...(saves.get(day) ?? []), f]);
  for (const m of R[id]?.milestones ?? []) add(m.day, m.file);
  for (const e of extra) add(e.day, e.file);
  const last = Math.max(...trace.map(t => t.day), ...saves.keys());
  const out: Run = { problems: [], days: 0, checked: 0, skipped: [], arrival: new Map(), gone: new Map() };
  const born = new Set<number>(); // провинции с новорождёнными
  const mineK = new Set(trace[0].units.filter(u => u.tribe === s.save.game.playerTribe).map(u => u.k));
  const onRoad = new Set<number>();
  runOracleDays(s, last, cmds, SPEC, day => {
    out.days++;
    for (const k of mineK) { // прибытие порта: первый день в городе после дороги
      const u = s.save.game.realm.realmUnits.items[k];
      if (u && !u.id) onRoad.add(k);
      else if (u && onRoad.has(k)) { out.arrival.set(k, day); onRoad.delete(k); }
    }
    const t = byDay.get(day);
    if (t) {
      const mine = t.roadUnits.filter(x => t.units.find(u => u.k === x.unit)?.tribe === 0);
      const port = roadUnits(s.save).filter(x => tribeUnits(s.save, 0).includes(s.save.game.realm.realmUnits.items[x.unit]));
      if (JSON.stringify(port) !== JSON.stringify(mine)) out.problems.push(`${day} дороги: порт ${JSON.stringify(port)} / эталон ${JSON.stringify(mine)}`);
      for (const k of mineK) {
        const tu = t.units.find(u => u.k === k && u.tribe === 0), u = s.save.game.realm.realmUnits.items[k];
        if (!tu) { if (u && u.fields[F.tribe] === 0) out.problems.push(`${day} отряд ${k}: у эталона исчез, у порта есть`); else if (!out.gone.has(k)) out.gone.set(k, day); continue; }
        if (!u) { out.problems.push(`${day} отряд ${k}: у порта исчез`); continue; }
        const d = diff(portTraceView(u), traceView(tu));
        if (Object.keys(d).length) out.problems.push(`${day} отряд ${k}:\n${show(d)}`);
        out.checked++;
      }
    }
    for (const f of saves.get(day) ?? []) {
      const o = scenSave(id, f);
      if (o.game.realm.day !== day) { out.problems.push(`${f}: дата ${o.game.realm.day} ≠ ${day}`); continue; }
      const d = diff(tribeUnits(s.save, 0).map(unitView), tribeUnits(o, 0).map(unitView));
      if (Object.keys(d).length) out.problems.push(`${day} ${f} отряды:\n${show(d)}`);
      for (const p of PROVS) {
        if (o.game.realm.provinces.items[p].men.flatMap(flat).some(m => !known.has(m.index))) born.add(p);
        if (born.has(p)) { out.skipped.push(`${f}: запас ${p} (новорождённый)`); continue; }
        const a = provinceStock(s.save, p), b = provinceStock(o, p);
        if (JSON.stringify(a) !== JSON.stringify(b)) out.problems.push(`${day} ${f} запас ${p}: порт ${JSON.stringify(a)} / эталон ${JSON.stringify(b)}`);
      }
      const j = s.save.game.tribes.slice(0, 2).map(x => x.jewel), oj = o.game.tribes.slice(0, 2).map(x => x.jewel); // число: игрок и Axocopan
      if (JSON.stringify(j) !== JSON.stringify(oj)) out.problems.push(`${f} казна: порт ${JSON.stringify(j)} / эталон ${JSON.stringify(oj)}`);
      out.checked++;
    }
  });
  return out;
}

const cmdsOf = (id: string): Command[] => R[id].cmds.map(([unit, , to, kind]) => ({ type: KIND[kind], tribe: 0, unit, province: to }) as Command);

describe('манифест записей (stages/10-realm/out/manifest-scenarios.sha256)', () => {
  it('каждый файл на месте в work/ и с тем sha256 (иначе пересоздать: stages/10-realm/out/scenarios.md, «Пересоздать»)', () => {
    const m = parseManifest(readFileSync(join(repoRoot, 'stages/10-realm/out/manifest-scenarios.sha256'), 'utf8'));
    expect(m.length).toBeGreaterThan(200); // число: записей съёмки (сохранения, кадры, trace, meta)
    const bad = m.filter(e => createHash('sha256').update(workFile(e.path)).digest('hex') !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});

describe('М1–М4: походы отрядов из R0 (критерий 7) — позиция по суткам, прибытие, отряд, сытость, запасы, казна', () => {
  it.each([
    ['m1-w-19', 'М1: 5 мечников 25 → 19, Wait — 38 суток (518096)'],
    ['m2-sl-31', 'М2: раб и погонщик с 10 ламами 25 → 31, Wait — оба 41 сутки (518099)'],
    ['m3-l-22', 'М3: погонщик с ламами 25 → 22 через свой 19, Wait — 74 = 38 + 36 суток (518132)'],
  ])('%s — %s', id => {
    const r = replay(id, cmdsOf(id), 'before.tsg');
    console.log(`${id}: суток ${r.days}, сверок ${r.checked}; не сверено: ${r.skipped.join('; ') || '—'}`);
    expect(r.problems.join('\n')).toBe('');
    for (const [k, u] of Object.entries(R[id].units)) expect([k, r.arrival.get(+k)]).toEqual([k, u.arrive.day]); // последняя стоянка (М3: свой 19 — проходом)
  });

  it('m4-w-22-enter — М4: 5 мечников 25 → 22, Go There And Enter: прибытие 518132, на следующие сутки отряд исчез, люди — в палатке провинции 22 (after-enter.tsg, 518137)', () => {
    const id = 'm4-w-22-enter';
    const r = replay(id, cmdsOf(id), 'before.tsg', [{ file: 'after-enter.tsg', day: 518137 }]); // число: дата after-enter.tsg
    console.log(`${id}: суток ${r.days}, сверок ${r.checked}; не сверено: ${r.skipped.join('; ') || '—'}`);
    expect(r.problems.join('\n')).toBe('');
    expect(R[id].units['2'].unitGoneDay).toBe(518133); // число: эталон — отряд исчез на сутки после прибытия
    expect(r.gone.get(2)).toBe(518133); // число: то же у порта (trace)
    expect(r.arrival.get(2)).toBe(R[id].units['2'].arrive.day);
  });

  it('M4: люди отряда в провинции 22 — порт = эталон (палатка Tent, workers, +0xe9, +0xfc, место 0xffff, сытость, HP)', () => {
    const id = 'm4-w-22-enter', s = scenState(id);
    runOracleDays(s, 518137, cmdsOf(id), SPEC); // число: дата after-enter.tsg
    const o = scenSave(id, 'after-enter.tsg');
    const view = (x: SaveData) => {
      const p = x.game.realm.provinces.items[22];
      const t = p.buildings.filter(b => BUILDING_TYPES[b.type] === 'Tent');
      return { tents: t.map(b => ({ ...b })), men: flat(p.men[0]).map(m => [m.index, m.food, m.cur[0], m.x, m.y, m.building, m.voidPosReason, m.unk100]) };
    };
    expect(show(diff(view(s.save), view(o)))).toBe('');
  });
});

describe('Е0: 24 воина 25 → 31 (Axocopan), Attack — 41 сутки, вход: война, точка входа, «под атакой»', () => {
  const id = 'e0-attack-31';
  it('по суткам и на вехах (army.tsg → t1…t5) — отряд, дороги, запасы, казна', () => {
    if (!hasScen(id, 'army.tsg')) throw new Error(`нет army.tsg (${id})`);
    const r = replay(id, [{ type: 'unitEnter', tribe: 0, unit: 0, province: 31 }], 'army.tsg'); // число: провинция 31
    console.log(`${id}: суток ${r.days}, сверок ${r.checked}`);
    expect(r.problems.join('\n')).toBe('');
  });
  it('после входа (after.tsg): отношение 0↔1 = 1 (War) и modification = день прибытия у обоих, люди — в enterPositions, underAttack', () => {
    const s = scenState(id, 'army.tsg'), o = scenSave(id, 'after.tsg');
    runOracleDays(s, o.game.realm.day, [{ type: 'unitEnter', tribe: 0, unit: 0, province: 31 }], SPEC); // число: провинция 31
    const view = (x: SaveData) => {
      const p = x.game.realm.provinces.items[31];
      return {
        rel: [x.game.tribes[0].relation[1], x.game.tribes[1].relation[0]], mod: [x.game.tribes[0].modification[1], x.game.tribes[1].modification[0]],
        enter: p.enterPositions.map(e => ({ x: e.x, y: e.y, dir: e.unk, men: flat(e.men).map(m => [m.index, m.food, m.cur[0]]) })),
        underAttack: p.underAttack, owner: p.owner, units: tribeUnits(x, 0).length, jewel: x.game.tribes.slice(0, 2).map(t => t.jewel), // число: игрок и Axocopan
      };
    };
    expect(show(diff(view(s.save), view(o)))).toBe('');
  });
});

describe('К1: караван с торговцем 25 ⇄ 31 (Go there and exchange goods; критерий 7 — «караван: результат»)', () => {
  // C0: отряд T (торговец + погонщик с 3 ламами, вместимость 60) в городе 25; окно Tharm2: грузить дерево здесь (25), кукурузу
  // там (31), кормить в 25 → Exit (cmd.tsg: Trade(25), Trade(31), Last). Дальше — сутки: еда в дорогу (d = маршрут 31→25 × 2),
  // погрузка до полного (лишняя единица пропадает), выгрузка в 31 (всё, кроме пайков), погрузка там, возврат.
  const id = 'c1-trade-31';
  const TRADE = { type: 'caravanTrade', tribe: 0, unit: 3, from: 25, to: 31, loadHere: [0, 0, 1, 0, 0, 0].map(Boolean), loadThere: [1, 0, 0, 0, 0, 0].map(Boolean), feedHere: true, feedThere: false } as Command; // число: отряд 3, провинции 25 → 31; дерево (2) здесь, кукуруза (0) там
  it('команда caravanTrade = Exit окна Tharm2: команды, провинции A/B, флаги погрузки и кормёжки (cmd.tsg)', () => {
    const s = scenState(id), o = scenSave(id, 'cmd.tsg');
    stepInPlace(s, { dtUs: 0, commands: [TRADE] }, realmMods(), selap(), world());
    const v = (x: SaveData) => { const u = x.game.realm.realmUnits.items[3]; return { ...unitView(u), men: null, groups: null }; }; // число: отряд T
    expect(show(diff(v(s.save), v(o)))).toBe(''); // порядок членов группы окно меняет (FUN_08148520 ❓) — не сравнивается
  });
  it('по суткам и на вехах (cmd.tsg → … → возврат в 25): отряд, склад и пайки, запасы 25 и 31, казна', () => {
    const meta = scenJson<{ saves: { file: string; day: number }[] }>(id, 'meta.json');
    // с C0 (его эталон грузил через Load) + команда порта: сохранение cmd.tsg снято посреди сеанса — Load его переставил бы
    // членов групп (Load вставляет в голову списка), а память эталона — нет
    const r = replay(id, [TRADE], 'before.tsg', meta.saves.filter(x => x.file !== 'cmd.tsg'));
    console.log(`${id}: суток ${r.days}, сверок ${r.checked}; не сверено: ${r.skipped.join('; ') || '—'}`);
    expect(r.problems.join('\n')).toBe('');
  });
});

describe('М5: путь через союзный город и отказ пути (m5-via-ally-33)', () => {
  // R0 → консоль Realm `owner 0` над 33 (Axocopan; путь к ней — только через её 32 или нейтралов) и `owner 1` над 22 →
  // приказ W 25 → 33: все кнопки серые (кадр cmd-noroute) → союз с Axocopan (казна 650·5) → W 25 → 33 Wait: через союзный 32.
  // Пустая 33 (людей игрока нет) на 10-е сутки уходит нейтралам («You have lost the Shark Coast», экономика: emptyDays > 9) —
  // в 32 у отряда пути к 33 больше нет: GoTown снята, Wait, отряд стоит в 32 (команды [GoTown(0), Wait, Wait], текущая 1).
  const id = 'm5-via-ally-33';
  const step = (s: GameState, c: Command): GameEvent[] => stepInPlace(s, { dtUs: 0, commands: [c] }, realmMods('realm=original,economy=original'), selap(), world());
  const owners = (s: GameState) => { step(s, { type: 'provinceChangeOwner', province: 33, tribe: 0 } as Command); step(s, { type: 'provinceChangeOwner', province: 22, tribe: 1 } as Command); }; // число: провинции 33, 22
  const go = { type: 'unitGo', tribe: 0, unit: 2, province: 33 } as Command; // число: отряд W, провинция 33
  const P = 5; // число: провинций Axocopan после `owner` (owners.tsg)
  const ally = (s: GameState) => { s.save.game.tribes[0].jewel = 650 * P; step(s, { type: 'diplomacyOffer', tribe: 0, other: 1, action: 'offerAlliance', jewels: 650 * P } as Command); }; // число: цена союза Axocopan за провинцию
  const tribes = (x: SaveData) => ({ owners: x.game.realm.provinces.items.map(p => p.owner), t: x.game.tribes.slice(0, 2).map(t => [t.jewel, t.relation, t.modification]) }); // число: игрок и Axocopan
  it('консоль `owner` = Province_ChangeOwner порта (владельцы, казна, отношения — owners.tsg); приказ без пути — отказ, отряд как был (noroute.tsg)', () => {
    const s = scenState(id);
    owners(s);
    expect(show(diff(tribes(s.save), tribes(scenSave(id, 'owners.tsg'))))).toBe('');
    expect(step(s, go).some(e => e.type === 'unhandled')).toBe(true); // кнопки серые (canOrder)
    expect(show(diff(tribeUnits(s.save, 0).map(unitView), tribeUnits(scenSave(id, 'noroute.tsg'), 0).map(unitView)))).toBe('');
    ally(s);
    expect(show(diff(tribes(s.save), tribes(scenSave(id, 'ally.tsg'))))).toBe('');
  });
  it('по суткам и на вехах: через союзный 32 (дорога 42, 48 суток), отказ пути к ставшей нейтральной 33 — стоит в 32', () => {
    const meta = scenJson<{ saves: { file: string; day: number }[] }>(id, 'meta.json');
    const r = replay(id, [go], 'before.tsg', meta.saves, s => { owners(s); ally(s); });
    console.log(`${id}: суток ${r.days}, сверок ${r.checked}; не сверено: ${r.skipped.join('; ') || '—'}`);
    expect(r.problems.join('\n')).toBe('');
  });
});
