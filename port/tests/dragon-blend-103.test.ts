// Наложение дракона М6 (этап 103, замечание 63; stages/103-dragon/out/research-63.md). cDragon::vslot3 0x8178200, cDragonBall::vslot3
// 0x8179810, cDragonSplash::vslot3 0x8178e60 выводят кадр через cGD +0x40 — PutAnimBitmapAdd_I (LFB16, libmvos 0x6a5b0 → цикл
// LFB16_PutBitmap8Add 0x5ca60): экран + источник по каналам 565 с насыщением, индекс 0 прозрачен.
//   1) юнит — правило пикселя и вывод спрайтов семьи дракона поверх фона;
//   2) стоп-кадры эталона (work/103-dragon/oracle/m6, src/oracle103.py): то же «до» → вход в 43 → pf кадров, дракон порта —
//      на том же месте и кадре, что в памяти эталона; всё окно карты против кадра — пиксель в пиксель, без допуска.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, loadGame, PROVINCE_FRAME_US, resolveModules, type GameState } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { dragonFiles, dragonSprite } from '../src/app/dragon-view.ts';
import { isDragonUfo, type DragonUfo } from '../src/combat/index.ts';
import { blendAdd, createFrame, rgb565 } from '../src/view/frame.ts';
import { paintMissiles, paintProvinceScreen, WIN_PANEL, type MissileSprite } from '../src/view/province/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { labWorld } from '../src/lab/world.ts';
import { selap } from './lib/missions.ts';

type Mem = { kind: 'dragon' | 'ball' | 'splash'; state?: number; dir?: number; frame: number; x: number; y: number };
interface Snap { pf: number; same: boolean; png: string; view: [number, number]; ufos: Mem[] }
const DIR = join(workDir(), '103-dragon/oracle/m6');
const have = existsSync(join(DIR, 'snaps.jsonl'));
const PROV = 43; // число: провинция М6
/** Спрайт порта по памяти эталона (виду нужны только эти поля). */
const spriteOf = (u: Mem): MissileSprite => dragonSprite(u as unknown as DragonUfo)!;

let appP: Promise<AppSession> | undefined;
const app = async () => { const a = await (appP ??= AppSession.open(diskFiles())); await a.res.load(dragonFiles()); return a; };

describe('правило пикселя (LFB16_PutBitmap8Add)', () => {
  it('сложение по каналам 5/6/5 с насыщением; чёрный источник фон не меняет', () => {
    const c = rgb565;
    expect(blendAdd(c(80, 100, 40), 0)).toBe(c(80, 100, 40)); // число: любой фон
    expect(blendAdd((10 << 11) | (20 << 5) | 5, (3 << 11) | (7 << 5) | 2)).toBe((13 << 11) | (27 << 5) | 7); // число: поля 565
    expect(blendAdd((30 << 11) | (60 << 5) | 30, (3 << 11) | (7 << 5) | 2)).toBe(0xffff); // число: насыщение 0x1f/0x3f/0x1f
  });

  it('дракон, шар и взрыв: каждый непрозрачный пиксель спрайта = фон + цвет; фон нигде не темнеет', async () => {
    const { res } = await app(), BG = (9 << 11) | (22 << 5) | 6; // число: травяной фон
    for (const u of [{ kind: 'dragon', state: 1, dir: 2, frame: 5 }, { kind: 'dragon', state: 4, dir: 3, frame: 3 }, { kind: 'ball', frame: 5 }, { kind: 'splash', frame: 8 }] as const) { // число: полёт, смерть, шар, взрыв
      const s = spriteOf({ ...u, x: 300, y: 330 } as Mem); // число: точка в окне
      expect(s.mode).toBe('add');
      const f = createFrame(); f.px.fill(BG);
      paintMissiles(f, res, [s], { x: 0, y: 0 }, WIN_PANEL);
      const sp = res.sprite(s.file), fr = sp.sprite.frames[s.frame], ox = s.x + WIN_PANEL.x + fr.x, oy = s.y + WIN_PANEL.y + fr.y;
      let n = 0;
      for (let y = 0; y < fr.height; y++) for (let x = 0; x < fr.width; x++) {
        const k = fr.pixels[y * fr.width + x], X = ox + x, Y = oy + y;
        if (X < WIN_PANEL.x || Y < WIN_PANEL.y || X >= WIN_PANEL.x + WIN_PANEL.w || Y >= WIN_PANEL.y + WIN_PANEL.h) continue;
        const want = k ? blendAdd(BG, sp.pal[0]![k]!) : BG;
        if (f.px[Y * f.width + X] !== want) throw new Error(`${s.file} ${s.frame}: (${x}, ${y})`);
        if (k) n++;
      }
      expect(n, s.file).toBeGreaterThan(100); // число: спрайт не пуст
    }
  });
});

describe.skipIf(!have)('стоп-кадры эталона: дракон М6 (43)', () => {
  const ss: Snap[] = have ? readFileSync(join(DIR, 'snaps.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [];
  const s: { g?: GameState; r?: ReturnType<typeof createRunner> } = {};
  /** Порт: «до» → вход → pf кадров (снимки по возрастанию — партия одна). */
  const at = async (pf: number): Promise<GameState> => {
    if (!s.g) {
      s.g = loadGame(new Uint8Array(readFileSync(join(DIR, 'before.tsg'))));
      const world = labWorld(diskFiles(), s.g);
      await world.ready; await world.prepare(PROV);
      s.r = createRunner(s.g, resolveModules(PLAY_MODULES, REGISTRY), selap(), undefined, world);
      s.r!.send({ type: 'enterProvince', province: PROV }); s.r!.stepBy(0);
    }
    while (s.g.screen.kind === 'province' && s.g.screen.frames < pf) s.r!.stepBy(PROVINCE_FRAME_US);
    return s.g;
  };
  it('записи целы; есть дракон, шар и взрыв', () => {
    expect(ss.every(x => x.same)).toBe(true);
    expect(new Set(ss.flatMap(x => x.ufos.map(u => u.kind)))).toEqual(new Set(['dragon', 'ball', 'splash']));
  });
  for (const x of ss) it(`pf ${x.pf}: ${x.ufos.map(u => `${u.kind} ${u.frame}`).join(', ')}`, async () => {
    const a = await app(), g = await at(x.pf), ref = decodePng(new Uint8Array(readFileSync(join(DIR, x.png)))).rgba;
    const base = await provinceLabScreen(a, g, { prov: PROV });
    const mine = g.save.game.realm.provinces.items[PROV]!.combat!.ufos!.filter(isDragonUfo).map(u => ({ kind: u.kind, frame: u.frame, x: u.x, y: u.y }));
    expect(mine, 'дракон, шар, взрыв порта = память эталона').toEqual(x.ufos.map(u => ({ kind: u.kind, frame: u.frame, x: u.x, y: u.y })));
    expect(x.view).toEqual([base.view.x, base.view.y]);
    const f = createFrame(), bg = createFrame(), W = WIN_PANEL;
    paintProvinceScreen(f, a.res, base, a.params);
    paintProvinceScreen(bg, a.res, { ...base, missiles: [] }, a.params);
    let bad = 0, lit = 0;
    for (let y = W.y; y < W.y + W.h; y++) for (let X = W.x; X < W.x + W.w; X++) {
      const i = y * f.width + X, o = (Math.round(ref[i * 4] * 31 / 255) << 11) | (Math.round(ref[i * 4 + 1] * 63 / 255) << 5) | Math.round(ref[i * 4 + 2] * 31 / 255); // число: RGB888 → 565
      if (f.px[i] !== o) bad++;
      if (f.px[i] !== bg.px[i]) lit++;
    }
    expect(bad, 'пикселей окна карты не сошлось').toBe(0);
    if (x.pf >= 90) expect(lit, 'дракон в кадре').toBeGreaterThan(5000); // число: с pf 90 дракон в окне — ≥ 5321 пикселя сияния
  }, 120_000); // число: загрузка и шаги
});
