// Живая карта против эталона (этап 25, stages/25-animations/out/scenarios.md). Записи — work/25-animations/oracle/<сцена>/
// (stages/25-animations/src/anim_oracle.py): «до» (.tsg), серия стоп-кадров (игра остановлена, пока спит между кадрами):
// кадр экрана sNN.png и память — pf (кадров провинции), счётчик воды cMap+0x10, объекты cMapAnim (+0x40b64: кадр, пауза).
// Порт: то же «до» → вход в провинцию (настоящие модули) → pf кадров → сверка:
//   1) часы: счётчик воды в памяти = pf (кадр рисуется значением pf − 1 — до ++) и кадр каждого cMapAnim = mapAnimFrame(старт порта, pf);
//   2) кадр: пиксели воды (клетки с тайлами из таблиц tablejo) и анимаций карты — точно; всё окно карты — счёт (остаток —
//      птицы, люди, анимации построек: не этот кусок).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createRunner, loadGame, PROVINCE_FRAME_US, resolveModules, type GameState } from '../src/core/index.ts';
import { AppSession } from '../src/app/session.ts';
import { provinceLabScreen } from '../src/app/lab-views.ts';
import { createFrame as newFrame, type Frame } from '../src/view/frame.ts';
import {
  cellIndex, inGrid, mapAnimCell, mapAnimFrame, paintProvinceScreen, sceneMap, sceneMapAnims, walkCells, waterTables, WIN_FULL, NEAR,
} from '../src/view/province/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { selap } from './lib/missions.ts';

const DIR = join(workDir(), '25-animations/oracle');
const have = (id: string) => existsSync(join(DIR, id, 'snaps.jsonl'));
interface MemAnim { name: string; x: number; y: number; frame: number; wait: number; frames: number }
interface Snap { k: number; pf: number; water: number; same: boolean; png: string; view: [number, number]; anims: MemAnim[] }
const snaps = (id: string): Snap[] => readFileSync(join(DIR, id, 'snaps.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const P = selap();

const to565 = (rgba: Uint8Array, i: number) => // RGB888 кадра эталона → RGB565 (как tests/lib/province-frames.ts)
  (Math.round(rgba[i * 4] * 31 / 255) << 11) | (Math.round(rgba[i * 4 + 1] * 63 / 255) << 5) | Math.round(rgba[i * 4 + 2] * 31 / 255); // число: каналы RGBA

/** Порт: «до» → вход в провинцию → `pf` кадров провинции. */
function portAt(id: string, prov: number, pf: number): GameState {
  const s = loadGame(new Uint8Array(readFileSync(join(DIR, id, 'before.tsg'))));
  const r = createRunner(s, resolveModules(PLAY_MODULES, REGISTRY), P);
  r.send({ type: 'enterProvince', province: prov });
  r.stepBy(0);
  while (s.screen.kind === 'province' && s.screen.frames < pf) r.stepBy(PROVINCE_FRAME_US);
  return s;
}

let appP: Promise<AppSession> | undefined;
async function frameOf(s: GameState, prov: number): Promise<{ f: Frame; app: AppSession; sc: Awaited<ReturnType<typeof provinceLabScreen>> }> {
  appP ??= AppSession.open(diskFiles());
  const app = await appP;
  const sc = await provinceLabScreen(app, s, { prov });
  const f = newFrame();
  paintProvinceScreen(f, app.res, sc, app.params);
  return { f, app, sc };
}

describe.skipIf(!have('w25'))('w25: вода и анимации карты провинции 25 (камера на воде)', () => {
  const ss = have('w25') ? snaps('w25') : [];

  it('стоп-кадры целы: память до и после кадра одна и та же, серия — разные фазы', () => {
    expect(ss.length).toBeGreaterThanOrEqual(10);
    for (const x of ss) expect(x.same, `s${x.k}`).toBe(true);
    expect(new Set(ss.map(x => x.water & 0xf)).size).toBeGreaterThan(4); // число: фаз воды в серии — больше 4 из 16
  });

  it('часы: счётчик воды = pf; кадр каждой анимации карты = порт по старту из ГСЧ входа ✅', async () => {
    const s = portAt('w25', 25, 0);
    const { app } = await frameOf(s, 25);
    const objs = sceneMapAnims(app.res, s.save.game.realm.provinces.items[25], { frames: 0, water: 0, prepRng: (s.screen as { prepRng?: never }).prepRng });
    for (const x of ss) {
      expect(x.water, `s${x.k}: вода`).toBe(x.pf);
      expect(x.anims.length, `s${x.k}: объектов`).toBe(objs.length);
      x.anims.forEach((m, i) => {
        const o = objs[i];
        expect([m.x, m.y, m.frames], `s${x.k}#${i}`).toEqual([o.x, o.y, o.n]);
        expect(m.wait === 0 ? m.frame : -1, `s${x.k}#${i} ${m.name}`).toBe(mapAnimFrame(o, x.pf));
      });
    }
  }, 120_000); // число: загрузка файлов провинции

  for (const x of ss) {
    it(`кадр s${String(x.k).padStart(2, '0')} (pf ${x.pf}): вода и анимации карты — пиксель в пиксель`, async () => {
      const s = portAt('w25', 25, x.pf);
      const { f, app, sc } = await frameOf(s, 25);
      expect([sc.view.x, sc.view.y]).toEqual(x.view);
      const ref = decodePng(new Uint8Array(readFileSync(join(DIR, 'w25', x.png))));
      const win = WIN_FULL, map = sceneMap(app.res, sc.province), wt = waterTables(app.res)!;
      // пиксели клеток воды: ромб клетки — кадр тайла; берём рамки кадров тайлов воды (как paintTerrain)
      const water = new Uint8Array(f.width * f.height), anim = new Uint8Array(f.width * f.height);
      const atlas = app.res.sprite('data/8/terrainb.spn');
      walkCells(sc.view, win, NEAR.cw, NEAR.ch, (cx, cy, sx, sy) => {
        if (!inGrid(map.grid, cx, cy)) return;
        const t = map.tiles[cellIndex(map.grid, cx, cy)];
        if (wt.group[t] === 0xff) return; // число: не вода
        const fr = atlas.sprite.frames[t];
        for (let j = 0; j < fr.height; j++) for (let i = 0; i < fr.width; i++) {
          const px = sx + fr.x + i, py = sy + fr.y + j;
          if (fr.pixels[j * fr.width + i] && px >= win.x && px < win.x + win.w && py >= win.y && py < win.y + win.h) water[py * f.width + px] = 1;
        }
      });
      for (const o of sceneMapAnims(app.res, sc.province, sc.anim)) {
        const fi = mapAnimFrame(o, x.pf), c = mapAnimCell(o.x, o.y);
        if (fi < 0 || !inGrid(map.grid, c.x, c.y)) continue;
        const fr = app.res.sprite(o.file).sprite.frames[fi];
        for (let j = 0; j < fr.height; j++) for (let i = 0; i < fr.width; i++) {
          const px = o.x - sc.view.x + win.x + fr.x + i, py = o.y - sc.view.y + win.y + fr.y + j;
          if (fr.pixels[j * fr.width + i] && px >= win.x && px < win.x + win.w && py >= win.y && py < win.y + win.h) anim[py * f.width + px] = 1;
        }
      }
      const cnt = { water: [0, 0], anim: [0, 0], map: [0, 0] };
      for (let y = win.y; y < win.y + win.h; y++) for (let px = win.x; px < win.x + win.w; px++) {
        const i = y * f.width + px, bad = f.px[i] !== to565(ref.rgba, i) ? 1 : 0;
        cnt.map[0] += bad; cnt.map[1]++;
        if (anim[i]) { cnt.anim[0] += bad; cnt.anim[1]++; } else if (water[i]) { cnt.water[0] += bad; cnt.water[1]++; }
      }
      console.log(`w25/s${x.k} pf ${x.pf} вода ${x.water & 0xf}: вода ${cnt.water[0]}/${cnt.water[1]}, анимации карты ${cnt.anim[0]}/${cnt.anim[1]}, окно ${cnt.map[0]}/${cnt.map[1]}`);
      expect(cnt.water[1]).toBeGreaterThan(0);
      expect(cnt.anim[0], 'анимации карты — точно').toBe(0);
      expect(cnt.anim[1] + cnt.water[1]).toBeGreaterThan(0);
      expect([cnt.water[0], cnt.map[0]], 'остаток — птицы (кусок B)').toEqual(RESIDUAL[x.k]);
    }, 120_000); // число: шаги кадров провинции и загрузка
  }
});

/** Объяснённый остаток кадра [в пикселях воды, во всём окне карты]: птицы cBird (их в порте ещё нет — кусок B этапа 25;
 *  на картах разности — только силуэты птиц, scenarios.md); в s11…s13 одна птица — над сушей (остаток вне воды).
 *  Число — точное (кадры эталона и порт детерминированы), не порог. */
const RESIDUAL: Record<number, [number, number]> = {
  0: [247, 247], 1: [195, 195], 2: [226, 226], 3: [247, 247], 4: [195, 195], 5: [140, 140], 6: [93, 93],
  7: [87, 87], 8: [89, 89], 9: [89, 89], 10: [89, 89], 11: [193, 277], 12: [185, 272], 13: [166, 251],
};
