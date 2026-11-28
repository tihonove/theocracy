// Замечание 12, второй заход, случай 7: высадка в чужой провинции (как e2e landing-game) и сразу F2 — приказы отряду в
// дальнем виде на /play.html (мышь и клавиши, снимки). Состояние каталога built/land-gates-32 (этап 29: отряд у входа 32).
//   node stages/33-feedback-3/src/repro-far-land.mjs BASE TAG     → work/33-feedback-3/far-land-<TAG>/result.json
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/33-feedback-3/port/package.json'));
const { chromium } = require('@playwright/test');
const BASE = process.argv[2] ?? 'http://localhost:5189', TAG = process.argv[3] ?? 'after';
const OUT = join(homedir(), `workspace/theocracy/work/33-feedback-3/far-land-${TAG}`);
mkdirSync(OUT, { recursive: true });
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, acceptDownloads: true });
const errors = []; page.on('pageerror', e => errors.push(String(e)));
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left') { const p = await pt(x, y); await page.mouse.move(p.x, p.y); await page.waitForTimeout(120); await page.mouse.down({ button }); await page.waitForTimeout(60); await page.mouse.up({ button }); await page.waitForTimeout(150); }
async function drag(x0, y0, x1, y1) { const a = await pt(x0, y0), b = await pt(x1, y1); await page.mouse.move(a.x, a.y); await page.waitForTimeout(120); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); }
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });
const P = 32; // число: Mirror of Kauni — цель высадки (этап 29)
const st = () => page.evaluate(p => {
  const t = window.theo, c = t.shell.prov, Q = t.game.state.save.game.realm.provinces.items[p];
  const men = Q.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []).filter(m => m.cur[0] > 0 && m.doing !== 10);
  return { view: c.view, viewId: c.viewId, sel: c.selectedMen, n: t.log.length, men: men.map(m => ({ i: m.index, t: m.tribe, x: m.x, y: m.y })) };
}, P);
const cmds = n => page.evaluate(k => window.theo.log.slice(k).filter(e => e.type === 'command').map(e => e.command.type), n);
const farScr = (m, v) => ({ x: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x, y: m.y * 2 - v.y + 30 }); // число: FUN_080992d0

await page.goto(`${BASE}/?view=play&state=built/land-gates-32&modules=${ALL}`);
await page.locator('#status').filter({ hasText: 'открыто' }).waitFor({ timeout: 120_000 });
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
const file = join(OUT, 'state.tsg'); await dl.saveAs(file);
await page.goto(`${BASE}/play.html?mute`);
await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
await page.locator('#open-tsg').setInputFiles(file); await page.waitForTimeout(500);
await click(43, 291); await click(400, 156);
await page.locator('#state[data-screen="realm"]').waitFor({ timeout: 30_000 });
const town = await page.evaluate(p => { const f = window.theo.game.state.save.game.realm.crosses.items.find(c => c.province === p).fields; return { x: f[0], y: f[1] + 23 }; }, P); // число: верх карты Realm
await click(town.x, town.y, 'right');
await page.locator('#state[data-screen="game"]').waitFor({ timeout: 60_000 });
await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 60_000 });
await page.waitForTimeout(500);
await page.keyboard.press('F2'); await page.waitForTimeout(400);
await shot('0-far');
let s = await st();
const before = { view: s.view, ownScreenY: s.men.filter(m => m.t === 0).map(m => farScr(m, s.view).y) };
// свои после входа — у края окна (камера входа — к точке входа, этап 29): докрутить стрелкой вверх, пока все не в окне
for (let k = 0; k < 20 && s.men.filter(m => m.t === 0).some(m => farScr(m, s.view).y < 40); k++) {
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(250); await page.keyboard.up('ArrowUp'); await page.waitForTimeout(150); s = await st();
}
const own = s.men.filter(m => m.t === 0), pts = own.map(m => farScr(m, s.view));
const res = { own: own.length, afterF2: { view: before.view, ownMinY: Math.min(...before.ownScreenY), ownMaxY: Math.max(...before.ownScreenY) }, view: s.view, viewId: s.viewId, selBefore: s.sel.length };
const bx = { x0: Math.min(...pts.map(p => p.x)) - 4, y0: Math.min(...pts.map(p => p.y)) - 5, x1: Math.max(...pts.map(p => p.x)) + 4, y1: Math.max(...pts.map(p => p.y)) + 4 };
res.box = bx;
await click(600, 500); // пустое место — снять выделение входа
res.selCleared = (await st()).sel.length;
await drag(Math.max(1, bx.x0), Math.max(31, bx.y0), bx.x1, bx.y1);
s = await st();
res.selected = s.sel.length;
await shot('1-selected');
let n = s.n;
const g = { x: Math.min(630, bx.x1 + 40), y: Math.round((bx.y0 + bx.y1) / 2) };
await click(g.x, g.y, 'right');
res.ground = { at: g, cmds: [...new Set(await cmds(n))], n: (await cmds(n)).length };
await page.waitForTimeout(2500);
s = await st();
res.moved = s.men.filter(m => m.t === 0).filter(m => { const a = own.find(o => o.i === m.i); return a && (a.x !== m.x || a.y !== m.y); }).length;
const foe = s.men.find(m => m.t !== 0 && m.t !== 9 && (() => { const f = farScr(m, s.view); return f.x > 5 && f.x < 635 && f.y > 35 && f.y < 570; })());
if (foe) { const f = farScr(foe, s.view); n = s.n; await click(f.x, f.y - 1, 'right'); res.foe = { at: f, cmds: [...new Set(await cmds(n))] }; }
else res.foe = 'нет врага в окне';
await shot('2-after');
res.errors = errors;
console.log(JSON.stringify(res));
writeFileSync(join(OUT, 'result.json'), JSON.stringify(res, null, 1));
await browser.close();
