// Этап 40, кусок Б: приложение порта на сохранениях эталона (Load слот 1 — как сценарий load этапа 0) и записи
// stages/40-shell-tails-3/src/m_realmhelp.py (work/40-shell-tails-3/realm-help/).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession, slotPath } from '../../src/app/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { mutedSettings } from '../../src/view/panels/index.ts';
import { workDir } from './data.ts';
import { t3Do } from './tails3.ts';

export const RH = (...p: string[]): string => join(workDir(), '40-shell-tails-3/realm-help', ...p);
export const RECREATE_RH = 'ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/40-shell-tails-3/src/m_realmhelp.py';
export const png = (p: string): { width: number; height: number; rgba: Uint8Array } => {
  const b = readFileSync(p);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
};
export const hasFile = (p: string): boolean => existsSync(p);
const SETTLE = 12; // число: кадров оболочки после загрузки (как tests/lib/tails3.ts)

/** Приложение после Load сохранения (путь .tsg) в слот 1 — Realm. */
export async function loadedApp(tsg: string): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(tsg))]]);
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
  await t3Do(app, 'click 43 291', 'click 400 156'); // число: Load, слот 1 (сценарий load этапа 0)
  for (let i = 0; i < SETTLE; i++) app.tick(0);
  if (app.game && app.game.state.settings === null) app.game.state.settings = mutedSettings(app.game.state.save.game.settings51);
  await t3Do(app, 'move 760 300', 'sleep 1');
  return app;
}
export { t3Do };
