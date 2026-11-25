// Этап 26: найденные источники расхождения ГСЧ и боя с эталоном — по одному тесту на место в коде оригинала (адрес).
// Разложение вызовов эталона по вызывающим — трасса rndshim (stages/26-battle-exact/out/notes-rng.md); бой кадр в кадр —
// tests/combat-rng-exact.test.ts.
import { describe, expect, it } from 'vitest';
import { rngInit, type ProvinceTerrain } from '../src/core/index.ts';
import {
  dropLook, fightOf, gridFor, mapPrepRng, newLook, postEnemyLook, provLive, radarDitherCells, radarRng, shellEnterRng,
  waveLevel, waveMap, liveOf, MODE, type CombatEnv,
} from '../src/combat/index.ts';
import { field, put, setCell, ROCK } from './lib/move.ts';

const terrain = (w: number, h: number, fill: number, anim: number[] = []): ProvinceTerrain =>
  ({ w, h, flags: new Uint8Array(h * w + (h >> 1) + 1).fill(fill), tiles: new Uint16Array(h * w + (h >> 1) + 1), animStartModes: anim });

describe('ГСЧ входа в провинцию (вид и подготовка карты тратят RandomServer)', () => {
  it('cVOManInfo::cVOManInfo+0x492 (оболочка FUN_080bb590+0x103, до vslot1): 2 вызова', () => {
    const r = rngInit();
    shellEnterRng(r);
    expect(r.count).toBe(2); // число: две cVOManInfo боковой панели
  });
  it('FUN_0814d600 (режим старта 1 — 1 Rnd) и птицы cProvince::vslot1+0xa7a / cBird::cBird 0x8174740 / FUN_081762e0: ⌊W·H/100⌋ птиц по 4–5 Rnd', () => {
    const r = rngInit();
    mapPrepRng(terrain(97, 164, 2, [1, 0, 1, 1]), r); // число: карта 31 — W 97, H 164 (159 птиц); анимации: 3 случайных старта
    const birds = Math.floor(97 * 164 / 100); // число: формула числа птиц
    expect(r.count - 3).toBeGreaterThanOrEqual(4 * birds); // число: вид + фаза + место (2)
    expect(r.count - 3).toBeLessThanOrEqual(5 * birds); // число: у видов 2 и 5 — ещё 1
  });
  it('радар FUN_08124a80 → FUN_08125e80 → FUN_08124330 (vslot1+0xdd0): 8 Rnd на клетку типа 2, 3, 6 (11 → 5), в строке W + (y & 1)', () => {
    const t = terrain(4, 3, 2);
    t.flags[0] = 0x45; t.flags[1] = 0x0b; t.flags[2] = 0x43; t.flags[3] = 0x86; // число: флаги 0x40/0x80 не мешают; 11 → 5 без крапинок
    expect(radarDitherCells(t)).toBe(4 + 5 + 4 - 2); // число: 13 клеток (строка 1 — W + 1), без 0x45 и 0x0b
    const r = rngInit();
    radarRng(t, r);
    expect(r.count).toBe(8 * 11); // число: 8 крапинок на клетку
  });
});

describe('бой: места кода оригинала, найденные по трассе эталона', () => {
  it('FUN_081520e0: волна по карте обнуляет уровень первой строкой — цель непроходима: уровень (цена) 0; дошла — уровень + 1', () => {
    const f = field();
    const g = gridFor(f.s, f.province, () => f.t)!;
    setCell(f, 20, 20, ROCK);
    waveLevel.last = 19; // число: уровень прошлой волны
    expect(waveMap(g, { x: 10, y: 20 }, { x: 20, y: 20 })).toBeNull();
    expect(waveLevel.last).toBe(0);
    const p = waveMap(g, { x: 10, y: 20 }, { x: 14, y: 20 });
    expect(p).not.toBeNull();
    expect(waveLevel.last).toBeGreaterThan(p!.length > 0 ? 1 : 0); // уровень находки + 1 (FUN_08154230 — радиус очистки)
  });
  it('FUN_08065090: снять запрос осмотра — тип +0x18 := 10, «готов» := 0, задержка прежняя', () => {
    const f = field();
    const m = put(f, 'Swordsman', 30, 30, 1);
    const pc = provLive(f.s.save.game.realm.provinces.items[f.province]);
    const env = { playerTribe: 0, relation: () => 0 } as unknown as CombatEnv;
    postEnemyLook(pc, m, 20, env, 7); // число: радиус, задержка
    dropLook(pc, m);
    const l = fightOf(m).look;
    expect([l.type, l.delay, l.ready, pc.looks?.includes(m.index)]).toEqual([10, 7, false, false]); // число: тип «пусто», задержка 7
    expect(newLook().type).toBe(10); // число: новый запрос — «пусто»
  });
  it('Man_UpdateSpeed 0x80995f0: строевой командир идёт не быстрее подчинённых в ногу (Follow 0xe)', async () => {
    const { speedNow, moveCtx } = await import('../src/combat/index.ts');
    const f = field();
    const l = put(f, 'Comm1', 20, 20, 1), a = put(f, 'Swordsman', 21, 20, 1);
    l.formationLeading = 1;
    const p = f.s.save.game.realm.provinces.items[f.province];
    const tl = p.men[1]!;
    tl.singles = tl.singles.filter(x => x !== a);
    const gr = tl.groups.find(x => x.leader === l) ?? (tl.singles.splice(tl.singles.indexOf(l), 1), tl.groups.push({ leader: l, members: [] } as never), tl.groups.at(-1)!);
    gr.members.push(a);
    a.cur[1] = Math.trunc(a.max[1] / 2); // число: половина выносливости — медленнее
    const c = moveCtx(f.s, f.province, gridFor(f.s, f.province, () => f.t)!, { params: f.params, rng: f.s.rng.main, emit: () => {}, dispatch: () => {} } as never);
    const alone = speedNow(c, l);
    const lr = liveOf(a).rt; lr.mode = MODE.follow; lr.status = 0xe; // число: в ногу
    const slow = speedNow(c, a);
    expect(slow).toBeLessThan(alone);
    expect(speedNow(c, l)).toBe(slow);
  });
});
