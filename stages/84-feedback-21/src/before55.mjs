// Этап 84, замечание 55: снимки «до» на /play.html (веб-режим и классика) — наведение курсора на юнита.
//   cd port && PORT=5370 npm run dev &      # дев-сервер этапа
//   cd port && node ../stages/84-feedback-21/src/before55.mjs [http://localhost:5370] [каталог]
// Кадры — в ~/workspace/theocracy/work/84-feedback-21/before/ (в git не кладём). Крючок theo — только чтение.
// Новая Prophecy → Ok → провинция; боковая панель открыта (пробел); курсор: на своего бойца (никто не выделен), на постройку,
// выделить бойца щелчком и навести на другого своего; увести курсор. Врагов в начальной провинции нет — это снимает эталон.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(join(process.cwd(), 'package.json'))('@playwright/test'); // из port/node_modules
const BASE = process.argv[2] ?? 'http://localhost:5370';
const OUT = process.argv[3] ?? join(homedir(), 'workspace/theocracy/work/84-feedback-21/before');
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run(mode) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: mode === 'web' ? { width: 1280, height: 720 } : { width: 900, height: 700 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`${BASE}/play.html?mute${mode === 'classic' ? '&classic' : ''}`);
  await page.waitForSelector('#state[data-screen="menu"]', { timeout: 120_000 });
  await sleep(4000); // прогрев vite
  await page.waitForSelector('#state[data-screen="menu"]', { timeout: 120_000 });
  const cw = () => page.locator('#screen').evaluate(c => c.width);
  const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(), w = await cw(); return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; };
  const move = async (x, y) => { const p = await pt(x, y); await page.mouse.move(p.x, p.y); await sleep(700); };
  const click = async (x, y, button = 'left') => { const p = await pt(x, y); await page.mouse.move(p.x, p.y); await sleep(150); await page.mouse.down({ button }); await sleep(80); await page.mouse.up({ button }); await sleep(400); };
  const center = async () => ((await cw()) - 800) / 2;
  await click(60 + await center(), 261); // Prophecy
  await page.waitForSelector('#state[data-screen="intro"]', { timeout: 30_000 });
  await click(464 + await center(), 537); // Ok заставки
  await page.waitForSelector('#state[data-screen="game"]', { timeout: 120_000 });
  await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 120_000 });
  await sleep(1500);
  const look = () => page.evaluate(() => {
    const t = window.theo, pr = t.shell.prov, i = t.game.state.screen.province;
    const p = t.game.state.save.game.realm.provinces.items[i];
    const all = p.men.flatMap((l, tribe) => (l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].map(m => ({ ...m, tribe })) : []));
    const at = m => ({ index: m.index, caste: m.caste, tribe: m.tribe, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y - 14 });
    const men = all.filter(m => m.building === 0 && m.cur[0] > 0).map(at);
    const blds = p.buildings.map(b => ({ type: b.type, x: b.x, y: b.y }));
    return { fw: pr.fw ?? 800, panel: pr.panel, view: pr.view, sel: [...pr.selectedMen], men, blds, help: t.hoverHelp()?.id ?? null };
  });
  let l = await look();
  if (!l.panel) { await move(400, 300); await page.keyboard.press('Space'); await sleep(1500); l = await look(); }
  const shot = async name => { await page.locator('#screen').screenshot({ path: join(OUT, `${mode}-${name}.png`) }); };
  const W = l.fw, PANEL_X = W - 160; // число: боковая панель 0xa0 у правого края
  const own = l.men.filter(m => m.tribe === 0 && m.sx > 60 && m.sx < PANEL_X - 40 && m.sy > 80 && m.sy < 520);
  const pick = (k, not = []) => own.filter(m => !not.includes(m.index)).sort((a, b) => (a.sx - W / 3) ** 2 + (a.sy - 300) ** 2 - ((b.sx - W / 3) ** 2 + (b.sy - 300) ** 2))[k];
  const notes = { mode, fw: W, view: l.view, panel: l.panel };
  await move(W / 2, 590); await shot('0-parked');
  const a = pick(0);
  await move(a.sx, a.sy); notes.hoverOwn = { man: a, help: (await look()).help }; await shot('1-hover-own');
  await move(W / 2, 590); await shot('2-away');
  await move(Math.round(W * 0.55), 150); notes.hoverBld = { help: (await look()).help }; await shot('3-hover-building');
  await click(a.sx, a.sy); notes.selected = (await look()).sel;
  await move(W / 2, 590); await shot('4-selected');
  const b = pick(3, [a.index]);
  await move(b.sx, b.sy); notes.hoverOther = { man: b, help: (await look()).help }; await shot('5-selected-hover-other');
  await move(a.sx, a.sy); await shot('6-selected-hover-self');
  notes.errors = errors;
  writeFileSync(join(OUT, `${mode}-notes.json`), JSON.stringify(notes, null, 1));
  await browser.close();
  console.log(mode, 'готово', JSON.stringify({ a: a.index, b: b.index, sel: notes.selected, errors }));
}

for (const m of ['web', 'classic']) await run(m);
