// Этап 18, замечание 1 («люди двигаются дёргано»): замер темпа кадров провинции на /play.html.
// Повтор: из port/  E2E_PORT=5320 npx playwright test -c playwright.timing.config.ts
// TIMING_TAG — приставка имён сводок (после правки этапа 18 — `after-`; замер до правки — без приставки, спек коммита 7744a7c).
// Крючков в приложении не нужно: init-скрипт оборачивает requestAnimationFrame и после каждого вызова цикла main.ts
// читает window.theo.game.state.screen (frames — кадров провинции с входа, accUs — накопитель provinceTick).
// Один вызов цикла = один app.tick(dt) + не больше одного putImageData (после правки — только если пиксели сменились;
// сколько раз позван — столбец puts); «кадр провинции на экране» = вызов rAF, в котором frames вырос. Режимы: спокойно и CPU ×4 (CDP Emulation.setCPUThrottlingRate).
// Сводка — TIMING_OUT/<TAG><режим>-<N>.json (по умолчанию stages/19-frame-pacing/out/timing/), сырые строки —
// TIMING_RAW (по умолчанию THEO_WORK/19-frame-pacing/timing/); замеры этапа 18 лежат в его out/ и не перезаписываются.
// TIMING_REPLAY=old — повтор накопителя по правилу кода до правки этапа 18 (dt из performance.now(), «acc ≥ F»), чтобы тем же
// спеком мерить старый код (этап 19); по умолчанию — нынешнее правило. load — os.loadavg() до и после замера.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir, loadavg } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRAME_US = 83333; // число: PROVINCE_FRAME_US ядра (cProvince::Do 0x81da420, 0x14585) — для разбора, не для порта
const MAX_DT_US = 250000; // число: MAX_DT_US main.ts — повтор накопителя в разборе
const SEC = Number(process.env.TIMING_SEC ?? 35);
const RUNS = Number(process.env.TIMING_RUNS ?? 1);
const TAG = process.env.TIMING_TAG ?? '';
const OUT = process.env.TIMING_OUT ?? fileURLToPath(new URL('../../../stages/19-frame-pacing/out/timing/', import.meta.url));
const RAW = process.env.TIMING_RAW ?? join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '19-frame-pacing/timing');
const OLD_RULE = process.env.TIMING_REPLAY === 'old';
/** TIMING_PROFILE=1 — на время замера профиль CPU страницы (CDP Profiler, интервал 500 мкс): RAW/<TAG><режим>-<N>.cpuprofile и
 *  в сводке — 30 функций с наибольшим собственным временем (этап 19: отчего app.tick то тяжёлый, то лёгкий). Профиль сам
 *  замедляет страницу — числа темпа таких прогонов с обычными не сравнивать. */
const PROFILE = process.env.TIMING_PROFILE === '1';

/** Собственное время функций профиля CDP (мс), по убыванию: имя, файл:строка. */
function profileTop(p: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number } }[]; samples: number[]; timeDeltas: number[] }, n = 30) {
  const byId = new Map(p.nodes.map(x => [x.id, x]));
  const self = new Map<string, number>();
  for (let i = 0; i < p.samples.length; i++) {
    const cf = byId.get(p.samples[i])!.callFrame;
    const k = `${cf.functionName || '(anon)'} ${cf.url.replace(/^.*\/src\//, 'src/').replace(/\?.*$/, '')}:${cf.lineNumber + 1}`;
    self.set(k, (self.get(k) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000);
  }
  return [...self].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, ms]) => ({ fn: k, ms: Math.round(ms) }));
}

/** Строка на вызов цикла: ts — метка rAF (мс), t0/t1 — performance.now() до/после цикла, frames/acc — экран провинции,
 *  mx/my — клетка идущего человека (−1 — нет); tickMs/renderMs — app.tick и app.render этого вызова (остальное — putImageData);
 *  puts — сколько раз в вызове позван putImageData; renders — сколько раз app.render (этап 19: рисуется только при смене версии кадра). */
type Row = [ts: number, t0: number, t1: number, frames: number, acc: number, mx: number, my: number, tickMs: number, renderMs: number, puts: number, renders: number];

const hook = () => {
  const w = window as unknown as { __timing: { rows: Row[]; man: number; on: boolean }; theo?: { game?: { state: { screen: { kind: string; frames?: number; accUs?: number; province?: number }; save: unknown } } } };
  type Row = [number, number, number, number, number, number, number, number, number, number, number];
  w.__timing = { rows: [], man: -1, on: false };
  let tickMs = 0, renderMs = 0, puts = 0, renders = 0, wrapped = false;
  const put = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (this: CanvasRenderingContext2D, ...a: unknown[]) { puts++; return (put as (...x: unknown[]) => void).apply(this, a); } as typeof put;
  const wrap = () => { // замер app.tick / app.render: обёртки только меряют время, поведение то же
    const app = w.theo as unknown as Record<string, (...a: unknown[]) => unknown> | undefined;
    if (wrapped || !app) return;
    wrapped = true;
    const tick = app.tick.bind(app), render = app.render.bind(app);
    app.tick = (...a) => { const t = performance.now(); const r = tick(...a); tickMs += performance.now() - t; return r; };
    app.render = (...a) => { const t = performance.now(); const r = render(...a); renderMs += performance.now() - t; renders++; return r; };
  };
  const raf = window.requestAnimationFrame.bind(window);
  const find = (save: unknown, prov: number, idx: number): { x: number; y: number } | undefined => {
    const l = (save as { game: { realm: { provinces: { items: { men: { groups: { leader: unknown; members: unknown[] }[]; singles: unknown[] }[] }[] } } } })
      .game.realm.provinces.items[prov].men[0];
    for (const g of l.groups) for (const m of [g.leader, ...g.members]) if ((m as { index: number }).index === idx) return m as { x: number; y: number };
    return l.singles.find(m => (m as { index: number }).index === idx) as { x: number; y: number } | undefined;
  };
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    wrap(); tickMs = 0; renderMs = 0; puts = 0; renders = 0;
    const t0 = performance.now();
    cb(ts);
    const t1 = performance.now();
    const T = w.__timing;
    if (!T.on) return;
    const sc = w.theo?.game?.state.screen;
    let mx = -1, my = -1;
    if (sc?.kind === 'province' && T.man >= 0) { const m = find(w.theo!.game!.state.save, sc.province!, T.man); if (m) { mx = m.x; my = m.y; } }
    T.rows.push([ts, t0, t1, sc?.kind === 'province' ? sc.frames! : -1, sc?.kind === 'province' ? sc.accUs! : -1, mx, my, tickMs, renderMs, puts, renders]);
  });
};

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  const px = b.x + (x + 0.5) * b.width / 800, py = b.y + (y + 0.5) * b.height / 600;
  await page.mouse.move(px, py); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}

interface Pick { index: number; x: number; y: number; sx: number; sy: number }

/** Prophecy → провинция 25 → выделить своего человека в середине окна (как combat-game.spec.ts). */
async function enter(page: Page): Promise<Pick> {
  await page.goto('/play.html');
  const st = page.locator('#state');
  await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(st).toHaveAttribute('data-screen', 'game');
  await page.waitForFunction(() => !!(window as never as { theo: { shell: { prov: unknown } } }).theo.shell.prov, null, { timeout: 60_000 });
  const pick = await page.evaluate(() => {
    const app = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; panel: boolean } }; game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: unknown; members: unknown[] }[]; singles: unknown[] }[] }[] } } } } } } } }).theo;
    const v = app.shell.prov.view, w = app.shell.prov.panel ? 640 : 800;
    type M = { index: number; x: number; y: number; caste: number; building: number; cur: number[] };
    const l = app.game.state.save.game.realm.provinces.items[25].men[0];
    const men = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] as M[];
    return men.filter(m => m.building === 0 && m.cur[0] > 0 && [26, 1, 6].includes(m.caste)).map(m => ({ index: m.index, x: m.x, y: m.y,
      sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, sy: m.y * 10 - v.y + 30 }))
      .filter(p => p.sx > 200 && p.sx < w - 200 && p.sy > 180 && p.sy < 450)[0] ?? null;
  }) as Pick | null;
  expect(pick).not.toBeNull();
  await clickAt(page, pick!.sx, pick!.sy - 10);
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { prov: { selectedMen: number[] } } } }).theo.shell.prov.selectedMen)).toEqual([pick!.index]);
  return pick!;
}

const q = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))] : NaN; };
const r1 = (x: number) => Math.round(x * 10) / 10;
const stats = (a: number[]) => ({ n: a.length, mean: r1(a.reduce((x, y) => x + y, 0) / a.length), median: r1(q(a, 0.5)), min: r1(Math.min(...a)), max: r1(Math.max(...a)),
  p5: r1(q(a, 0.05)), p95: r1(q(a, 0.95)), p99: r1(q(a, 0.99)), sd: r1(Math.sqrt(a.reduce((x, y) => x + (y - a.reduce((u, v) => u + v, 0) / a.length) ** 2, 0) / a.length)) });
/** Гистограмма по 1/60 с (корзина k — интервал ≈ k кадров браузера по 16,67 мс). */
const hist = (a: number[], per: number) => { const h: Record<string, number> = {}; for (const x of a) { const k = String(Math.round(x / per)); h[k] = (h[k] ?? 0) + 1; } return h; };

function analyse(rows: Row[], mode: string) {
  const live = rows.filter(r => r[3] >= 0);
  const rafTs = live.slice(1).map((r, i) => r[0] - live[i][0]);
  const rafT0 = live.slice(1).map((r, i) => r[1] - live[i][1]);
  const per = q(rafTs, 0.5); // период rAF этой машины (медиана)
  const work = live.map(r => r[2] - r[1]);
  // кадры провинции: вызовы, где frames вырос; если вырос больше чем на 1 — так не бывает (один кадр за такт)
  const fr = live.filter((r, i) => i > 0 && r[3] !== live[i - 1][3]);
  const multi = live.filter((r, i) => i > 0 && r[3] - live[i - 1][3] > 1).length;
  const ivT0 = fr.slice(1).map((r, i) => r[1] - fr[i][1]);
  const ivTs = fr.slice(1).map((r, i) => r[0] - fr[i][0]);
  const callsPer = fr.slice(1).map((r, i) => live.indexOf(r) - live.indexOf(fr[i]));
  const target = FRAME_US / 1000;
  const off = (a: number[], tol: number) => r1(100 * a.filter(x => Math.abs(x - target) > tol).length / a.length);
  // повтор накопителя provinceTick (provinceFrameDue) по dt main.ts (метка rAF: round(ts·1000), предел 250 000; до правки
  // этапа 18 — performance.now() и правило «acc ≥ F», спек 7744a7c): сколько раз сброшен, сколько мкс выброшено; сверка
  // числа кадров с тем, что насчитал порт
  let acc = live[0][4], frames = 0, resets = 0, lostUs = 0, clampUs = 0;
  for (let i = 1; i < live.length; i++) {
    const k = OLD_RULE ? 1 : 0; // старый код: dt из performance.now() в начале цикла (t0), новый — из метки rAF (ts)
    const raw = Math.max(0, Math.round(live[i][k] * 1000) - Math.round(live[i - 1][k] * 1000));
    const dt = Math.min(MAX_DT_US, raw); clampUs += raw - dt;
    acc += dt;
    if (acc + (OLD_RULE ? 0 : dt >> 1) >= FRAME_US) { acc -= FRAME_US; frames++; if (acc >= FRAME_US) { lostUs += acc; acc = 0; resets++; } }
  }
  const wallMs = live[live.length - 1][1] - live[0][1];
  const portFrames = live[live.length - 1][3] - live[0][3];
  // человек: на скольких кадрах провинции сменил клетку
  const steps = fr.filter((r, i) => i > 0 && (r[5] !== fr[i - 1][5] || r[6] !== fr[i - 1][6]) && r[5] >= 0 && fr[i - 1][5] >= 0).length;
  return {
    mode, wallMs: r1(wallMs), rafCalls: live.length, rafPeriodMs: r1(per),
    raf: { byTimestamp: stats(rafTs), byPerfNow: stats(rafT0) },
    loopWorkMs: stats(work), tickMs: stats(live.map(r => r[7])), renderMs: stats(live.map(r => r[8])),
    tickOnProvinceFrameMs: stats(fr.map(r => r[7])),
    tickOffProvinceFrameMs: stats(live.filter((r, i) => i > 0 && r[3] === live[i - 1][3]).map(r => r[7])),
    replayRule: OLD_RULE ? 'old' : 'new',
    // этап 19: вызовы render (до правки — каждый вызов цикла; в старых сырых строках столбца нет — 1) и его время там, где был
    renderCalls: { calls: live.reduce((a, r) => a + (r[10] ?? 1), 0), perSec: r1(live.reduce((a, r) => a + (r[10] ?? 1), 0) / (wallMs / 1000)) },
    renderOnCallMs: stats(live.filter(r => (r[10] ?? 1) > 0).map(r => r[8])),
    putImageData: { calls: live.reduce((a, r) => a + (r[9] ?? 1), 0), perSec: r1(live.reduce((a, r) => a + (r[9] ?? 1), 0) / (wallMs / 1000)) },
    province: {
      frames: portFrames, expected: r1(wallMs / target), fps: r1(portFrames / (wallMs / 1000)), multiPerCall: multi,
      intervalMsPerfNow: stats(ivT0), intervalMsRafTs: stats(ivTs),
      histRafFrames: hist(ivTs, per), callsPerFrame: hist(callsPer, 1),
      offHalfFramePct: off(ivTs, per / 2), offOneFramePct: off(ivTs, per * 1.01),
    },
    accumulator: { replayFrames: frames, portFrames, resets, lostMs: r1(lostUs / 1000), clampMs: r1(clampUs / 1000),
      lostPctOfWall: r1(100 * (lostUs + clampUs) / 1000 / wallMs) },
    man: { cellChanges: steps },
  };
}

for (const mode of ['calm', 'cpu4'] as const) {
  for (let run = 1; run <= RUNS; run++) {
    test(`темп кадров провинции: ${mode} #${run}`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.addInitScript(hook);
      const pick = await enter(page);
      const cdp = mode === 'cpu4' || PROFILE ? await page.context().newCDPSession(page) : null;
      if (mode === 'cpu4') await cdp!.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      if (PROFILE) { await cdp!.send('Profiler.enable'); await cdp!.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp!.send('Profiler.start'); }
      const loadBefore = loadavg().map(r1);
      await page.evaluate(i => { const T = (window as never as { __timing: { man: number; on: boolean } }).__timing; T.man = i; T.on = true; }, pick.index);
      // ходит туда-обратно на 4 клетки, пока идёт замер: дошёл до клетки приказа (не дальше соседней, как
      // combat-game.spec.ts) или 15 с без толку — приказ в другую сторону
      const t0 = Date.now();
      const away = pick.sx - 128; // 4 клетки левее, как combat-game.spec.ts (правее у этого человека — постройка)
      const order = async (sx: number) => {
        await clickAt(page, sx, pick.sy, 'right');
        return page.evaluate(() => (window as never as { theo: { log: { type: string; command?: { type: string; x: number; y: number } }[] } }).theo.log
          .filter(a => a.type === 'command').map(a => a.command!).filter(c => c.type === 'manMove').at(-1) ?? null);
      };
      let there = true, cmd = await order(away), since = Date.now(), orders = 1;
      while (Date.now() - t0 < SEC * 1000) {
        await page.waitForTimeout(500);
        const d = await page.evaluate(c => { const r = (window as never as { __timing: { rows: Row[] } }).__timing.rows.at(-1);
          return r && c ? Math.max(Math.abs(r[5] - c.x), Math.abs(r[6] - c.y) >> 1) : -1; }, cmd);
        if (d <= 1 || Date.now() - since > 15_000) { there = !there; cmd = await order(there ? away : pick.sx); since = Date.now(); orders++; }
      }
      console.log(`приказов manMove: ${orders}, последний ${JSON.stringify(cmd)}`);
      const rows = await page.evaluate(() => { const T = (window as never as { __timing: { rows: Row[]; on: boolean } }).__timing; T.on = false; return T.rows; });
      mkdirSync(OUT, { recursive: true }); mkdirSync(RAW, { recursive: true });
      let top: ReturnType<typeof profileTop> | undefined;
      if (PROFILE) {
        const { profile } = await cdp!.send('Profiler.stop') as { profile: Parameters<typeof profileTop>[0] };
        writeFileSync(join(RAW, `${TAG}${mode}-${run}.cpuprofile`), JSON.stringify(profile));
        top = profileTop(profile);
      }
      const s = { ...analyse(rows, mode), load: { before: loadBefore, after: loadavg().map(r1) }, ...(top ? { profileTop: top } : {}) };
      writeFileSync(join(OUT, `${TAG}${mode}-${run}.json`), JSON.stringify(s, null, 1) + '\n');
      writeFileSync(join(RAW, `${TAG}${mode}-${run}.json`), JSON.stringify(rows));
      console.log(JSON.stringify(s));
      expect(errors).toEqual([]);
      expect(s.province.frames).toBeGreaterThan(0);
      expect(s.man.cellChanges).toBeGreaterThan(0); // человек шёл
      expect(s.accumulator.replayFrames).toBe(s.accumulator.portFrames); // разбор повторяет накопитель порта
    });
  }
}
