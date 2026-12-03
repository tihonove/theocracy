// Этап 51, кусок К, критерий 14: неквадратная постройка «в руке» (Store1 3×2, Farm1 4×3) против кадров эталона
// (stages/51-verify-tails-2/src/k_ghost.py — копия tent_frames.py этапа 24: новая партия, провинция 25; b, кнопка Store1, курсор
// в годном и негодном месте; кнопка Farm1; прокрутка вниз; годное место — каждый шаг с метками памяти игры: placingBuilding
// +0x40998 и её клетка +0x98/+0x9c, mouseState, вид, камера, число построек). Порт повторяет тот же ввод сеансом (AppSession);
// шаг прокрутки (разгон стрелки по настоящему времени) — камерой из метки эталона. Сверяется картинка призрака (FUN_081b10a0:
// прямоугольник FUN_081b0a10 по клетке + сдвиг по маске, Alfa, палитра 2·племя или 0x10) — все её непрозрачные пиксели без
// курсора эталона: 100 %. Записи — work/51-verify-tails-2/k/ghost/ (манифест stages/51-verify-tails-2/out/manifest-part-k.sha256).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { BUILDING_TYPES, PROVINCE_FRAME_US } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { ghostFiles, ghostRect, mapWindow, NEAR, type Rect } from '../src/view/province/index.ts';
import { BUILD_HOTKEY } from '../src/view/panels/index.ts';
import { REALM_POINTER } from '../src/view/realm/realm.ts';
import type { TextButton } from '../src/view/index.ts';
import { frameToRgba, type Frame } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { dump } from './lib/panel-frames.ts';

const DIR = join(workDir(), '51-verify-tails-2/k/ghost');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 ~/workspace/theocracy/stages/0-oracle/out/lock python3 -I stages/51-verify-tails-2/src/k_ghost.py shoot';
interface Mem { pf: number; placing?: boolean; mouse?: number; view?: number; cam?: [number, number]; buildings?: number; cell?: [number, number] }
interface Shot { png: string | null; name: string; input: string[]; before: Mem; after: Mem }
const KEYS: Record<string, number> = { b: BUILD_HOTKEY };
const KEY_ENTER = 0x48; // число: eKeyCode Return
const STEP_US = 100_000; // число: такт после щелчка — команда в ядро (время провинции стоит)
const SLIDE_FRAMES = 30; // число: предел кадров выезда боковой панели
const PROV = 25; // число: провинция игрока Prophecy
const T = (n: string) => BUILDING_TYPES.indexOf(n);

const has = existsSync(join(DIR, 'index.json'));
function shots(): Shot[] {
  if (!has) throw new Error(`Нет кадров эталона ${DIR}. Пересоздать: ${RECREATE}`);
  return JSON.parse(readFileSync(join(DIR, 'index.json'), 'utf8')) as Shot[];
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
    else if (op === 'sleep') for (let k = 0; k < SLIDE_FRAMES && app.shell.prov?.slide; k++) app.tick(PROVINCE_FRAME_US); // выезд панели (этап 24) — кадрами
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

/** Повтор сцены эталона в порте: по шагу — сеанс, призрак, кадр. */
async function run(each: (x: Shot, app: AppSession) => void | Promise<void>): Promise<void> {
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
  const single = app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect;
  replay(app, [`click ${single.x + (single.w >> 1)} ${single.y + (single.h >> 1)}`]);
  app.input({ kind: 'key', code: KEY_ENTER, qualifier: 0 }); app.tick(0);
  await app.settled(); app.tick(0);
  await app.res.load([REALM_POINTER, ...ghostFiles(T('Store1'), 2), ...ghostFiles(T('Farm1'), 2)]);
  for (const x of shots()) {
    if (x.name === 'scroll') { // разгон стрелки — по настоящему времени: камера из метки эталона
      app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: { x: x.after.cam![0], y: x.after.cam![1] } } };
      continue;
    }
    replay(app, x.input);
    await app.settled(); app.tick(0);
    await each(x, app);
  }
}

describe.skipIf(!has)('Store1 / Farm1 в руке против кадров эталона (k_ghost.py)', () => {
  it('метки: в руке, тип, клетка FUN_081dcb50 = порт, камера, вид; картинка призрака 100 % (без курсора); есть годные и негодные', async () => {
    const ptr = (await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY)).res;
    await ptr.load([REALM_POINTER]);
    const cursorFrames = ptr.sprite(REALM_POINTER).sprite.frames;
    const out: string[] = [], seen = { ok: new Set<string>(), bad: new Set<string>() };
    await run((x, app) => {
      const c = app.shell.prov!, pn = c.panels!, m = x.after;
      expect(pn.placing !== null, `${x.png}: в руке`).toBe(!!m.placing); // Farm1 — тип 0
      expect(c.viewId, `${x.png}: вид`).toBe(m.view);
      expect([c.view.x, c.view.y], `${x.png}: камера`).toEqual(m.cam);
      expect(app.game!.state.save.game.realm.provinces.items[PROV].buildings.length, `${x.png}: построек`).toBe(m.buildings);
      const sc = app.provinceScreen()!, g = sc.ghost ?? null;
      if (m.cell) expect(g && [g.x, g.y], `${x.png}: клетка призрака`).toEqual(m.cell);
      else expect(g, `${x.png}: призрака нет`).toBeNull();
      if (!g) { out.push(`${x.png}: призрака нет ✓`); return; }
      expect(g.type, `${x.png}: тип`).toBe(T(x.name.startsWith('store') ? 'Store1' : 'Farm1'));
      const b = readFileSync(join(DIR, x.png!));
      const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const f = app.render();
      const win = mapWindow(c.panel, c.slide?.off), p = app.shell.pointer;
      const cursor: Rect[] = cursorFrames.map(fr => ({ x: p.x + fr.x, y: p.y + fr.y, w: fr.width, h: fr.height }));
      // люди под призраком: поза стояния идёт по настоящему времени (стоп-кадр эталона — не тот кадр позы) — фигура с оружием 64×80 над
      // клеткой маской, как в verify-51k-wall; сверяется призрак поверх земли
      const men = sc.province.men.flatMap(l => l ? [...l.singles, ...l.groups.flatMap(gr => [gr.leader, ...gr.members])] : []);
      const figures: Rect[] = men.map(m => ({ x: 32 * m.x - (m.y & 1 ? 16 : 0) + 16 - c.view.x + win.x - 32, y: 10 * m.y - c.view.y + win.y - 58, w: 64, h: 80 })); // число: клетка 32×10, фигура с оружием
      expect(g.stage, `${x.png}: стадия картинки`).toBe(2); // число: +0xa8 := 2 (cVOBuildings)
      const file = ghostFiles(g.type, 2)[0];
      const d = spriteDiff(f, ref, ghostRect(app.res, g, c.view, win, NEAR)!, app.res.sprite(file).sprite.frames[0].pixels, win, [...cursor, ...figures]);
      dump(`k51-ghost-${x.png!.replace('.png', '')}`, f);
      (g.ok ? seen.ok : seen.bad).add(BUILDING_TYPES[g.type]);
      out.push(`${x.png}: ${BUILDING_TYPES[g.type]} ${g.ok ? 'годно' : 'нельзя'} (${g.x}, ${g.y}) — ${d.matched}/${d.total}, курсор и люди ${d.masked}`);
      expect(d.total - d.matched, `${x.png}: ${JSON.stringify(d.bad.slice(0, 5))}`).toBe(0);
      expect(d.total).toBeGreaterThan(3000); // число: сверено пикселей картинки (ближний вид)
      expect(d.masked, `${x.png}: под маской`).toBeLessThan(d.total / 4); // число: маска — малая доля
    });
    console.log(out.join('\n'));
    expect([...seen.ok].sort(), 'годные').toEqual(['Farm1', 'Store1']);
    expect([...seen.bad].sort(), 'негодные').toEqual(['Farm1', 'Store1']);
  }, 180_000);
});
