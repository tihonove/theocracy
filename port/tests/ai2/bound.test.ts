// Этап 44, порог Г-1 «строго»: нижняя граница смертей от голода при лучшей игре (scripts/ai2-bound.ts) и строгая строка
// отчёта (scripts/ai2-scenarios-lib.ts strictText). Проверка, а не правило ИИ: stages/44-ai2-economy/out/scenarios.md.
import { beforeAll, describe, expect, it } from 'vitest';
import { CASTES, newGame, paramsFromSelap, resolveModules, RESOURCE_NAMES, SELAP_PATH, stepInPlace, type Command, type GameState, type Params } from '../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { gameFile } from '../lib/data.ts';
import { idealFamine } from '../../scripts/ai2-bound.ts';
import { strictText } from '../../scripts/ai2-scenarios-lib.ts';

const TRIBE = 4; // число: племя, у которого в Prophecy бойцов больше, чем кормят руки (scenarios.md)
const CORN = RESOURCE_NAMES.indexOf('corn'), MEAT = RESOURCE_NAMES.indexOf('meat');
let params: Params, start: GameState;
beforeAll(async () => {
  params = paramsFromSelap(await diskFiles().read(SELAP_PATH));
  const { soakWorld } = await import('../playthrough/lib/soak-world.ts');
  start = newGame(gameFile('data/campaign/init.dat'));
  const sw = await soakWorld(diskFiles(), () => start);
  const mods = resolveModules(PLAY_MODULES.replace('ai=original', 'ai=own'), REGISTRY);
  mods.economy.loaded?.(start, params);
  stepInPlace(start, { dtUs: 0, commands: [1, 2, 3, 4, 5].map(tribe => ({ type: 'ai2Materialize', tribe }) as Command) }, mods, params, sw.world); // число: свои племена
});

const zeroFood = (s: GameState, i: number) => {
  const p = s.save.game.realm.provinces.items[i];
  for (const b of p.buildings) { b.stock[CORN] = 0; b.stock[MEAT] = 0; }
  for (const l of p.men) for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) { m.cargo[CORN] = 0; m.cargo[MEAT] = 0; }
};

describe('Г-1 строго: лучшая игра (scripts/ai2-bound.ts)', () => {
  it('без еды и без рук не прокормить бойцов: смерти есть; с горой еды — нет; людей в конце — не больше старта и рождений', () => {
    const own = start.save.game.realm.provinces.items.flatMap((p, i) => (p.owner === TRIBE ? [i] : []));
    const i = own[0];
    const famine = structuredClone(start);
    zeroFood(famine, i);
    const hungry = idealFamine(famine, i, params, 1);
    expect(hungry.deaths[0]).toBeGreaterThan(0);
    expect(hungry.stock0).toBe(0);
    expect(hungry.prod0).toBeLessThan(hungry.eat0);
    const rich = structuredClone(famine);
    rich.save.game.realm.provinces.items[i].buildings[0].stock[MEAT] = 1e6; // число: еды на годы
    const fed = idealFamine(rich, i, params, 1);
    expect(fed.deaths).toEqual([0]);
    expect(fed.peopleEnd).toBeGreaterThan(fed.eat0); // сытые рождают
    expect(hungry.peopleEnd).toBeLessThan(fed.peopleEnd);
  });
  it('руки — верхняя оценка: все рабы и земледельцы на лучшей постройке еды (выработка не меньше, чем у любой расстановки)', () => {
    const own = start.save.game.realm.provinces.items.flatMap((p, i) => (p.owner === TRIBE ? [i] : []));
    for (const i of own) {
      const p = start.save.game.realm.provinces.items[i], singles = p.men[TRIBE]?.singles ?? [];
      const r = idealFamine(start, i, params, 1);
      const hands = singles.filter(m => m.cur[0] > 0 && (m.caste === CASTES.indexOf('Slave') || m.caste === CASTES.indexOf('Farmer'))).length;
      expect(r.prod0).toBeLessThanOrEqual(hands * 8 + 1); // число: 8 — земледелец на мясе (MEATSTRENGTH·30/FARMER_MEAT_HOURS…), запас округления
      expect(r.prod0).toBeGreaterThanOrEqual(hands * 3 - 1); // число: 3 — раб на кукурузе
    }
  });
});

describe('строгая строка Г-1 (strictText)', () => {
  it('всего по годам и по провинциям, с нижней границей лучшей игры', () => {
    expect(strictText({ starvedBy: {}, bound: {} })).toBe('0 / 0 / 0');
    const b = { province: 17, deaths: [3, 1, 0], peopleEnd: 1, stockYears: [], eat0: 1, stock0: 0, prod0: 0, prodEnd: 0, schools: 0 }; // число: пример
    expect(strictText({ starvedBy: { 21: [0, 5, 1], 17: [2, 0, 0] }, bound: { 17: b } }))
      .toBe('2 / 5 / 1 (пр. 17: 2/0/0, лучшая игра ≥ 4; пр. 21: 0/5/1)');
  });
});
