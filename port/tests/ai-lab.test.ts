// Этап 11, критерий 4 (Realm-часть): состояния каталога ИИ (port/states/built/ai.ts — не меньше 10, собраны ходом ИИ и
// правками полей) и вид лаборатории `ai` (src/app/ai-lab.ts): кадр Realm с армиями ИИ, таблица армий, журнал решений по
// суткам; на настоящих модулях и на заглушках (таблица стоит); снимки кадра и таблиц — регрессия.
import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { loadGame, menOf, resolveModules, saveGame, type GameEvent, type GameState } from '../src/core/index.ts';
import { armyCap, NO_UNIT } from '../src/ai/index.ts';
import { aiArmyRows, aiJournal, aiLabFrame, aiTablesHtml, aiView, AI_EVENTS, STEP_NAMES } from '../src/app/ai-lab.ts';
import { stateLabFrame } from '../src/app/lab-views.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { BUILT_STATES, type BuildEnv } from '../states/built/index.ts';
import { AI_STATES } from '../states/built/ai.ts';
import { gameFile } from './lib/data.ts';
import { runDays, selap } from './lib/ai.ts';
import { world } from './lib/realm.ts';

const files = diskFiles();
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const SPEC = 'economy=original,realm=original,ai=original';
const env: BuildEnv = { params: selap(), modules: resolveModules('economy=original', REGISTRY), ai: resolveModules(SPEC, REGISTRY), world: world() };
const cache = new Map<string, GameState>();
const built = (id: string): GameState => {
  if (!cache.has(id)) cache.set(id, AI_STATES.find(b => b.id === id)!.build(init(), env));
  return structuredClone(cache.get(id)!);
};
const day = (s: GameState, spec = SPEC): GameEvent[] => runDays(s, 1, [], spec);
const of = (ev: GameEvent[], type: string) => ev.filter(e => e.type === type) as (GameEvent & Record<string, number & boolean>)[];

describe('состояния каталога ИИ (built/ai-*)', () => {
  it('не меньше 10, в общем каталоге, с описанием и пометками; каждое — saveGame → loadGame', () => {
    expect(AI_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of AI_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
      const s = built(b.id);
      expect(loadGame(saveGame(s)).save.game.empireAI.length, b.id).toBe(s.save.game.empireAI.length);
    }
  });
  it('без BuildEnv.ai — понятная ошибка', () => {
    expect(() => AI_STATES[0].build(init(), { ...env, ai: undefined })).toThrow(/BuildEnv\.ai/);
  });
  it('ai-start: автомат всех племён ИИ на шаге 4, армии = 80 % потолка', () => {
    const s = built('ai-start');
    for (const t of aiArmyRows(s)) {
      expect(t.state, `племя ${t.tribe}`).toBe(4);
      for (const p of t.provinces) expect(p.army).toBe(Math.floor((p.cap * 80) / 100));
    }
  });
  it('ai-at-cap: после роста Σармий = Σпотолков; потом ИИ идёт в поход (ai-march: отряд-армия на дороге)', () => {
    const s = built('ai-at-cap');
    let grown = false;
    for (let i = 0; i < 5 && !grown; i++) grown = of(day(s), 'aiGrow').length > 0;
    expect(grown).toBe(true);
    for (const t of aiArmyRows(s)) if (t.provinces.length && t.tribe !== 6 && t.state !== 1) expect(t.armies).toBe(t.caps);
    const m = built('ai-march'), u = m.save.game.realm.realmUnits.items;
    expect(u.some(x => x.fields[4] !== 0 && x.fields[12] > 1)).toBe(true);
  });
  it('ai-unit-at-player → на следующих сутках армия Axocopan входит людьми (ai-unit-men)', () => {
    const s = built('ai-unit-at-player');
    expect(s.save.game.realm.provinces.items[25].underAttack).toBe(0);
    const ev = day(s);
    const sp = of(ev, 'aiSpawn')[0];
    expect(sp).toMatchObject({ tribe: 1, province: 25 });
    expect(sp.men).toBeGreaterThanOrEqual(60);
    const m = built('ai-unit-men'), p = m.save.game.realm.provinces.items[25];
    expect(p.underAttack).toBe(1);
    expect(p.enterPositions.reduce((a, e) => a + menOf(e.men).length, 0)).toBe(sp.men);
  });
  it('ai-battle-neutral: на следующих сутках бой числом в 41 (нейтралы)', () => {
    const ev = day(built('ai-battle-neutral'));
    expect(of(ev, 'aiBattle')[0]).toMatchObject({ tribe: 7, province: 41, attacker: 1, armies: 100 });
  });
  it('ai-carry: рост Huatepec срезает столицу до потолка, излишек уходит в другие провинции', () => {
    const s = built('ai-carry'), ai = s.save.game.empireAI[3]!;
    const capital = ai.provinces.findIndex((ap, i) => ap.days === 0 && s.save.game.realm.provinces.items[i].owner === 3);
    const before = aiArmyRows(s).find(t => t.tribe === 3)!;
    const ev = day(s);
    const g = of(ev, 'aiGrow').find(e => e.tribe === 3)!;
    expect(ai.provinces[capital].army).toBe(armyCap(ai.provinces[capital]));
    const after = aiArmyRows(s).find(t => t.tribe === 3)!;
    const others = (r: typeof after) => r.provinces.filter(p => p.province !== capital).reduce((a, p) => a + p.army, 0);
    expect(others(after) - others(before)).toBeGreaterThanOrEqual(100 - g.carryLost); // излишек сверх роста — перенос
  });
  it('ai-transfer-timer: на следующих сутках Axocopan шлёт отряды «1» к первому своему соседу, таймеры взведены', () => {
    const s = built('ai-transfer-timer');
    const ev = day(s);
    const sc = of(ev, 'aiScout').filter(e => e.tribe === 1);
    expect(sc.length).toBeGreaterThan(0);
    const ai = s.save.game.empireAI[1]!;
    for (const e of sc) expect(ai.provinces[e.from].realmUnit).not.toBe(NO_UNIT);
  });
  it('ai-player-left: игрок вошёл в 31 и вышел — армия Axocopan снова число, людей нет', () => {
    const b = built('ai-player-left');
    expect(b.screen.kind).toBe('realm');
    expect(b.save.game.empireAI[1]!.provinces[31].army).toBeGreaterThan(100);
    expect(menOf(b.save.game.realm.provinces.items[31].men[1]).length).toBe(0);
  });
  it('игрок в провинции ИИ (адрес cmd=enterProvince): армия 31 — люди Axocopan, рабочие по зданиям', async () => {
    const s = await open('view=ai&state=built/ai-start&modules=economy=original,realm=original,ai=original&cmd=enterProvince:province=31&t=1');
    const p = s.state.save.game.realm.provinces.items[31];
    expect(s.state.screen.kind).toBe('province');
    expect(s.state.save.game.empireAI[1]!.provinces[31].army).toBe(0);
    expect(menOf(p.men[1]).length).toBeGreaterThan(100);
    expect(aiTablesHtml(s)).toContain('data-kind="армия → люди"');
  });
  it('ai-war: на следующих сутках Yaxuna объявляет войну игроку (Realm исполняет: отношение 1)', () => {
    const s = built('ai-war');
    const ev = day(s);
    expect(of(ev, 'diplomacyResult').some(e => e.tribe === 2 && e.other === 0 && (e as unknown as { action: string }).action === 'declareWar')).toBe(true);
    expect(s.save.game.tribes[0].relation[2]).toBe(1);
  });
  it('ai-spain: на следующих сутках испанцы входят в 25 людьми (SPANISH_ATTACKER_ARMY, качество 200)', () => {
    const s = built('ai-spain');
    const u = s.save.game.realm.realmUnits.items.find(x => x.fields[4] === 6)!;
    expect(u.fields[12]).toBe(selap().SPANISH_ATTACKER_ARMY);
    const sp = of(day(s), 'aiSpawn').find(e => e.tribe === 6)!;
    expect(sp.province).toBe(25);
    expect(sp.men).toBeGreaterThan(0);
  });
  it('на заглушках (ai=stub) память ИИ стоит: сутки ничего не меняют в армиях', () => {
    const s = built('ai-carry'), before = JSON.stringify(s.save.game.empireAI);
    const ev = day(s, 'economy=original,realm=original');
    expect(JSON.stringify(s.save.game.empireAI)).toBe(before);
    expect(ev.some(e => e.type.startsWith('ai'))).toBe(false);
  });
});

// ---------------------------------------------------------------- вид

const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
const hash = (f: { px: Uint16Array }) => createHash('sha256').update(f.px).digest('hex').slice(0, 16);

describe('вид лаборатории ai', () => {
  it('в реестре VIEWS; шаги автомата названы', () => {
    expect(findView('ai')?.title).toMatch(/ИИ/);
    expect(Object.keys(STEP_NAMES)).toHaveLength(6);
    expect(AI_EVENTS.has('aiAttack')).toBe(true);
  });
  it('журнал решений по суткам: шаги одной строкой, рост, переброска, война, «не исполнено»', () => {
    const log = [{ tick: 1, events: [
      { type: 'aiStep', tribe: 1, state: 1, day: 10 }, { type: 'aiStep', tribe: 2, state: 4, day: 10 },
      { type: 'aiGrow', tribe: 1, dt: 5, before: 100, after: 110, carryLost: 2 },
      { type: 'aiAttack', tribe: 1, from: 31, to: 25, armies: 60 }, { type: 'aiScout', tribe: 2, from: 29, to: 36 },
      { type: 'aiBattle', tribe: 7, province: 41, attacker: 1, armies: 100, lost: 50, captured: true },
      { type: 'aiBattle', tribe: 7, province: 41, attacker: 1, armies: 10, lost: 10, captured: false },
      { type: 'aiSpawn', tribe: 1, province: 25, men: 62, unit: 0 }, { type: 'aiSpawn', tribe: 1, province: 31, men: 158 },
      { type: 'aiMenToArmy', tribe: 1, province: 31, armies: 158 }, { type: 'aiHero', tribe: 1, man: 7, arrived: false },
      { type: 'aiHero', tribe: 1, man: 8, arrived: true },
      { type: 'diplomacyResult', tribe: 2, other: 0, action: 'declareWar', accepted: true, before: 3 },
      { type: 'diplomacyResult', tribe: 0, other: 1, action: 'requestPeace', accepted: true, before: 1 },
      { type: 'provinceOwner', province: 41, from: 7, to: 1 },
      { type: 'unhandled', command: { type: 'diplomacy', tribe: 2, other: 0, action: 'declareWar' }, reason: 'никто' },
      { type: 'unhandled', command: { type: 'aiArmyToUnit', tribe: 1, unit: 0, armies: 5 }, reason: 'никто' },
      { type: 'unhandled', command: { type: 'build', tribe: 0, province: 1, building: 1, x: 0, y: 0 }, reason: 'нет' },
      { type: 'days', count: 1, day: 11 }, { type: 'aiGrow', tribe: 3, dt: 1, before: 1, after: 1, carryLost: 0 },
    ] as GameEvent[] }, { tick: 2, events: [{ type: 'warning', text: 'x' }] as GameEvent[] }];
    const j = aiJournal(log);
    expect(j[0]).toEqual({ day: 10, tribe: null, kind: 'шаги', text: '1:рост, 2:переброски' });
    expect(j.map(r => r.kind)).toEqual(['шаги', 'рост', 'поход', 'переброска', 'бой числом', 'бой числом', 'армия → люди', 'армия → люди',
      'люди → армия', 'герой', 'герой', 'война', 'владелец', 'не исполнено', 'не исполнено', 'рост']);
    expect(j[1].text).toContain('пропал перенос 2');
    expect(j.at(-1)!.day).toBe(11);
    expect(j[4].text).toContain('провинция взята');
    expect(j[5].text).toContain('устояла');
  });
  it('настоящие модули: сессия по суткам — таблица армий меняется, в журнале переброски Axocopan', async () => {
    const s = await open('view=ai&state=built/ai-transfer-timer&modules=economy=original,realm=original,ai=original&game=run');
    const h0 = aiTablesHtml(s);
    for (const id of ['ai-armies', 'ai-journal', 'ai-head']) expect(h0).toContain(`id="${id}"`);
    expect(h0).toContain('class="ai-tribe" data-tribe="1"');
    s.stepDay();
    const h1 = aiTablesHtml(s);
    expect(h1).not.toBe(h0);
    expect(h1).toContain('data-kind="переброска"');
    expect(h1).toContain('data-kind="шаги"');
    // рендер в контейнер (подделка DOM: querySelector по id), кадр — через переданный frameInto
    const kids: Record<string, { innerHTML: string }> = {};
    const el = { innerHTML: '', querySelector: (q: string) => (q === '#ai-wrap' ? (el.innerHTML ? {} : null) : (kids[q] ??= { innerHTML: '' })) };
    let screen = '';
    aiView(async (_c, f) => { screen = (await f()).screen; }).render(el as unknown as HTMLElement, s);
    expect(el.innerHTML).toContain('ai-wrap');
    expect(kids['#ai-tables'].innerHTML).toContain('id="ai-armies"');
    await new Promise(r => setTimeout(r, 0));
    await vi.waitFor(() => expect(screen).toBe('ai'));
  });
  it('заглушки: таблица стоит, журнал пуст; ИИ-заглушка подписана', async () => {
    const s = await open('view=ai&state=built/ai-transfer-timer&game=run');
    const h0 = aiTablesHtml(s);
    s.stepDay();
    const strip = (h: string) => h.replace(/<p id="ai-head">.*?<\/p>/, '');
    expect(strip(aiTablesHtml(s))).toBe(strip(h0));
    expect(h0).toContain('заглушка');
    expect(h0).not.toContain('data-kind=');
  });
  it('кадр: Realm и армии у городов (отличается от карты без подписей); снимки по состояниям — регрессия', async () => {
    const plain = hash(await stateLabFrame(files, 'realm', built('ai-start')));
    const shots: Record<string, string> = {};
    for (const id of ['ai-start', 'ai-march', 'ai-unit-at-player', 'ai-war', 'ai-spain']) shots[id] = hash(await aiLabFrame(files, built(id)));
    expect(shots['ai-start']).not.toBe(plain);
    expect(new Set(Object.values(shots)).size).toBe(5);
    expect(shots).toMatchSnapshot();
  });
  it('снимок таблиц (регрессия): ai-start на настоящих модулях после 5 суток', async () => {
    const s = await open('view=ai&state=built/ai-start&modules=economy=original,realm=original,ai=original&game=run');
    for (let i = 0; i < 5; i++) s.stepDay();
    expect(aiTablesHtml(s)).toMatchSnapshot();
  });
});

export type { Session };
