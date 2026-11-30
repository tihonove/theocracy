// Этап 11, критерий 9 — доказательство шва ИИ: игрушечный ИИ (src/ai/toy.ts) подключён строкой реестра (`ai=toy`), ведёт
// провинцию племени ИИ теми же командами, что игрок (build, assignWorkers, educate, train), а цены, место, вместимость и
// обучение решает модуль экономики. Ядро о реализации не знает. Экономика оригинала ведёт только провинции игрока
// (умолчание, тест «умолчание»); с `economy=withPeople` (параметр экономики, src/economy/runs.ts) она ведёт и провинцию ИИ
// с людьми — фундамент достраивается и школа учит теми же правилами. stages/11-ai/out/notes-V3.md.
import { afterAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CASTES, SECONDS_PER_DAY, menOf, resolveModules, startNewGame, stepInPlace, type GameEvent, type GameState, type World } from '../src/core/index.ts';
import { costOf, finishInOf, recount, termOf } from '../src/economy/index.ts';
import { TOY_BUILDING, toyAi, toySpots, toyThink } from '../src/ai/toy.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { Resources } from '../src/view/index.ts';
import { screenFiles } from '../src/view/province/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { selap, start } from './lib/ai.ts';
import { tribeDescr } from './lib/realm.ts';

const SPEC = 'economy=original,ai=toy';
const SPEC_ALL = 'economy=withPeople,ai=toy'; // экономика ведёт и провинции ИИ с людьми (src/economy/runs.ts)
const DAYS = 400; // предел прогона, сутки
const STAGE_DONE = 2, NEUTRAL = 7; // стадия картинки «готово»; племя нейтралов
const RESULT: Record<string, number> = {};
const SLAVE = CASTES.indexOf('Slave');
const AXO = 1, P22 = 22; // провинция 22 — первая своя у Axocopan (init.dat)

/** Мир с картой провинции 22 (проверка места фундамента — экономикой) и tribe%d.dsc. */
async function worldWithMap(s: GameState): Promise<World> {
  const res = new Resources(diskFiles());
  const p = s.save.game.realm.provinces.items[P22];
  await res.load(screenFiles(p));
  const t = provinceTerrain(res, p);
  return { terrain: i => (i === P22 ? t : null), tribeDescr };
}
function run(s: GameState, days: number, w: World, spec = SPEC): GameEvent[] {
  const mods = resolveModules(spec, REGISTRY), ev: GameEvent[] = [];
  s.timer.locks = 0;
  for (let d = 0; d < days; d++) ev.push(...stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: [] }, mods, selap(), w));
  return ev;
}
/** ❓ показ: в провинциях ИИ людей нет (ИИ оригинала держит их армией-числом) — даём Axocopan 30 рабов в 22 (копии раба
 *  игрока из провинции 25: та же сытость и здоровье). Дальше всё — команды игрушки и правила экономики, поля не правим. */
function give30Slaves(s: GameState) {
  const p = s.save.game.realm.provinces.items[P22];
  const proto = menOf(s.save.game.realm.provinces.items[25].men[0]).find(m => m.caste === SLAVE)!;
  let idx = 60000; // свободные номера (выше занятых)
  for (let k = 0; k < 30; k++) p.men[AXO].singles.push({ ...structuredClone(proto), tribe: AXO, index: idx++, workBuilding: 0, building: 0 });
  return p;
}
const toyFields = (s: GameState) => s.save.game.realm.provinces.items[P22].buildings.filter(b => b.type === TOY_BUILDING && b.tribe === AXO && b.underConstruction);
afterAll(() => { if (Object.keys(RESULT).length) console.log('toy withPeople:', JSON.stringify(RESULT)); });

describe('игрушечный ИИ через реестр (ai=toy)', () => {
  it('подключён строкой реестра: resolveModules даёт реализацию toy', () => {
    expect(Object.keys(REGISTRY.ai ?? {})).toEqual(['original', 'toy', 'own']); // own — свой ИИ (этап 43)
    expect(resolveModules(SPEC, REGISTRY).ai.impl).toBe('toy');
    expect(toyAi().think).toBeTypeOf('function');
  });

  it('за N суток у Axocopan — фундамент по правилам экономики: место проверено картой, цена = costOf экономики', async () => {
    const s = startNewGame(start()), w = await worldWithMap(s);
    const n0 = s.save.game.realm.provinces.items[P22].buildings.length;
    const ev = run(s, 10, w);
    const fields = toyFields(s);
    expect(fields).toHaveLength(1); // один: пока свой фундамент есть — новый не ставит
    const b = fields[0];
    expect(s.save.game.realm.provinces.items[P22].buildings.length).toBe(n0 + 1);
    expect(b.needLeft).toEqual(costOf(TOY_BUILDING, selap())); // цена — правило экономики (selap), не игрушки
    expect(b.stage).toBe(0);
    // команды игрушки исполнила экономика (не «unhandled»); отказ места — её событие buildRefused
    const bad = ev.filter(e => e.type === 'unhandled' && ['build', 'assignWorkers', 'educate', 'train'].includes((e as { command: { type: string } }).command.type));
    expect(bad.filter(e => (e as { command: { type: string } }).command.type === 'build')).toEqual([]);
    // неудачные места отвергла экономика своей проверкой (buildRefused), игрушка попробовала другое
    for (const e of ev.filter(x => x.type === 'buildRefused')) expect(e).toMatchObject({ province: P22, building: TOY_BUILDING });
  });

  it('нанять и учить по правилам экономики: рабы → в школу (сколько поместится), обучение — не больше назначенных', async () => {
    const s = startNewGame(start()), w = await worldWithMap(s);
    const p = give30Slaves(s);
    run(s, 4, w); // сутки постановки фундамента игрушка рабов в школу не шлёт
    const school = p.buildings.find(b => b.tribe === AXO && b.school && !b.underConstruction)!;
    const assigned = p.men[AXO].singles.filter(m => m.workBuilding === school.index);
    expect(assigned.length).toBe(school.assignedMen[SLAVE]);
    expect(assigned.length).toBeGreaterThan(0);
    expect(assigned.length).toBeLessThanOrEqual(30); // вместимость школы — экономика (buildingAssign)
    expect(school.school!.educateCount).toBeLessThanOrEqual(school.assignedMen[SLAVE]);
    expect(p.eduQuota[school.school!.educatedCaste]).toBeGreaterThan(0); // квота наместника (train)
  });

  it('economy=withPeople: за N суток фундамент достроен и рабы обучены — правилами экономики (ресурсы, работники, время)', async () => {
    const s = startNewGame(start()), w = await worldWithMap(s);
    const p = give30Slaves(s);
    const g = s.save.game, prm = selap();
    const cost = costOf(TOY_BUILDING, prm);
    const ev: GameEvent[] = [];
    // сутки 1: фундамент поставлен (место — экономика), назавтра на него — рабы
    let site: ReturnType<typeof toyFields>[0] | undefined;
    let day = 0;
    for (; day < DAYS && !site; day++) { ev.push(...run(s, 1, w, SPEC_ALL)); site = toyFields(s)[0]; }
    expect(site).toBeDefined();
    const total0 = recount(g, p, prm).total.slice();
    ev.push(...run(s, 1, w, SPEC_ALL)); day++; // назавтра игрушка шлёт на фундамент свободных рабов
    const workers = site!.assignedMen[SLAVE];
    expect(workers).toBeGreaterThan(0); // сколько поместилось — экономика (вместимость фундамента)
    const forecast = finishInOf(site!, prm); // «Finish in N days» экономики для этих работников
    expect(forecast).toBeGreaterThan(0);
    const from = day;
    for (; day < DAYS && site!.underConstruction; day++) ev.push(...run(s, 1, w, SPEC_ALL));
    // достроено правилами экономики: needLeft исчерпан, стадия «готово», цена списана со складов провинции
    expect(site!.underConstruction).toBe(0);
    expect(site!.stage).toBe(STAGE_DONE);
    expect(site!.needLeft.every(n => n === 0)).toBe(true);
    const spent = recount(g, p, prm).total.map((n, r) => total0[r] - n);
    for (let r = 0; r < cost.length; r++) if (cost[r]) expect(spent[r], `ресурс ${r}`).toBeGreaterThanOrEqual(cost[r]);
    // срок — тот, что экономика обещала на панели (± сутки на начатую единицу)
    const built = day - from;
    expect(Math.abs(built - forecast)).toBeLessThanOrEqual(1);
    // обучение: школа учит назначенных рабов; ученики появляются в срок экономики (learnTime), не раньше
    const school = p.buildings.find(b => b.tribe === AXO && b.school && !b.underConstruction && b.assignedMen[SLAVE] > 0)!;
    expect(school).toBeDefined();
    const caste = school.school!.educatedCaste;
    const term = termOf(school, prm) / SECONDS_PER_DAY;
    const before = menOf(p.men[AXO]).filter(m => m.caste === caste && m.cur[0] > 0).length;
    run(s, Math.ceil(term) + 1, w, SPEC_ALL);
    const taught = menOf(p.men[AXO]).filter(m => m.caste === caste && m.cur[0] > 0).length - before;
    expect(taught).toBeGreaterThanOrEqual(1);
    expect(taught).toBeLessThanOrEqual(2); // одна школа учит одного раба за срок; окно — срок + сутки
    // команды игрушки исполнила экономика
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    // сообщения экономики о провинции ИИ игроку не шлются (их шлёт только оригинал о своих провинциях)
    expect(ev.filter(e => e.type === 'economyMessage' && (e as { province: number }).province === P22)).toEqual([]);
    RESULT.workers = workers; RESULT.forecast = forecast; RESULT.built = built; RESULT.term = term; RESULT.taught = taught;
  });

  it('economy=withPeople: провинции ИИ без своих людей заморожены, как в оригинале (не уходят нейтралам)', async () => {
    const s = startNewGame(start()), w = await worldWithMap(s);
    const items = s.save.game.realm.provinces.items;
    const empty = items.map((q, i) => ({ q, i })).filter(({ q }) => q.owner !== s.save.game.playerTribe && q.owner !== NEUTRAL && menOf(q.men[q.owner]).length === 0);
    expect(empty.length).toBeGreaterThan(0);
    const owners = empty.map(({ q }) => q.owner);
    run(s, 15, w, SPEC_ALL); // > 9 суток пустой провинции (emptyDays) — ушла бы нейтралам, если бы экономика её вела
    expect(empty.map(({ i }) => items[i].owner)).toEqual(owners);
  });

  it('умолчание economy=original — как в оригинале: провинция ИИ «заморожена» (Emulate только у игрока), стройка не идёт', async () => {
    const s = startNewGame(start()), w = await worldWithMap(s);
    run(s, 3, w);
    const b = toyFields(s)[0], need = [...b.needLeft];
    run(s, 30, w);
    expect(toyFields(s)[0].needLeft).toEqual(need); // pass.ts emulateProvince: p.owner !== playerTribe → return 📖
    expect(s.save.game.realm.provinces.items[P22].lastEmulateDay).toBe(s.save.game.realm.day); // день сдвигается, работы нет
  });

  it('с заглушкой экономики команды игрушки никто не исполняет (unhandled) — правила не у ИИ', async () => {
    const s = startNewGame(start()), w = await worldWithMap(s);
    const ev = run(s, 1, w, 'ai=toy');
    expect(ev.some(e => e.type === 'unhandled' && (e as { command: { type: string } }).command.type === 'build')).toBe(true);
    expect(toyFields(s)).toHaveLength(0);
  });

  it('toyThink: нет провинций — ничего; есть школа без свободных рабов — только educate/train', () => {
    const s = startNewGame(start());
    expect(toyThink({ tribe: 6, state: s, memory: null })).toEqual([]); // испанцы без провинций
    const c = toyThink({ tribe: AXO, state: s, memory: null }); // без карты — место у своего поля как есть
    expect(c.map(x => x.type)).toEqual(['build', 'educate', 'train']);
    expect(toySpots(null, 3, 4)).toEqual([[3, 4]]);
  });
});

describe('ядро не знает об игрушке', () => {
  const port = resolve(import.meta.dirname, '..');
  const files = (d: string): string[] => readdirSync(d).flatMap(f => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
  it('в src/core/ нет упоминаний toy/toyAi; подключение — одна строка реестра', () => {
    for (const f of files(join(port, 'src/core'))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/\btoy(Ai|Think)?\b/i);
    const reg = readFileSync(join(port, 'src/registry.ts'), 'utf8');
    expect(reg.split('\n').filter(l => /toyAi/.test(l) && !l.startsWith('import'))).toHaveLength(1);
  });
  it('src/ai/toy.ts импортирует только ядро', () => {
    const src = readFileSync(join(port, 'src/ai/toy.ts'), 'utf8');
    const imports = [...src.matchAll(/from '([^']+)'/g)].map(m => m[1]);
    expect(imports).toEqual(['../core/index.ts']);
  });
});
