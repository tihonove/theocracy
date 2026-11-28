// Воспроизведение замечаний 2, 9, 10 (туман, видимые враги, флажки в лесу) вводом на /play.html.
// arrived.tsg этапа 29 (отряд игрока у входа 32) → слот 9 → Load → правый клик по 32 (вход, бой с Axocopan) →
// снимки ближнего и дальнего вида (F2) → выделение своих рамкой в дальнем виде → правый клик вправо → снимки по ходу.
// Журнал: сколько врагов на экране (по состоянию), где свои, сколько своих в лесу (по типу клетки — пишет страница).
//   cd port && [FOREST=1] node ../stages/33-feedback-3/src/repro-fog.mjs [адрес] [каталог снимков]
// FOREST=1 — вместо «вправо» в лесок (замечание 10): ближний вид, флажки.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5187';
const W = join(homedir(), 'workspace/theocracy/work');
const SRC = join(W, '29-feedback-2/repro/arrived.tsg');
const OUT = process.argv[3] ?? join(W, '33-feedback-3/repro-fog');
mkdirSync(OUT, { recursive: true });
const log = [];
const say = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); log.push(s); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
page.on('pageerror', e => say('PAGEERROR', String(e)));
let n = 0;
const shot = async name => { await page.locator('#screen').screenshot({ path: join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`) }); say('снимок', `${String(n).padStart(2, '0')}-${name}.png`); };
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function clickAt(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
async function dragAt(x0, y0, x1, y1) {
  const a = await pt(x0, y0), b = await pt(x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
// состояние: камера, свои (центр), враги на экране дальнего вида (по местам в сохранении — без учёта тумана)
const state = () => page.evaluate(() => {
  const t = window.theo, s = t.shell.prov; const p = t.game.state.save.game.realm.provinces.items[t.shell.province ?? 0];
  const men = p.men.flatMap(l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]).filter(m => m.building === 0 && m.doing !== 10 && m.cur[0] > 0);
  const own = men.filter(m => m.tribe === 0), foe = men.filter(m => m.tribe !== 0);
  const avg = a => a.length ? [Math.round(a.reduce((k, m) => k + m.x, 0) / a.length), Math.round(a.reduce((k, m) => k + m.y, 0) / a.length)] : null;
  const far = s?.viewId === 1, v = s?.view ?? { x: 0, y: 0 };
  const onScreen = m => { const x = far ? m.x * 6 : m.x * 48, y = far ? m.y * 2 : m.y * 16; return x >= v.x && x < v.x + 640 && y >= v.y && y < v.y + 540; };
  const forest = own.filter(m => m.combat?.rt?.inForest).length, hidden = own.filter(m => m.combat?.rt?.hideTime).length;
  return { day: t.game.state.save.game.realm.day, view: s?.view, viewId: s?.viewId, own: own.length, ownAt: avg(own), foe: foe.length, foeAt: avg(foe),
    foeOnScreen: foe.filter(onScreen).length, ownOnScreen: own.filter(onScreen).length, ownInForest: forest, ownHidden: hidden, selected: s?.selectedMen.length };
});
async function main() {
  await page.goto(`${BASE}/play.html?mute`);
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'menu', null, { timeout: 60_000 });
  const b64 = readFileSync(SRC).toString('base64');
  await page.evaluate(async b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await window.theo.saves.putMany([['save/save09.tsg', u]]); }, b64);
  await clickAt(43, 291); // Load
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'load', null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await clickAt(400, 156 + 31 * 9); // слот 10
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'realm' && window.theo.game, null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
  const t = await page.evaluate(() => window.theo.game.state.save.game.realm.crosses.items.find(c => c.province === 32).fields);
  await clickAt(t[0], t[1] + 23, 'right'); // вход в 32
  await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 60_000 });
  await page.waitForTimeout(1500); await shot('enter-near'); say('вход', await state());
  // ближний вид: докрутить к своим (стрелка вверх)
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1200); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(500); await shot('near-own'); say('ближний у своих', await state());
  // дальний вид
  const pp = await pt(200, 300); await page.mouse.move(pp.x, pp.y);
  await page.keyboard.press('F2'); await page.waitForTimeout(1500); await shot('far'); say('дальний', await state());
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp'); await page.waitForTimeout(300);
  await shot('far-own'); say('дальний у своих', await state());
  // рамка вокруг своих в дальнем виде: экранные координаты своих
  const box = await page.evaluate(() => {
    const t = window.theo, s = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[t.shell.province];
    const own = p.men[0].groups.flatMap(g => [g.leader, ...g.members]).concat(p.men[0].singles).filter(m => m.building === 0);
    const xs = own.map(m => m.x * 6 - s.view.x), ys = own.map(m => m.y * 2 - s.view.y + 30);
    return [Math.min(...xs) - 6, Math.min(...ys) - 6, Math.max(...xs) + 6, Math.max(...ys) + 6];
  });
  say('рамка своих (экран)', box);
  await dragAt(Math.max(20, box[0]), Math.max(60, box[1]), Math.min(630, box[2]), Math.min(560, box[3]));
  say('выделено', await state());
  if (process.env.FOREST) { // замечание 10: в лесок (62, 200) дальнего вида — как oracle-forest.txt, затем ближний вид (F1)
    await clickAt(62, 200, 'right');
    await page.waitForTimeout(8000); await shot('f-far1'); say('в лес 8 с', await state());
    await page.waitForTimeout(4000); await shot('f-far2'); say('в лес 12 с', await state());
    const q = await pt(62, 205); await page.mouse.move(q.x, q.y); await page.keyboard.press('F1'); await page.waitForTimeout(1500);
    const r = await pt(400, 560); await page.mouse.move(r.x, r.y); await page.waitForTimeout(500);
    await shot('f-near1'); say('ближний в лесу', await state());
    await page.waitForTimeout(3000); await shot('f-near2');
    await page.keyboard.press('F2'); await page.waitForTimeout(1000); await shot('f-far3');
    return;
  }
  await clickAt(Math.min(600, box[2] + 200), Math.round((box[1] + box[3]) / 2), 'right'); // приказ идти вправо
  for (let i = 1; i <= 4; i++) { await page.waitForTimeout(5000); await shot(`far-walk-${i}`); say(`идут ${i * 5} с`, await state()); }
  await page.keyboard.press('F3'); await page.waitForTimeout(1500); await shot('map'); say('карта', await state());
  await page.keyboard.press('F2'); await page.waitForTimeout(800);
}
try {
  await main();
} catch (e) {
  say('ОШИБКА', String(e?.stack ?? e)); await shot('error').catch(() => {});
} finally {
  writeFileSync(join(OUT, 'log.txt'), log.join('\n') + '\n');
  await browser.close();
}
