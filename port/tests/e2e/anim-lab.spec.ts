// Живая карта в браузере (этап 25, дымовой прогон): каждый из 6 видов anim-* открывается по адресу из
// stages/25-animations/out/how-to-run.md, кадр не пустой, после шагов лаборатории (кадров провинции) кадр меняется — кроме
// дальнего вида (там птицы шагают, но не рисуются, вода стоит) и заглушек (часов анимаций нет); ошибок консоли нет.
import { expect, test, type Page } from '@playwright/test';

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}

/** Кадр canvas#frame: число непустых (не чёрных) пикселей и простая сумма-отпечаток. */
async function frameInfo(page: Page): Promise<{ lit: number; hash: number; status: string }> {
  return page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('#an-frame canvas#frame')!;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let lit = 0, hash = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] | d[i + 1] | d[i + 2]) lit++;
      hash = (Math.imul(hash, 31) + (d[i] << 16 | d[i + 1] << 8 | d[i + 2])) | 0;
    }
    return { lit, hash, status: document.querySelector('#an-frame #frame-status')?.textContent ?? '' };
  });
}

/** Шаги лаборатории: кнопка «шаг: 1 такт» (dt = кадр провинции); ждём, пока перерисуется кадр (сменится номер такта). */
async function step(page: Page, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    const before = await frameInfo(page);
    await page.locator('#step').click();
    await expect.poll(async () => (await frameInfo(page)).status, { timeout: 60_000 }).not.toBe(before.status);
  }
}

// адреса — out/how-to-run.md; changes — меняется ли кадр за шаги
const CASES: { name: string; url: string; changes: boolean }[] = [
  { name: 'вода', url: 'view=anim-water&state=built/anim-water-25&modules=combat=original&cmd=enterProvince:province=25&t=12', changes: true },
  { name: 'анимации карты', url: 'view=anim-map&state=built/anim-swarm-25&modules=combat=original&cmd=enterProvince:province=25&t=12', changes: true },
  { name: 'птицы', url: 'view=anim-birds&state=built/anim-edge-25&modules=combat=original&cmd=enterProvince:province=25&t=12', changes: true },
  { name: 'постройки', url: 'view=anim-bld&state=built/anim-build-25&modules=economy=original,combat=original&cmd=enterProvince:province=25&t=12', changes: true },
  { name: 'вспышки/взрывы', url: 'view=anim-boom&state=built/anim-cannon&modules=combat=original&cmd=enterProvince:province=25&t=272', changes: true },
  { name: 'жрец в фазе 0', url: 'view=anim-priest&state=built/anim-priest&modules=combat=original,magic=original&cmd=enterProvince:province=25&t=12', changes: true },
  { name: 'дальний вид — кадр стоит', url: 'view=anim-birds&state=built/anim-far-25&modules=combat=original&cmd=enterProvince:province=25&t=12', changes: false },
  { name: 'заглушки — часов нет, кадр стоит', url: 'view=anim-water&state=built/anim-water-25', changes: false },
];

for (const c of CASES) {
  test(`anim: ${c.name}`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/?${c.url}`);
    await expect(page.locator('#an-frame #frame-status')).toContainText('живая карта', { timeout: 120_000 });
    const a = await frameInfo(page);
    expect(a.lit, 'кадр не пустой').toBeGreaterThan(100_000); // число: из 480 000 пикселей кадра
    await step(page, 3); // число: 3 кадра провинции
    const b = await frameInfo(page);
    expect(b.lit).toBeGreaterThan(100_000); // число: то же
    if (c.changes) expect(b.hash, 'кадр изменился').not.toBe(a.hash);
    else expect(b.hash, 'кадр стоит').toBe(a.hash);
    expect(errors).toEqual([]);
  });
}
