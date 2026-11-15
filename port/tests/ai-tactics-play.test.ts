// Боевой ИИ в игре (этап 17, дымовой): вход игрока в 31 (Axocopan, армия 158) из сохранения этапа 10 через такт ядра с
// набором модулей игры (PLAY_MODULES: ai=original = ИИ державы + withTactics) и картой — SetupBattleAI/Init при входе,
// люди игрока из точки входа — в провинцию (FUN_081c6500, ядро); Process на шаге 14 кадра; 200 кадров без ошибок, группы
// ИИ получают цель (кластер людей игрока), бой идёт (люди гибнут).
import { describe, expect, it } from 'vitest';
import { resolveModules, stepInPlace, PROVINCE_FRAME_US, type World } from '../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { originalAi } from '../src/ai/index.ts';
import { withTactics } from '../src/ai/tactics/index.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { hasScen, scenState } from './lib/realm-oracle.ts';
import { selap, tribeDescr } from './lib/realm.ts';
import { formsOf } from './lib/ai-tactics.ts';
import { provRes } from './lib/province-frames.ts';

const PROV = 31; // число: Axocopan
describe.skipIf(!hasScen('e0-attack-31', 'after.tsg'))('боевой ИИ в такте ядра (PLAY_MODULES)', () => {
  it('вход в 31 → Init (3 отряда Comm1), 1000 кадров: автомат идёт по кругу, группе назначена цель, ИИ дошёл и бой идёт', async () => {
    const s = scenState('e0-attack-31', 'after.tsg');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, PROV).province));
    const world: World = { terrain: (i, framed = true) => provinceTerrain(res, s.save.game.realm.provinces.items[i], framed), tribeDescr, tribeForms: formsOf };
    const mods = resolveModules(PLAY_MODULES, REGISTRY), P = selap();
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: PROV }] }, mods, P, world);
    const p = s.save.game.realm.provinces.items[PROV], l = p.men[1]; // число: Axocopan
    expect(p.enterPositions.every(e => !e.men.groups.length && !e.men.singles.length)).toBe(true); // FUN_081c6500 — люди игрока в провинции
    expect(p.men[0]?.singles.length ?? 0).toBeGreaterThan(0);
    expect(s.battleAi?.aiTribe).toBe(1);
    expect(l.groups.filter(g => g.leader.caste === 10).length).toBe(3); // число: 3 Comm1
    const states = new Set<number>();
    let targeted = false;
    const alive0 = [0, 1].map(t => (p.men[t] ? [...p.men[t].groups.flatMap(g => [g.leader, ...g.members]), ...p.men[t].singles] : []).filter(m => m.cur[0] > 0).length); // число: игрок, Axocopan
    for (let f = 0; f < 1000; f++) { // число: кадров (B3: первые потери — кадр 204, игрок потерял всех к 581; порт — позже ❓ assumptions.md «темп боя»)
      stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, P, world);
      if (!s.battleAi) break;
      states.add(s.battleAi.state);
      if (s.battleAi.groups.some(g => g.target)) targeted = true;
    }
    expect(states.size).toBe(13); // число: все состояния
    expect(targeted).toBe(true);
    const alive1 = [0, 1].map(t => (p.men[t] ? [...p.men[t].groups.flatMap(g => [g.leader, ...g.members]), ...p.men[t].singles] : []).filter(m => m.cur[0] > 0).length); // число: игрок, Axocopan
    expect(alive1[0] + alive1[1]).toBeLessThan(alive0[0] + alive0[1]); // бой идёт: есть потери
  }, 120000);

  it('обработчик миссий запрещает боевой ИИ (cMissionHandler::vslot5 0x8217cd0 → нет FUN_08060ec0; notes-battleai.md §1.1): withTactics(…, () => false) — боевого ИИ нет, люди ИИ ставятся обычной расстановкой (FUN_081ca040 без пропуска племён)', async () => {
    const s = scenState('e0-attack-31', 'after.tsg');
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, PROV).province));
    const world: World = { terrain: (i, framed = true) => provinceTerrain(res, s.save.game.realm.provinces.items[i], framed), tribeDescr, tribeForms: formsOf };
    const mods = { ...resolveModules(PLAY_MODULES, REGISTRY), ai: withTactics(originalAi(), () => false) };
    stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: PROV }] }, mods, selap(), world);
    expect(s.battleAi ?? null).toBeNull();
    const l = s.save.game.realm.provinces.items[PROV].men[1]; // число: Axocopan
    const ai = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].filter(m => m.cur[0] > 0);
    expect(ai.length).toBeGreaterThan(100); // число: армия 158 + рабочие
    expect(l.groups.filter(g => g.leader.caste === 10).length).toBe(0); // число: Comm1 нет — Init не было
    expect(ai.filter(m => m.x === 0xffff && !m.building).length).toBe(0); // число: 0xffff — без места; все стоят (расстановка без места)
    for (let f = 0; f < 30; f++) stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, selap(), world); // число: кадров — боевой ИИ так и не появляется
    expect(s.battleAi ?? null).toBeNull();
  }, 120000);
});

