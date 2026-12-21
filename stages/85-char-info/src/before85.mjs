// Этап 85, замечание 56: снимки «до» на /play.html (веб-режим и классика) — щелчок по портрету выделенного юнита, клавиша c.
//   cd port && npx vite --port 5380 --strictPort &      # дев-сервер этапа (порт 5380)
//   cd port && node ../stages/85-char-info/src/before85.mjs [http://localhost:5380] [каталог]
// Кадры — в ~/workspace/theocracy/work/85-char-info/before/ (в git не кладём). Крючок theo — только чтение.
// Новая Prophecy → Ok → провинция; боковая панель открыта (пробел); выделить своего бойца щелчком; навести на портрет
// (cVOManPicOb, панель + (0xf, 0x89 + 0x2b), 44×60), щелчок левой; клавиша c. Ожидание по оригиналу — окно cVOCharPanel
// 563×486 в (40, 55) от кадра 800×600; в порте до этапа — окна нет.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(join(process.cwd(), 'package.json'))('@playwright/test'); // из port/node_modules
const BASE = process.argv[2] ?? 'http://localhost:5380';
const OUT = process.argv[3] ?? join(homedir(), 'workspace/theocracy/work/85-char-info/before');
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
    return { fw: pr.fw ?? 800, panel: pr.panel, view: pr.view, sel: [...pr.selectedMen], men, help: t.hoverHelp()?.id ?? null };
  });
  let l = await look();
  if (!l.panel) { await move(400, 300); await page.keyboard.press('Space'); await sleep(1500); l = await look(); }
  const shot = async name => { await page.locator('#screen').screenshot({ path: join(OUT, `${mode}-${name}.png`) }); };
  const W = l.fw, PANEL_X = W - 160; // число: боковая панель 0xa0 у правого края
  const PIC = { x: PANEL_X + 0xf + 22, y: 0x1e + 0x89 + 0x2b + 30 }; // число: середина портрета cVOManPicOb 44×60
  const own = l.men.filter(m => m.tribe === 0 && m.sx > 60 && m.sx < PANEL_X - 40 && m.sy > 80 && m.sy < 520);
  const a = own.sort((p, q) => (p.sx - W / 3) ** 2 + (p.sy - 300) ** 2 - ((q.sx - W / 3) ** 2 + (q.sy - 300) ** 2))[0];
  const notes = { mode, fw: W, view: l.view, panel: l.panel, pic: PIC };
  await click(a.sx, a.sy); notes.selected = (await look()).sel; notes.man = a;
  await move(W / 2, 590); await shot('1-selected');
  await move(PIC.x, PIC.y); notes.picHelp = (await look()).help; await shot('2-hover-portrait');
  await click(PIC.x, PIC.y); await sleep(600); await shot('3-click-portrait');
  await move(W / 2, 590); await shot('4-after-click-parked');
  await page.keyboard.press('c'); await sleep(800); await shot('5-key-c');
  notes.after = (await look()).sel;
  notes.errors = errors;
  writeFileSync(join(OUT, `${mode}-notes.json`), JSON.stringify(notes, null, 1));
  await browser.close();
  console.log(mode, 'готово', JSON.stringify({ a: a.index, sel: notes.selected, picHelp: notes.picHelp, after: notes.after, errors }));
}

for (const m of ['web', 'classic']) await run(m);
