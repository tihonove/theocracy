// Проба входа: .tsg (по умолчанию — repro/arrived.tsg: отряд игрока у входа 32) кладётся в слот 9 хранилища страницы,
// Load из меню → правый клик по 32 → снимки; затем прокрутка камеры к людям игрока клавишами/краем экрана.
//   cd port && node ../stages/29-feedback-2/src/probe-enter.mjs [адрес] [файл.tsg]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5187';
const W = join(homedir(), 'workspace/theocracy/work/29-feedback-2');
const SRC = process.argv[3] ?? join(W, 'repro/arrived.tsg');
const OUT = join(W, 'probe');
mkdirSync(OUT, { recursive: true });
const log = [];
const say = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); log.push(s); };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
page.on('pageerror', e => say('PAGEERROR', String(e)));
let n = 0;
const shot = async name => { await page.locator('#screen').screenshot({ path: join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`) }); };
const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(); return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; };
async function clickAt(x, y, button = 'left') {
  const p = await pt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
const cam = () => page.evaluate(() => { const t = window.theo, s = t.shell.prov; const p = t.game.state.save.game.realm.provinces.items[t.shell.province ?? 0];
  return s ? { view: s.view, viewId: s.viewId, panel: s.panel, save: [p.viewX, p.viewY, p.enterView] } : null; });
try {
  await page.goto(`${BASE}/play.html`);
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'menu', null, { timeout: 60_000 });
  const b64 = readFileSync(SRC).toString('base64');
  await page.evaluate(async b => { const u = Uint8Array.from(atob(b), c => c.charCodeAt(0)); await window.theo.saves.putMany([['save/save09.tsg', u]]); }, b64);
  await clickAt(43, 291);
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'load', null, { timeout: 10_000 });
  await page.waitForTimeout(800);
  await clickAt(400, 156 + 31 * 9);
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'realm' && window.theo.game, null, { timeout: 30_000 });
  await page.waitForTimeout(1500); await shot('realm');
  const t = await page.evaluate(() => window.theo.game.state.save.game.realm.crosses.items.find(c => c.province === 32).fields);
  await clickAt(t[0], t[1] + 23, 'right');
  await page.waitForFunction(() => !!window.theo.shell.prov, null, { timeout: 60_000 });
  await page.waitForTimeout(1500); await shot('enter');
  say('камера при входе', await cam());
  say('люди игрока', await page.evaluate(() => { const p = window.theo.game.state.save.game.realm.provinces.items[32];
    return [...p.men[0].groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0].singles].map(m => [m.x, m.y]).slice(0, 6); }));
  // прокрутка: курсор у левого края, затем у верхнего
  const b = await page.locator('#screen').boundingBox();
  for (const [x, y, name] of [[b.x - 3, b.y + 300, 'left'], [b.x + 400, b.y + 50, 'park']]) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(3000); await shot(`scroll-${name}`); say(`после прокрутки ${name}`, await cam());
  }
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(2000); await page.keyboard.up('ArrowLeft');
  await shot('arrow-left'); say('после стрелки влево', await cam());
} catch (e) {
  say('ОШИБКА', String(e?.stack ?? e)); await shot('error').catch(() => {});
} finally {
  writeFileSync(join(OUT, 'log.txt'), log.join('\n') + '\n');
  await browser.close();
}
