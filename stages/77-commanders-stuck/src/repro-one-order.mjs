// Этап 77: шаги для repro-browser.mjs (STEPS=) — путь one: щелчок по 760 за ~21 кадр, правый щелчок по (21, 203) за ~4 кадра до ORDER;
// выборка rAF: кадр, на котором manMove попал в журнал, и кадр первого шага 760 (строка SUMMARY). Сравнение — с src/scene-35.ts (ORDER).
export default async function ({ page, prov, men, clickFrame, untilFrames, log }) {
  await page.evaluate(() => {
    const w = window, out = []; w.__t = out; let n = w.theo.log.length;
    const tick = () => {
      const t = w.theo, f = t.game.state.screen.frames;
      if (!out.length || out[out.length - 1].f !== f) {
        const l = t.game.state.save.game.realm.provinces.items[35].men[0];
        const m = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].find(x => x.index === 760), c = m.combat, mv = c.mv;
        const cmds = t.log.slice(n).filter(x => x.type === 'command').map(x => JSON.stringify(x.command)); n = t.log.length;
        out.push({ f, s: `${m.x},${m.y} m${c.rt.mode} s${c.rt.status} do${m.doing} rs${mv.rsState} bw${mv.blockWait} tw${mv.teamWait} r${mv.route ? mv.routePos + '/' + mv.routeLen : '-'}`, cmds, view: `${t.shell.prov.view.x},${t.shell.prov.view.y}` });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const ORDER = Number(process.env.ORDER ?? 139);
  await page.waitForFunction(f => window.theo.game.state.screen.frames >= f, ORDER - 21, { polling: 10 });
  const m = (await men(prov)).men.find(x => x.i === 760);
  await clickFrame(m.sx, m.sy - 12);
  const v = await page.evaluate(() => window.theo.shell.prov.view);
  const sx = 21 * 32 - 16 + 16 - v.x, sy = 203 * 10 + 30 - v.y - 4;
  await page.waitForFunction(f => window.theo.game.state.screen.frames >= f, ORDER - 4, { polling: 10 });
  await clickFrame(sx, sy, 'right');
  await page.waitForFunction(f => window.theo.game.state.screen.frames >= f, 210, { polling: 50 });
  const t = await page.evaluate(() => window.__t);
  const k = t.findIndex(r => r.cmds.some(c => c.includes('manMove')));
  const p0 = t[k - 1].s.split(' ')[0];
  const st = t.slice(k).find(r => r.s.split(' ')[0] !== p0);
  log('SUMMARY cmdRow', t[k].f, 'rowState', t[k].s, 'step', st?.f);
}
