// Замечание 12 (кусок Б этапа 33): приказы в дальнем виде (F2) на /play.html — только мышь и клавиши (Playwright), снимки.
//   node stages/33-feedback-3/src/repro-far.mjs [BASE]       (по умолчанию http://localhost:5187)
// Новая партия Prophecy → Ok → провинция 25 (24 воина у дворца). Три пути, как мог играть человек:
//   A) F2 → рамка вокруг воинов в дальнем виде → правый щелчок по земле;
//   B) рамка в ближнем виде → F2 → правый щелчок по земле;
//   C) кнопка «дальний вид» верхней полосы → щелчок по воину (один) → правый щелчок по земле.
// После каждого — выделенные (theo.shell.prov.selectedMen), команды в журнале страницы (theo.log, только чтение) и сдвинулись ли
// люди через 3 с. Итог — work/33-feedback-3/repro-far/result.json + снимки.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/33-feedback-3/port/package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5187';
const OUT = join(homedir(), `workspace/theocracy/work/33-feedback-3/repro-far${process.env.TAG ?? ''}`);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(80);
  await page.mouse.up({ button }); await page.waitForTimeout(200);
}
async function drag(x0, y0, x1, y1) {
  const a = await pt(x0, y0), b = await pt(x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });
const st = () => page.evaluate(() => {
  const t = window.theo, c = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[25];
  const own = p.men[0].singles.filter(m => [26, 6, 1].includes(m.caste) && m.cur[0] > 0);
  return { view: c.view, viewId: c.viewId, sel: c.selectedMen.length, own: own.map(m => [m.index, m.x, m.y]), n: t.log.length };
});
const cmdsSince = n => page.evaluate(k => window.theo.log.slice(k).filter(e => e.type === 'command').map(e => e.command.type), n);
/** Экран дальнего вида точки человека: (x·6 − (y нечётная ? 3 : 0) + 3, y·2) − камера + окно (0, 30). */
const farScr = (m, v) => ({ x: m[1] * 6 - (m[2] & 1 ? 3 : 0) + 3 - v.x, y: m[2] * 2 - v.y + 30 });
const nearScr = (m, v) => ({ x: m[1] * 32 - (m[2] & 1 ? 16 : 0) + 16 - v.x, y: m[2] * 10 - v.y + 30 });
const box = pts => ({ x0: Math.min(...pts.map(p => p.x)) - 6, y0: Math.min(...pts.map(p => p.y)) - 8, x1: Math.max(...pts.map(p => p.x)) + 6, y1: Math.max(...pts.map(p => p.y)) + 6 });

async function fresh() {
  await page.goto(`${BASE}/play.html?mute`);
  await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
  await click(60, 261); // Prophecy
  await page.locator('#state[data-screen="intro"]').waitFor();
  await click(464, 537); // Ok
  await page.locator('#state[data-screen="game"]').waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(800);
}
async function orderGround(tag) {
  const s0 = await st();
  // земля: 60 пикс. левее рамки своих (дальний вид — ~10 клеток)
  const pts = s0.own.map(m => (s0.viewId === 1 ? farScr : nearScr)(m, s0.view));
  const gx = Math.max(20, Math.min(...pts.map(p => p.x)) - 60), gy = Math.round(pts.reduce((a, p) => a + p.y, 0) / pts.length);
  await click(gx, gy, 'right');
  const cmds = await cmdsSince(s0.n);
  await page.waitForTimeout(3000);
  const s1 = await st();
  const moved = s1.own.filter(m => { const a = s0.own.find(x => x[0] === m[0]); return a && (a[1] !== m[1] || a[2] !== m[2]); }).length;
  await shot(`${tag}-after`);
  return { viewId: s0.viewId, selected: s0.sel, ground: [gx, gy], cmds: [...new Set(cmds)], cmdCount: cmds.length, moved };
}

const res = {};
const WARRIORS = { x0: 160, y0: 180, x1: 300, y1: 365 }; // число: рамка 24 воинов новой партии (camp-game, play_oracle.py WARRIORS_RECT)
// своих воинов — по рамке ближнего вида на входе (чтобы знать, кого обвести в дальнем)
async function warriors() {
  const s = await st();
  return s.own.filter(m => { const q = nearScr(m, s.view); return q.x >= WARRIORS.x0 && q.x <= WARRIORS.x1 && q.y >= WARRIORS.y0 - 30 && q.y <= WARRIORS.y1; }).map(m => m[0]);
}
const only = (s, ids) => ({ ...s, own: s.own.filter(m => ids.includes(m[0])) });
// A) F2 → рамка в дальнем → правый по земле
await fresh();
let ids = await warriors();
await page.keyboard.press('F2'); await page.waitForTimeout(400);
let s = only(await st(), ids);
await shot('A-far');
let b = box(s.own.map(m => farScr(m, s.view)));
await drag(b.x0, b.y0, b.x1, b.y1);
await shot('A-selected');
res.A = { warriors: ids.length, box: b, ...(await orderGround('A')) };
console.log('A', JSON.stringify(res.A));
// B) рамка в ближнем → F2 → правый по земле
await fresh();
await drag(WARRIORS.x0, WARRIORS.y0, WARRIORS.x1, WARRIORS.y1);
const selNear = (await st()).sel;
await page.keyboard.press('F2'); await page.waitForTimeout(400);
await shot('B-far');
res.B = { selNear, ...(await orderGround('B')) };
console.log('B', JSON.stringify(res.B));
// C) кнопка дальнего вида (верхняя полоса) → щелчок по одному воину → правый по земле
await fresh();
ids = await warriors();
const btn = await page.evaluate(() => window.theo.lay?.province?.top?.find?.(x => x.id === 'prov-far')?.rect ?? null);
res.C = { btn };
if (!btn) await page.keyboard.press('F2'); else await click(btn.x + 5, btn.y + 5);
await page.waitForTimeout(400);
s = only(await st(), ids);
const one = farScr(s.own[0], s.view);
await click(one.x, one.y - 1);
res.C.clickedOne = (await st()).sel;
res.C = { ...res.C, ...(await orderGround('C')) };
console.log('C', JSON.stringify(res.C));
res.C.errors = errors.slice();
writeFileSync(join(OUT, 'result.json'), JSON.stringify(res, null, 1));
console.log('ошибки', errors);
await browser.close();
