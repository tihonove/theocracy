// Этап 96: общее тестов справки. Тексты справки — только из файлов игры (расшифровка на месте); нет файлов — тесты пропускаются.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Mft } from '@loaders/formats/mft.ts';
import { gameDir } from '../../src/platform/node/gamedir.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { LOCALE_SDB, Resources, type Font } from '../../src/view/index.ts';
import { helpBaseFiles, helpConfigPath, helpMenu, helpSub, loadHelpConfig } from '../../src/view/help/index.ts';

export const HAS_HELP = (() => { try { return existsSync(join(gameDir(), 'data/help/config/pmenu.cfg')); } catch { return false; } })();

/** Шрифт-заглушка: ширина глифа — по таблице (прочие 5), высота 10. */
export function fakeFont(widths: Record<string, number> = {}): Font {
  const glyphs = Array.from({ length: 256 }, (_, c) => { // число: глифов в шрифте
    if (c <= 0x20) return undefined; // число: пробел и управляющие — глифа нет, как в шрифтах игры
    const width = widths[String.fromCharCode(c)] ?? 5, height = 10;
    return { width, height, pixels: new Uint8Array(width * height).fill(1) };
  });
  return { mft: { glyphs, palettes: [] } as unknown as Mft, pal: [new Uint16Array(256).fill(0xffff)] }; // число: белый
}

let one: Promise<Resources> | null = null;
/** Ресурсы справки из файлов игры (базовые файлы загружены). */
export const helpRes = (): Promise<Resources> => one ??= (async () => {
  const res = new Resources(diskFiles());
  await res.load([LOCALE_SDB]);
  await res.load(helpBaseFiles(res));
  return res;
})();
/** Раздел `menu`, пункт `sub` → пути .cfg, всё загружено; недостающие файлы — в missing. */
export async function helpOpenAt(res: Resources, menu: number, sub: number | null): Promise<{ sub: string; page: string | null; missing: string[] }> {
  const path = helpConfigPath(helpMenu(res)[menu]!.file);
  await loadHelpConfig(res, path, false);
  const s = sub === null ? null : helpSub(res, path)[sub]!, page = s && helpConfigPath(s.file);
  return { sub: path, page, missing: page ? await loadHelpConfig(res, page, true) : [] };
}
