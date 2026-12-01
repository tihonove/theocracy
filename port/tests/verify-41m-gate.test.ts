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
const { allowAutoBattle, allowSurrender } = await import('../src/missions/index.ts');
const { mctx, selap, start } = await import('./lib/missions.ts');

type Allow = { autoBattle(): boolean; surrender(): boolean };
function allowOf(prov: number): Allow | undefined {
  const s = start(), mod = REGISTRY.combat!.original!();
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
});
