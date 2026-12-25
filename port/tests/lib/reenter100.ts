// Этап 100: общее для tests/battle-reenter-100*.test.ts — сцена «бой в своей 25» и путь человека через AppSession
// (тем же кодом страницы: мышь и клавиши).
import { expect } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../../src/app/session.ts';
import type { ModeId } from '../../src/app/web-mode.ts';
import { menOf, saveGame } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { gameDir } from '../../src/platform/node/gamedir.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { eDir, eRecord, hasERecord, preState, PROV } from './e51.ts';

export const PLAYER = 0, ENEMY = 1; // число: племя игрока и враг (Axocopan) сцены e-win этапа 51
export const GHOST = 10; // число: doing призрака

const HOME_ON_REALM = { x: 421, y: 352 }, LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: 25 на карте Realm, Load, слот 1 (как panel-tails-86a)
export const BSTAT_OK = { x: 400, y: 424 }; // число: кнопка Ok окна итогов боя (эталон: click 400 424, stages/10-realm/out/scenarios.md)
const RIGHT = 2, ESC = 1; // число: правая кнопка; eKeyCode Escape
const TICK = 16_667; // число: такт 60 Гц, мкс
export const S = 1_000_000; // число: мкс в секунде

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

export const ev = (app: AppSession, e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
export function click(app: AppSession, p: { x: number; y: number }, button = 0) { ev(app, { kind: 'move', ...p }); ev(app, { kind: 'down', ...p, button }); ev(app, { kind: 'up', ...p, button }); }
export const ticks = (app: AppSession, us: number) => { for (let t = 0; t < us; t += TICK) app.tick(TICK); };
export const prov25 = (app: AppSession) => app.game!.state.save.game.realm.provinces.items[PROV];
export const posOf = (app: AppSession) => menOf(prov25(app).men[PLAYER]).filter(m => m.cur[0] > 0 && m.doing !== GHOST).map(m => `${m.index}:${m.x},${m.y}`).sort();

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

