// Провинция в браузере (этап 6, кусок В): виды лаборатории province и panels открываются с состояниями каталога,
// кадр не пустой; страница игры после Ok заставки рисует провинцию (не заглушку).
import { expect, test } from '@playwright/test';

test('лаборатория: виды province и panels с init, сохранением эталона и собранными состояниями', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  for (const q of ['view=province&state=init', 'view=province&state=init&v=1&panel=1', 'view=panels&state=init',
    'view=province&state=built/prov-crowd', 'view=province&state=built/prov-far']) {
    await page.goto(`/?${q}`);
    const c = page.locator('canvas#frame');
    await expect(c).toHaveAttribute('data-screen', q.includes('panels') ? 'panels' : 'province', { timeout: 60_000 });
    const lit = await c.evaluate(el => {
      const d = (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 800, 600).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] || d[i + 1] || d[i + 2]) n++; return n;
    });
    expect(lit).toBeGreaterThan(q.includes('panels') ? 30_000 : 400_000);
  }
  expect(errors).toEqual([]);
});
