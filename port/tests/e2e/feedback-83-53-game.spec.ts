// Этап 83, замечание человека 53 (stages/83-feedback-20/out/research-53.md) — мышью на /play.html, классика и веб-режим:
// «странно себя ведут клики на добавление, удаление юнитов в режиме губернатора — как будто слишком быстрые, слишком медленные».
// Ящики cVOValueBox ▲/▼ с разгоном (обучение Province Info — только при наместнике; Trash, Storage Limit) до правки шагали раз
// в кадр браузера: Province Info большой провинции (6–10 кадров/с) — 2 с удержания ▲ давали +5, малой (60/с) — +633. Теперь кадр
// окна — по часам с фиксированным периодом (web-mode.ts REPEAT_CLOCK): число шагов — функция времени удержания.
// 1) путь человека (если есть его сохранение work/human-saves/save01.tsg, в git его нет): Load → провинция 16 (наместник, 1191
//    человек) → i → зажать ▲ обучения 1 с: шагов m2(F), F — кадров окна ≈ 1 с / 16,7 мс, хотя кадров браузера ~10/с;
// 2) всегда: built/fb37-school-built → 25 → i → Limit → зажать ▲ Storage Limit 1 с — то же, и под нагрузкой (CDP: ЦП ×4).
// Погрешность F — один такт браузера с каждого края (нажатие и отпускание обрабатываются сразу, кадры окна — в такт).
// Крючки theo — только чтение (обёртка tick лишь считает такты).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { framePoint, realmPoint } from './helpers/realm.ts';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HUMAN = join(homedir(), 'workspace/theocracy/work/human-saves/save01.tsg');
const P_MS = 16.667; // число: кадр окна, мс (web-mode.ts REPEAT_CLOCK.windowFrameUs)
const HOLD_MS = 1000; // число: мс удержания
const EDU_CASTES = [0xf, 0x13, 0x14, 8, 0xe, 0x1a, 1, 6]; // число: info-windows.ts EDU_CASTES
const EDU_UP = (i: number) => ({ x: 0x2a2 + 0x1e + 0x31 + 5, y: 0x117 + i * 0x1d + 3 + 4 }); // число: cVOEducation + строка + ящик + ▲ (info-windows.ts)
const LIMIT = { x: 0x1de + 0x2f, y: 2 + 12 }; // число: кнопка Limit Province Info (info-windows.ts; как realm-panels.test: (520, 14))
const STO_UP0 = { x: 469, y: 221 }; // число: ▲ строки 0 Storage Limit (как feedback-38b-game)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)

/** М2: сумма шагов cVOValueBox::vslot2 за F кадров + 1 за отпускание над кнопкой (research-20.md этапа 38, §2). */
function m2(F: number): number {
  let d = 40, w = 4, v = 0; // число: vslot2 0x8080740 — d = 0x28, w = 4
  for (let i = 0; i < F; i++) { const old = w; w -= 1; if (old === 0) { d = Math.max(1, Math.floor(9 * d / 10)); w = Math.floor(d / 10); v += Math.floor(20 / (d + 1)) + 1; } } // число: то же
  return v + 1;
}
type M = { t: number; w: number; n: number; dts: number[] };
/** Обёртка такта (счёт тактов и их dt) и отметки мыши: время, кадр окна theo.windowFrames, такт. */
const hook = () => {
  const w = window as never as { __h: { down: M | null; up: M | null; n: number; dts: number[] }; theo?: { tick(dt: number): void; windowFrames: number } };
  w.__h = { down: null, up: null, n: 0, dts: [] };
  let wrapped = false;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb: FrameRequestCallback) => raf((ts: number) => {
    const t = w.theo;
    if (t && !wrapped) { wrapped = true; const tick = t.tick.bind(t); t.tick = (dt: number) => { w.__h.n++; if (w.__h.down && !w.__h.up) w.__h.dts.push(dt); tick(dt); }; }
    cb(ts);
  });
  const mark = (): M => ({ t: performance.now(), w: w.theo?.windowFrames ?? -1, n: w.__h.n, dts: [] });
  window.addEventListener('mousedown', () => { w.__h.down = mark(); w.__h.up = null; w.__h.dts = []; }, true);
  window.addEventListener('mouseup', () => { w.__h.up = mark(); }, true);
};
async function clickFrame(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  const at = await framePoint(page, p);
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
const cx = (page: Page) => page.locator('#screen').evaluate(c => ((c as HTMLCanvasElement).width - 800) / 2); // число: картинка 800 по центру
const focus = (page: Page) => page.evaluate(() => (window as never as { theo: { shell: { buttons: { focus: string | null } } } }).theo.shell.buttons.focus);

async function open(page: Page, file: string, web: boolean, throttle = 1) {
  if (web) await page.setViewportSize(WEB);
  await page.addInitScript(hook);
  if (throttle > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  const x0 = await cx(page);
  await clickFrame(page, { x: x0 + 43, y: 291 }); // Load
  await ready(page, 'load', 60_000);
  await settled(page);
  await clickFrame(page, { x: x0 + 400, y: 156 }); // слот 1
  await ready(page, 'realm', 120_000);
  await settled(page);
}
async function enter(page: Page, prov: number, at?: { x: number; y: number }) {
  const p = at ?? await page.evaluate(i => { // точка под крестом города провинции (как nine72-perf) — только чтение
    const r = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { town: number }[] }; crosses: { items: { fields: number[] }[] } } } } } } } }).theo.game.state.save.game.realm;
    const c = r.crosses.items[r.provinces.items[i]!.town]!;
    return { x: c.fields[0]!, y: c.fields[1]! + 20 }; // число: под крестом
  }, prov);
  await clickFrame(page, await realmPoint(page, p.x, p.y), 'right');
  await ready(page, 'game', 180_000);
  await entered(page, prov);
  await untilFrames(page, 12);
}
/** Зажать ▲ (точка картинки 800) на HOLD_MS; значение — `val` в странице. Итог: F кадров окна, шаги, такты и их наибольший dt. */
async function holdUp(page: Page, p: { x: number; y: number }, id: string, val: () => Promise<number>) {
  const at = await framePoint(page, { x: (await cx(page)) + p.x, y: p.y });
  await page.mouse.move(at.x, at.y); await page.waitForTimeout(300); // число: мс — фокус
  expect(await focus(page)).toBe(id);
  const v0 = await val();
  await page.mouse.down(); await page.waitForTimeout(HOLD_MS); await page.mouse.up();
  await page.waitForTimeout(500); // число: мс — команда шага исполнилась
  const h = await page.evaluate(() => (window as never as { __h: { down: M; up: M; dts: number[] } }).__h);
  const maxDt = Math.max(0, ...h.dts) / 1000, heldMs = h.up.t - h.down.t; // число: мкс в мс
  return { F: h.up.w - h.down.w, delta: (await val()) - v0, ticks: h.up.n - h.down.n, maxDt, heldMs };
}
function check(r: Awaited<ReturnType<typeof holdUp>>, info: TestInfo, what: string) {
  info.annotations.push({ type: what, description: `держали ${Math.round(r.heldMs)} мс: кадров окна F = ${r.F}, тактов браузера ${r.ticks} (наибольший ${Math.round(r.maxDt)} мс), шагов ${r.delta}, по коду m2(F) = ${m2(r.F)}` });
  expect(r.delta, 'шагов = m2(F) — разгон cVOValueBox по кадрам окна').toBe(m2(r.F));
  // F — по времени удержания (не по числу тактов браузера); погрешность — такт браузера с каждого края
  expect(r.F).toBeGreaterThanOrEqual(Math.floor((r.heldMs - 2 * r.maxDt) / P_MS) - 1);
  expect(r.F).toBeLessThanOrEqual(Math.ceil((r.heldMs + 2 * r.maxDt) / P_MS) + 1);
}

for (const web of [false, true]) {
  const mode = web ? 'веб-режим' : 'классика';
  test(`замечание 53 (${mode}): путь человека — обучение при наместнике, провинция 16 save01, ▲ 1 с — шагов по времени, не по кадрам браузера`, async ({ page }, info) => {
    test.skip(!existsSync(HUMAN), 'нет сохранения человека (в git его нет)');
    test.setTimeout(600_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    await open(page, HUMAN, web);
    await enter(page, 16); // число: White Peaks — наместник, обучение строк 3, 6, 7 открыто
    await page.keyboard.press('i'); await page.waitForTimeout(500); // число: мс
    const row = 6, caste = EDU_CASTES[row]!; // число: строка обучения
    const val = () => page.evaluate(k => (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { eduQuota: number[] }[] } } } } } } } }).theo.game.state.save.game.realm.provinces.items[16]!.eduQuota[k]!, caste);
    const r = await holdUp(page, EDU_UP(row), `info-edu-${row}-plus`, val);
    check(r, info, 'обучение ▲');
    expect(r.F, 'кадров окна за 1 с — около 60 (до правки — тактов браузера, здесь их мало)').toBeGreaterThan(40); // число: кадров
    await info.attach('edu-after-hold', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    expect(errors).toEqual([]);
  });

  for (const throttle of [1, 4]) {
    test(`замечание 53 (${mode}${throttle > 1 ? `, ЦП ×${throttle}` : ''}): Storage Limit Province Info (тот же ящик), ▲ 1 с — шагов m2(F), F ≈ 1 с / 16,7 мс`, async ({ page }, info) => {
      test.setTimeout(600_000);
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.goto(`/?view=play&state=built/fb37-school-built&modules=${ALL}`);
      await expect(page.locator('#status')).toContainText('открыто: built/fb37-school-built', { timeout: 180_000 });
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
      const file = info.outputPath(dl.suggestedFilename());
      await dl.saveAs(file);
      await open(page, file, web, throttle);
      await enter(page, 25, { x: 421, y: 352 }); // число: 25 на карте Realm
      await page.keyboard.press('i'); await page.waitForTimeout(500); // число: мс
      await clickFrame(page, { x: (await cx(page)) + LIMIT.x, y: LIMIT.y });
      const lim = () => page.evaluate(() => (window as never as { theo: { shell: { prov: { panels?: { storage?: { limits: number[] } | null } } | null } } }).theo.shell.prov?.panels?.storage?.limits[0] ?? -1);
      await expect.poll(lim).toBeGreaterThanOrEqual(0);
      const r = await holdUp(page, STO_UP0, 'sto-up-0', lim);
      check(r, info, `Storage ▲${throttle > 1 ? ` (ЦП ×${throttle})` : ''}`);
      expect(errors).toEqual([]);
    });
  }
}
