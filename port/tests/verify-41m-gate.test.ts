// Этап 41, критерий 3 (аудит мутаций, stages/41-verify-tails/out/mutations.md M17–M20): капитуляция боя спрашивает миссии
// провинции — шаг 16 cProvince::Do: слот 13 MissionList_AllowAutoBattle (0x81dad36) и слот 14 MissionList_AllSlot14
// (0x81dad5e) 📖. Проводка: реестр (registry.ts) подставляет missions allowAutoBattle / allowSurrender в originalCombat(gate),
// модуль боя отдаёт их кадру боя (combat/index.ts → combatFrame(…, battle.allow)). Кадр боя здесь подменён — тест смотрит
// только, что именно доходит до surrenderFrame. Провинция 19 (М1 Mountain Village, не решена в init.dat): у М1 авторасчёт
// запрещён (descr/m01.ts autoBattle false), сдача — по умолчанию BASE (разрешена) — слоты различаются.
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/combat/frame.ts', async importOriginal => ({ ...(await importOriginal<typeof import('../src/combat/frame.ts')>()), combatFrame: vi.fn() }));

const { combatFrame } = await import('../src/combat/frame.ts');
const { REGISTRY } = await import('../src/registry.ts');
const { ACTIVE, M, allowAutoBattle, allowSurrender, mission, setFlag } = await import('../src/missions/index.ts');
const { mctx, selap, start } = await import('./lib/missions.ts');

type Allow = { autoBattle(): boolean; surrender(): boolean };
function allowOf(prov: number, setup?: (s: ReturnType<typeof start>) => void): Allow | undefined {
  const s = start(), mod = REGISTRY.combat!.original!();
  setup?.(s);
  const fn = vi.mocked(combatFrame);
  fn.mockClear();
  mod.provinceFrame!(s, prov, mctx(s, selap()));
  expect(fn).toHaveBeenCalledTimes(1);
  expect(allowAutoBattle(s, 19)).toBe(false); // число: провинция М1 — слот 13 запрещает
  expect(allowSurrender(s, 19)).toBe(true); // число: та же — слот 14 разрешает
  return (fn.mock.calls[0][4] as { allow?: Allow } | undefined)?.allow;
}

describe('капитуляция: реестр → модуль боя → кадр боя (слоты 13 и 14 миссий провинции)', () => {
  it('провинция 19 (М1): autoBattle — слот 13 (нет), surrender — слот 14 (да)', () => {
    const a = allowOf(19); // число: провинция М1
    expect(a).toBeDefined();
    expect(a!.autoBattle()).toBe(false);
    expect(a!.surrender()).toBe(true);
  });
  it('провинция 25 (миссий нет): оба разрешены', () => {
    const a = allowOf(25); // число: Halls of Freedom
    expect(a).toBeDefined();
    expect([a!.autoBattle(), a!.surrender()]).toEqual([true, true]);
  });
  // V28 (вердикт валидатора, заход 1): слот 14 = «нет» должен доходить до кадра боя. М3 Hands of the Snake (провинция 28,
  // descr/m03.ts: autoBattle false, surrender false — cMission_Scroll, слоты 13/14 📖; правка 60ed88c0, part-b-missions.md): при активной М3 игрок без
  // бойцов не сдаётся (surrenderLoser: p[3] = 0 && allow.surrender()). Подмена `surrender: () => true` в combat/index.ts — красная.
  it('провинция 28 (М3 активна): autoBattle — нет, surrender — нет (запрет сдачи доходит до кадра боя)', () => {
    const a = allowOf(28, s => { setFlag(mission(s, M.scroll), ACTIVE, 1); }); // число: провинция М3
    expect(a).toBeDefined();
    expect(a!.autoBattle()).toBe(false);
    expect(a!.surrender()).toBe(false);
  });
  it('провинция 28 без активной М3: оба разрешены (ответ — от миссий провинции, а не постоянный)', () => {
    const a = allowOf(28); // число: провинция М3, миссия ещё не назначена
    expect([a!.autoBattle(), a!.surrender()]).toEqual([true, true]);
  });
});
