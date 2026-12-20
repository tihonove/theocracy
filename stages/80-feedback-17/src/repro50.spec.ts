// Этап 80, замечание 50 — воспроизведение путём человека на /play.html (классика и веб-режим), без утверждений: кадр области
// людей Transportation Panel (canvas: ползунок и cClient) до и после каждого способа прокрутки — перетаскивание бегунка, щелчок
// по дорожке, клавиши → / PageDown / End, колесо. Печатает, сменились ли пиксели. Запуск — во временном worktree на коммите
// ДО правки и после (stages/80-feedback-17/out/research.md, «Воспроизведение»): спек копируется в port/tests/e2e/ того дерева.
//   REPRO_TSG=<.tsg> E2E_PORT=5332 npx playwright test -c <конфиг с testDir tests/e2e и этим спеком>
// По умолчанию .tsg — built/fb80-caravan-scroll, сохранённый порт (work/80-feedback-17/fb80-caravan-scroll.tsg), отряд у 25;
// REPRO_UNIT=337,357 — отряд 0 сохранения человека save02.
import { existsSync } from 'node:fs';
import { test, type Page } from '@playwright/test';

const TSG = process.env.REPRO_TSG ?? `${process.env.HOME}/workspace/theocracy/work/80-feedback-17/fb80-caravan-scroll.tsg`;
const [UX, UY] = (process.env.REPRO_UNIT ?? '423,355').split(',').map(Number) as [number, number]; // число: отряд у города 25
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const AREA = { x: 72 + 0x47, y: 46 + 0x16f, w: 0x1fd, h: 0x17f - 0x16f + 0x56 }; // число: ползунок (0x47, 0x16f) … низ cClient (0x17f + 0x56)
const KNOB = { x: 72 + 0x47 + 2 + 6, y: 46 + 0x16f + 2 + 4 }; // число: бегунок (+2, +2), точка взятия

const cw = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await cw(page), dx = (w - 800) / 2; // число: картинка 800 по центру
  return { x: b.x + (x + dx + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function click(page: Page, x: number, y: number, pic = true) {
  const p = pic ? await pt(page, x, y) : { x, y };
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(300); // число: мс
}
/** Хеш пикселей области людей (курсор игры рисуется в кадре — сначала увести его вверх окна). */
const sig = async (page: Page) => { const p = await pt(page, 400, 150); await page.mouse.move(p.x, p.y); await page.waitForTimeout(400); return page.evaluate(([r]) => { // число: точка над окном, мс
  const c = document.getElementById('screen') as HTMLCanvasElement, dx = (c.width - 800) / 2; // число: картинка 800
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const g = t.getContext('2d')!; g.drawImage(c, 0, 0);
  const d = g.getImageData(r.x + dx, r.y, r.w, r.h).data;
  let h = 0; for (let k = 0; k < d.length; k++) h = (h * 31 + d[k]!) >>> 0; // число: простой хеш
  return h;
}, [AREA] as const); };

for (const web of [false, true]) {
  test(`воспроизведение 50 (${web ? 'веб' : 'классика'})`, async ({ page }, info) => {
    test.skip(!existsSync(TSG), 'нет .tsg');
    test.setTimeout(300_000);
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await page.waitForFunction(() => (window as never as { theo?: { shell: { screen: string } } }).theo?.shell.screen === 'menu', null, { timeout: 60_000 });
    await page.locator('#open-tsg').setInputFiles(TSG);
    await page.waitForTimeout(1000); // число: мс
    await click(page, 43, 291); await page.waitForTimeout(1500); // Load
    await click(page, 400, 156); // слот 1
    await page.waitForFunction(() => (window as never as { theo: { shell: { screen: string } } }).theo.shell.screen === 'realm', null, { timeout: 60_000 });
    await page.waitForTimeout(3000); // число: мс — широкий Realm
    const rp = await page.evaluate(([x, y]) => { const t = (window as never as { theo: { frameWidth(): number; realmWideBg?: { wide: { cx: number; cuts: Int32Array } | null } | null } }).theo;
      const W = t.frameWidth(), m = t.realmWideBg?.wide ?? null; if (!m) return { x: x + (W - 800) / 2, y }; const c = m.cuts[y]!; return { x: c < 0 ? x + m.cx : x < c ? x : x + W - 800, y }; }, [UX, UY] as const);
    const b = (await page.locator('#screen').boundingBox())!, w = await cw(page);
    const u = { x: b.x + (rp.x + 0.5) * b.width / w, y: b.y + (rp.y + 0.5) * b.height / 600 }; // число: высота кадра
    await click(page, u.x, u.y, false); await page.waitForTimeout(300); await click(page, u.x, u.y, false); // число: мс — выделить, окно
    await page.waitForTimeout(1000); // число: мс
    await page.screenshot({ path: info.outputPath(`repro-${web ? 'web' : 'classic'}-0.png`) });
    const s0 = await sig(page);
    const a = await pt(page, KNOB.x, KNOB.y), z = await pt(page, KNOB.x + 40, KNOB.y); // число: тащить на 40
    await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(z.x, z.y, { steps: 8 }); await page.waitForTimeout(300); // число: шагов, мс
    await page.mouse.up(); const sDrag = await sig(page);
    await page.screenshot({ path: info.outputPath(`repro-${web ? 'web' : 'classic'}-1.png`) });
    await click(page, 620, KNOB.y); const sTrack = await sig(page); // число: дорожка правее бегунка (бегунок 388 пикс.)
    for (const k of ['ArrowRight', 'PageDown', 'End']) await page.keyboard.press(k);
    await page.waitForTimeout(300); const sKeys = await sig(page); // число: мс
    const o = await pt(page, 72 + 0x48 + 150, 46 + 0x17f + 30); await page.mouse.move(o.x, o.y); // число: над портретами
    for (let k = 0; k < 2; k++) await page.mouse.wheel(0, k ? -100 : 100); // число: щелчок вниз и вверх — итог 0 при прокрутке; без колеса — тоже
    await page.mouse.wheel(0, 100); // число: ещё щелчок вниз
    await page.waitForTimeout(400); const sWheel = await sig(page); // число: мс
    console.log(`[REPRO50 ${web ? 'web' : 'classic'}] бегунок ${sDrag !== s0 ? 'двигает' : 'НЕТ'}, дорожка ${sTrack !== sDrag ? 'двигает' : 'нет'}, клавиши ${sKeys !== sTrack ? 'двигают' : 'нет'}, колесо ${sWheel !== sKeys ? 'двигает' : 'нет'}`);
  });
}
