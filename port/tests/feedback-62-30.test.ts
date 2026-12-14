// Этап 62, замечание 30 (stages/62-feedback-12/out/research-30.md):
//  • где камень: в веб-режиме бока камнем — только у Realm (широкий Realm), Save и Load (родной фон — тот же камень); остальные
//    экраны слоя center — чёрные поля (перечень по экранам — tests/feedback-60-27-screens.test.ts);
//  • стык фона Save/Load с боками: мера seamStep (разница средней яркости и каналов k столбцов по обе стороны границы картинки 800,
//    по строкам) — после этапа не больше, чем у самого Realm на том же месте (там середина и бока — один камень), до этапа — в
//    разы больше. Числа пишутся в THEO_WORK/62-feedback-12/seam-node.json (для research-30.md).
import { beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { centerShift, REALM_FILL } from '../src/app/web-mode.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { createFrame, type Frame } from '../src/view/frame.ts';
import { Resources } from '../src/view/resources.ts';
import { REALM_MAP } from '../src/view/realm/map.ts';
import { buildQuiltStone, buildRealmWide, buildSaveBg, buildSideFill, composeCenter, realmWideFiles, seamStep, stoneRows, type QuiltStone } from '../src/view/realm/wide.ts';
import { SAVE_BG } from '../src/view/saveload/saveload.ts';
import { workDir } from './lib/data.ts';

const spec = REALM_FILL.wide, H = 600; // число: высота кадра
const STONE_ROWS = [120, 515] as const; // число: строки Realm без полос и углов рамки (как e2e этапа 60)
let res: Resources;
let stone: QuiltStone;

beforeAll(async () => {
  res = new Resources(diskFiles());
  await res.load([...realmWideFiles(), SAVE_BG]);
  stone = buildQuiltStone(res, spec, stoneRows(res, H))!;
}, 120_000); // число: мс — сборка камня

/** Кадр Save в веб-режиме без окна: бока — камень, середина — фон 800 (bg800). */
function saveFrame(W: number, bg800: Frame): Frame {
  const wf = createFrame(W, H);
  composeCenter(wf, bg800, buildSideFill(stone, W, H));
  return wf;
}
/** Фон «до этапа 62»: bg.raw на save.y выше, нижние строки — отражение края (этап 60). */
function before(): Frame {
  const bg = res.image(SAVE_BG), f = createFrame(800, H); // число: картинка 800
  for (let y = 0; y < H; y++) {
    let sy = y - REALM_FILL.save.y;
    if (sy >= H) sy = 2 * H - 1 - sy; // число: отражение
    for (let x = 0; x < 800; x++) f.px[y * 800 + x] = bg.pal[bg.pixels[sy * 800 + x]]; // число: то же
  }
  return f;
}

describe('где камень по бокам', () => {
  it('stoneScreen: Save и Load — да; меню, заставка, Realm (свой путь), провинция — нет', async () => {
    const a = await AppSession.open(diskFiles(), {}, {}, undefined, undefined, { mode: 'web' });
    for (const [screen, want] of [['menu', false], ['intro', false], ['realm', false], ['game', false], ['load', true], ['save', true]] as const) {
      a.shell = { ...a.shell, screen };
      expect(a.stoneScreen(), screen).toBe(want);
    }
  });
});

describe('фон Save/Load: края сведены с камнем Realm', () => {
  it('у края — ровно пиксели широкого Realm, дальше blend — родной bg.raw (со сдвигом save.y)', () => {
    const bg = res.image(SAVE_BG), map = res.image(REALM_MAP), B = REALM_FILL.save.blend;
    const sb = buildSaveBg(bg, map, stone, spec, REALM_FILL.save), W = 1066, cx = centerShift(W); // число: W
    const wide = buildRealmWide(res, spec, W, H, stone)!;
    for (let y = STONE_ROWS[0]; y < STONE_ROWS[1]; y++) {
      expect(sb.px[y * 800], `строка ${y}, x 0`).toBe(wide.bg.px[y * W + cx]); // число: картинка 800
      expect(sb.px[y * 800 + 799], `строка ${y}, x 799`).toBe(wide.bg.px[y * W + cx + 799]); // число: то же
      for (const x of [B, 400, 799 - B]) expect(sb.px[y * 800 + x]).toBe(bg.pal[bg.pixels[(y - REALM_FILL.save.y) * 800 + x]]); // число: картинка 800
    }
    expect(buildSaveBg(bg, map, stone, spec, REALM_FILL.save).px).toEqual(sb.px); // детерминирован
  });

  it('мера стыка: после — не больше, чем у Realm на том же месте; до — в разы больше', () => {
    const bg = res.image(SAVE_BG), sb = buildSaveBg(bg, res.image(REALM_MAP), stone, spec, REALM_FILL.save), b0 = before();
    const out: Record<string, unknown> = {};
    for (const W of [1066, 1422]) { // число: W окон 1920×1080 и 2560×1080
      const cx = centerShift(W), realm = buildRealmWide(res, spec, W, H, stone)!.bg, after = saveFrame(W, sb), was = saveFrame(W, b0);
      for (const k of [8, 32]) { // число: столбцов — граница (фактура) и свет
        for (const [side, x] of [['left', cx], ['right', cx + 800]] as const) { // число: картинка 800
          const m = (f: Frame, y0: number, y1: number) => seamStep(f, x, y0, y1, k);
          const r = m(realm, ...STONE_ROWS), a = m(after, ...STONE_ROWS), b = m(was, ...STONE_ROWS), aAll = m(after, 0, H), bAll = m(was, 0, H);
          out[`${W}-${side}-k${k}`] = { realm: r, before: b, after: a, beforeAll: bAll, afterAll: aAll };
          expect(a.lum, `${W} ${side} k${k}: после ≤ Realm`).toBeLessThanOrEqual(r.lum * 1.05 + 0.5); // число: запас на округление 565
          expect(b.lum, `${W} ${side} k${k}: до — заметно больше Realm`).toBeGreaterThan(r.lum * 1.3); // число: замер до этапа
          expect(aAll.lum, `${W} ${side} k${k}: после, все строки`).toBeLessThan(bAll.lum);
        }
      }
    }
    const dir = join(workDir(), '62-feedback-12');
    mkdirSync(dir, { recursive: true });
    const r2 = (v: unknown): unknown => typeof v === 'number' ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.map(r2) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, r2(x)])) : v; // число: сотые
    writeFileSync(join(dir, 'seam-node.json'), JSON.stringify(r2(out), null, 1));
  });

  it('seamStep: ровный кадр — 0; ступень яркости — её величина', () => {
    const f = createFrame(16, 4); // число: размер
    expect(seamStep(f, 8, 0, 4, 4).lum).toBe(0); // число: середина, k
    for (let y = 0; y < 4; y++) for (let x = 8; x < 16; x++) f.px[y * 16 + x] = 0xffff; // число: белая правая половина
    const s = seamStep(f, 8, 0, 4, 4); // число: то же
    expect(s.lum).toBeCloseTo(255, 6); // число: белый − чёрный
    expect(s.rgb).toEqual([255, 255, 255]); // число: то же
  });
});
