// Этап 78, замечание 49 — воспроизведение путём человека на /play.html (классика и веб-режим), без утверждений: кадр области
// списков Province Info (canvas) до и после каждого способа прокрутки — перетаскивание бегунка, щелчок по дорожке, клавиши
// ↓ / PageDown / End, колесо. Печатает, сменились ли пиксели списков. Запуск — во временном worktree на коммите ДО правки
// (stages/78-feedback-16/out/research-49.md, «Воспроизведение»): спек и состояние built/fb78-info-scroll копируются туда.
import { existsSync } from 'node:fs';
import { test, type Page } from '@playwright/test';

const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const LISTS = [{ x: 0x29, y: 100, w: 0x13 + 326, h: 0x8c + 4 }, { x: 0x1a1, y: 100, w: 0x13 + 326, h: 0x8c + 4 }]; // число: FUN_0808c640, ползунок + область
const KNOB = [{ x: 0x29 + 10, y: 110 }, { x: 0x1a1 + 10, y: 110 }]; // число: бегунок (+2 +2, середина 6, точка взятия 6)
const SAVE = process.env.REPRO_TSG ?? `${process.env.HOME}/workspace/theocracy/work/human-saves/save02.tsg`;

const cw = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await cw(page), dx = (w - 800) / 2; // число: картинка 800 по центру
  return { x: b.x + (x + dx + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function click(page: Page, x: number, y: number, button: 'left' | 'right' = 'left', pic = true) {
  const p = pic ? await pt(page, x, y) : { x, y };
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); await page.mouse.down({ button }); await page.waitForTimeout(100); await page.mouse.up({ button }); await page.waitForTimeout(300); // число: мс
}
/** Хеш пикселей области списка i (canvas, картинка 800 по центру); курсор игры рисуется в кадре — сначала увести его вниз. */
const sig = async (page: Page, i: number) => { const p = await pt(page, 700, 560); await page.mouse.move(p.x, p.y); await page.waitForTimeout(400); return sig0(page, i); }; // число: точка ниже списков, мс
const sig0 = (page: Page, i: number) => page.evaluate(([r]) => {
  const c = document.getElementById('screen') as HTMLCanvasElement, dx = (c.width - 800) / 2; // число: картинка 800
  const t = document.createElement('canvas'); t.width = c.width; t.height = c.height;
  const g = t.getContext('2d')!; g.drawImage(c, 0, 0);
  const d = g.getImageData(r.x + dx, r.y, r.w, r.h).data;
  let h = 0; for (let k = 0; k < d.length; k++) h = (h * 31 + d[k]!) >>> 0; // число: простой хеш
  return h;
}, [LISTS[i]!] as const);

for (const web of [false, true]) {
  test(`воспроизведение 49 (${web ? 'веб' : 'классика'})`, async ({ page }, info) => {
    test.skip(!existsSync(SAVE), 'нет сохранения');
    test.setTimeout(300_000);
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await page.waitForFunction(() => (window as never as { theo?: { shell: { screen: string } } }).theo?.shell.screen === 'menu', null, { timeout: 60_000 });
    await page.locator('#open-tsg').setInputFiles(SAVE);
    await page.waitForTimeout(1000); // число: мс
    await click(page, 43, 291); await page.waitForTimeout(1500); // Load
    await click(page, 400, 156); // слот 1
    await page.waitForFunction(() => (window as never as { theo: { shell: { screen: string } } }).theo.shell.screen === 'realm', null, { timeout: 60_000 });
    await page.waitForTimeout(3000); // число: мс — широкий Realm
    const rp = await page.evaluate(([x, y]) => { const t = (window as never as { theo: { frameWidth(): number; realmWideBg?: { wide: { cx: number; cuts: Int32Array } | null } | null } }).theo;
      const W = t.frameWidth(), m = t.realmWideBg?.wide ?? null; if (!m) return { x: x + (W - 800) / 2, y }; const c = m.cuts[y]!; return { x: c < 0 ? x + m.cx : x < c ? x : x + W - 800, y }; }, [PROV_AT.x, PROV_AT.y] as const);
    const b = (await page.locator('#screen').boundingBox())!, w = await cw(page);
    await click(page, b.x + (rp.x + 0.5) * b.width / w, b.y + (rp.y + 0.5) * b.height / 600, 'right', false); // число: высота кадра
    await page.waitForFunction(() => (window as never as { theo: { shell: { screen: string } } }).theo.shell.screen === 'game', null, { timeout: 90_000 });
    await page.waitForTimeout(3000); // число: мс
    await page.keyboard.press('i'); await page.waitForTimeout(1000); // число: мс
    await page.screenshot({ path: info.outputPath(`repro-${web ? 'web' : 'classic'}-0.png`) });
    const log: string[] = [];
    for (const i of [0, 1]) {
      const s0 = await sig(page, i);
      const a = await pt(page, KNOB[i]!.x, KNOB[i]!.y), z = await pt(page, KNOB[i]!.x, KNOB[i]!.y + 40); // число: тащить на 40
      await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(z.x, z.y, { steps: 8 }); await page.waitForTimeout(300); // число: шагов, мс
      await page.mouse.up(); const sDrag = await sig(page, i);
      await click(page, KNOB[i]!.x, 100 + 0x8a); const sTrack = await sig(page, i); // число: низ дорожки
      for (const k of ['ArrowDown', 'PageDown', 'End']) await page.keyboard.press(k);
      await page.waitForTimeout(300); const sKeys = await sig(page, i); // число: мс
      const o = await pt(page, LISTS[i]!.x + 80, 150); await page.mouse.move(o.x, o.y); // число: над значками
      for (let k = 0; k < 3; k++) await page.mouse.wheel(0, 100); // число: три щелчка колеса
      await page.waitForTimeout(400); const sWheel = await sig(page, i); // число: мс
      log.push(`список ${i ? 'людей' : 'построек'}: бегунок ${sDrag !== s0 ? 'двигает' : 'НЕТ'}, дорожка ${sTrack !== sDrag ? 'двигает' : 'нет'}, клавиши ${sKeys !== sTrack ? 'двигают' : 'нет'}, колесо ${sWheel !== sKeys ? 'двигает' : 'нет'}`);
    }
    await page.screenshot({ path: info.outputPath(`repro-${web ? 'web' : 'classic'}-1.png`) });
    console.log(`[REPRO49 ${web ? 'web' : 'classic'}] ${log.join('; ')}`);
  });
}
