// Этап 97: общее тестов туториала. Тексты и картинки — только из файлов игры (расшифровка на месте); нет файлов или кадров
// эталона — тесты пропускаются. Кадры эталона — work/97-tutorial/oracle (stages/97-tutorial/src/oracle97.py, хеши —
// stages/97-tutorial/out/manifest-oracle.sha256).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { gameDir } from '../../src/platform/node/gamedir.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { frameToRgba, LOCALE_SDB, Resources, type Frame } from '../../src/view/index.ts';
import { workDir } from './data.ts';

export const HAS_TUTORIAL = (() => { try { return existsSync(join(gameDir(), 'data/tutorial/panel/tutorialbm1.raw')); } catch { return false; } })();
export const ORACLE_DIR = join(workDir(), '97-tutorial/oracle');
export const HAS_ORACLE = HAS_TUTORIAL && existsSync(join(ORACLE_DIR, 'A01-select.png'));

let one: Promise<Resources> | null = null;
/** Ресурсы из файлов игры (строки .sdb загружены). */
export const tutorialRes = (): Promise<Resources> => one ??= (async () => {
  const res = new Resources(diskFiles());
  await res.load([LOCALE_SDB]);
  return res;
})();

export const oraclePng = (name: string) => decodePng(new Uint8Array(readFileSync(join(ORACLE_DIR, `${name}.png`))));

/** Разница кадра порта (с места (fx, fy)) и кадра эталона (с места (ox, oy)) в прямоугольнике w×h: число пикселей, первый, рамка. */
export function diff(f: Frame, ref: { width: number; rgba: Uint8Array }, area: { x: number; y: number; w: number; h: number }, o: { fx?: number; fy?: number; skip?: (x: number, y: number) => boolean } = {}): { bad: number; first: string; box: number[] } {
  const q = frameToRgba(f);
  let bad = 0, first = '';
  const box = [Infinity, Infinity, -1, -1];
  for (let y = area.y; y < area.y + area.h; y++) for (let x = area.x; x < area.x + area.w; x++) {
    if (o.skip?.(x, y)) continue;
    const i = ((y + (o.fy ?? 0)) * f.width + x + (o.fx ?? 0)) * 4, j = (y * ref.width + x) * 4; // число: 4 байта RGBA
    if (q[i] !== ref.rgba[j] || q[i + 1] !== ref.rgba[j + 1] || q[i + 2] !== ref.rgba[j + 2]) {
      if (!bad++) first = `${x},${y}`;
      box[0] = Math.min(box[0]!, x); box[1] = Math.min(box[1]!, y); box[2] = Math.max(box[2]!, x); box[3] = Math.max(box[3]!, y);
    }
  }
  return { bad, first, box };
}
