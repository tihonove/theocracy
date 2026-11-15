// Т26 — жрецы ИИ в бою: AI_PriestCastSpells 0x80584f0 и таблица FUN_08058410 (stages/17-ai-tactics/out/notes-battleai.md §7,
// stages/9-magic/out/mechanics.md §2.8). Сверка с эталоном — ai-tactics-process-oracle (B3: кадры 206 и 466, 2 Rnd).
import { describe, expect, it } from 'vitest';
import { defaultParams, type BattleOps, type GameState, type Man, type ManCell, type SimContext } from '../src/core/index.ts';
import { CATEGORY, NO_CAT, category, priestCastSpells, priestsState, type PriestNode } from '../src/ai/tactics/priests.ts';
import type { AiTeam } from '../src/ai/tactics/index.ts';

const AI = 1, PL = 0; // число: племена
const mk = (index: number, tribe: number, caste: number, x: number, y: number, o: Partial<Man> = {}): Man =>
  ({ index, tribe, caste, x, y, cur: [10, 1, 1, 1], max: [10, 1, 1, 1], doing: 0, building: 0, sphere: 1, isHighPriest: 0, ...o } as unknown as Man); // число: поля

interface Log { select: [number, number][]; at: [number, number][]; point: [number, ManCell][] }
function world(men: Man[], o: { frames?: number; looks?: Record<string, Man[]>; retaliate?: boolean; own?: Set<number>; caster?: (m: Man) => boolean } = {}) {
  const by = new Map(men.map(m => [m.index, m]));
  const log: Log = { select: [], at: [], point: [] };
  const ops = {
    manAt: (x: number, y: number) => men.find(m => m.x === x && m.y === y) ?? null,
    lookAll: (at: ManCell, r: number) => o.looks?.[`${at.x},${at.y},${r}`] ?? [],
    vision: () => 8, // число: обзор → радиус 24
    canRetaliate: () => !!o.retaliate,
    ownSpellOn: (m: Man) => !!o.own?.has(m.index),
    isCaster: o.caster ?? ((m: Man) => m.caste === 21), // число: жрец Луны
    selectSpell: (m: Man, b: number) => { log.select.push([m.index, b]); },
    castAt: (m: Man, t: Man) => { log.at.push([m.index, t.index]); },
    castAtPoint: (m: Man, at: ManCell) => { log.point.push([m.index, at]); },
  } as unknown as BattleOps;
  const relation = new Array(11).fill(0); // число: 11 племён
  const s = { screen: { kind: 'province', province: 31, accUs: 0, frames: o.frames ?? 100 }, save: { game: { tribes: [{ relation }, { relation }] } } } as unknown as GameState; // число: кадр
  const rng = { count: 0, x: 12345 }; // число: зерно
  const ctx = { rng, params: defaultParams() } as unknown as SimContext;
  return { e: { s, ops, man: (i: number) => by.get(i) ?? null, ctx }, log, rng };
}
const team = (...ids: number[]): AiTeam => ({ type: 0, timer: 0, men: ids.map(man => ({ man, flag: 2 })) });

describe('Т26 таблица категорий FUN_08058410 (objdump, jump-таблицы 0x82f4088…0x82f4100)', () => {
  it('сфера × кнопка; сфера 5 и выше — 7', () => {
    expect(CATEGORY).toEqual([[0, 4, 1, 2, 1, 1], [0, 4, 1, 2, 2, 5], [0, 4, 1, 0, 1, 5], [7, 4, 1, 1, 3, 5], [0, 4, 1, 2, 6, 4]]); // число: таблица
    expect(category(5, 0)).toBe(NO_CAT); // число: сфера «нет»
    expect(category(3, 0)).toBe(NO_CAT); // число: Природа, кнопка 0
  });
});

describe('Т26 AI_PriestCastSpells 0x80584f0', () => {
  it('никого вокруг — категория 7: ГСЧ не тратится, приказов нет; lastFrame := кадр', () => {
    const p = mk(1, AI, 21, 50, 50); // число: жрец Луны
    const { e, log, rng } = world([p]);
    const n: PriestNode = { man: 1, flag: 2 };
    priestCastSpells(e, team(1), n);
    expect(rng.count).toBe(0);
    expect(log.select).toEqual([]);
    expect(n.last).toBe(100); // число: кадр
    expect(n.t).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('самозащита (4): враг рядом 50, может ответить +50 → SelectSpell кнопки 1; перерыв [T/2, T]; 2 Rnd', () => {
    const p = mk(1, AI, 21, 50, 50), en = mk(2, PL, 26, 51, 49); // число: сосед (чётная строка, направление 1)
    const { e, log, rng } = world([p, en], { retaliate: true });
    const n: PriestNode = { man: 1, flag: 2 };
    priestCastSpells(e, team(1), n);
    expect(log.select).toEqual([[1, 1]]); // число: кнопка 1 — категория 4
    expect(rng.count).toBe(2); // число: кнопка + перерыв
    const T = e.ctx.params.TRIBE1_CAST_TIME;
    expect(n.t![1]).toBeGreaterThanOrEqual(T >> 1);
    expect(n.t![1]).toBeLessThanOrEqual(T);
  });
  it('своё заклинание на жреце (prov.vslot44) — самозащиты нет', () => {
    const p = mk(1, AI, 21, 50, 50), en = mk(2, PL, 26, 51, 49); // число: клетки
    const { e, log } = world([p, en], { own: new Set([1]) });
    priestCastSpells(e, team(1), { man: 1, flag: 2 });
    expect(log.select).toEqual([]);
  });
  it('таймеры: t −= кадр − прошлый, не ниже 0; занятая кнопка не выбирается', () => {
    const p = mk(1, AI, 21, 50, 50), en = mk(2, PL, 26, 51, 49); // число: клетки
    const { e, log } = world([p, en], { frames: 300 }); // число: кадр
    const n: PriestNode = { man: 1, flag: 2, t: [0, 250, 0, 0, 0, 0], last: 100 }; // число: кнопка 1 — ещё 50 кадров
    priestCastSpells(e, team(1), n);
    expect(n.t![1]).toBe(50); // число: 250 − 200
    expect(log.select).toEqual([]); // категория 4 недоступна
    const n2: PriestNode = { man: 1, flag: 2, t: [0, 150, 0, 0, 0, 0], last: 100 }; // число: 150 − 200 → 0
    priestCastSpells(e, team(1), n2);
    expect(log.select).toEqual([[1, 1]]);
  });
  it('на своего (2): доля врагов r > 30 → (5r − 150)·20/70; CastAt(командир команды)', () => {
    const p = mk(1, AI, 21, 50, 50), l = mk(3, AI, 10, 40, 40); // число: жрец, Comm1
    const around = [p, l, mk(4, PL, 26, 60, 60), mk(5, PL, 26, 61, 61), mk(6, AI, 26, 62, 62)]; // число: 2 врага из 5 = 40 %
    const { e, log, rng } = world([p, l, ...around.slice(2)], { looks: { '50,50,24': around } }); // число: 3·8
    priestCastSpells(e, team(3, 1), { man: 1, flag: 2 });
    expect(log.select).toEqual([[1, 3]]); // число: Луна, кнопка 3 — категория 2
    expect(log.at).toEqual([[1, 3]]);
    expect(rng.count).toBe(2); // число: 2 Rnd
  });
  it('лечение (3): ошибка оригинала — при HP < максимума потеря 0 (max := hp), выбирается только при HP > максимума', () => {
    const p = mk(1, 1, 23, 50, 50, { sphere: 3, isHighPriest: 1 }), l = mk(3, AI, 10, 40, 40, { cur: [5, 1, 1, 1] }); // число: верховный жрец Природы (кнопка 4 — категория 3), раненый Comm1
    const w1 = world([p, l]);
    priestCastSpells(w1.e, team(3, 1), { man: 1, flag: 2 });
    expect(w1.rng.count).toBe(0); // потеря «0» — категории нет
    const l2 = mk(3, AI, 10, 40, 40, { cur: [30, 1, 1, 1] }); // число: HP 30 > 10 (бонус)
    const w2 = world([p, l2]);
    priestCastSpells(w2.e, team(3, 1), { man: 1, flag: 2 });
    expect(w2.rng.count).toBe(2); // число: кнопка + перерыв, приказа нет
    expect(w2.log.select).toEqual([]);
  });
  it('толпа (5): доля врагов в радиусе 5 > 50 → SelectSpell кнопки 5 (верховный)', () => {
    const p = mk(1, AI, 21, 50, 50, { isHighPriest: 1 }); // число: верховный жрец Луны
    const r5 = [p, mk(4, PL, 26, 51, 51), mk(5, PL, 26, 52, 52)]; // число: 2 из 3 = 66 %
    const { e, log } = world([p, ...r5.slice(1)], { looks: { '50,50,5': r5 } }); // число: радиус 5
    priestCastSpells(e, team(1), { man: 1, flag: 2 });
    expect(log.select).toEqual([[1, 5]]); // число: кнопка 5 — категория 5 у Луны
  });
  it('по площади (1): центр — среднее врагов (усечение), у центра > 50 % → CastAtPoint(центр); список 2 общий с категорией 5', () => {
    const p = mk(1, AI, 22, 10, 10, { sphere: 2 }); // число: жрец Звёзд
    const e1 = mk(4, PL, 26, 30, 31), e2 = mk(5, PL, 26, 33, 34); // число: центр (31, 32)
    const { e, log } = world([p, e1, e2], { looks: { '10,10,24': [p, e1, e2], '31,32,4': [e1, e2] } }); // число: радиусы
    priestCastSpells(e, team(1), { man: 1, flag: 2 });
    expect(log.select).toEqual([[1, 2]]); // число: Звёзды, кнопка 2 — категория 1 (кнопка 4 — у верховного)
    expect(log.point).toEqual([[1, { x: 31, y: 32 }]]); // число: центр
  });
  it('союзник (отношение 5) и племя 9 — не враги', () => {
    const p = mk(1, AI, 21, 50, 50), al = mk(2, 2, 26, 51, 49), it9 = mk(3, 9, 5, 51, 50); // число: соседи
    const { e, log } = world([p, al, it9]);
    (e.s.save.game.tribes[AI] as { relation: number[] }).relation = [0, 0, 5]; // число: союз с племенем 2
    priestCastSpells(e, team(1), { man: 1, flag: 2 });
    expect(log.select).toEqual([]);
  });
});

describe('Т26 состояние 11 (0x8060df0 → 0x8058380): иезуит — пусто, колдуют только vtable+0x80', () => {
  it('иезуит (27) и не колдун пропускаются', () => {
    const ch = mk(1, AI, 27, 50, 50), sw = mk(2, AI, 26, 60, 60), p = mk(3, AI, 21, 70, 70); // число: касты
    const en = mk(4, PL, 26, 71, 69); // число: рядом с жрецом
    const { e, log } = world([ch, sw, p, en], { caster: m => m.caste === 27 || m.caste === 21 }); // число: иезуит «колдует» — всё равно пропуск
    priestsState(e, [{ teams: [team(1, 2, 3)] }]);
    expect(log.select).toEqual([[3, 1]]); // число: только жрец
  });
});
