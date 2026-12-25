// Этап 100 (замечание 60): после победы повторный вход в свою провинцию — мирный. Причина бага: hostilesPresent вида
// (view/panels/province/hostiles.ts — его читают музыка провинции и окно выхода cVOProvExit) считал «чужими» непустые
// списки, а после боя в списке врага остаются мёртвые и призраки (doing 10). У оригинала FUN_081d7e40 считает только живых
// (hp > 0, doing ∉ {2, 10}) 📖, ✅ эталон этапа 100 (tests/battle-reenter-100-oracle.test.ts).
// Здесь: (1) правило на собранных списках; (2) путь человека тем же кодом страницы (AppSession: мышь и клавиши), классика и
// веб-режим — бой в своей 25 до победы → окно итогов → Realm → снова в 25: музыка провинции (мир), Escape — сразу в Realm,
// люди на своих местах.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import type { ModeId } from '../src/app/web-mode.ts';
import { menOf, saveGame, type Man, type ManList, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { hostilesPresent } from '../src/view/panels/province/hostiles.ts';
import { eDir, eRecord, hasERecord, preState, PROV } from './lib/e51.ts';
import { gameDir } from '../src/platform/node/gamedir.ts';

const PLAYER = 0, ENEMY = 1; // число: племя игрока и враг (Axocopan) сцены e-win этапа 51
const man = (tribe: number, o: Partial<Man> = {}): Man => ({ tribe, cur: [100, 0, 0, 0], doing: 0, ...o }) as unknown as Man;
const list = (singles: Man[] = [], groups: { leader: Man; members: Man[] }[] = []): ManList => ({ singles, groups });
function prov(lists: Record<number, ManList>, entering: Man[] = []): Province {
  const men = Array.from({ length: 11 }, (_, t) => lists[t] ?? list()); // число: 11 списков людей провинции
  return { men, enterPositions: entering.length ? [{ x: 0, y: 0, unk: 0, men: list(entering) }] : [] } as unknown as Province;
}
const GHOST = 10, DYING = 2; // число: doing призрака и умирающего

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

// ------------------------------------------------------------------ путь человека (AppSession)

const HOME_ON_REALM = { x: 421, y: 352 }, LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: 25 на карте Realm, Load, слот 1 (как panel-tails-86a)
const BSTAT_OK = { x: 400, y: 424 }; // число: кнопка Ok окна итогов боя (эталон: click 400 424, stages/10-realm/out/scenarios.md)
const RIGHT = 2, ESC = 1; // число: правая кнопка; eKeyCode Escape
const TICK = 16_667; // число: такт 60 Гц, мкс
const S = 1_000_000; // число: мкс в секунде

/** Сцена «до»: своя 25 (K0 этапа 10), 15 мечников игрока против 4 мечников племени 1 (e-win этапа 51 без не-бойцов врага —
 *  без них нет капитуляции, враг гибнет весь, его призраки остаются в списке племени 1). Так же собрано сохранение,
 *  которое грузил эталон (набор d). */
export function sceneBytes(): Uint8Array {
  const s = preState('e-win', eRecord('e-win'));
  const p = s.save.game.realm.provinces.items[PROV];
  p.men[ENEMY].singles = p.men[ENEMY].singles.filter(m => m.caste === SWORDSMAN);
  p.men[ENEMY].groups = [];
  return saveGame(s);
}
const SWORDSMAN = 26; // число: каста мечника
export const hasScene = (): boolean => existsSync(gameDir()) && hasERecord('e-win') && existsSync(join(eDir('e-win'), 'before.tsg'));

const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
function click(app: AppSession, p: { x: number; y: number }, button = 0) { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }
const ticks = (app: AppSession, us: number) => { for (let t = 0; t < us; t += TICK) app.tick(TICK); };
const prov25 = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[PROV];
const posOf = (app: AppSession) => menOf(prov25(app).men[PLAYER]).filter(m => m.cur[0] > 0 && m.doing !== GHOST).map(m => `${m.index}:${m.x},${m.y}`).sort();

export async function loadAndEnter(bytes: Uint8Array, mode: ModeId): Promise<AppSession> {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, undefined, undefined, { mode });
  await app.importSave(bytes, 0);
  click(app, LOAD); await app.settled(); app.tick(0);
  click(app, SLOT1); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('game');
  expect(app.shell.province).toBe(PROV);
  return app;
}

/** Повторный вход: 10 с в провинции (как эталон, прогон B) — мир, затем Escape — сразу Realm. */
export async function reenterPeaceful(app: AppSession): Promise<void> {
  click(app, HOME_ON_REALM, RIGHT); await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('game');
  expect(app.musicScreen()).toBe('province'); // режим 3 — мир (эталон: cat=3, дорожка 5), не 'battle' (режим 2)
  ticks(app, 10 * S); await app.settled();
  expect(app.musicScreen()).toBe('province');
  expect(prov25(app).combat?.battle?.situation).toBe(false);
  expect(app.provExitInfo()?.hostiles).toBe(false);
  ev(app, { kind: 'key', code: ESC, qualifier: 0 }); await app.settled(); app.tick(0);
  expect(app.shell.windows?.provExit ?? null).toBeNull(); // окна «что делать с боем» нет
  expect(app.shell.screen).toBe('realm');
}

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
