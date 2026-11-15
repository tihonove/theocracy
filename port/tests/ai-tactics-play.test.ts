// Боевой ИИ в игре (этап 17, дымовой): вход игрока в 31 (Axocopan, армия 158) из сохранения этапа 10 через такт ядра с
// набором модулей игры (PLAY_MODULES: ai=original = ИИ державы + withTactics) и картой — SetupBattleAI/Init при входе,
// Process на шаге 14 кадра; 200 кадров без ошибок, группы ИИ получают цель (кластер людей игрока).
import { describe, expect, it } from 'vitest';
import { resolveModules, stepInPlace, PROVINCE_FRAME_US, type World } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { hasScen, scenState } from './lib/realm-oracle.ts';
import { selap, tribeDescr } from './lib/realm.ts';
import { formsOf } from './lib/ai-tactics.ts';
import { battleOps } from '../src/combat/index.ts';
import { provRes } from './lib/province-frames.ts';

const PROV = 31; // число: Axocopan
describe.skipIf(!hasScen('e0-attack-31', 'after.tsg'))('боевой ИИ в такте ядра (PLAY_MODULES)', () => {
  it('вход в 31 → Init (3 отряда Comm1), 200 кадров: автомат идёт по кругу, группе назначена цель', async () => {
    const s = scenState('e0-attack-31', 'after.tsg');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, PROV).province));
    const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]), tribeDescr, tribeForms: formsOf };
    const mods = resolveModules(PLAY_MODULES, REGISTRY), P = selap();
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: PROV }] }, mods, P, world);
    const p = s.save.game.realm.provinces.items[PROV], l = p.men[1]; // число: Axocopan
    // люди игрока из точки входа — в провинцию у точки (FUN_081c6500; в порте не сделано — вне этапа 17 ❓): свободные клетки
    const ops = battleOps(s, PROV, { params: P, rng: s.rng.main, emit: () => {}, dispatch: () => {}, terrain: world.terrain });
    for (const e of p.enterPositions) {
      const men = [...e.men.groups.flatMap(g => [g.leader, ...g.members]), ...e.men.singles];
      if (!men.length) continue;
      const free = ops!.freePlaces({ x: e.x, y: e.y }, men.length, 1, true);
      (p.men[0] ??= { groups: [], singles: [] }).groups.push(...e.men.groups); p.men[0].singles.push(...e.men.singles);
      e.men = { groups: [], singles: [] };
      for (const m of men) ops!.placeAt(m, free.shift() ?? null);
    }
    expect(s.battleAi?.aiTribe).toBe(1);
    expect(l.groups.filter(g => g.leader.caste === 10).length).toBe(3); // число: 3 Comm1
    const states = new Set<number>();
    let targeted = false;
    for (let f = 0; f < 200; f++) { // число: кадров
      stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world);
      if (!s.battleAi) break;
      states.add(s.battleAi.state);
      if (s.battleAi.groups.some(g => g.target)) targeted = true;
    }
    expect(states.size).toBe(13); // число: все состояния
    expect(targeted).toBe(true);
  }, 120000);
});
