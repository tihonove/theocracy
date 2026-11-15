// Формулы тактического ИИ (этап 17) — юнит-тесты со ссылкой на разбор stages/17-ai-tactics/out/notes-battleai.md (раздел, адрес).
import { describe, expect, it } from 'vitest';
import type { BattleOps, GameState, Man, Province, SimContext } from '../src/core/index.ts';
import {
  advance, battleProcess, canJoin, capacity, center, clusterAdd, commit, dirTo, formChar, groupPos, groupRadius, insertRandom, mapCell,
  memberForm, near, refreshFormation, teamPos, updateType,
  type AiGroup, type AiTeam, type BattleAi, type EnemyCluster,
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

const team = (...ids: number[]): AiTeam => ({ type: 0, timer: 0, men: ids.map(m => ({ man: m, flag: 2 })) }); // число: тип 0
const cluster = (id: number, x: number, y: number, n = 1): EnemyCluster => ({ id, x, y, w: 0, h: 0, men: Array.from({ length: n }, (_, i) => ({ man: 900 + i, flag: 2 })) }); // число: номера людей
const aiOf = (o: Partial<BattleAi>): BattleAi => ({ province: 0, aiTribe: 1, player: 0, fresh: true, defender: true, entry: [0, 0], state: 1, nextGroupId: 1, forms: [], groups: [], enemies: [], old: [], clusters: [], ...o }); // число: поля по умолчанию

describe('T8 commit — состояние 4 (§4.4, 0x8060450 / 0x80608f0): |старый| < |новый| — номер переходит, иначе цели групп := 0', () => {
  it('номер переходит к большему новому; у меньшего цели групп с номером старого снимаются; пустые новые удаляются', () => {
    const g1: AiGroup = { type: 1, target: 7, route: [], cur: -1, moveTimer: 0, moveTries: 0, teams: [] }; // число: цель 7
    const g2: AiGroup = { ...g1, target: 8, teams: [] }; // число: цель 8
    const ai = aiOf({ groups: [g1, g2], old: [cluster(7, 0, 0, 2), cluster(8, 0, 0, 3), cluster(9, 0, 0, 1)], clusters: [cluster(21, 0, 0, 3), cluster(22, 0, 0, 3), cluster(23, 0, 0, 0)] }); // число: размеры
    commit(ai);
    expect(ai.clusters.map(c => c.id)).toEqual([7, 22]); // число: 2 < 3 — номер 7 перешёл; 3 = 3 — нет; пустой удалён
    expect([g1.target, g2.target]).toEqual([7, 0]); // число: цель 8 снята
    expect(ai.old).toEqual([]);
  });
});

describe('T9 выбор цели группы — состояние 8 (§4.8 таблица, 0x8060ae0): минимум (cx−px)² + (cy−py)² беззнаково, первый при равенстве', () => {
  const run = (clusters: EnemyCluster[], target = 0) => {
    const l = { ...man(5, 10, 100, 100), tribe: 1 } as Man; // число: Comm1 ИИ в (100, 100)
    const p = { men: [null, { groups: [], singles: [l] }], buildings: [] } as unknown as Province;
    const g: AiGroup = { type: 1, target, route: [], cur: -1, moveTimer: 0, moveTries: 0, teams: [team(5)] };
    const s = { save: { game: { realm: { provinces: { items: [p] } } } }, battleAi: aiOf({ state: 8, groups: [g], clusters }) } as unknown as GameState; // число: состояние 8
    const ops = { promoteCaste: () => 42, isFormationLeader: () => false, canLead: () => false } as unknown as BattleOps; // число: 42 — не повышается
    battleProcess(s, 0, { battleOps: () => ops, rng: { count: 0, x: 0 } } as unknown as SimContext);
    return g.target;
  };
  it('ближайший по центру рамки; равные — первый; цель уже есть — не трогается; кластеров нет — 0', () => {
    expect(run([cluster(1, 130, 100), cluster(2, 90, 105), cluster(3, 100, 120)])).toBe(2); // число: d² 900, 125, 400
    expect(run([cluster(4, 110, 100), cluster(5, 100, 110)])).toBe(4); // число: 100 = 100 — первый
    expect(run([cluster(6, 101, 100)], 9)).toBe(9); // число: цель 9 сохраняется
    expect(run([])).toBe(0); // «I'm boring... there's no enemies»
  });
});

describe('T11 позиции команды и группы (§5.1, cAITeam::GetPosition 0x8057840, cAIGroup::GetPosition 0x805a780)', () => {
  const men = new Map<number, Man>();
  const put = (i: number, caste: number, x: number, y: number, building = 0) => { const m = { ...man(i, caste, x, y), building } as Man; men.set(i, m); return m; };
  const P2 = { buildings: [{ index: 77, x: 10, y: 20, h: 4 }] } as unknown as Province; // число: здание (10, 20), высота 4
  const e = { p: P2, man: (i: number) => men.get(i) ?? null } as unknown as Parameters<typeof teamPos>[0];
  it('команда: командир — его клетка (в здании — центр здания); без командира — член, ближайший к среднему (первый при равенстве)', () => {
    put(1, 10, 50, 60); put(2, 26, 0, 0); // число: Comm1 и мечник
    expect(teamPos(e, team(2, 1))).toEqual({ x: 50, y: 60 }); // число: клетка командира
    put(3, 10, 0, 0, 77); // число: Comm1 в здании 77
    expect(teamPos(e, team(3))).toEqual({ x: 31, y: 66 }); // число: yc = 20 + 2 = 22 → (3·10 + (~22 & 1), 3·22)
    put(4, 26, 10, 10); put(5, 26, 20, 10); put(6, 26, 14, 10); // число: среднее (14, 10)
    expect(teamPos(e, team(4, 5, 6))).toEqual({ x: 14, y: 10 }); // число: ближайший — №6
    put(7, 26, 10, 10); put(8, 26, 20, 10); // число: среднее (15, 10) — равные расстояния
    expect(teamPos(e, team(7, 8))).toEqual({ x: 10, y: 10 }); // число: первый
  });
  it('группа: позиция команды, ближайшая к среднему позиций команд', () => {
    put(11, 10, 0, 0); put(12, 10, 30, 0); put(13, 10, 12, 0); // число: командиры трёх команд
    const g: AiGroup = { type: 1, target: 0, route: [], cur: -1, moveTimer: 0, moveTries: 0, teams: [team(11), team(12), team(13)] };
    expect(groupPos(e, g)).toEqual({ x: 12, y: 0 }); // число: среднее (14, 0) → ближайшая (12, 0)
  });
});

describe('T18 RefreshFormation (§6.4, 0x8057190): человек с худшей занятой клетки — на лучшую пустую, пока лучшая пустая > худшей занятой', () => {
  it('перенос с «1» на «9»; дальше «9» занят, лучшая пустая «1» — стоп', () => {
    const f0 = [...'O'.repeat(121)];
    const at = (a: number, b: number) => a * 11 + b; // число: [a·11 + b]
    f0[at(5, 5)] = '0'; f0[at(5, 6)] = '9'; f0[at(5, 7)] = '1'; // число: командир, лучшая и худшая клетки
    const forms = [f0.join('')];
    const l = { ...man(1, 10), formationLeading: 1 } as Man, w = man(2, 26); // число: Comm1, мечник
    const by = new Map([[1, l], [2, w]]);
    const grid = new Map<string, number>([['5,5', 1], ['5,7', 2]]); // число: командир, мечник на «1»
    const moves: [number, number, number][] = [];
    const ops = {
      isFormationLeader: (m: Man) => m === l,
      placeMan: (_l: Man, a: number, b: number) => grid.get(`${a},${b}`) ?? 0,
      setPlace: (_l: Man, m: Man, a: number, b: number) => { for (const [k, v] of grid) if (v === m.index) grid.delete(k); grid.set(`${a},${b}`, m.index); moves.push([m.index, a, b]); },
    } as unknown as BattleOps;
    refreshFormation(team(1, 2), forms, i => by.get(i) ?? null, ops);
    expect(moves).toEqual([[2, 5, 6]]); // число: мечник — на «9»
  });
});

