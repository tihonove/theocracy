// Этап 100 (замечание 60): после победы повторный вход в свою провинцию — мирный. Причина бага: hostilesPresent вида
// (view/panels/province/hostiles.ts — его читают музыка провинции и окно выхода cVOProvExit) считал «чужими» непустые
// списки, а после боя в списке врага остаются мёртвые и призраки (doing 10). У оригинала FUN_081d7e40 считает только живых
// (hp > 0, doing ∉ {2, 10}) 📖, ✅ эталон этапа 100 (tests/battle-reenter-100-oracle.test.ts).
// Здесь: (1) правило на собранных списках; (2) путь человека тем же кодом страницы (AppSession: мышь и клавиши), классика и
// веб-режим — бой в своей 25 до победы → окно итогов → Realm → снова в 25: музыка провинции (мир), Escape — сразу в Realm,
// люди на своих местах.
import { describe, expect, it } from 'vitest';
import { menOf, type Man, type ManList, type Province } from '../src/core/index.ts';
import { hostilesPresent } from '../src/view/panels/province/hostiles.ts';
import { BSTAT_OK, click, ENEMY, GHOST, hasScene, loadAndEnter, PLAYER, posOf, prov25, reenterPeaceful, S, sceneBytes, ticks } from './lib/reenter100.ts';

const man = (tribe: number, o: Partial<Man> = {}): Man => ({ tribe, cur: [100, 0, 0, 0], doing: 0, ...o }) as unknown as Man;
const list = (singles: Man[] = [], groups: { leader: Man; members: Man[] }[] = []): ManList => ({ singles, groups });
function prov(lists: Record<number, ManList>, entering: Man[] = []): Province {
  const men = Array.from({ length: 11 }, (_, t) => lists[t] ?? list()); // число: 11 списков людей провинции
  return { men, enterPositions: entering.length ? [{ x: 0, y: 0, unk: 0, men: list(entering) }] : [] } as unknown as Province;
}
const DYING = 2; // число: doing умирающего

describe('hostilesPresent вида (FUN_081d7e40) — только живые', () => {
  it('враг жив — бой; призрак, умирающий, hp 0 — не враг (было: непустой список — враг)', () => {
    expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER)]), [ENEMY]: list([man(ENEMY)]) }), PLAYER)).toBe(true);
    for (const dead of [{ doing: GHOST, cur: [0, 0, 0, 0] }, { doing: DYING }, { cur: [0, 0, 0, 0] }])
      expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER)]), [ENEMY]: list([man(ENEMY, dead)]) }), PLAYER)).toBe(false);
  });
  it('у игрока только мёртвые — не бой; племя 9 (предметы) — не враг', () => {
    expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER, { doing: GHOST, cur: [0, 0, 0, 0] })]), [ENEMY]: list([man(ENEMY)]) }), PLAYER)).toBe(false);
    expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER)]), 9: list([man(9)]) }), PLAYER)).toBe(false); // число: племя 9
  });
  it('командир: отряд жив, пока жив командир (FUN_08147e70); точки входа — любой живой', () => {
    const deadLeader = { leader: man(ENEMY, { doing: GHOST, cur: [0, 0, 0, 0] }), members: [man(ENEMY)] };
    expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER)]), [ENEMY]: list([], [deadLeader]) }), PLAYER)).toBe(false);
    expect(hostilesPresent(prov({ [PLAYER]: list([], [{ leader: man(PLAYER), members: [] }]), [ENEMY]: list([], [{ leader: man(ENEMY), members: [] }]) }), PLAYER)).toBe(true);
    expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER)]) }, [man(ENEMY)]), PLAYER)).toBe(true);
    expect(hostilesPresent(prov({ [PLAYER]: list([man(PLAYER)]) }, [man(ENEMY, { doing: GHOST, cur: [0, 0, 0, 0] })]), PLAYER)).toBe(false);
    expect(hostilesPresent(prov({ [ENEMY]: list([man(ENEMY)]) }, [man(PLAYER)]), PLAYER)).toBe(true);
  });
});

describe.skipIf(!hasScene())('путь человека: победа в своей провинции → Realm → снова в провинцию (AppSession)', () => {
  for (const mode of ['classic', 'web'] as const) {
    it(`${mode}: бой до победы, окно итогов → Realm; повторный вход — мир, Escape сразу в Realm, люди на местах`, async () => {
      const app = await loadAndEnter(sceneBytes(), mode);
      ticks(app, S); await app.settled();
      expect(app.musicScreen()).toBe('battle'); // бой идёт — режим 2
      for (let k = 0; k < 120 && !app.shell.windows?.battleStat; k++) { ticks(app, S); await app.settled(); } // число: предел 120 с
      const end = app.shell.windows?.battleStat;
      expect(end).toBeTruthy();
      click(app, BSTAT_OK); await app.settled(); app.tick(0);
      for (let k = 0; k < 10 && app.shell.screen !== 'realm'; k++) { ticks(app, S / 10); await app.settled(); } // число: до 1 с
      expect(app.shell.screen).toBe('realm');
      const p = prov25(app);
      expect(p.owner).toBe(PLAYER);
      // условие бага: в списке врага остались только призраки (у эталона набора d — тоже, два: 326 и 348)
      const enemy = menOf(p.men[ENEMY]);
      expect(enemy.length).toBeGreaterThan(0);
      expect(enemy.every(m => m.doing === GHOST)).toBe(true);
      const before = posOf(app);
      await reenterPeaceful(app);
      expect(posOf(app)).toEqual(before); // никто не перестроился
      // и ещё раз — то же (замечание: после окна выхода люди выстраивались в центр)
      await reenterPeaceful(app);
      expect(posOf(app)).toEqual(before);
    }, 600_000);
  }
});
