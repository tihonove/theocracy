// Этап 94: когда пересчитывается обзор провинций (+0x40a30) — первым кадром экрана Realm после сброса карты (core/realmmap.ts;
// адреса — stages/94-ally-vision/out/research.md), а не каждые сутки. Против эталона — ally-vision-oracle.test.ts.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  loadGame, realmMapDraw, resolveModules, saveGame, stepInPlace, updateKnownProvinces, type Command, type GameEvent, type GameState, type ModuleSet,
} from '../src/core/index.ts';
import { buildEnv } from '../src/lab/build-env.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { REGISTRY } from '../src/registry.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { selap } from './lib/realm.ts';

const files = diskFiles();
const AXOCOPAN = 1, YAXUNA = 2, NEUTRALS = 7, HOME = 25; // число: державы; провинция игрока
const saved = new Map<string, Uint8Array>();
const mods: ModuleSet = resolveModules('economy=original,realm=original,ai=original,missions=original', REGISTRY);
let world: never;
beforeAll(async () => {
  const env = await buildEnv(files);
  world = env.world as never;
  for (const id of ['vision-ally', 'vision-ally-war', 'vision-break', 'vision-loss', 'vision-unit', 'letter-allied'])
    saved.set(id, saveGame(BUILT_STATES.find(b => b.id === id)!.build(await initEntry.load({ files, work: async () => null, human: () => null }), env)));
}, 120_000); // число: мс

const start = (id: string): GameState => { const s = loadGame(saved.get(id)!); s.timer.locks = 0; return s; };
const open = (s: GameState): string => s.save.game.realm.provinces.items.map(p => p.unk40a30).join('');
/** Обзор, каким его даст пересчёт (состояние не меняется). */
const fresh = (s: GameState): string => { const c = structuredClone(s); updateKnownProvinces(c.save); return open(c); };
const step = (s: GameState, dtUs = 0, ...commands: Command[]): GameEvent[] => stepInPlace(s, { dtUs, commands }, mods, selap(), world);
const day = (s: GameState, n = 1): GameEvent[] => step(s, n * s.save.game.realm.msPerDay * 1000); // число: мс → мкс
const own = (s: GameState, i: number): number => s.save.game.realm.provinces.items[i]!.owner;
const rel = (s: GameState, a: number, b: number): number => s.save.game.tribes[a]!.relation[b]!;

describe('война от союзника (cTribe::DeclareWar 0x815ac70, письмо FUN_08162390)', () => {
  it('под письмом, после него и через сутки провинции бывшего союзника открыты; закрывает их следующий сброс', () => {
    const s = start('vision-ally');
    step(s);
    const ally = open(s);
    expect(day(s).some(e => e.type === 'diplomacyLetter')).toBe(true);
    expect([open(s), s.mapDirty]).toEqual([ally, undefined]);
    step(s); // письмо закрыто — остаток суток
    s.timer.locks = 0;
    day(s); day(s);
    expect([rel(s, 0, YAXUNA), rel(s, YAXUNA, 0)]).toEqual([1, 1]); // число: война
    expect(open(s)).toBe(ally);
    expect(fresh(s)).not.toBe(ally);
    step(s, 0, { type: 'provinceChangeOwner', province: 31, tribe: NEUTRALS }); // число: чужая провинция — сброс любой сменой владельца
    expect(open(s)).toBe(fresh(s));
  });
  it('после письма та же держава объявила войну и другой: этот сброс — уже за письмом, обзор закрывает конец суток', () => {
    const s = start('letter-allied');
    step(s);
    const ally = open(s);
    expect(day(s).filter(e => e.type === 'diplomacyResult' && e.action === 'declareWar')).toHaveLength(2); // число: игроку и Axocopan
    expect(open(s), 'под письмом').toBe(ally);
    expect(s.mapDirty).toBe(true);
    step(s); // письмо закрыто — остаток суток и кадр Realm
    expect([open(s), s.mapDirty]).toEqual([fresh(s), undefined]);
    expect(open(s)).not.toBe(ally);
  });
  it('загрузка: файл хранит застывший обзор, первый кадр Realm его пересчитывает — до первых суток', () => {
    const s = start('vision-ally-war'), was = open(s);
    expect(s.mapDirty).toBe(true);
    expect(fresh(s)).not.toBe(was);
    step(s);
    expect([open(s), s.mapDirty]).toEqual([fresh(s), undefined]);
    expect(saveGame(s).length).toBe(saved.get('vision-ally-war')!.length); // признака сброса в .tsg нет
  });
});

describe('сбросы карты', () => {
  it('игрок рвёт союз — провинции союзника закрыты в тот же кадр, время стоит', () => {
    const s = start('vision-break');
    step(s);
    const was = open(s), d = s.save.game.realm.day;
    step(s, 0, { type: 'diplomacy', tribe: 0, other: AXOCOPAN, action: 'breakAlliance' });
    expect(rel(s, 0, AXOCOPAN)).toBe(3); // число: нейтралитет
    expect([open(s) !== was, open(s) === fresh(s), s.save.game.realm.day]).toEqual([true, true, d]);
  });
  it('пустая провинция ушла нейтралам: «You have lost …», обзор — в тот же кадр', () => {
    const s = start('vision-loss');
    step(s);
    const was = open(s), ev = day(s);
    expect(own(s, 31)).toBe(NEUTRALS); // число: провинция 31
    expect(ev.filter(e => e.type === 'provinceOwner')).toHaveLength(1);
    expect(ev.some(e => e.type === 'realmMessage' && e.code === 10)).toBe(true); // число: «You have lost …»
    expect([open(s) !== was, open(s)]).toEqual([true, fresh(s)]);
  });
  it('без сброса сутки обзора не меняют, хотя пересчёт дал бы другое', () => {
    const s = start('vision-loss');
    step(s);
    s.save.game.realm.provinces.items[31]!.emptyDays = 0; // число: провинция 31 остаётся у игрока
    s.save.game.realm.provinces.items[0]!.unk40a30 = 1;
    day(s); day(s);
    expect(s.save.game.realm.provinces.items[0]!.unk40a30).toBe(1);
  });
  it('в провинции карта не рисуется: сброс ждёт возврата на Realm', () => {
    const s = start('vision-loss');
    step(s);
    const was = open(s);
    step(s, 0, { type: 'enterProvince', province: HOME });
    step(s, 0, { type: 'provinceChangeOwner', province: 31, tribe: NEUTRALS }); // число: провинция 31
    step(s, 40_000); // число: мкс — кадр провинции
    expect([s.screen.kind, open(s), s.mapDirty]).toEqual(['province', was, true]);
    step(s, 0, { type: 'leaveProvince' });
    expect([s.screen.kind, open(s), s.mapDirty]).toEqual(['realm', fresh(s), undefined]);
    expect(open(s)).not.toBe(was);
  });
});

describe('отряд игрока (FUN_0812c1a0) и знакомства (FUN_081fc350)', () => {
  it('провинция отряда открыта; отряд исчез — открыта до следующего сброса', () => {
    const s = start('vision-unit');
    step(s);
    const P = s.save.game.realm.provinces.items;
    expect(P[22]!.unk40a30).toBe(1); // число: провинция отряда
    s.save.game.realm.realmUnits.items = [];
    for (const c of s.save.game.realm.crosses.items) c.units.ids = [];
    for (const d of s.save.game.realm.roads.items) d.units.items = [];
    day(s);
    expect(P[22]!.unk40a30).toBe(1); // число: то же
    step(s, 0, { type: 'provinceChangeOwner', province: 0, tribe: NEUTRALS });
    expect(open(s)).toBe(fresh(s));
  });
  it('соседи знакомятся при той же перерисовке, не раньше', () => {
    const s = start('vision-loss');
    step(s);
    const t = s.save.game.tribes;
    t[0]!.relation[YAXUNA] = t[YAXUNA]!.relation[0] = 0; // 25 (игрок) — 32 (Yaxuna) соседи
    realmMapDraw(s);
    expect(rel(s, 0, YAXUNA)).toBe(0);
    s.mapDirty = true;
    realmMapDraw(s);
    expect([rel(s, 0, YAXUNA), rel(s, YAXUNA, 0)]).toEqual([3, 3]); // число: Tribe_Init — нейтралитет
  });
});
