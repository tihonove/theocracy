// Этап 24, кусок Г, критерии 3 и 8: палатка лагеря «в руке» против кадров эталона (stages/24-ui-tails/src/tent_frames.py:
// новая партия, провинция 25; l, движение, отказ, дальний вид, постановка — каждый шаг с метками памяти игры: placingBuilding
// +0x40998, mouseState +0x40dd4, клетка призрака +0x98/+0x9c, вид, камера, число построек). Порт повторяет тот же ввод сеансом
// (AppSession). Сверяется картинка призрака (FUN_081b10a0 / FUN_081b1ae0: Alfa, палитра 2·племя или 0x10) — её прямоугольник на
// экране без курсора эталона (data/pointer/move.spn — все кадры анимации в точке указателя): 100 %. Метки: клетка = FUN_081dcb50
// порта, «в руке» после отказа, вид и камера. Записи — work/24-ui-tails/tent/.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { TENT } from '../src/app/panels.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { buildingImagePos, FAR, ghostFiles, ghostRect, mapWindow, NEAR, VIEW_FAR, type Rect } from '../src/view/province/index.ts';
import { REALM_POINTER } from '../src/view/realm/realm.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { dump } from './lib/panel-frames.ts';
import { frameToRgba, type Frame } from '../src/view/index.ts';

const DIR = join(workDir(), '24-ui-tails/tent');
const RECREATE = 'python3 -I stages/24-ui-tails/src/tent_frames.py shoot  (из корня репозитория; эталон под блокировкой)';
interface Mem { pf: number; placing?: boolean; mouse?: number; view?: number; cam?: [number, number]; buildings?: number; cell?: [number, number] }
interface Shot { png: string; name: string; input: string[]; before: Mem; after: Mem }
const KEYS: Record<string, number> = { l: 0x17, F2: 0x27 }; // число: eKeyCode (KeyTableConvert)
const KEY_ENTER = 0x48; // число: eKeyCode Return
const STEP_US = 100_000; // число: такт после щелчка — команда в ядро (время провинции стоит)

function shots(): Shot[] {
  const p = join(DIR, 'index.json');
  if (!existsSync(p)) throw new Error(`Нет кадров эталона ${p}. Пересоздать: ${RECREATE}`);
  return JSON.parse(readFileSync(p, 'utf8')) as Shot[];
}

/** Ввод сценария эталона (out/input: move, click, key, sleep) — в сеанс порта. */
function replay(app: AppSession, cmds: string[]): void {
  for (const c of cmds) {
    const [op, a, b] = c.split(' ');
    const p = { x: Number(a), y: Number(b) };
    if (op === 'move') { app.input({ kind: 'move', ...p }); app.tick(0); }
    else if (op === 'click') {
      app.input({ kind: 'move', ...p }); app.tick(0);
      app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
      app.input({ kind: 'up', ...p, button: 0 }); app.tick(STEP_US);
    } else if (op === 'key') { app.input({ kind: 'key', code: KEYS[a]!, qualifier: 0 }); app.tick(0); }
  }
}

/** Сверка по непрозрачным пикселям картинки (индекс ≠ 0) в прямоугольнике `r` экрана, внутри окна, без курсора. */
function spriteDiff(f: Frame, ref: { width: number; rgba: Uint8Array }, r: Rect, px: Uint8Array, win: Rect, masks: Rect[]) {
  const a = frameToRgba(f), bad: [number, number][] = [];
  let total = 0, matched = 0, masked = 0;
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    if (!px[y * r.w + x]) continue;
    const sx = r.x + x, sy = r.y + y;
    if (sx < win.x || sy < win.y || sx >= win.x + win.w || sy >= win.y + win.h) continue;
    if (masks.some(m => sx >= m.x && sy >= m.y && sx < m.x + m.w && sy < m.y + m.h)) { masked++; continue; }
    total++;
    const i = (sy * f.width + sx) * 4, j = (sy * ref.width + sx) * 4; // число: RGBA
    if (a[i] === ref.rgba[j] && a[i + 1] === ref.rgba[j + 1] && a[i + 2] === ref.rgba[j + 2]) matched++;
    else bad.push([sx, sy]);
  }
  return { total, matched, masked, bad };
}

describe('палатка в руке против кадров эталона (tent_frames.py)', () => {
  it.skipIf(!existsSync(join(DIR, 'index.json')))('метки: в руке после отказа, клетка FUN_081dcb50 = порт, призрак 100 % (без курсора)', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    const single = app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect;
    replay(app, [`click ${single.x + (single.w >> 1)} ${single.y + (single.h >> 1)}`]);
    app.input({ kind: 'key', code: KEY_ENTER, qualifier: 0 }); app.tick(0);
    await app.settled(); app.tick(0);
    await app.res.load([REALM_POINTER]);
    const ptr = app.res.sprite(REALM_POINTER).sprite.frames;
    const out: string[] = [];
    for (const x of shots()) {
      replay(app, x.input);
      await app.settled(); app.tick(0);
      const c = app.shell.prov!, pn = c.panels!, m = x.after;
      // метки памяти эталона = состояние порта
      expect(pn.placing === TENT, `${x.png}: в руке`).toBe(!!m.placing);
      expect(c.viewId, `${x.png}: вид`).toBe(m.view);
      expect([c.view.x, c.view.y], `${x.png}: камера`).toEqual(m.cam);
      expect(app.game!.state.save.game.realm.provinces.items[25].buildings.length, `${x.png}: построек`).toBe(m.buildings); // число: провинция Prophecy
      const sc = app.provinceScreen()!, g = sc.ghost ?? null;
      if (m.cell) expect(g && [g.x, g.y], `${x.png}: клетка призрака`).toEqual(m.cell);
      else expect(g, `${x.png}: призрака нет`).toBeNull();
      const b = readFileSync(join(DIR, x.png));
      const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const f = app.render();
      const win = mapWindow(c.panel, c.slide?.off), scale = c.viewId === VIEW_FAR ? FAR : NEAR;
      const p = app.shell.pointer;
      const cursor: Rect[] = ptr.map(fr => ({ x: p.x + fr.x, y: p.y + fr.y, w: fr.width, h: fr.height }));
      // область: пиксели картинки призрака (индекс ≠ 0 — их пишет PutAnimBitmapAlfa_I); после постановки — пиксели картинки
      // поставленной палатки (стадия 0, обычный проход 1). Под прозрачной частью прямоугольника — люди (их поза у эталона идёт по
      // времени) — не сверяются.
      let area: { rect: Rect; file: string } | null = null;
      if (g) area = { rect: ghostRect(app.res, g, c.view, win, scale)!, file: ghostFiles(TENT)[c.viewId === VIEW_FAR ? 1 : 0] };
      else if (m.buildings! > 20) { // число: построек провинции 25 в начале партии (метка эталона start)
        const t = app.game!.state.save.game.realm.provinces.items[25].buildings.at(-1)!, file = ghostFiles(TENT)[1];
        const sp = app.res.sprite(file).sprite.frames[0], q = buildingImagePos(t, FAR);
        area = { rect: { x: win.x + q.x - c.view.x + sp.x, y: win.y + q.y - c.view.y + sp.y, w: sp.width, h: sp.height }, file };
      }
      if (!area) { out.push(`${x.png}: призрака нет ✓`); continue; }
      const d = spriteDiff(f, ref, area.rect, app.res.sprite(area.file).sprite.frames[0].pixels, win, cursor);
      dump(`tent-${x.png.replace('.png', '')}`, f);
      out.push(`${x.png}: ${g ? `${g.ok ? 'годно' : 'нельзя'} (${g.x}, ${g.y})` : 'поставлена'} — ${d.matched}/${d.total}, курсор ${d.masked}`);
      expect(d.total - d.matched, `${x.png}: ${JSON.stringify(d.bad.slice(0, 5))}`).toBe(0);
      expect(d.total).toBeGreaterThan(c.viewId === VIEW_FAR ? 300 : 3000); // число: сверено пикселей картинки (дальний вид — мелкая)
    }
    console.log(out.join('\n'));
    expect(out).toHaveLength(8); // число: шагов STEPS tent_frames.py
  }, 180_000);
});
