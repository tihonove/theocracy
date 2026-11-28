// Воспроизведение замечаний 3 и 7 глазами человека: /play.html, только мышь и клавиши, снимки по шагам.
//   cd port && node ../stages/34-feedback-4/src/repro-b.mjs [gov|camp] [адрес=http://localhost:5192] [каталог снимков]
//   gov  — строка 3: дворец → Governor; где наместник по кадрам (в дворце / на карте, клетка).
//   camp — строка 7: лагерь, рамка вокруг войска, правый клик по палатке, СРАЗУ Escape — сколько в отряде Realm.
// Снимки и журнал — ~/workspace/theocracy/work/34-feedback-4/b/repro-<режим>/ (не в git).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const MODE = process.argv[2] ?? 'gov';
const BASE = process.argv[3] ?? 'http://localhost:5192';
const OUT = process.argv[4] ?? join(homedir(), `workspace/theocracy/work/34-feedback-4/b/repro-${MODE}`);
const WAIT_MS = Number(process.env.WAIT_MS ?? 300); // camp: пауза между правым кликом по палатке и Escape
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

await page.goto(`${BASE}/play.html`);
await screenIs('menu');
await clickAt(60, 261); await screenIs('intro');
await clickAt(464, 537); await screenIs('game');
await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 90_000 });
await page.waitForTimeout(800);
await shot('province');

if (MODE === 'gov') {
  const gov = () => ev(() => {
    const t = window.theo, p = t.game.state.save.game.realm.provinces.items[25];
    return (p.men[0].singles).filter(m => m.casteField === 7).map(m => ({ i: m.index, b: m.building, x: m.x, y: m.y, doing: m.doing, frames: t.game.state.screen.frames }));
  });
  const palace = await ev(() => window.theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === 0x26));
  say('дворец', { index: palace.index, x: palace.x, y: palace.y, w: palace.w, h: palace.h });
  for (const [dx, dy] of [[0, 0], [12, -8], [-12, -8], [0, -16]]) {
    await clickAt(320 + dx, 282 + dy);
    if (await ev(() => window.theo.shell.prov.selectedBuilding) === palace.index) break;
  }
  await page.waitForFunction(() => window.theo.shell.prov?.panels?.side.child === 'bld' && !window.theo.shell.prov.slide, null, { timeout: 10_000 });
  await shot('palace-panel');
  say('до покупки', await gov());
  await clickAt(640 + 0x12 + 50, 30 + 0x1ab + 10); // Governor
  for (let k = 0; k < 12; k++) {
    say(`после покупки +${k * 250} мс`, await gov());
    if (k === 0 || k === 2 || k === 6) await shot(`gov-${k}`);
    await page.waitForTimeout(250);
  }
  // выйти в Realm и войти снова: где наместник после входа
  await page.keyboard.press('Escape'); await screenIs('realm'); await page.waitForTimeout(500);
  say('в Realm', await gov().catch(() => null));
  await clickAt(421, 352, 'right'); await screenIs('game');
  await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 90_000 });
  for (let k = 0; k < 8; k++) { say(`после входа +${k * 500} мс`, await gov()); if (k === 0 || k === 4) await shot(`reenter-${k}`); await page.waitForTimeout(500); }
} else {
  await page.mouse.move((await pt(250, 450)).x, (await pt(250, 450)).y);
  await page.keyboard.press('l');
  await clickAt(250, 450);
  await dragAt(160, 180, 300, 365);
  say('выделено', await ev(() => window.theo.shell.prov.selectedMen.length));
  await page.waitForTimeout(500);
  await clickAt(240, 440, 'right');
  await page.waitForTimeout(WAIT_MS);
  const inside = await ev(() => window.theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === 52)?.menInside);
  say(`в палатке через ${WAIT_MS} мс`, inside);
  await shot('before-escape');
  await page.keyboard.press('Escape');
  await screenIs('realm');
  await page.waitForTimeout(500);
  const units = await ev(() => window.theo.game.state.save.game.realm.realmUnits.items.map(u => u.men.groups.reduce((k, g) => k + 1 + g.members.length, u.men.singles.length)));
  say('отряды Realm (человек):', units);
  await shot('realm');
}
writeFileSync(join(OUT, 'log.txt'), log.join('\n') + '\n');
await browser.close();
