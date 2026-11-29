// Строка 15 (этап 36, кусок А): щелчок по строящейся постройке на /play.html — только мышь и клавиши (Playwright), снимки.
//   node stages/36-feedback-6/src/repro-bld.mjs [BASE]      (BASE — дев-сервер ветки, по умолчанию http://localhost:5188)
// Ход — как у эталона (src/oracle_bld.py): новая партия Prophecy → провинция 25 → Building Panel (371, 13) → Lumberyard
// (672, 58) → щелчок (320, 500) — поставить; снимок «placed» (что в боковой панели); щелчок по стройке → «site-1»; по своему
// рабу → «man»; снова по стройке → «site-2»; затем сетка щелчков по стройке (те же точки мира, что у эталона) — после
// каждого: выбранная постройка (theo.shell.prov.selectedBuilding, только чтение) и ребёнок боковой панели.
// Итог — work/36-feedback-6/a/repro<TAG>/result.json + снимки.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/36-feedback-6/port/package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5188';
const OUT = join(homedir(), `workspace/theocracy/work/36-feedback-6/a/repro${process.env.TAG ?? ''}`);
mkdirSync(OUT, { recursive: true });
const WIN_Y = 30; // число: окно карты провинции — с y = 30

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(60);
  await page.mouse.down({ button }); await page.waitForTimeout(40);
  await page.mouse.up({ button }); await page.waitForTimeout(80);
}
const move = async (x, y) => { const p = await pt(x, y); await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); };
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });
const look = () => page.evaluate(() => {
  const t = window.theo, c = t.shell.prov;
  return c ? { view: c.view, viewId: c.viewId, panel: c.panel, selBld: c.selectedBuilding, selMen: c.selectedMen, side: c.panels?.side, placing: c.panels?.placing ?? null } : null;
});
const blds = () => page.evaluate(() => window.theo.game.state.save.game.realm.provinces.items[25].buildings.map(b => ({ index: b.index, type: b.type, tribe: b.tribe, x: b.x, y: b.y, w: b.w, h: b.h, stage: b.stage, uc: b.underConstruction })));

await page.goto(`${BASE}/play.html?mute`);
await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
await click(60, 261); // Prophecy
await page.locator('#state[data-screen="intro"]').waitFor({ timeout: 30_000 });
await click(464, 537); // Ok → провинция 25
await page.locator('#state[data-screen="game"]').waitFor({ timeout: 60_000 });
await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 60_000 });
await page.waitForTimeout(1000);
const res = { start: await look() };
const before = await blds();
await click(371, 13); await page.waitForTimeout(500); // Building Panel
await shot('grid');
await click(672, 58); await page.waitForTimeout(300); // Lumberyard
await move(320, 500); await shot('ghost');
await click(320, 500); await page.waitForTimeout(800);
await move(330, 560); await shot('placed');
const after = await blds();
const nb = after.find(b => !before.some(x => x.index === b.index));
res.placed = nb; res.afterPlace = await look();
console.log('поставлена', nb, 'после постановки', res.afterPlace);
const scr = (wx, wy, v) => ({ x: wx - v.x, y: wy - v.y + WIN_Y });
let v = res.afterPlace.view;
const cx = nb.x * 96 - ((nb.y + 1) & 1 ? 48 : 0) + 48, cy = (nb.y + 1) * 30; // число: центр клетки следа (x, y + 1)
const s0 = scr(cx, cy, v);
await click(s0.x, s0.y); await move(330, 560);
res.site1 = { at: s0, ...(await look()) }; await shot('site-1');
const man = await page.evaluate(([vx, vy, sx]) => {
  const p = window.theo.game.state.save.game.realm.provinces.items[25];
  const all = l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
  for (const m of all(p.men[0])) {
    if (m.building !== 0 || m.cur[0] <= 0) continue;
    const mx = m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - vx, my = m.y * 10 - vy + 30 - 12;
    if (mx > 20 && mx < 600 && my > 60 && my < 540 && Math.abs(mx - sx) > 60) return { index: m.index, x: mx, y: my };
  }
  return null;
}, [v.x, v.y, s0.x]);
if (man) {
  await click(man.x, man.y); await move(330, 560);
  res.man = { man, ...(await look()) }; await shot('man');
  await click(s0.x, s0.y); await move(330, 560);
  res.site2 = { at: s0, ...(await look()) }; await shot('site-2');
}
console.log('стройка / раб / стройка:', JSON.stringify(res.site1), JSON.stringify(res.man), JSON.stringify(res.site2));
// сетка — те же точки мира, что у эталона (oracle_bld.py: шаг 12 × 8)
const bx0 = nb.x * 96 - (nb.y & 1 ? 48 : 0) + 48 - nb.h * 48, by0 = nb.y * 30 - 30, W = 48 * (nb.w + nb.h), H = 30 * (nb.w + nb.h);
const xs = []; for (let x = bx0 - 16; x < bx0 + W + 16; x += 12) xs.push(x);
const rows = [];
for (let wy = by0 - 90; wy < by0 + H + 12; wy += 8) {
  const row = [];
  for (const wx of xs) {
    v = (await look()).view;
    const s = scr(wx, wy, v);
    if (!(s.x >= 2 && s.x < 630 && s.y >= WIN_Y + 4 && s.y < 566)) { row.push('x'); continue; }
    await click(s.x, s.y);
    const l = await look();
    row.push((l.selBld === nb.index ? 'B' : l.selBld === null ? '-' : `#${l.selBld}`) + (l.selMen.length ? `@${l.selMen[0]}` : ''));
  }
  rows.push({ wy, row });
  console.log(String(wy).padStart(6), row.map(c => c.padStart(3)).join(' '));
}
res.nearGrid = { xs, rows };
await shot('near-after');
res.errors = errors;
writeFileSync(join(OUT, 'result.json'), JSON.stringify(res, null, 1));
await browser.close();
