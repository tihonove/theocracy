// Формулы тактического ИИ (этап 17) — юнит-тесты со ссылкой на разбор stages/17-ai-tactics/out/notes-battleai.md (раздел, адрес).
import { describe, expect, it } from 'vitest';
import type { Man, Province } from '../src/core/index.ts';
import {
  advance, canJoin, capacity, center, clusterAdd, dirTo, formChar, groupRadius, insertRandom, mapCell, memberForm, near, updateType,
  type AiGroup, type AiTeam, type EnemyCluster,
} from '../src/ai/tactics/index.ts';

const man = (index: number, caste: number, x = 0, y = 0, hp = 10): Man => ({ index, caste, x, y, cur: [hp, 1, 1, 1], doing: 0, building: 0 } as unknown as Man); // число: поля
const P = { buildings: [] } as unknown as Province;

describe('T3 InsertRandom (§3.2, 0x8054840 / 0x805d8d0): r = ⌊Rnd·(n+1)⌋ — после r-го узла, r = n — в конец', () => {
  it('пустой список — единственный; r < n — вставка после r-го', () => {
    const rng = { count: 0, x: 0 };
    const l: number[] = [];
    insertRandom(l, 1, rng);
    expect(l).toEqual([1]);
    for (let k = 2; k < 40; k++) insertRandom(l, k, rng); // число: 38 вставок
    expect(l.length).toBe(39); // число: длина
    expect(l[0]).toBe(1); // r ≥ 0 — голова не вытесняется никогда
    expect(rng.count).toBe(39); // число: 1 Rnd на вставку
  });
});

describe('T4/T5 кластеры (§4.1, 0x805d500, 0x805d8d0, 0x805df60)', () => {
  const by = new Map<number, Man>();
  const m = (i: number, x: number, y: number) => { const r = man(i, 26, x, y); by.set(i, r); return r; }; // число: мечник
  const get = (i: number) => by.get(i) ?? null;
  it('near: пустой — да; член-фронт (flag 1) с dx² + dy² < 226 — да; 226 — нет; не фронт — нет', () => {
    const e: EnemyCluster = { id: 1, x: 0, y: 0, w: 0, h: 0, men: [] };
    expect(near(e, m(1, 10, 10), get, P)).toBe(true);
    e.men.push({ man: 1, flag: 1 });
    expect(near(e, m(2, 25, 10), get, P)).toBe(true); // 15² = 225 < 226
    expect(near(e, m(3, 25, 11), get, P)).toBe(false); // 225 + 1 = 226
    e.men[0].flag = 2;
    expect(near(e, m(4, 11, 10), get, P)).toBe(false);
  });
  it('рамка: уменьшение x не растит ширину (так в коде), центр — x + (w >> 1)', () => {
    const e: EnemyCluster = { id: 1, x: 0, y: 0, w: 0, h: 0, men: [] };
    const rng = { count: 0, x: 0 };
    clusterAdd(e, { man: 1, flag: 2 }, m(1, 10, 20), rng); // число: клетка
    clusterAdd(e, { man: 2, flag: 2 }, m(2, 14, 26), rng); // число: клетка
    expect([e.x, e.y, e.w, e.h]).toEqual([10, 20, 4, 6]); // число: рамка
    clusterAdd(e, { man: 3, flag: 2 }, m(3, 6, 18), rng); // число: левее и выше
    expect([e.x, e.y, e.w, e.h]).toEqual([6, 18, 4, 6]); // число: правый край «уехал»
    expect(center(e)).toEqual({ x: 8, y: 21 }); // число: 6 + 2, 18 + 3
    expect(e.men.every(n => n.flag === 0)).toBe(true);
    expect(advance(e)).toBe(true);
    expect(advance(e)).toBe(false);
  });
});

describe('T10 радиус группы (§3.6, 0x805a8e0): min(50, ⌊√(484·n)⌋ >> 1) ✅ 3 → 19', () => {
  const g = (n: number) => ({ teams: new Array(n).fill(null) } as unknown as AiGroup);
  it.each([[1, 11], [3, 19], [4, 22], [20, 49], [21, 50], [40, 50]])('%i команд → %i', (n, r) => { expect(groupRadius(g(n))).toBe(r); }); // число: таблица
});

describe('T13/T14 тип команды и «можно вступить» (§6.2, 0x8054fb0, 0x80551c0)', () => {
  // формации: 5 (мечи в мечи+копья) — 2 места, 6 (копья) — 1 место; прочие — по 1
  const forms = Array.from({ length: 13 }, (_, f) => (f === 5 ? '11' : '1').padEnd(121, 'O')); // число: 13 формаций × 121
  const ops = { canLead: () => true };
  const by = new Map<number, Man>();
  const add = (t: AiTeam, i: number, c: number) => { by.set(i, man(i, c)); t.men.push({ man: i, flag: 2 }); updateType(t, j => by.get(j) ?? null, ops); }; // число: flag 2
  it('ёмкость = число клеток 1…9; формация члена по типу и касте', () => {
    expect(capacity(forms, 5)).toBe(2); // число: формация 5
    expect(memberForm(5, 26)).toBe(5); // число: мечник в типе 5
    expect(memberForm(6, 6)).toBe(8); // число: лучник в типе 6
    expect(memberForm(7, 26)).toBe(-1); // мечник в типе 7 — нет
    expect(formChar(forms, 5, 0, 1)).toBe('1');
  });
  it('мечник → 0; + копейщик → 5; лучник в тип 5 не вступает; типы 5–8 — строго меньше ёмкости', () => {
    const t: AiTeam = { type: 9, timer: 0, men: [] }; // число: тип 9 — не определён
    add(t, 1, 26); // число: мечник
    expect(t.type).toBe(0);
    add(t, 2, 1); // копейщик
    expect(t.type).toBe(5); // число: тип 5
    const get = (j: number) => by.get(j) ?? null;
    expect(canJoin(t, man(3, 6), forms, get, ops)).toBe(false); // число: лучник
    expect(canJoin(t, man(4, 26), forms, get, ops)).toBe(true); // 1 мечник < 2
    add(t, 5, 26); // число: второй мечник
    expect(canJoin(t, man(6, 26), forms, get, ops)).toBe(false); // 2 < 2 — нет
    expect(canJoin(t, man(7, 1), forms, get, ops)).toBe(false); // число: копейщиков 1 < 1 — нет
  });
  it('мечи + копья + луки: лучников больше всех — копья вон (S < A или P < A, затем S < P или A < P)', () => {
    const t: AiTeam = { type: 9, timer: 0, men: [] }; // число: тип 9
    [[10, 26], [11, 1], [12, 6], [13, 6], [14, 6]].forEach(([i, c]) => add(t, i, c)); // число: касты
    expect(t.type).toBe(6); // число: S < P? нет (1 = 1) → P := 0 → мечи + луки
  });
});

describe('T22/T23 направление и клетка карты (FUN_0805a950 = FUN_0809cf50; DAT_0865a420)', () => {
  it('направления по осям и диагоналям', () => {
    expect(dirTo({ x: 10, y: 10 }, { x: 10, y: 4 })).toBe(0); // число: вверх (y − 6)
    expect(dirTo({ x: 10, y: 10 }, { x: 14, y: 10 })).toBe(2); // число: вправо
    expect(dirTo({ x: 10, y: 10 }, { x: 10, y: 16 })).toBe(4); // число: вниз
    expect(dirTo({ x: 10, y: 10 }, { x: 6, y: 10 })).toBe(6); // число: влево
  });
  it('клетка людей → клетка карты', () => {
    expect(mapCell({ x: 9, y: 12 })).toEqual({ x: 3, y: 4 }); // число: 9/3, (12/6)·2
  });
});
