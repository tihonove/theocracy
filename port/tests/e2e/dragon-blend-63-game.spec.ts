// Этап 103, замечание 63 (stages/103-dragon/out/research-63.md): «дракон какой-то чёрный, как будто прозрачность пропала» — путь
// человека на /play.html, классика и веб-режим. Лаборатория built/dragon-m6-over (М6 идёт, 43 у игрока, камера у цели атаки) →
// «сохранить .tsg» → /play.html: Load → слот 1 → Realm → правый щелчок по 43 → дракон прилетает в кадр. Смотрим сам canvas:
// до прилёта — фон, затем кадр с драконом. Сложение цветов только осветляет: в месте дракона много светлее фона и почти
// ничего темнее (чёрный силуэт дал бы тысячи тёмных пикселей). Крючок theo — только чтение.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, provinceFrame, ready, settled, untilFrame } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const PROV = 43; // число: провинция М6
const PROV_AT = { x: 466, y: 441 }; // число: 43 на карте Realm (crosses + 23)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function clickPic(page: Page, x: number, y: number) { // точка картинки 800×600 (меню — посередине кадра)
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  await page.mouse.move(b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150); // число: картинка 800×600; мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}

/** Снимок canvas окна карты без людей у цели (яркость пикселя), камера и дракон в этот миг. Хранится на странице под `key`. */
const grab = (page: Page, key: string) => page.evaluate(key => {
  type U = { kind: string; state?: number; frame: number; x: number; y: number };
  const w = window as never as { grabs?: Record<string, Uint8ClampedArray>; theo: { shell: { prov: { view: { x: number; y: number } } };
    game: { state: { save: { game: { realm: { provinces: { items: { combat?: { ufos: U[] } }[] } } } } } } } };
  const c = document.querySelector('#screen') as HTMLCanvasElement;
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; // копия: у #screen свой контекст (WebGL или 2d)
  return new Promise<{ w: number; view: { x: number; y: number }; dragon: U | null }>(done => requestAnimationFrame(() => {
    const g = o.getContext('2d')!; g.drawImage(c, 0, 0);
    (w.grabs ??= {})[key] = g.getImageData(0, 0, o.width, o.height).data;
    const d = w.theo.game.state.save.game.realm.provinces.items[43].combat?.ufos.find(u => u.kind === 'dragon') ?? null; // число: провинция М6
    done({ w: o.width, view: { ...w.theo.shell.prov.view }, dragon: d && { kind: d.kind, state: d.state, frame: d.frame, x: d.x, y: d.y } });
  }));
}, key);
/** Сколько пикселей второго снимка заметно светлее и темнее первого в прямоугольнике кадра (люди у цели (3024, 1910) вырезаны). */
const diff = (page: Page, r: { x: number; y: number; w: number; h: number }, men: { x: number; y: number }) => page.evaluate(([r, men]) => {
  const { bg, dragon } = (window as never as { grabs: Record<string, Uint8ClampedArray> }).grabs, W = (document.querySelector('#screen') as HTMLCanvasElement).width;
  const l = (a: Uint8ClampedArray, i: number) => a[i]! + a[i + 1]! + a[i + 2]!;
  let light = 0, dark = 0, lit = 0;
  for (let y = Math.max(40, r.y); y < Math.min(560, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(W, r.x + r.w); x++) { // число: окно карты без полос
    if (Math.abs(x - men.x) < 90 && Math.abs(y - men.y) < 80) continue; // число: отряд 10 мечников с тенями
    const i = (y * W + x) * 4, d = l(dragon!, i) - l(bg!, i); // число: RGBA
    if (l(bg!, i)) lit++;
    if (d > 24) light++; else if (d < -24) dark++; // число: порог по сумме каналов — три шага 565
  }
  return { light, dark, lit };
}, [r, men] as const);

let tsg: string | null = null;
async function dragonFile(page: Page, info: TestInfo): Promise<string> {
  if (tsg) return tsg;
  await page.goto(`/?view=play&state=built/dragon-m6-over&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/dragon-m6-over', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const f = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(f);
  return (tsg = f);
}

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: дракон на canvas — полупрозрачное сияние, не чёрный силуэт`, async ({ page }, info) => {
    const file = await dragonFile(page, info);
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    await page.locator('#open-tsg').setInputFiles(file);
    await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
    await clickPic(page, 43, 291); // Load
    await ready(page, 'load', 30_000);
    await clickPic(page, 400, 156); // слот 1
    await ready(page, 'realm', 30_000);
    await settled(page);
    const r = await framePoint(page, await realmPoint(page, PROV_AT.x, PROV_AT.y));
    await page.mouse.move(r.x, r.y); await page.waitForTimeout(150); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); // число: мс
    await entered(page, PROV);
    const box = (await page.locator('#screen').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 590 / 600); // число: нижняя полоса — камера не едет
    await untilFrame(page, 2);
    const a = await grab(page, 'bg'); // дракон ещё далеко (show, кадры 1…): фон без него
    await page.waitForFunction(() => {
      type U = { kind: string; state?: number };
      const t = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { combat?: { ufos: U[] } }[] } } } } } } } }).theo;
      return t.game.state.save.game.realm.provinces.items[43].combat?.ufos.some(u => u.kind === 'dragon' && u.state === 2); // число: провинция М6; состояние attack
    }, null, { timeout: 120_000, polling: 20 });
    const b = await grab(page, 'dragon');
    await page.screenshot({ path: info.outputPath(`dragon-${web ? 'web' : 'classic'}.png`) });
    console.log(await provinceFrame(page), JSON.stringify({ a, b }));
    expect(b.view, 'камера стоит').toEqual(a.view);
    expect(b.dragon?.state).toBe(2); // число: attack
    const sx = b.dragon!.x - b.view.x, sy = b.dragon!.y - b.view.y + 30; // число: окно карты с y = 30
    const d = await diff(page, { x: sx - 200, y: sy - 230, w: 400, h: 340 }, { x: 3024 - b.view.x, y: 1910 - b.view.y + 10 }); // число: спрайт ~310×340; цель атаки, тела выше ног
    console.log(JSON.stringify(d));
    expect(d.light, 'сияние дракона светлее фона').toBeGreaterThan(1500);
    expect(d.dark, 'чёрного силуэта нет').toBeLessThan(d.light / 10); // число: анимации карты и птицы — доли процента
  });
}
