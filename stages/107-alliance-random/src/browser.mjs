// Порт в настоящем браузере, настоящее время: сохранение → окно Load → слот 1 → скорость как у человека → исход.
//   (из port/) npx vite --port 5600 --strictPort &   затем
//   node ../stages/107-alliance-random/src/browser.mjs <сохранение> <web|classic> <сценарий>… [--days 60] [--ally 4]
// Сценарий — действия через «;»: key:b | pause (кнопка) | drag:<шкала>[:мс] (ползунок мышью) | flick:<шкала> (одним движением)
//   | day:<n>[:мс] (ждать сутки n от загрузки и ещё мс) | wait:<мс> | help:<мс> (Shift+F1, Escape) | full (кнопка полного экрана) | hide:<мс> (другая вкладка)
// Меряет: сутки от загрузки : провинция; война; такты ядра с n > 1 («сутки×n»); письмо закрывается Enter и время пускается снова.
import { createRequire } from 'node:module';
import { join } from 'node:path';
const port = process.env.PORT_DIR ?? process.cwd();
const { chromium } = createRequire(join(port, 'package.json'))('@playwright/test');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1]; };
const days = +opt('--days', 60), ally = +opt('--ally', 4), url = opt('--url', 'http://localhost:5600');
const [file, mode, ...cases] = args;
const SL = { x: 298, y: 15 }; // SLIDER.x картинки Realm, середина высоты

const br = await chromium.launch();
for (const c of cases) {
  const cx = await br.newContext({ viewport: mode === 'web' ? { width: 1920, height: 1080 } : { width: 1000, height: 800 } }), page = await cx.newPage();
  await page.goto(`${url}/play.html?mute&${mode}`);
  const scr = s => page.waitForFunction(s => document.querySelector('#state')?.getAttribute('data-screen') === s, s, { timeout: 60000 });
  const pt = async (x, y) => { const b = await page.locator('#screen').boundingBox(), w = await page.locator('#screen').evaluate(e => e.width); return [b.x + (x + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600]; };
  const pic = async (x, y) => pt(x + (await page.locator('#screen').evaluate(e => e.width) - 800) / 2, y);
  const realm = async (x, y) => { const p = await page.evaluate(([x, y]) => { const t = window.theo, W = t.frameWidth(), m = t.pointerFullWidth() ? t.realmWideBg?.wide ?? null : null; if (!m) return [x + (W - 800) / 2, y]; const c = m.cuts[y]; return [c < 0 ? x + m.cx : x < c ? x : x + W - 800, y]; }, [x, y]); return pt(...p); };
  const click = async ([x, y]) => { await page.mouse.move(x, y); await page.waitForTimeout(120); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(80); };
  await scr('menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await page.waitForFunction(() => /слот 1/.test(document.querySelector('#open-status')?.textContent ?? ''));
  await click(await pic(43, 291)); await scr('load'); await page.waitForTimeout(300);
  await click(await pic(400, 156)); await scr('realm');
  await page.evaluate(() => window.theo.settled()); await page.waitForTimeout(1200);
  await page.evaluate(ally => {
    const t = window.theo, s = t.game.state, g = s.save.game, r = g.realm, run = t.game.runner, f = run.stepBy.bind(run), R = window.__r = { d0: r.day, ann: [], war: [], multi: [], rng0: s.rng.main.count, speed0: r.msPerDay };
    const own = r.provinces.items.map(p => p.owner);
    let rel = g.tribes[0].relation[ally];
    run.stepBy = d => {
      const e = f(d);
      for (const x of e) if (x.type === 'days' && x.count > 1) R.multi.push(`${r.day - R.d0 - x.count}×${x.count}`);
      r.provinces.items.forEach((p, i) => { if (own[i] === ally && p.owner === 0) R.ann.push(`${r.day - R.d0}:${i}`); own[i] = p.owner; });
      if (rel !== 1 && g.tribes[0].relation[ally] === 1) R.war.push(r.day - R.d0);
      rel = g.tribes[0].relation[ally];
      if (r.day - R.d0 >= 25 && R.rng25 === undefined) R.rng25 = s.rng.main.count;
      return e;
    };
  }, ally);
  const st = () => page.evaluate(() => { const s = window.theo.game.state; return { day: s.save.game.realm.day - window.__r.d0, ms: s.save.game.realm.msPerDay, locks: s.timer.locks }; });
  const knob = async () => 298 + Math.floor(((Math.floor(((Math.floor(1000 / (await st()).ms) - 1) * 0xffff) / 99) & 0xffff) * await page.evaluate(() => { const r = window.theo.res; return r.image('data/realm/slider.raw').width - r.image('data/realm/sliderhez.raw').width; })) / 0xffff);
  let last = 'm';
  const drag = async (v, ms) => {
    const range = await page.evaluate(() => { const r = window.theo.res; return r.image('data/realm/slider.raw').width - r.image('data/realm/sliderhez.raw').width; });
    const k = await knob(), to = SL.x + Math.ceil((v - 1) / 99 * range), [x, y] = await realm(k + 8, SL.y), [x1] = await realm(to + 8, SL.y);
    await page.mouse.move(x, y); await page.waitForTimeout(60); await page.mouse.down(); await page.waitForTimeout(40);
    if (ms) { const n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i++) { await page.mouse.move(x + (x1 - x) * i / n, y); await page.waitForTimeout(12); } } else await page.mouse.move(x1, y);
    await page.waitForTimeout(40); await page.mouse.up();
  };
  for (const a of c.split(';')) {
    const [k, v, w] = a.split(':');
    if (k === 'key') { last = v; await page.keyboard.press(v); }
    else if (k === 'pause') await click(await realm(277, 13));
    else if (k === 'drag') await drag(+v, +(w ?? 300));
    else if (k === 'flick') await drag(+v, 0);
    else if (k === 'day') { await page.waitForFunction(n => window.theo.game.state.save.game.realm.day - window.__r.d0 >= n, +v, { polling: 'raf', timeout: 120000 }); await page.waitForTimeout(+(w ?? 0)); }
    else if (k === 'wait') await page.waitForTimeout(+v);
    else if (k === 'help') { await page.keyboard.press('Shift+F1'); await page.waitForFunction(() => window.theo.help); const o = await st(); await page.waitForTimeout(+v); console.log('  справка: открыта на сутках', o.day, 'запираний', o.locks, 'накоплено мс', await page.evaluate(() => window.theo.helpUs / 1000)); await page.keyboard.press('Escape'); }
    else if (k === 'full') { await page.locator('#fs, #fullscreen').first().click(); await page.waitForTimeout(500); }
    else if (k === 'hide') { const p2 = await cx.newPage(); await p2.goto('about:blank'); await p2.bringToFront(); await p2.waitForTimeout(+v); await p2.close(); await page.bringToFront(); }
  }
  const t0 = Date.now(); let pd = -1, pt0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const s = await st();
    if (s.day >= days) break;
    if (s.day !== pd) { pd = s.day; pt0 = Date.now(); }
    else if (Date.now() - pt0 > 2500) { const L = await page.evaluate(() => !!window.theo.shell.realmPanels?.letter); if (L) await page.keyboard.press('Enter'); else await page.keyboard.press(last); pt0 = Date.now(); await page.waitForTimeout(300); }
    await page.waitForTimeout(100);
  }
  const r = await page.evaluate(() => ({ ...window.__r }));
  console.log(`${mode} ${c}: мс/сутки при загрузке ${r.speed0}, ГСЧ после загрузки ${r.rng0}, на сутках 25 — ${r.rng25}\n  передачи: ${r.ann.join(' ')}\n  война: ${r.war.join(' ') || 'нет'}; n>1: ${r.multi.join(' ') || 'нет'}`);
  await cx.close();
}
await br.close();
