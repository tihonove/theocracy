// Строка 19 (этап 38): прокрутка списка каст (блок значков группы) на /play.html — только мышь (Playwright), снимки.
//   node stages/38-feedback-8/src/repro-19.mjs [BASE]      (BASE — дев-сервер ветки, по умолчанию http://localhost:5188)
// Новая партия Prophecy → провинция 25 → пробел (боковая панель) → рамка на весь экран карты (все свои — 7 каст: 1, 6, 10, 25, 26, 31, 34) → снимок;
// щелчки по дорожке ползунка, перетаскивание бегунка вправо, колесо над блоком значков — после каждого снимок и что видно в
// блоке (theo.shell.prov.panels.menSlider — только чтение). Итог — work/38-feedback-8/repro<TAG>/result.json + снимки.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/38-feedback-8/port/package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5188';
const OUT = join(homedir(), `workspace/theocracy/work/38-feedback-8/repro${process.env.TAG ?? ''}`);
mkdirSync(OUT, { recursive: true });
// число: ползунок блока значков — бок (640, 30) + группа (0, 0x89) + cVOManBar (0xf, 2) + cVOSlider (8, 0x1c); eps.raw 117×8
const TRACK = { x: 663, y: 197, w: 117, h: 8 };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(300);
}
async function drag(x0, y0, x1, y1) {
  const a = await pt(x0, y0), b = await pt(x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 6 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(400);
}
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });
const look = () => page.evaluate(() => { const c = window.theo.shell.prov; return { sel: c.selectedMen.length, men: [...c.selectedMen], slider: c.panels?.menSlider ?? null, side: c.panels?.side }; });
const log = [];
const step = async (name) => { await page.waitForTimeout(300); await shot(name); log.push({ name, ...(await look()) }); };

await page.goto(`${BASE}/play.html?mute`);
await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
await click(60, 261); // Prophecy
await page.locator('#state[data-screen="intro"]').waitFor();
await click(464, 537); // Ok
await page.waitForFunction('!!window.theo.shell.prov', null, { timeout: 90_000 });
await page.waitForTimeout(1500);
await page.keyboard.press(' '); await page.waitForTimeout(1500); // пробел — боковая панель (выезд)
await drag(2, 32, 636, 566); // рамка на всё окно карты
await step('sel-all');
await click(TRACK.x + 100, TRACK.y + 4); await step('track-right');
await click(TRACK.x + 2, TRACK.y + 4); await step('track-left');
await drag(TRACK.x + 6, TRACK.y + 4, TRACK.x + 110, TRACK.y + 4); await step('drag-right');
const w = await pt(720, 220); await page.mouse.move(w.x, w.y); await page.mouse.wheel(0, 300); await step('wheel');
writeFileSync(join(OUT, 'result.json'), JSON.stringify({ log, errors }, null, 1));
console.log(JSON.stringify({ log, errors }, null, 1));
await browser.close();
