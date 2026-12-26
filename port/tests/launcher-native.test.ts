// Этап 102, замечание 66: родные картинки на лаунчере — на лету из копии игры (src/app/launcher/native.ts): лист рамки
// и плитка камня тех же размеров, что свои рисунки; нет файла, файл не тот, другие размеры — null (остаются свои). Картинки здесь подставные (формат mhwanh собран в тесте) — файлов игры не нужно (CI-набор).
import { describe, expect, it } from 'vitest';
import { FRAME_SHEET } from '../src/app/launcher/art.ts';
import { frameSheet, NATIVE_WINDOW, nativeSet, nativeWindowOk, readNative, STONE_LUMA, stoneGain, stoneTile, type Pic, type Rgba } from '../src/app/launcher/native.ts';

const KEY = 0, STONE = 1, RAIL = 2;
const PAL = [0, 255, 0, 120, 110, 90, 40, 38, 30]; // ключ прозрачности, камень, резьба
function pic(width: number, height: number, at: (x: number, y: number) => number): Pic {
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels[y * width + x] = at(x, y);
  return { width, height, pixels, palette: Uint8Array.from(PAL) };
}
const W = 563, H = 397;
const win = pic(W, H, (x, y) => {
  const dx = Math.min(x, W - 1 - x), dy = Math.min(y, H - 1 - y);
  return dx + dy < 20 ? KEY : dx < 28 || dy < 28 ? RAIL : STONE;
});
const raw = (p: Pic): Uint8Array => {
  const n = p.palette.length / 3, out = new Uint8Array(32 + p.palette.length + p.pixels.length), v = new DataView(out.buffer);
  out.set(new TextEncoder().encode('mhwanh')); v.setUint16(6, 4); v.setUint16(8, p.width); v.setUint16(10, p.height); v.setUint16(12, n);
  out.set(p.palette, 32); out.set(p.pixels, 32 + p.palette.length);
  return out;
};
const at = (r: Rgba, x: number, y: number) => [...r.data.subarray((y * r.width + x) * 4, (y * r.width + x) * 4 + 4)];

describe('родные картинки → оформление', () => {
  it('плитка камня — вдвое больше куска, без швов, средней яркости своего камня', () => {
    const r = stoneTile(win), k = stoneGain(win);
    expect(k).toBeCloseTo(STONE_LUMA / (0.299 * 120 + 0.587 * 110 + 0.114 * 90), 5);
    const luma = (c: number[]) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    expect(Math.abs(luma(at(r, 5, 5)) - STONE_LUMA)).toBeLessThan(1);
    for (let y = 0; y < r.height; y += 17) expect(at(r, 0, y)).toEqual(at(r, r.width - 1, y));
    for (let x = 0; x < r.width; x += 17) expect(at(r, x, 0)).toEqual(at(r, x, r.height - 1));
    expect(stoneGain({ ...win, palette: new Uint8Array(9) })).toBe(1); // чёрная палитра — не делим на ноль
  });
  it('лист рамки: размер своего, углы и середина прозрачны, резьба — нет', () => {
    const r = frameSheet(win);
    expect([r.width, r.height]).toEqual([FRAME_SHEET.w, FRAME_SHEET.h]);
    for (const [x, y] of [[0, 0], [239, 0], [0, 199], [239, 199], [120, 100], [120, 50], [50, 100]]) expect(at(r, x, y)[3], `${x},${y}`).toBe(0);
    for (const [x, y] of [[120, 10], [120, 190], [10, 100], [230, 100], [20, 20], [220, 180]]) expect(at(r, x, y)[3], `${x},${y}`).toBe(255);
  });
  it('размеры не те или картинки нет — своё оформление остаётся', () => {
    expect(nativeWindowOk(win)).toBe(true);
    expect(nativeSet(pic(10, 10, () => STONE))).toBeNull();
    expect(nativeSet(null)).toBeNull();
  });
  it('читает ровно один файл — окно (обложка не подменяется, замечание 69); нет его или он битый — null', async () => {
    const asked: string[] = [];
    const files: Record<string, Uint8Array> = { [NATIVE_WINDOW]: raw(win) };
    const read = async (p: string) => { asked.push(p); if (!files[p]) throw new Error('нет'); return files[p]; };
    const all = await readNative(read);
    expect(asked).toEqual([NATIVE_WINDOW]);
    expect([all?.frame.width, all?.stone.width]).toEqual([FRAME_SHEET.w, 240]);
    files[NATIVE_WINDOW] = Uint8Array.of(1, 2, 3);
    expect(await readNative(read)).toBeNull();
    delete files[NATIVE_WINDOW];
    expect(await readNative(read)).toBeNull();
  });
});
