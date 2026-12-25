// Этап 62, замечание 29: между роликами подряд — чёрный экран, кадр игры не проглядывает ни на один кадр страницы.
// Наблюдение покадровое: свой цикл requestAnimationFrame страницы (init-скрипт) в каждом кадре смотрит, что сверху в точках
// кадра игры (document.elementFromPoint: слой #video-layer / <video> или кадр игры) и непрозрачен ли слой; плюс счётчик
// снятий слоя (MutationObserver). Окно «цепочки»: от первого кадра, где слой есть, до последнего кадра, где очередь роликов
// страницы не пуста (__theo.video().now). Внутри окна каждый кадр — слой сверху и чёрный; после — слоя нет.
// Ролики — синтетика этапа 61 (tests/e2e/fixtures/video61, не данные игры) через крючок window.__theoVideoLibrary; поиск
// ролика (get) — с задержкой LOOKUP_MS, как чтение из IndexedDB (без неё зазор короче кадра и баг ловится не всегда).
// Случаи: естественный конец (ubi_logo 1,5 с), пропуск отпусканием Escape, ролик «нет в библиотеке» (absent) и битый (error)
// посреди цепочки; классический (/play.html, сервер dev — VITE_PLAY_MODE=classic) и веб (/play.html?web).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61');
const LOOKUP_MS = Number(process.env.V62_LOOKUP_MS ?? 250); // число: мс — «поиск» ролика библиотекой (своё; IndexedDB + большой Blob)

type Kind = 'ok' | 'broken' | 'absent';
type Frame = { i: number; now: string | null; phase: string | null; n: number; layer: boolean; black: boolean; top: string[] };
type Obs = { frames: Frame[]; removed: number; added: number };
type VInfo = { now: string | null; phase: string; name: string | null; outcomes: { name: string; outcome: string }[] };

/** Библиотека: `ready` — все из `clips` (страница ставит их в очередь), `get` — после LOOKUP_MS: ok — ролик, broken — мусор,
 *  absent — нет (undefined: «ролика нет», хотя считался готовым). */
async function withVideos(page: Page, clips: Record<string, Kind>): Promise<void> {
  await page.route('**/__v62/*.webm', async route => {
    const name = /__v62\/([a-z0-9_]+)\.webm/.exec(route.request().url())![1];
    const kind = clips[name];
    if (!kind || kind === 'absent') return route.fulfill({ status: 404, body: '' });
    if (kind === 'broken') return route.fulfill({ status: 200, contentType: 'video/webm', body: Buffer.from('это не webm, а мусор '.repeat(100)) });
    return route.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(join(FIX, name === 'ubi_logo' ? 'clip480.webm' : 'clip608.webm')) });
  });
  await page.addInitScript(([names, ms]) => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      ready: async (name: string) => (names as string[]).includes(name),
      get: async (name: string) => {
        await new Promise(r => setTimeout(r, ms as number));
        const r = await fetch(`/__v62/${name}.webm`);
        return r.ok ? r.blob() : undefined;
      },
    };
  }, [Object.keys(clips), LOOKUP_MS] as const);
  // наблюдатель: каждый кадр страницы (rAF) — что сверху в точках кадра игры, слой чёрный и непрозрачный?
  await page.addInitScript(() => {
    const obs: Obs = { frames: [], removed: 0, added: 0 };
    (window as never as { __v62: Obs }).__v62 = obs;
    new MutationObserver(ms => {
      for (const m of ms) {
        for (const n of m.removedNodes) if ((n as HTMLElement).id === 'video-layer') obs.removed++;
        for (const n of m.addedNodes) if ((n as HTMLElement).id === 'video-layer') obs.added++;
      }
    }).observe(document, { childList: true, subtree: true });
    let i = 0;
    const tick = () => {
      const th = (window as never as { __theo?: { video(): VInfo | null } }).__theo;
      const v = th?.video() ?? null;
      const layer = document.getElementById('video-layer');
      let black = false;
      if (layer) { const cs = getComputedStyle(layer); black = cs.backgroundColor === 'rgb(0, 0, 0)' && cs.opacity === '1' && cs.visibility === 'visible' && cs.display !== 'none'; }
      // точки: классика — углы и середина кадра #screen; веб — окна (кадр игры там на всё окно)
      const web = document.body.classList.contains('web');
      const sc = document.getElementById('screen')?.getBoundingClientRect();
      const r = web || !sc ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight } : sc;
      const pts: [number, number][] = [[(r.left + r.right) / 2, (r.top + r.bottom) / 2], [r.left + 3, r.top + 3], [r.right - 4, r.bottom - 4]];
      const top = pts.map(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.id || e.tagName.toLowerCase()) : '-'; });
      if (v) obs.frames.push({ i: i++, now: v.now, phase: v.phase, n: v.outcomes.length, layer: !!layer, black, top });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const vinfo = (page: Page): Promise<VInfo | null> => page.evaluate(() => (window as never as { __theo?: { video(): VInfo | null } }).__theo?.video() ?? null);
const obsOf = (page: Page): Promise<Obs> => page.evaluate(() => (window as never as { __v62: Obs }).__v62);
async function playing(page: Page, name: string): Promise<void> {
  await expect.poll(async () => { const v = await vinfo(page); return v?.phase === 'playing' && v.name === name ? 'ok' : JSON.stringify(v); }, { timeout: 30_000 }).toBe('ok');
}
const covered = (f: Frame) => f.layer && f.black && f.top.every(t => t === 'video-layer' || t === 'video');

/** Разбор записи: кадры цепочки (от первого со слоем до последнего с непустой очередью) — все под чёрным слоем; после — без слоя. */
function verdict(o: Obs, outcomes: number): { span: number; leaks: Frame[]; after: Frame[] } {
  const first = o.frames.findIndex(f => f.layer);
  let last = -1;
  o.frames.forEach((f, k) => { if (f.now !== null) last = k; });
  expect(first, 'слой так и не появился').toBeGreaterThanOrEqual(0);
  expect(o.frames[last].n, 'последний кадр очереди — ещё не все ролики').toBeLessThanOrEqual(outcomes);
  const span = o.frames.slice(first, last + 1);
  return { span: span.length, leaks: span.filter(f => !covered(f)), after: o.frames.slice(last + 1) };
}
const brief = (fs: Frame[]) => fs.slice(0, 5).map(f => `#${f.i} now=${f.now} ${f.phase} n=${f.n} layer=${f.layer} top=${f.top.join('/')}`).join('; ');

for (const mode of ['classic', 'web'] as const) {
  const url = `/play.html?${mode === 'web' ? 'web&' : ''}mute`;

  test(`${mode}: ubi_logo → logo → intro — конец сам и Escape: между роликами ни кадра игры, после — слоя нет`, async ({ page }) => {
    await withVideos(page, { ubi_logo: 'ok', logo: 'ok', intro: 'ok' });
    await page.goto(url);
    await playing(page, 'logo'); // ubi_logo (1,5 с) доиграл сам
    await page.keyboard.down('Escape'); await page.waitForTimeout(100);
    await page.keyboard.up('Escape'); // пропуск — на отпускание
    await playing(page, 'intro');
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))!.now, { timeout: 30_000 }).toBeNull();
    await expect(page.locator('#video-layer')).toHaveCount(0);
    await page.waitForTimeout(300); // кадры после цепочки
    const v = (await vinfo(page))!;
    expect(v.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:ended', 'logo:skipped', 'intro:skipped']);
    const o = await obsOf(page);
    const r = verdict(o, 3);
    console.log(`[62-29] ${mode} старт: кадров цепочки ${r.span}, кадров с игрой ${r.leaks.length}, снятий слоя ${o.removed}`);
    expect(r.leaks.length, brief(r.leaks)).toBe(0);
    expect(o.removed, 'слой снят один раз — после цепочки').toBe(1);
    expect(r.after.length).toBeGreaterThan(0);
    expect(r.after.every(f => !f.layer)).toBe(true);
    expect(await page.locator('#state').getAttribute('data-screen')).toBe('menu');
  });

  test(`${mode}: посреди цепочки ролика нет (absent) и битый (error) — слой не мигает, после цепочки снят`, async ({ page }) => {
    await withVideos(page, { ubi_logo: 'ok', logo: 'absent', intro: 'broken' });
    await page.goto(url);
    await playing(page, 'ubi_logo');
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await vinfo(page))!.now, { timeout: 30_000 }).toBeNull();
    await expect(page.locator('#video-layer')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect((await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:skipped', 'logo:absent', 'intro:error']);
    const o = await obsOf(page);
    const r = verdict(o, 3);
    console.log(`[62-29] ${mode} absent/error: кадров цепочки ${r.span}, кадров с игрой ${r.leaks.length}, снятий слоя ${o.removed}`);
    expect(r.leaks.length, brief(r.leaks)).toBe(0);
    expect(o.removed).toBe(1);
    expect(r.after.every(f => !f.layer)).toBe(true);
  });
}

test('classic: битый ролик между двумя целыми (ubi_logo → logo error → intro) — чёрное до конца intro', async ({ page }) => {
  await withVideos(page, { ubi_logo: 'ok', logo: 'broken', intro: 'ok' });
  await page.goto('/play.html?mute');
  await playing(page, 'intro'); // ubi_logo доиграл сам, logo — ошибка
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.now, { timeout: 30_000 }).toBeNull();
  await page.waitForTimeout(300);
  expect((await vinfo(page))!.outcomes.map(o => `${o.name}:${o.outcome}`)).toEqual(['ubi_logo:ended', 'logo:error', 'intro:skipped']);
  const o = await obsOf(page);
  const r = verdict(o, 3);
  expect(r.leaks.length, brief(r.leaks)).toBe(0);
  expect(o.removed).toBe(1);
});

test('classic: Prophecy → josda (один ролик) — слой снят после ролика, заставка видна', async ({ page }) => {
  await withVideos(page, { josda: 'ok' });
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  const pr = await page.evaluate(() => {
    const r = (window as never as { theo: { lay: { menu: { buttons: { id: string; rect: { x: number; y: number; w: number; h: number } }[] } } } }).theo.lay.menu.buttons.find(b => b.id === 'single')!.rect;
    return { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
  });
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (pr.x + 0.5) * b.width / 800, b.y + (pr.y + 0.5) * b.height / 600); await page.waitForTimeout(100);
  await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up();
  await playing(page, 'josda');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await vinfo(page))!.now, { timeout: 30_000 }).toBeNull();
  await expect(page.locator('#video-layer')).toHaveCount(0);
  await page.waitForTimeout(300);
  const o = await obsOf(page);
  const r = verdict(o, 1);
  expect(r.leaks.length, brief(r.leaks)).toBe(0);
  expect(o.removed).toBe(1);
  expect(await page.locator('#state').getAttribute('data-screen')).toBe('intro');
});
