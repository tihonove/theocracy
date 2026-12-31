// Этап 109: сохранения ~/compare-109/ в порте путём человека — /play.html (веб-режим), файл в слот, Load, вход, марш мышью, s / h; кадры — work/109-squad-stop/compare/.
//   дев-сервер на 5621 (cd port && npm run dev -- --port 5621), затем: node stages/109-squad-stop/src/compare109-port.mjs web s,h
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const P = new URL('../../../port/', import.meta.url).pathname, C = process.env.HOME + '/workspace/theocracy/work/109-squad-stop/compare/';
const { chromium } = createRequire(P + 'package.json')('@playwright/test');
const MODE = process.argv[2] ?? 'web', KEYS = (process.argv[3] ?? 's,h').split(','), WAIT = { 0: 58, 1: 74, 2: 60 };
const NAMES = ['s109-march', 's109-foe-far', 's109-foe-near'], b = await chromium.launch(), out = [];
for (const n of [0, 1, 2]) for (const key of KEYS) {
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } }), errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('http://localhost:5621/play.html?mute' + (MODE === 'classic' ? '&classic' : ''));
  const ready = s => p.waitForFunction(s => document.querySelector('#state')?.dataset.screen === s, s, { timeout: 90000 });
  const settled = () => p.evaluate(() => theo.settled());
  await ready('menu');
  for (let i = 0; i < 3; i++) { await p.locator('#open-slot').selectOption({ value: String(i) }); await p.locator('#open-tsg').setInputFiles(`${process.env.HOME}/compare-109/save0${i}.tsg`); await p.waitForFunction(i => new RegExp(`slot ${i + 1}$`).test(document.querySelector('#open-status').textContent), i, { timeout: 15000 }).catch(async e => { console.log('импорт', i, await p.locator('#open-status').textContent()); throw e; }); }
  await p.locator('#screen').scrollIntoViewIfNeeded();
  const pt = async (x, y) => { const r = await p.locator('#screen').boundingBox(), w = await p.locator('#screen').evaluate(c => c.width); return [r.x + (x + .5) * r.width / w, r.y + (y + .5) * r.height / 600, w]; };
  const click = async (x, y, button = 'left') => { const q = await pt(x, y); await p.mouse.move(q[0], q[1]); await p.waitForTimeout(150); await p.mouse.down({ button }); await p.waitForTimeout(100); await p.mouse.up({ button }); await p.waitForTimeout(200); };
  const pic = async (x, y, btn) => click(x + ((await pt(0, 0))[2] - 800) / 2, y, btn);
  const D = `${C}port-${NAMES[n]}-${key}${MODE === 'classic' ? '-classic' : ''}`, shot = async t => p.locator('#screen').screenshot({ path: `${D}-${t}.png` });
  await pic(43, 291); await ready('load'); await settled(); await p.waitForTimeout(400); if (key === 's') await shot('load');
  await pic(400, 156 + 31 * n); await ready('realm'); await settled(); await p.waitForTimeout(800); if (key === 's' && n === 0) await shot('realm');
  await pic(+(process.env.RX ?? 0) || 421, +(process.env.RY ?? 0) || 352, 'right');
  await p.waitForFunction(() => theo.shell.prov && theo.game.state.screen.kind === 'province', null, { timeout: 60000 }); await settled();
  const frame = () => p.evaluate(() => theo.game.state.screen.frames), until = async f => { while (await frame() < f) await p.waitForTimeout(20); };
  const men = () => p.evaluate(() => { const l = theo.game.state.save.game.realm.provinces.items[25].men, g = l[0].groups.find(g => g.leader.index === 280), f = m => [m.index, m.x, m.y, m.cur[0], m.combat?.rt.mode, m.doing];
    return { prov: theo.game.state.screen.province, leader: f(g.leader), men: g.members.map(f), foes: l[8] ? [...l[8].groups.flatMap(g => [g.leader, ...g.members]), ...l[8].singles].map(f) : [] }; });
  await p.waitForTimeout(500); const a = await men(), f0 = await frame(); await until(f0 + 120); const c = await men();
  const cells = q => JSON.stringify([q.leader, ...q.men, ...q.foes].map(m => m.slice(0, 4)));
  if (key === 's') await shot('ready');
  const cell = (x, y) => p.evaluate(([x, y]) => { const v = theo.shell.prov.view; return [x * 32 - (y & 1 ? 16 : 0) + 16 - v.x, y * 10 + 30 - v.y]; }, [x, y]);
  { const [x, y] = await cell(c.leader[1], c.leader[2]); await click(x, y - 22); } const selected = await p.evaluate(() => theo.shell.prov.selectedMen);
  const W = (await pt(0, 0))[2]; // прокрутка мышью у правого и нижнего края, пока точка марша не в кадре
  for (let k = 0; k < 200; k++) { const [x, y] = await cell(151, 254); const ex = x > (MODE === 'classic' ? 560 : W - 320), ey = y > 480; if (!ex && !ey) break; const q = await pt(ex ? W - 1 : W / 2, ex ? 300 : 599); await p.mouse.move(q[0], q[1]); await p.waitForTimeout(40); }
  { const q = await pt(...await cell(151, 254)); await p.mouse.move(q[0], q[1]); } await p.waitForTimeout(200); if (key === 's' ) await shot('target');
  await click(...await cell(151, 254), 'right');
  const cmd = await p.evaluate(() => theo.log.filter(e => e.command?.type === 'manMove').map(e => [e.command.x, e.command.y]).pop() ?? null);
  const t0 = await frame(); const start = await men(); await until(t0 + WAIT[n]); await p.keyboard.press(key); const f1 = await frame(), at = (await men()).leader;
  const away = new Set(); let swing = null; while (await frame() < f1 + 200) { const q = await men(), f = await frame(); if (f > f1 + 14) for (const m of q.men) if (m[4] === 0 && m[3] > 0) away.add(m[0]); if (swing === null && q.men.some(m => m[5] === 4 || m[5] === 5)) swing = f - f1; if (f >= f1 + 60 && !away.shot) { away.shot = 1; await shot('after'); } await p.waitForTimeout(25); if ((await p.evaluate(() => theo.game.state.screen.kind)) !== 'province') break; }
  await shot('end'); const e = await men().catch(() => null);
  out.push({ name: NAMES[n], key, stood: cells(a) === cells(c), selected, move: cmd, pressAfter: f1 - t0, leaderAtPress: at, away: [...away], swing, leaderEnd: e?.leader, foes: c.foes.map(m => m.slice(1, 4)), errs }); console.log(JSON.stringify(out.at(-1)));
  await p.close();
}
writeFileSync(`${C}port-${MODE}.json`, JSON.stringify(out, null, 1)); await b.close();
