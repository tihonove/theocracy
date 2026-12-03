// Этап 53, куски 3–4 — полный экран и захват курсора вводом на /play.html (stages/53-wide-screen/out/design.md §6–7).
// Headless Chromium Playwright: Fullscreen API и Pointer Lock работают от жеста (клавиша, щелчок): document.fullscreenElement и
// pointerLockElement — настоящие. Но под захватом page.mouse.move даёт пару событий +Δ и −Δ (браузер возвращает курсор на
// место захвата) — относительные движения поэтому — событием mousemove с movementX/Y из страницы (dispatchEvent), нажатия —
// настоящие page.mouse.down/up (под захватом они идут canvas). Esc браузера (снятие захвата самим браузером) синтетической клавишей не вызвать — потерю захвата «не нашей
// просьбой» даёт document.exitPointerLock() из страницы (main.ts её не просил), потерю фокуса — событие blur окна.
// Запуск: npx playwright test -c playwright.wide53.config.ts wide-fullscreen
import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; y: number };
interface Lock { fullscreen: string | null; locked: boolean; wanted: boolean; byFs: boolean; held: boolean; point: Pt; pointer: Pt }
interface Prov { view: Pt; panel: boolean }
const lock = (page: Page) => page.evaluate(() => (window as never as { __theo: { lock(): Lock } }).__theo.lock());
const shell = (page: Page) => page.evaluate(() => (window as never as { __theo: { shell(): { screen: string; prov: Prov | null } } }).__theo.shell());
const gameLog = (page: Page) => page.evaluate(() => (window as never as { __theo: { log(): string[] } }).__theo.log().length);
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);

/** Точка логического кадра (W×600) → точка страницы. */
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
/** Относительное движение мыши (пикс. страницы): mousemove с movementX/Y (клиентская точка под захватом не важна). */
const rel = (page: Page, dx: number, dy: number) =>
  page.evaluate(([movementX, movementY]) => { window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true })); }, [dx, dy]);
/** Нажатие и отпускание левой кнопки под захватом (события — canvas, как у захваченной мыши; точка — не важна). */
async function press(page: Page) {
  await page.evaluate(() => document.getElementById('screen')!.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true, cancelable: true })));
  await page.waitForTimeout(100); // число: мс — кадры между нажатием и отпусканием, как у щелчка
  await page.evaluate(() => document.getElementById('screen')!.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })));
  await page.waitForTimeout(250); // число: мс
}
const K = 1.2; // число: масштаб страницы 1280×720
/** Курсор игры под захватом — в точку (x, y): упор в левый верхний угол активной области (x0, 0), оттуда — ⌈Δ·k⌉ пикс.
 *  страницы (⌊x0 + ⌈Δ·k⌉/k⌋ = x0 + Δ). */
async function aim(page: Page, x: number, y: number, x0: number) {
  await rel(page, -3000, -3000); // число: далеко
  await rel(page, Math.ceil((x - x0) * K), Math.ceil(y * K));
  expect((await lock(page)).point).toEqual({ x, y });
}
async function clickAt(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
/** Кнопка «захват курсора» (под кадром: Playwright прокручивает к ней); затем страница — наверх. */
async function lockButton(page: Page) {
  await page.locator('#btn-lock').click();
  await page.evaluate(() => window.scrollTo(0, 0));
}
async function open(page: Page) {
  await page.goto('/play.html?mute&web');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
}

test('Alt+Enter и кнопка: полный экран на #game, раскладка по нему, захват вместе с ним; игре Alt+Enter не идёт', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await open(page);
  const st = page.locator('#state');
  await expect(page.locator('#btn-fs')).toHaveText('Полный экран (Alt+Enter)');
  await expect(page.locator('#btn-lock')).toHaveText('Захват курсора: выкл');
  await clickAt(page, 60 + 133, 261); // число: Prophecy (картинка по центру, cx 133)
  await expect(st).toHaveAttribute('data-screen', 'intro');
  // заставка: Enter игры — Ok (уходит в провинцию); Alt+Enter — нет
  const n0 = await gameLog(page);
  // Keyboard Lock — подмена: что страница просит у браузера (сам перехват Esc headless не проверить)
  await page.evaluate(() => {
    const w = window as never as { __kl: string[][] };
    w.__kl = [];
    Object.defineProperty(navigator, 'keyboard', { configurable: true, value: { lock: (k: string[]) => { w.__kl.push(k); return Promise.resolve(); } } });
  });
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => (await lock(page)).fullscreen).toBe('game');
  await expect(page.locator('#btn-lock')).toHaveText('Захват курсора: вкл'); // режим включён полным экраном
  let l = await lock(page);
  expect([l.locked, l.wanted, l.byFs]).toEqual([true, true, true]); // захват — в том же жесте
  expect(await page.evaluate(() => (window as never as { __kl: string[][] }).__kl)).toEqual([['Escape']]);
  await page.waitForTimeout(400); // число: мс
  await expect(st).toHaveAttribute('data-screen', 'intro');
  expect(await gameLog(page)).toBe(n0);
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: экран 1280×720
  expect(await page.locator('#game').evaluate(g => [g.clientWidth, g.clientHeight])).toEqual([1280, 720]); // число: экран
  const b = (await page.locator('#screen').boundingBox())!;
  expect([b.y, b.height]).toEqual([0, 720]); // число: кадр во весь экран
  expect(b.x).toBeCloseTo(0.4, 1); // число: (1280 − 1279,2) / 2 — по центру
  expect(b.width).toBeCloseTo(1279.2, 0); // число: 1066 · 1,2
  // раскладка — по полноэкранному элементу: в headless он равен окну (полосы прокрутки скрыты), поэтому его размер подменяем
  // (как экран 2560×1080 при окне 1280×720) и шлём resize
  await page.locator('#game').evaluate(g => {
    Object.defineProperty(g, 'clientWidth', { configurable: true, get: () => 2560 }); // число: экран 21:9
    Object.defineProperty(g, 'clientHeight', { configurable: true, get: () => 1080 }); // число: то же
    window.dispatchEvent(new Event('resize'));
  });
  await expect(st).toHaveAttribute('data-frame-w', '1422'); // число: design.md §1
  await page.locator('#game').evaluate(g => { delete (g as never as Record<string, unknown>).clientWidth; delete (g as never as Record<string, unknown>).clientHeight; });
  // выход — Alt+Enter: полный экран и захват (включённый им) сняты, игре — ничего
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => (await lock(page)).fullscreen).toBeNull();
  await expect.poll(async () => (await lock(page)).locked).toBe(false);
  l = await lock(page);
  expect([l.wanted, l.byFs]).toEqual([false, false]);
  await expect(page.locator('#btn-lock')).toHaveText('Захват курсора: выкл');
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: снова по окну
  await page.waitForTimeout(600); // число: окно Escape (300 мс) с запасом — своя просьба, без Escape
  await expect(st).toHaveAttribute('data-screen', 'intro');
  expect(await gameLog(page)).toBe(n0);
  // Alt+Enter, а отпускание Enter не пришло (окно потеряло фокус) — следующий Enter идёт игре: Ok заставки
  await page.keyboard.down('Alt'); await page.keyboard.down('Enter'); await page.keyboard.up('Alt');
  await expect.poll(async () => (await lock(page)).fullscreen).toBe('game');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.press('Enter'); // повтор нажатия Enter и отпускание
  await expect(st).toHaveAttribute('data-screen', 'game');
  await expect.poll(async () => (await shell(page)).prov !== null, { timeout: 60_000 }).toBe(true);
  // в провинции выход Alt+Enter — своя просьба: без Escape (Escape увёл бы в Realm)
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => (await lock(page)).fullscreen).toBeNull();
  await page.waitForTimeout(600); // число: окно Escape с запасом
  await expect(st).toHaveAttribute('data-screen', 'game');
  // кнопка — то же; выход — клавишей (кнопки в полном экране не видно)
  await page.locator('#btn-fs').click();
  expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('btn-fs'); // фокус — не кнопке (Enter — игре)
  await expect.poll(async () => (await lock(page)).fullscreen).toBe('game');
  await expect.poll(async () => (await lock(page)).locked).toBe(true);
  await page.keyboard.press('Alt+Enter');
  await expect.poll(async () => (await lock(page)).fullscreen).toBeNull();
  await expect.poll(async () => (await lock(page)).locked).toBe(false);
  await page.waitForTimeout(600); // число: мс
  await expect(st).toHaveAttribute('data-screen', 'game');
});

test('захват курсора кнопкой: курсор по относительным движениям, в картинке; щелчок, вернувший захват, игре не идёт', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно, k 1,2
  await open(page);
  const st = page.locator('#state');
  await lockButton(page);
  expect(await page.evaluate(() => document.activeElement?.id ?? '')).not.toBe('btn-lock'); // фокус — не кнопке
  await expect.poll(async () => (await lock(page)).locked).toBe(true);
  await expect(page.locator('#btn-lock')).toHaveText('Захват курсора: вкл');
  // курсор — с последней настоящей точки мыши (сырая точка сессии)
  let l = await lock(page);
  expect(l.point).toEqual(await page.evaluate(() => (window as never as { theo: { rawPointer(): Pt } }).theo.rawPointer()));
  const start = { x: 133 + 100, y: 100 }; // число: точка картинки
  await aim(page, start.x, start.y, 133); // число: cx
  await rel(page, 120, -60); // число: 100 и −50 пикс. кадра при k 1,2
  l = await lock(page);
  expect(l.point).toEqual({ x: start.x + 100, y: start.y - 50 }); // число: /k
  expect(l.pointer).toEqual({ x: l.point.x - 133, y: l.point.y }); // число: точка игры — картинка (−cx)
  // мелкие движения копятся: 7 × 1 пикс. страницы = 5 пикс. кадра
  for (let i = 0; i < 7; i++) await rel(page, 1, 0); // число: 7 × 1/1,2 = 5,83
  expect((await lock(page)).point.x).toBe(start.x + 105); // число: 100 + ⌊5,83⌋
  // упор: курсор не уходит в заполнитель и за кадр
  await rel(page, -3000, 0); // число: упор влево
  expect((await lock(page)).point.x).toBe(133); // число: cx — край картинки
  await rel(page, 0, 3000); // число: упор вниз
  expect((await lock(page)).point.y).toBe(599); // число: низ кадра
  await rel(page, 3000, -3000); // число: упор вправо и вверх
  expect((await lock(page)).point).toEqual({ x: 932, y: 0 }); // число: cx + 799, верх
  // смена размера окна под захватом: курсор держится за картинку (сдвиг центра), как сырая точка сессии
  const q = (await lock(page)).point;
  await page.setViewportSize({ width: 2560, height: 1080 }); // число: W 1422
  await expect(st).toHaveAttribute('data-frame-w', '1422'); // число: то же
  l = await lock(page);
  expect(l.point).toEqual({ x: q.x + 178, y: q.y }); // число: (1422 − 1066) / 2
  expect(l.pointer).toEqual({ x: q.x - 133, y: q.y }); // число: точка картинки та же
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно
  await expect(st).toHaveAttribute('data-frame-w', '1066'); // число: W
  expect((await lock(page)).point).toEqual(q);
  // Prophecy в точке курсора игры (мышь страницы — где угодно)
  await aim(page, 133 + 60, 261, 133); // число: Prophecy, cx
  // захват потерян (страница сняла — не наша просьба) и сразу blur окна (Alt+Tab): без Escape
  await page.evaluate(() => new Promise<void>(r => { document.addEventListener('pointerlockchange', () => { window.dispatchEvent(new Event('blur')); r(); }, { once: true }); document.exitPointerLock(); }));
  l = await lock(page);
  expect([l.locked, l.wanted]).toEqual([false, true]);
  const still = async () => JSON.stringify({ ...await shell(page), cursor: null }); // кадр анимации курсора — не в счёт
  const s0 = await still(), n0 = await gameLog(page);
  await page.waitForTimeout(600); // число: окно Escape с запасом
  expect(await still()).toBe(s0);
  // щелчок, возвращающий захват, — игре не идёт: мышь страницы над Prophecy, а экран — меню
  await page.waitForTimeout(1200); // число: Chromium отклоняет повторный захват сразу после выхода
  await clickAt(page, 133 + 60, 261); // число: Prophecy
  await expect.poll(async () => (await lock(page)).locked).toBe(true);
  await page.waitForTimeout(300); // число: мс
  await expect(st).toHaveAttribute('data-screen', 'menu');
  expect(await gameLog(page)).toBe(n0);
  // щелчок под захватом — в точке курсора игры (курсор — заново в Prophecy: headless при захвате шлёт пару движений +Δ/−Δ
  // от точки мыши страницы, курсор от них уезжает)
  await aim(page, 133 + 60, 261, 133); // число: Prophecy, cx
  await press(page);
  await expect(st).toHaveAttribute('data-screen', 'intro');
  // кнопкой выключить: захват снят своей просьбой — без Escape (под захватом мышь страницы кнопку не достанет — все щелчки у
  // canvas; кнопка — щелчком из страницы)
  await page.locator('#btn-lock').evaluate(b => (b as HTMLButtonElement).click());
  await expect.poll(async () => (await lock(page)).locked).toBe(false);
  await expect(page.locator('#btn-lock')).toHaveText('Захват курсора: выкл');
  await page.waitForTimeout(600); // число: мс
  await expect(st).toHaveAttribute('data-screen', 'intro');
  // без захвата — щелчок по точке страницы, как раньше: Ok заставки
  await clickAt(page, 133 + 464, 537); // число: Ok
  await expect(st).toHaveAttribute('data-screen', 'game');
});

test('провинция под захватом: край кадра W − 1 прокручивает, кнопка у правого края; Esc браузера — Escape игре (один)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 }); // число: окно, W 1066, k 1,2
  await open(page);
  const st = page.locator('#state');
  await clickAt(page, 133 + 60, 261); // число: Prophecy
  await expect(st).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 133 + 464, 537); // число: Ok
  await expect.poll(async () => (await shell(page)).prov !== null, { timeout: 60_000 }).toBe(true);
  await lockButton(page);
  await expect.poll(async () => (await lock(page)).locked).toBe(true);
  // кнопка sp у правого края (0x26f + dx) — щелчком в точке курсора игры
  await aim(page, 0x26f + 266 + 8, 10, 0); // число: кнопка sp, dx 266
  expect((await shell(page)).prov!.panel).toBe(false);
  await press(page);
  await expect.poll(async () => (await shell(page)).prov!.panel).toBe(true);
  // к середине карты (левее панели), затем упор вправо: W − 1 — камера едет
  await aim(page, 400, 300, 0); // число: середина карты
  await page.waitForTimeout(600); // число: мс
  const v0 = (await shell(page)).prov!.view;
  await rel(page, 3000, 0); // число: упор вправо
  expect((await lock(page)).point.x).toBe(1065); // число: W − 1
  await expect.poll(async () => (await shell(page)).prov!.view.x).toBeGreaterThan(v0.x + 100); // число: пикс.
  await rel(page, -600, 0); // число: прочь от края
  await page.waitForTimeout(600); // число: мс
  // Esc браузера: захват снят не нашей просьбой, keydown нет — игре Escape (провинция → Realm), режим остаётся
  const log = () => page.evaluate(() => (window as never as { __theo: { log(): string[] } }).__theo.log());
  const n0 = (await log()).length;
  await page.evaluate(() => document.exitPointerLock());
  await expect.poll(async () => (await lock(page)).locked).toBe(false);
  await expect(st).toHaveAttribute('data-screen', 'realm');
  expect((await lock(page)).wanted).toBe(true);
  await page.waitForTimeout(1000); // число: мс — второго Escape нет (Escape в Realm дал бы command)
  expect((await log()).slice(n0)).toEqual(['leaveProvince', 'leftProvince']);
  // ввод после этого работает: захват возвращается щелчком, мышь ходит
  await page.waitForTimeout(1200); // число: Chromium отклоняет повторный захват сразу после выхода
  await page.mouse.down(); await page.mouse.up();
  await expect.poll(async () => (await lock(page)).locked).toBe(true);
  const p1 = (await lock(page)).point;
  await rel(page, -12, 12); // число: −10, +10 пикс. кадра
  expect((await lock(page)).point).toEqual({ x: p1.x - 10, y: p1.y + 10 }); // число: /k
  await expect(st).toHaveAttribute('data-screen', 'realm');
  // настоящий keydown Escape (идёт игре: в Realm — command), сразу потеря захвата — синтеза нет: ровно один command
  const n1 = (await log()).length;
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.exitPointerLock());
  await expect.poll(async () => (await lock(page)).locked).toBe(false);
  await page.waitForTimeout(1000); // число: мс — окно Escape с запасом
  expect((await log()).slice(n1)).toEqual(['command']);
});
