// Записи эталона «загрузка → Realm → вход в провинцию 25 → Realm» этапа 7 (критерии 10, 11):
// stages/7-economy/src/province_oracle.py → work/7-economy/port-saves/<имя>/ (P — что грузили; Q — пересохранение эталона
// сразу после загрузки; R — после входа в провинцию и выхода; game.log; кадры realm, province, province-b).
// Имена: new-province, s6-year-enter — сохранения порта (tests/lib/port-saves.ts); place-s3-built, place-s6-year —
// X.tsg каталога этапа 5 как есть (где оригинал ставит людей без места).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyGameSettings, loadGame, loadNormalize, paramsFromSelap, readGameSettings, readSave, resolveModules, saveTitle, SELAP_PATH,
  stepInPlace, withTitle, writeSave, type SaveData, type World,
} from '../../src/core/index.ts';
import { stateLabFrame } from '../../src/app/lab-views.ts';
import { compareRgba } from '../../src/view/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { gameFile, workDir } from './data.ts';
import { diffFrom } from './oracle.ts';
import { oracleFrame } from './shell-frames.ts';

/** Имена записей этапа 7; new-province и s6-year-enter — сохранения порта, их сверяет и tests/port-saves.test.ts. */
export const STAGE7_PORT_SAVES = ['new-province', 's6-year-enter'];
export const PLACE_STATES = ['s3-built', 's6-year'];
export const STAGE7_DIR = (name: string): string => join(workDir(), '7-economy/port-saves', name);
export const RECREATE_STAGE7 = 'cd port && THEO_FULL=1 npx vitest run tests/full/oracle-newgame.test.ts  (живой эталон, ~5 мин)';
/** Набор кадров для oracleFrame (он читает work/6-shell/frames/<набор>/): путь к записям этапа 7 относительно него. */
export const stage7Frames = (name: string): string => `../../7-economy/port-saves/${name}`;

export function stage7File(name: string, f: string): Uint8Array {
  const p = join(STAGE7_DIR(name), f);
  if (!existsSync(p)) throw new Error(`нет ${p} — пересоздать: ${RECREATE_STAGE7}`);
  return new Uint8Array(readFileSync(p));
}
export const stage7Settings = (name: string): Uint8Array | null =>
  existsSync(join(STAGE7_DIR(name), 'gamesettings')) ? stage7File(name, 'gamesettings') : null;

export interface ProvinceRunCheck {
  loadingOk: boolean; savingOk: number; province: boolean; fatal: string | null; intro: boolean;
  /** Q (пересохранение сразу после загрузки) против P после загрузки оригинала (Д-1, Д-20), байт с 0x40. */
  qDiff: number;
  realm: { matched: number; total: number };
}

/** Что сделает загрузка оригинала с P (Д-1: члены отрядов перевёрнуты; Д-20: +0x51 из .gamesettings). */
export function afterOracleLoad(P: Uint8Array, gs: Uint8Array | null): SaveData {
  return applyGameSettings(loadNormalize(readSave(P)), gs ? readGameSettings(gs) : null);
}

/** Порт повторяет прогон эталона после загрузки P: вход в провинцию 25 → выход (без хода времени); world — карта. */
export function portEnterLeave(P: Uint8Array, gs: Uint8Array | null, world?: World): SaveData {
  const s = loadGame(P, gs);
  const params = paramsFromSelap(gameFile(SELAP_PATH)), mods = resolveModules({});
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params, world); // число: Halls of Freedom
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods, params, world);
  return s.save;
}

export async function checkProvinceRun(name: string, expectP?: Uint8Array): Promise<ProvinceRunCheck> {
  const P = stage7File(name, 'P.tsg');
  if (expectP && Buffer.compare(Buffer.from(P), Buffer.from(expectP)) !== 0)
    throw new Error(`${name}: P.tsg в work/ не то, что пишет порт сейчас — пересоздать: ${RECREATE_STAGE7}`);
  const log = new TextDecoder('latin1').decode(stage7File(name, 'game.log'));
  const gs = stage7Settings(name);
  const Q = stage7File(name, 'Q.tsg');
  const expected = writeSave(withTitle(afterOracleLoad(P, gs), saveTitle(readSave(Q))));
  const f = await stateLabFrame(diskFiles(), 'realm', loadGame(P));
  const r = compareRgba(f, oracleFrame(stage7Frames(name), 'realm'));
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
