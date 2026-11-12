// Кадры эталона этапа 6 (stages/6-shell/src/frames.py) и общие помощники тестов вида: файлы игры с диска, ресурсы, PNG.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { loadShellResources, Resources, shellLayouts } from '../../src/view/index.ts';
import { workDir } from './data.ts';

export const RECREATE_FRAMES = 'python3 -I stages/6-shell/src/frames.py shoot  (из корня репозитория; живой эталон, блокировку берёт сам)';

/** Кадр эталона work/6-shell/frames/<набор>/<кадр>.png; нет — ошибка с путём и командой пересоздания. */
export function oracleFrame(set: string, name: string): { width: number; height: number; rgba: Uint8Array } {
  const p = join(workDir(), '6-shell/frames', set, `${name}.png`);
  if (!existsSync(p)) throw new Error(`Нет кадра эталона ${p}. Пересоздать: ${RECREATE_FRAMES}`);
  const b = readFileSync(p);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}

let cached: Promise<{ res: Resources; lay: ReturnType<typeof shellLayouts> }> | undefined;
export function shellRes() {
  cached ??= (async () => {
    const res = new Resources(diskFiles());
    await loadShellResources(res);
    return { res, lay: shellLayouts(res) };
  })();
  return cached;
}
