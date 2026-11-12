// Записи эталона для новой партии порта (этап 7, критерий 10): stages/7-economy/src/newgame_oracle.py →
// work/7-economy/newgame/ (P — порт; Q — пересохранение эталона сразу после загрузки; R — после входа в провинцию 25
// и выхода; game.log; кадры realm, province, province-b).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyGameSettings, loadGame, loadNormalize, paramsFromSelap, readGameSettings, readSave, resolveModules, saveTitle, SELAP_PATH,
  stepInPlace, withTitle, writeSave, type SaveData,
} from '../../src/core/index.ts';
import { stateLabFrame } from '../../src/app/lab-views.ts';
import { compareRgba } from '../../src/view/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { gameFile, workDir } from './data.ts';
import { diffFrom } from './oracle.ts';
import { oracleFrame } from './shell-frames.ts';
import { sha256 } from './port-saves.ts';

export const NEWGAME_DIR = (): string => join(workDir(), '7-economy/newgame');
export const RECREATE_NEWGAME = 'cd port && THEO_FULL=1 npx vitest run tests/full/oracle-newgame.test.ts  (живой эталон, ~2 мин)';
/** Набор кадров для oracleFrame (он читает work/6-shell/frames/<набор>/): путь к записям этапа 7 относительно него. */
export const NEWGAME_FRAMES = '../../7-economy/newgame';

const read = (n: string): Uint8Array => {
  const p = join(NEWGAME_DIR(), n);
  if (!existsSync(p)) throw new Error(`нет ${p} — пересоздать: ${RECREATE_NEWGAME}`);
  return new Uint8Array(readFileSync(p));
};

export interface NewGameCheck {
  loadingOk: boolean; savingOk: number; province: boolean; fatal: string | null; intro: boolean;
  /** Q (пересохранение сразу после загрузки) против P после загрузки оригинала (Д-1, Д-20), байт с 0x40. */
  qDiff: number;
  realm: { matched: number; total: number };
}

/** Что сделает загрузка оригинала с P (Д-1: члены отрядов перевёрнуты; Д-20: +0x51 из .gamesettings). */
export function afterOracleLoad(P: Uint8Array, gs: Uint8Array | null): SaveData {
  return applyGameSettings(loadNormalize(readSave(P)), gs ? readGameSettings(gs) : null);
}

/** Порт повторяет прогон эталона после загрузки P: вход в провинцию 25 → выход (без хода времени). */
export function portEnterLeave(P: Uint8Array, gs: Uint8Array | null): SaveData {
  const s = loadGame(P, gs);
  const params = paramsFromSelap(gameFile(SELAP_PATH)), mods = resolveModules({});
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params); // число: Halls of Freedom
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods, params);
  return s.save;
}

export async function checkNewGameRecord(portBytes: Uint8Array): Promise<NewGameCheck> {
  const P = read('P.tsg');
  if (sha256(P) !== sha256(portBytes)) throw new Error(`P.tsg в work/ не то, что пишет порт сейчас — пересоздать: ${RECREATE_NEWGAME}`);
  const log = new TextDecoder('latin1').decode(read('game.log'));
  const gs = existsSync(join(NEWGAME_DIR(), 'gamesettings')) ? read('gamesettings') : null;
  const Q = read('Q.tsg');
  const expected = writeSave(withTitle(afterOracleLoad(P, gs), saveTitle(readSave(Q))));
  const f = await stateLabFrame(diskFiles(), 'realm', loadGame(P));
  const r = compareRgba(f, oracleFrame(NEWGAME_FRAMES, 'realm'));
  return {
    loadingOk: /^Loading OK/m.test(log),
    savingOk: (log.match(/^Saving OK/gm) ?? []).length,
    province: /Shell Changed to Province Shell/.test(log) && /Shell Restored to Realm Shell/.test(log),
    fatal: /Fatal[^\n]*/.exec(log)?.[0] ?? null,
    intro: /Initializing Campaign Game/.test(log),
    qDiff: diffFrom(Q, expected),
    realm: { matched: r.matched, total: r.total },
  };
}
