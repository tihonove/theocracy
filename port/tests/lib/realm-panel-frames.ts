// Панели Realm против кадров эталона (этап 14, кусок Б): кадр порта = Realm по состоянию каталога + панель поверх + курсор;
// кадры — work/14-panels/frames/<набор>/<кадр>.png (stages/14-panels/src/frames_realm.py). Состояние набора — state.txt
// (oracle/<s>@X), настройки — gamesettings набора (.gamesettings эталона в момент съёмки).
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame, MS_PER_DAY_AT_SCALE_1, paramsFromSelap, SELAP_PATH, type GameState } from '../../src/core/index.ts';
import { createFrame, frameToRgba, paintRealm, paintRealmPointer, realmViewOf, rgb565, type Frame } from '../../src/view/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { framePng } from '../../src/view/node/png.ts';
import { shellRes } from './shell-frames.ts';
import { workDir } from './data.ts';

export const RECREATE_REALM_PANEL_FRAMES = 'python3 -I stages/14-panels/src/frames_realm.py shoot  (из корня репозитория; живой эталон, блокировку берёт сам)';

/** Наборы кадров Realm: набор → состояние каталога. */
export const REALM_SETS = { 'realm-s3-built': 's3-built', 'realm-s6-year': 's6-year', 'hotkeys-s2-days': 's2-days', 'settings-s3-built': 's3-built' } as const;
export type RealmSet = keyof typeof REALM_SETS;

const setDir = (set: string) => join(workDir(), '14-panels/frames', set);

export function realmPanelFrame(set: string, name: string): { width: number; height: number; rgba: Uint8Array } {
  const p = join(setDir(set), `${name}.png`);
  if (!existsSync(p)) throw new Error(`Нет кадра эталона ${p}. Пересоздать: ${RECREATE_REALM_PANEL_FRAMES}`);
  const b = readFileSync(p);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}

/** Состояние набора: сохранение каталога + .gamesettings набора (если есть). */
export function setState(set: string): GameState {
  const st = (REALM_SETS as Record<string, string>)[set] ?? /oracle\/(.+)@X/.exec(readFileSync(join(setDir(set), 'state.txt'), 'utf8'))?.[1];
  if (!st) throw new Error(`не знаю состояния набора ${set}`);
  const save = new Uint8Array(readFileSync(join(workDir(), '5-core/saves', st, 'X.tsg')));
  const gs = join(setDir(set), 'gamesettings');
  return loadGame(save, existsSync(gs) ? new Uint8Array(readFileSync(gs)) : null);
}

let gradient: number | undefined;
/** Realm + рисование поверх + курсор (move.spn в точке; null — без курсора). */
export async function realmWith(state: GameState, over: (f: Frame) => void, pointer: { x: number; y: number } | null, pointerPaint?: (f: Frame) => void): Promise<Frame> {
  const { res } = await shellRes();
  gradient ??= paramsFromSelap(await diskFiles().read(SELAP_PATH)).MANA_GRADIENT;
  const f = createFrame();
  paintRealm(f, res, realmViewOf(state, { manaGradient: gradient, msAtScale1: MS_PER_DAY_AT_SCALE_1 }));
  over(f);
  if (pointerPaint) pointerPaint(f);
  else if (pointer) paintRealmPointer(f, res, pointer.x, pointer.y);
  return f;
}

/** Отладка: PNG порта (THEO_PANEL_DUMP=каталог). */
export function dumpRealm(name: string, f: Frame): void {
  const d = process.env.THEO_PANEL_DUMP;
  if (!d) return;
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${name}.png`), framePng(f));
}

/** Отладка: вырезка (x, y, w, h) порта и эталона рядом, увеличение k (THEO_PANEL_DUMP). */
export function dumpCrop(name: string, f: Frame, ref: { width: number; rgba: Uint8Array }, x: number, y: number, w: number, h: number, k = 4): void {
  const d = process.env.THEO_PANEL_DUMP;
  if (!d) return;
  const a = frameToRgba(f);
  const out = createFrame(w * k * 2 + k, h * k);
  for (let yy = 0; yy < h * k; yy++) for (let xx = 0; xx < w * k; xx++) {
    const sx = x + Math.floor(xx / k), sy = y + Math.floor(yy / k);
    const i = (sy * f.width + sx) * 4, j = (sy * ref.width + sx) * 4;
    out.px[yy * out.width + xx] = rgb565(a[i], a[i + 1], a[i + 2]);
    out.px[yy * out.width + xx + w * k + k] = rgb565(ref.rgba[j], ref.rgba[j + 1], ref.rgba[j + 2]);
  }
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, `${name}.png`), framePng(out));
}
