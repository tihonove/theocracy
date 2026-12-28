// Кнопки окна выхода из провинции (cVOProvExit, коды 0x7bc / 0x7c0 → cConfirmVO Yes): Emulate — Province_EmulatedBattle
// 0x81eb450, Escape — Province_EmulatedEscape 0x81eb0f0 (autobattle.md, вариант A) 📖. Объявлены этапом 14
// (view/panels/windows/exit.ts); в таблице panels.md §3 исполнитель — «этап 8», делает этап 10 (кусок К3).

import type { Command } from '../core/index.ts';
import { emulatedBattle, emulatedEscape } from './autobattle.ts';
import type { RealmCtx } from './units.ts';
import { sweep } from './units.ts';

export function autobattleCommand(rc: RealmCtx, c: Command): boolean {
  if (c.type !== 'provinceEmulate' && c.type !== 'provinceEscape') return false;
  const p = rc.s.save.game.realm.provinces.items[c.province];
  if (!p || c.tribe !== rc.s.save.game.playerTribe) {
    rc.ctx.emit({ type: 'unhandled', command: c, reason: 'realm: wrong province or not the player' });
    return true;
  }
  if (c.type === 'provinceEmulate') emulatedBattle(rc, c.province); else emulatedEscape(rc, c.province);
  sweep(rc);
  return true;
}
