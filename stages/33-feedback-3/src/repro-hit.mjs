// Замечания 11 и 12 (кусок Б этапа 33): правый щелчок по врагу на /play.html — только мышь и клавиши (Playwright), снимки.
//   node stages/33-feedback-3/src/repro-hit.mjs [near|far] [BASE]      (BASE — дев-сервер ветки, по умолчанию http://localhost:5187)
// Путь: лаборатория ?view=play&state=built/hit-foe(-far) → «сохранить .tsg» → /play.html «свой .tsg в слот» → Load → слот 1 →
// Realm → правый щелчок по городу 25 → провинция. Левый щелчок по герою (выделить), затем сетка правых щелчков по спрайту врага
// (точки от центра его клетки): после каждого — последняя команда в журнале страницы (theo.log, только чтение) и «стоп»
// правым щелчком по клетке героя. Итог — таблица «точка → attack / move» в work/33-feedback-3/repro-<вид>/grid.json + снимки.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(join(homedir(), 'workspace/theocracy-worktrees/33-feedback-3/port/package.json'));
const { chromium } = require('@playwright/test');

const VIEW = process.argv[2] ?? 'near', BASE = process.argv[3] ?? 'http://localhost:5187';
// AI=1 — с ИИ (как у человека: при входе ИИ ставит командира и ведёт врага к своим — цель движется); без — враг стоит
const AI = process.env.AI === '1';
const PLAY_MODS = 'economy=original,combat=original,magic=original,realm=original,missions=original' + (AI ? ',ai=original' : '');
const FAR = VIEW === 'far';
const OUT = join(homedir(), `workspace/theocracy/work/33-feedback-3/repro-${VIEW}${AI ? '-ai' : ''}${process.env.TAG ?? ''}`);
mkdirSync(OUT, { recursive: true });
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const WIN = { x: 0, y: 30 };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 }, acceptDownloads: true });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function click(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(120);
  await page.mouse.down({ button }); await page.waitForTimeout(60);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
const shot = n => page.locator('#screen').screenshot({ path: join(OUT, `${n}.png`) });

await page.goto(`${BASE}/?view=play&state=built/hit-foe${FAR ? '-far' : ''}&modules=${ALL}`);
await page.locator('#status').filter({ hasText: 'открыто' }).waitFor({ timeout: 90_000 });
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
const file = join(OUT, 'state.tsg'); await dl.saveAs(file);

await page.goto(`${BASE}/play.html?mute&modules=${PLAY_MODS}`);
await page.locator('#state[data-screen="menu"]').waitFor({ timeout: 60_000 });
await page.locator('#open-tsg').setInputFiles(file);
await page.waitForTimeout(500);
await click(43, 291); // Load
await click(400, 156); // слот 1
await page.locator('#state[data-screen="realm"]').waitFor({ timeout: 30_000 });
await click(421, 358, 'right'); // город 25 — вход
await page.locator('#state[data-screen="game"]').waitFor({ timeout: 60_000 });
await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 60_000 });
await page.waitForTimeout(800);

/** Свои и чужие на карте (только чтение) и камера. */
const look = () => page.evaluate(() => {
  const t = window.theo; if (!t.shell.prov) return null;
  const p = t.game.state.save.game.realm.provinces.items[25];
  const men = p.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []).filter(m => m.cur[0] > 0 && m.doing !== 10);
  return { view: t.shell.prov.view, viewId: t.shell.prov.viewId, sel: t.shell.prov.selectedMen,
    men: men.map(m => ({ index: m.index, tribe: m.tribe, caste: m.caste, x: m.x, y: m.y, doing: m.doing })) };
});
// центр клетки людей: ближний — (x·32 − (y нечётная ? 16 : 0) + 16, y·10); дальний — (x·6 − (y нечётная ? 3 : 0) + 3, y·2)
const center = (m, v) => FAR
  ? { x: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x + WIN.x, y: m.y * 2 - v.y + WIN.y }
  : { x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x + WIN.x, y: m.y * 10 - v.y + WIN.y };
const lastCmd = () => page.evaluate(() => { const l = window.theo.log; for (let i = l.length - 1; i >= 0; i--) if (l[i].type === 'command') return l[i].command.type; return null; });
const logLen = () => page.evaluate(() => window.theo.log.length);
const cmdsSince = n => page.evaluate(k => window.theo.log.slice(k).filter(e => e.type === 'command').map(e => e.command.type), n);

let s = await look();
const hero = s.men.find(m => m.tribe === 0), foe = s.men.find(m => m.tribe === 1 && m.x === 117 && m.y === 206);
await shot('0-enter');
const hc = center(hero, s.view);
// выделить героя: щелчок по его телу (ближний: 15 пикс. выше ног; дальний: в точку)
await click(hc.x, hc.y - (FAR ? 1 : 15));
s = await look();
const out = { view: VIEW, hero, foe, cam: s.view, viewId: s.viewId, selected: s.sel, grid: [] };
console.log('выделены', s.sel, 'герой', hero, 'враг', foe, 'камера', s.view, 'вид', s.viewId);
await shot('1-selected');
const DX = FAR ? [-4, -3, -2, -1, 0, 1, 2, 3] : [-16, -12, -8, -4, 0, 4, 8, 12, 16];
const DY = FAR ? [-5, -4, -3, -2, -1, 0, 1, 2] : [-40, -34, -28, -22, -16, -10, -4, 0, 4, 8];
for (const dy of DY) {
  const row = [];
  for (const dx of DX) {
    s = await look();
    if (!s) { // вышли из провинции
      if (!out.left) { out.left = await page.evaluate(() => ({ screen: window.theo.shell.screen, ev: [...new Set(window.theo.log.slice(-400).map(e => e.type))] })); console.log('вышли', JSON.stringify(out.left)); await shot('left'); }
      row.push('x'); continue;
    }
    const f = s.men.find(m => m.index === foe.index);
    if (!f) { row.push('x'); continue; } // враг сдался/погиб
    const c = center(f, s.view);
    const n = await logLen();
    await click(c.x + dx, c.y + dy, 'right');
    const got = await cmdsSince(n);
    if (process.env.DBG) console.log(dx, dy, c, JSON.stringify(got));
    row.push(got.includes('manAttack') ? 'A' : got.includes('manMove') ? 'm' : got.length ? got.join('+') : '-');
    // стоп: правый щелчок по клетке героя (идти на своё место)
    const h = (await look())?.men.find(m => m.index === hero.index);
    if (h) { const q = center(h, s.view); await click(q.x, q.y + (FAR ? 0 : 3), 'right'); }
  }
  out.grid.push({ dy, row });
  console.log(String(dy).padStart(4), row.join(' '));
}
out.dx = DX;
await shot('2-after');
out.errors = errors;
writeFileSync(join(OUT, 'grid.json'), JSON.stringify(out, null, 1));
await browser.close();
