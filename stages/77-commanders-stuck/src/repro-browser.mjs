// Этап 77, замечание 47: воспроизведение пути человека в браузере (/play.html, веб-режим, мышь). Разведка, не тест.
// Сохранение человека (work/human-saves, в git нет) → Load → Realm → отряд с командирами → «войти с боем» в чужую провинцию →
// вход → выделение командиров / рамкой → приказы правой кнопкой → снимки положений и приказов людей по кадрам.
//   (дев-сервер порта на E2E_PORT, по умолчанию 5301)
//   node stages/77-commanders-stuck/src/repro-browser.mjs <сценарий> [save] [unit] [target]
// Сценарии: own <prov> — своя провинция без похода; attack — поход отрядом unit в провинцию target.
import { chromium } from '../../../port/node_modules/playwright/index.mjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const PORT = Number(process.env.E2E_PORT ?? 5301);
const OUT = process.env.OUT ?? '/tmp/claude-1000/s/643775976875/scratchpad/browser';
mkdirSync(OUT, { recursive: true });
const [scenario = 'own', saveName = 'save07', a1 = '31', a2 = ''] = process.argv.slice(2);
const SAVE = `${process.env.HOME}/workspace/theocracy/work/human-saves/${saveName}.tsg`;
if (!existsSync(SAVE)) { console.log('нет сохранения', SAVE); process.exit(0); }
const WEB = process.env.CLASSIC ? null : { width: 1920, height: 1080 };
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: WEB ?? { width: 1000, height: 800 } });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

const canvasW = () => page.locator('#screen').evaluate(c => c.width);
async function framePt(x, y) {
  const b = await page.locator('#screen').boundingBox(), w = await canvasW();
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 };
}
async function clickFrame(x, y, button = 'left') {
  const p = await framePt(x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
async function dragFrame(x0, y0, x1, y1) {
  const a = await framePt(x0, y0), b = await framePt(x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const clickPic = async (x, y, button) => clickFrame(x + ((await canvasW()) - 800) / 2, y, button);
const ready = (screen, timeout = 60_000) => page.waitForFunction(s => document.querySelector('#state')?.getAttribute('data-screen') === s, screen, { timeout, polling: 100 });
async function realmPoint(x, y) {
  await page.waitForFunction(() => { const t = window.theo; return t.shell.screen === 'realm' && (t.realmFill !== 'wide' || t.frameWidth() === 800 || t.pointerFullWidth()); }, null, { timeout: 60_000 });
  return page.evaluate(([x, y]) => {
    const t = window.theo, W = t.frameWidth(), cx = (W - 800) / 2;
    const m = t.shell.screen === 'realm' && t.pointerFullWidth() ? t.realmWideBg?.wide ?? null : null;
    if (!m) return { x: x + cx, y };
    const c = m.cuts[y];
    return { x: c < 0 ? x + m.cx : x < c ? x : x + W - 800, y };
  }, [x, y]);
}
const clickRealm = async (x, y, button) => { const p = await realmPoint(x, y); await clickFrame(p.x, p.y, button); };
const frame = () => page.evaluate(() => { const s = window.theo.game?.state.screen; return s?.kind === 'province' ? s.frames : -1; });
async function untilFrames(n) { const f0 = await frame(); await page.waitForFunction(f => window.theo.game.state.screen.frames >= f, f0 + n, { timeout: 600_000, polling: 20 }); }

/** Люди игрока в провинции: положение, каста, командир, приказ, режим, статус, путь. */
const men = prov => page.evaluate(prov => {
  const t = window.theo, pr = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[prov], l = p.men[t.game.state.save.game.playerTribe];
  const row = (m, leader) => { const c = m.combat, mv = c?.mv, rt = c?.rt;
    return { i: m.index, c: m.caste, x: m.x, y: m.y, b: m.building, hp: m.cur[0], doing: m.doing, L: leader ?? null,
      mode: rt?.mode, st: rt?.status, uc: mv?.userCmd ? `${mv.userCmd.cmd}@${mv.userCmd.x},${mv.userCmd.y}` : null,
      dest: mv ? `${mv.destX},${mv.destY}` : null, rs: mv?.rsState, rl: mv?.route ? mv.routePos : null, bw: mv?.blockWait,
      sx: pr ? m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x : 0, sy: pr ? m.y * 10 + 30 - pr.view.y : 0 }; };
  const out = [];
  for (const g of l.groups) { out.push({ ...row(g.leader, null), lead: g.members.length }); for (const m of g.members) out.push(row(m, g.leader.index)); }
  for (const m of l.singles) out.push(row(m, null));
  return { frames: t.game.state.screen.frames, view: pr ? { ...pr.view, id: pr.viewId } : null, sel: pr ? [...pr.selectedMen] : [], men: out.filter(m => m.hp > 0) };
}, prov);
/** Команды ядра из журнала страницы с номера n. */
const cmds = n => page.evaluate(n => window.theo.log.slice(n).filter(x => x.type === 'command').map(x => x.command), n);
const logLen = () => page.evaluate(() => window.theo.log.length);

async function loadSave() {
  await page.goto(`http://localhost:${PORT}/play.html?mute&${WEB ? 'web' : 'classic'}`);
  await ready('menu');
  await page.locator('#open-tsg').setInputFiles(SAVE);
  await page.locator('#open-status').filter({ hasText: '→ слот 1' }).waitFor({ timeout: 20_000 });
  await clickPic(43, 291); // Load
  await ready('load', 30_000);
  await clickPic(400, 156); // слот 1
  await ready('realm', 60_000);
  await page.evaluate(() => window.theo.settled());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/realm-${saveName}.png` });
  log('realm', JSON.stringify(await page.evaluate(() => ({ fw: window.theo.frameWidth(), rp: Object.keys(window.__theo.shell().realmPanels ?? {}) }))));
}
const townAt = prov => page.evaluate(prov => { const r = window.theo.game.state.save.game.realm, c = r.crosses.items[r.provinces.items[prov].town].fields; return { x: c[0], y: c[1] + 23 }; }, prov); // число: верх карты Realm

async function enterOwn(prov) {
  const t = await townAt(prov);
  await clickRealm(t.x, t.y, 'right');
  await ready('game', 120_000);
  await page.waitForFunction(p => { const t = window.theo, s = t.game?.state.screen; return !!t.shell.prov && s?.kind === 'province' && s.province === p; }, prov, { timeout: 120_000 });
  await untilFrames(12);
  log('в провинции', prov);
}

/** Следить n кадров: кто с приказом ходьбы не сдвинулся. */
async function watch(prov, ids, n, tag) {
  const a = await men(prov);
  const by = new Map(a.men.map(m => [m.i, m]));
  const snaps = [a];
  for (let k = 0; k < n; k += 12) { await untilFrames(12); snaps.push(await men(prov)); }
  const z = snaps.at(-1), bz = new Map(z.men.map(m => [m.i, m]));
  const rows = ids.map(i => { const m0 = by.get(i), m1 = bz.get(i); return m0 && m1 ? { i, c: m0.c, L: m0.L, from: `${m0.x},${m0.y}`, to: `${m1.x},${m1.y}`, moved: m0.x !== m1.x || m0.y !== m1.y, mode: m1.mode, st: m1.st, doing: m1.doing, uc: m1.uc, dest: m1.dest, rs: m1.rs, bw: m1.bw } : { i, gone: true }; });
  writeFileSync(`${OUT}/${tag}.json`, JSON.stringify({ snaps }, null, 0));
  await page.screenshot({ path: `${OUT}/${tag}.png` });
  return rows;
}

await loadSave();
let prov;
if (scenario === 'own') {
  prov = Number(a1);
  await enterOwn(prov);
} else if (scenario === 'attack') {
  const unit = Number(a1), target = Number(a2);
  const u = await page.evaluate(u => window.theo.game.state.save.game.realm.realmUnits.items[u].fields, unit);
  log('отряд', unit, 'поля', u);
  await clickRealm(u[10], u[11] + 23); // число: верх карты Realm
  const sel = await page.evaluate(() => window.__theo.shell().realmPanels?.sel ?? null);
  log('выделено на Realm', JSON.stringify(sel));
  const tt = await townAt(target);
  await clickRealm(tt.x, tt.y, 'right');
  const rp = await page.evaluate(() => window.__theo.shell().realmPanels?.unitCmd ?? null);
  log('панель команд', JSON.stringify(rp));
  const CMD_ENTER = { x: 0xb4 + 0xc0 + 22, y: 0x78 + 0x1b + 20 }; // число: Caravan Command Panel, кнопка «войти с боем»
  await clickRealm(CMD_ENTER.x, CMD_ENTER.y);
  log('приказы отряда', JSON.stringify(await page.evaluate(u => window.theo.game.state.save.game.realm.realmUnits.items[u]?.cmds.items.map(c => c.cls), unit)));
  await page.keyboard.press('m');
  await page.waitForFunction(p => { const q = window.theo.game.state.save.game.realm.provinces.items[p]; return q.enterPositions.some(e => e.men.singles.some(m => m.tribe === 0) || e.men.groups.length > 0) || window.theo.game.state.screen.kind === 'province'; }, target, { timeout: 300_000, polling: 200 });
  log('пришли', await page.evaluate(() => window.theo.game.state.screen.kind));
  if (await page.evaluate(() => window.theo.game.state.screen.kind) !== 'province') {
    await page.keyboard.press('Backspace'); await page.waitForTimeout(300);
    await clickRealm(tt.x, tt.y, 'right');
    await ready('game', 120_000);
  }
  await page.waitForFunction(p => { const t = window.theo, s = t.game?.state.screen; return !!t.shell.prov && s?.kind === 'province' && s.province === p; }, target, { timeout: 120_000 });
  await untilFrames(12);
  prov = target;
  log('в провинции', prov);
}
await page.screenshot({ path: `${OUT}/${scenario}-${saveName}-${prov}-enter.png` });
const s0 = await men(prov);
const comms = s0.men.filter(m => [10, 36, 37].includes(m.c));
log('кадр', s0.frames, 'вид', JSON.stringify(s0.view), 'людей', s0.men.length, 'командиров', comms.length);
log('командиры', JSON.stringify(comms.map(m => ({ i: m.i, xy: `${m.x},${m.y}`, lead: m.lead, b: m.b, mode: m.mode, st: m.st, uc: m.uc, doing: m.doing, sx: m.sx, sy: m.sy }))));
writeFileSync(`${OUT}/${scenario}-${saveName}-${prov}-s0.json`, JSON.stringify(s0));
if (process.env.STEPS) {
  const steps = await import(process.env.STEPS);
  await steps.default({ page, prov, men, cmds, logLen, clickFrame, dragFrame, untilFrames, watch, log, canvasW, framePt, OUT });
}
log('ошибки', JSON.stringify(errors));
await browser.close();
