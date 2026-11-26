// Воспроизведение бага №1 глазами человека: /play.html, только мышь и клавиши, снимок на каждом шаге.
//   cd port && node ../stages/29-feedback-2/src/repro.mjs [адрес=http://localhost:5187] [каталог снимков]
// Снимки и журнал — ~/workspace/theocracy/work/29-feedback-2/repro/ (не в git).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const require = createRequire(join(process.cwd(), 'package.json'));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:5187';
const OUT = process.argv[3] ?? join(homedir(), 'workspace/theocracy/work/29-feedback-2/repro');
mkdirSync(OUT, { recursive: true });
const log = [];
const say = (...a) => { const s = a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '); console.log(s); log.push(s); };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
page.on('pageerror', e => say('PAGEERROR', String(e)));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') say('CONSOLE', m.type(), m.text()); });
let n = 0;
const shot = async name => { const f = join(OUT, `${String(++n).padStart(2, '0')}-${name}.png`); await page.locator('#screen').screenshot({ path: f }); say('снимок', f); };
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
const ev = fn => page.evaluate(fn);
const realm = () => ev(() => {
  const t = window.theo, g = t.game.state.save.game.realm;
  return {
    screen: t.shell.screen, day: g.day, rp: t.shell.realmPanels ? { mode: t.shell.realmPanels.mode, sel: t.shell.realmPanels.sel, unitCmd: t.shell.realmPanels.unitCmd } : null,
    units: g.realmUnits.items.map(u => ({ f: u.fields.slice(0, 16), cmds: u.cmds.items.map(c => c.cls), cur: u.currentCmd,
      men: u.men.groups.reduce((k, x) => k + 1 + x.members.length, u.men.singles.length) })),
    owner32: g.provinces.items[32].owner, log: t.log.slice(-15).map(x => x.type),
  };
});

try {
  await page.goto(`${BASE}/play.html`);
  await page.waitForFunction(() => document.getElementById('state')?.dataset.screen === 'menu', null, { timeout: 60_000 });
  await shot('menu');
  await clickAt(60, 261); await page.waitForTimeout(500); await shot('intro');
  await clickAt(464, 537);
  await page.waitForFunction(() => !!window.theo?.shell?.prov, null, { timeout: 90_000 });
  await page.waitForTimeout(800); await shot('prov25');
  // лагерь
  const p = await pt(250, 450); await page.mouse.move(p.x, p.y);
  await page.keyboard.press('l'); await page.waitForTimeout(300);
  await clickAt(250, 450); await page.waitForTimeout(300); await shot('tent');
  await dragAt(160, 180, 300, 365); await shot('selected');
  say('выделено', await ev(() => window.theo.shell.prov.selectedMen.length));
  await page.waitForTimeout(500);
  await clickAt(240, 440, 'right');
  for (let i = 0; i < 60; i++) {
    const k = await ev(() => window.theo.game.state.save.game.realm.provinces.items[25].buildings.find(b => b.type === 52)?.menInside ?? -1);
    if (k >= 24) break; await page.waitForTimeout(1000);
  }
  await shot('in-tent');
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500);
  await shot('realm');
  let r = await realm(); say('Realm', r);
  const towns = await ev(() => Object.fromEntries(window.theo.game.state.save.game.realm.crosses.items.map(c => [c.province, [c.fields[0], c.fields[1]]])));
  say('города 25, 32', towns[25], towns[32]);
  const u = r.units[0];
  // левый клик по отряду (точка отряда: поля 10, 11 + начало карты (0, 23))
  const ux = u.f[10], uy = u.f[11] + 23;
  say('отряд на экране', ux, uy);
  await clickAt(ux, uy - 3); await shot('unit-selected');
  say('после клика по отряду', (await realm()).rp);
  const [tx, ty0] = towns[32]; const ty = ty0 + 23;
  await clickAt(tx, ty, 'right'); await page.waitForTimeout(400); await shot('unitcmd');
  r = await realm(); say('окно команды', r.rp);
  // кнопка Attack (эталон ATTACK_BTN 393,165)
  await clickAt(393, 165); await page.waitForTimeout(400); await shot('ordered');
  r = await realm(); say('после Attack', r);
  if (process.env.PAUSE !== '0') { await clickAt(277, 13); await page.waitForTimeout(400); await shot('pause-pressed'); say('Pause нажата'); }
  // ждём прихода
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(3000);
    r = await realm();
    say(`t+${(i + 1) * 3}s`, r.day, JSON.stringify(r.units.map(x => ({ f: x.f, cmds: x.cmds, cur: x.cur, men: x.men }))), r.log.join(','));
    if (i % 5 === 4) await shot(`march-${i + 1}`);
    if (!r.units.length || r.log.includes('unitEntered') || r.log.includes('realmMessage')) break;
  }
  await shot('after-march');
  writeFileSync(join(OUT, 'arrived.tsg'), Buffer.from(await ev(() => window.__theo.save()), 'base64'));
  // вход в 32
  await clickAt(tx, ty, 'right'); await page.waitForTimeout(3000); await shot('enter32');
  const pv = await ev(() => { const t = window.theo; return { screen: t.shell.screen, province: t.shell.province, men: t.game.state.save.game.realm.provinces.items[32].men?.length } });
  say('вход', pv);
  writeFileSync(join(OUT, 'entered.tsg'), Buffer.from(await ev(() => window.__theo.save()), 'base64'));
  say('люди 32 по племенам', await ev(() => { const p = window.theo.game.state.save.game.realm.provinces.items[32];
    const all = l => [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles];
    return { men: p.men.map(l => all(l).length), ep: p.enterPositions.map(e => ({ unk: e.unk, x: e.x, y: e.y, n: all(e.men).length })),
      player: all(p.men[0]).slice(0, 30).map(m => [m.index, m.x, m.y, m.cur?.[0], m.building]) }; }));
  say('оболочка', await ev(() => { const s = window.theo.shell.prov; return s ? { view: s.view, keys: Object.keys(s) } : null; }));
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(3000); await shot(`battle-${i}`); }
} catch (e) {
  say('ОШИБКА', String(e?.stack ?? e));
  await shot('error').catch(() => {});
} finally {
  writeFileSync(join(OUT, 'log.txt'), log.join('\n') + '\n');
  await browser.close();
}
