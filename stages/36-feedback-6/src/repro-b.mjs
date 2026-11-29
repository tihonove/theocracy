// Воспроизведение замечания 16 глазами человека: /play.html, только мышь и клавиши, снимки по шагам.
//   cd port && node ../stages/36-feedback-6/src/repro-b.mjs [вариант] [адрес=http://localhost:5192] [каталог снимков]
//   Варианты (рамка, правый клик, пауза до Escape, мс):
//     march   — рамка march эталона (25,185)–(310,375), (450, 470), 500 (как b34-march-esc / b36-march-reenter);
//     march0  — то же, Escape сразу (0 мс);  march2 — через 2000 мс;
//     inside  — та же рамка, клик ВНУТРИ рамки (200, 300) — все в одну клетку (как b36-inside-*), 500;
//     near    — та же рамка, клик (330, 330) (близко, у отряда), 500;
//     small   — рамка (150,250)–(230,320) (меньше 11 человек), клик (450, 470), 500.
//   Шаги: Prophecy → провинция 25 → рамка → правый клик → пауза → Escape → Realm → правый клик по 25 → снова в провинции.
//   В журнале: клетка и подклетка каждого выделенного после выхода (сохранение) и после входа; сколько стоят в одной клетке.
// Снимки и журнал — ~/workspace/theocracy/work/36-feedback-6/b/repro-<вариант>/ (не в git).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const VARIANTS = {
  march: { rect: [25, 185, 310, 375], click: [450, 470], wait: 500 },
  march0: { rect: [25, 185, 310, 375], click: [450, 470], wait: 0 },
  march2: { rect: [25, 185, 310, 375], click: [450, 470], wait: 2000 },
  inside: { rect: [25, 185, 310, 375], click: [200, 300], wait: 500 },
  near: { rect: [25, 185, 310, 375], click: [330, 330], wait: 500 },
  small: { rect: [150, 250, 230, 320], click: [450, 470], wait: 500 },
};
const MODE = process.argv[2] ?? 'march';
const V = VARIANTS[MODE];
const BASE = process.argv[3] ?? 'http://localhost:5192';
const OUT = process.argv[4] ?? join(homedir(), `workspace/theocracy/work/36-feedback-6/b/repro-${MODE}`);
mkdirSync(OUT, { recursive: true });
const log = [];
const say = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); log.push(s); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
page.on('pageerror', e => say('PAGEERROR', String(e)));
let n = 0;
const shot = async name => { const f = join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`); await page.locator('#screen').screenshot({ path: f }); say('снимок', f); };
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function clickAt(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function dragAt(x0, y0, x1, y1) {
  const a = await pt(x0, y0), b = await pt(x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const ev = (fn, a) => page.evaluate(fn, a);
const screenIs = async (s, ms = 90_000) => page.waitForFunction(x => document.querySelector('#state')?.getAttribute('data-screen') === x, s, { timeout: ms });
/** Клетка и подклетка выделенных (номера `sel`): [номер, x, y, подклетка]; и клетки, где стоят больше одного. */
const where = sel => ev(sel => {
  const p = window.theo.game.state.save.game.realm.provinces.items[25];
  const all = p.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []);
  const men = all.filter(m => sel.includes(m.index)).map(m => [m.index, m.x, m.y, m.unkF8 & 0xf]);
  const cnt = new Map();
  for (const m of all) if (m.x !== 0xffff && m.building === 0) { const k = `${m.x},${m.y}`; cnt.set(k, (cnt.get(k) ?? 0) + 1); }
  return { men, stacked: [...cnt].filter(([, k]) => k > 1) };
}, sel);

await page.goto(`${BASE}/play.html`);
await screenIs('menu');
await clickAt(60, 261); await screenIs('intro');
await clickAt(464, 537); await screenIs('game');
await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 90_000 });
await page.waitForTimeout(800);
await shot('province');
await dragAt(...V.rect);
const sel = await ev(() => [...window.theo.shell.prov.selectedMen]);
say('выделено', sel.length);
await page.waitForTimeout(500);
await clickAt(...V.click, 'right');
if (V.wait) await page.waitForTimeout(V.wait);
await shot('going');
await page.keyboard.press('Escape');
await screenIs('realm');
await page.waitForTimeout(500);
const out = await where(sel);
say('после выхода: в одной клетке', out.stacked);
say('после выхода:', out.men);
await clickAt(421, 352, 'right'); await screenIs('game');
await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 90_000 });
await page.waitForTimeout(500);
await shot('reenter-0');
const back = await where(sel);
say('после входа: в одной клетке', back.stacked);
say('после входа:', back.men);
await page.waitForTimeout(2000);
await shot('reenter-2');
writeFileSync(join(OUT, 'log.txt'), log.join('\n') + '\n');
writeFileSync(join(OUT, 'cells.json'), JSON.stringify({ variant: MODE, ...V, sel, leave: out, enter: back }) + '\n');
await browser.close();
