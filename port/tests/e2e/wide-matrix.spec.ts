// Этап 53, кусок 5 — матрица кр. 9 вводом на /play.html (stages/53-wide-screen/out/e2e-matrix.md): КАЖДЫЙ пункт — при КАЖДОМ из
// окон 1280×720, 1920×1080, 2560×1080: размер кадра (W, k, кадр на всю высоту), меню и Realm по центру (пиксели canvas:
// заполнитель чёрный; щелчок по заполнителю — ничего; по картинке — туда же, что в классике), рамка выделения и приказ в
// добавленной области (x > 800), кнопки верхней полосы (левая часть и правая — у правого края) и боковой панели, прокрутка у
// края W − 1 (799 — нет), смена размера окна в провинции (центр окна карты держится), полный экран Alt+Enter туда и обратно,
// захват курсора кнопкой (курсор упирается в W − 1 — прокрутка; выключить — кнопкой).
// Запуск: npx playwright test -c playwright.wide53.config.ts wide-matrix
import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; y: number };
interface Prov { view: Pt; fw?: number; panel: boolean; selectedMen: number[]; viewId: number; panels?: { placing: number | null } }
interface Lock { fullscreen: string | null; locked: boolean; wanted: boolean; point: Pt }
const theo = <T>(page: Page, f: string) => page.evaluate(n => (window as never as { __theo: Record<string, () => unknown> }).__theo[n]() as never, f) as Promise<T>;
const shell = (page: Page) => theo<{ screen: string; province: number | null; prov: Prov | null }>(page, 'shell');
const prov = async (page: Page) => (await shell(page)).prov!;
const lock = (page: Page) => theo<Lock>(page, 'lock');
const commands = async (page: Page) => (await theo<string[]>(page, 'log')).filter(t => t === 'command').length;
const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);

async function pt(page: Page, x: number, y: number): Promise<Pt> {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function move(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
/** Щелчок по точке кадра W×600; `pic` — точка картинки 800×600 (сдвиг к центру). */
async function clickAt(page: Page, x: number, y: number, o: { pic?: boolean; button?: 'left' | 'right' } = {}) {
  const w = await canvasW(page);
  await move(page, o.pic ? x + (w - 800) / 2 : x, y); await page.waitForTimeout(150); // число: картинка 800 по центру; мс
  await page.mouse.down({ button: o.button ?? 'left' }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button: o.button ?? 'left' }); await page.waitForTimeout(250); // число: мс
}
/** Пиксели canvas: сколько не чёрных в столбцах [x0, x1) (строки через одну — шаг 7). */
const litIn = (page: Page, x0: number, x1: number) => page.locator('#screen').evaluate((c, [a, b]) => {
  const d = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, (c as HTMLCanvasElement).width, 600).data; // число: высота кадра
  let n = 0;
  for (let y = 0; y < 600; y += 7) for (let x = a; x < b; x++) { const i = (y * (c as HTMLCanvasElement).width + x) * 4; if (d[i] | d[i + 1] | d[i + 2]) n++; } // число: RGBA; шаг строк
  return n;
}, [x0, x1]);
/** Относительное движение мыши под захватом (headless под захватом на page.mouse.move шлёт пару +Δ/−Δ — см. wide-fullscreen). */
const rel = (page: Page, dx: number, dy: number) =>
  page.evaluate(([movementX, movementY]) => { window.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true })); }, [dx, dy]);

// окно → W и масштаб k (design.md §1), окно для смены размера и его W
const WINDOWS = [
  { vw: 1280, vh: 720, W: 1066, k: 1.2, to: { vw: 2560, vh: 1080, W: 1422 } }, // число: строки таблицы §1
  { vw: 1920, vh: 1080, W: 1066, k: 1.8, to: { vw: 2560, vh: 1080, W: 1422 } }, // число: то же
  { vw: 2560, vh: 1080, W: 1422, k: 1.8, to: { vw: 1920, vh: 1080, W: 1066 } }, // число: то же
] as const;

for (const V of WINDOWS) {
  test(`${V.vw}×${V.vh} (W ${V.W}): кадр, меню и Realm по центру, рамка и приказ за 800, полоса и панель, край W − 1, смена размера, полный экран, захват`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    const { W } = V, cx = (W - 800) / 2, dx = W - 800; // число: половина добавки; добавка
    await page.setViewportSize({ width: V.vw, height: V.vh });
    await page.goto('/play.html?mute&web&realmfill=black'); // этап 57: этот спек — Realm с чёрными полями (широкий — wide-realm.spec.ts)
    const st = page.locator('#state');
    await expect(st).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });

    // 1. размер кадра: W, k, на всю высоту окна, по центру ширины
    await expect(st).toHaveAttribute('data-mode', 'web');
    await expect(st).toHaveAttribute('data-frame-w', String(W));
    expect(await canvasW(page)).toBe(W);
    expect(await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).height)).toBe(600); // число: высота кадра
    expect(await theo(page, 'frame')).toEqual({ w: W, k: V.k });
    const b = (await page.locator('#screen').boundingBox())!;
    expect(b.height).toBeCloseTo(V.vh, 0);
    expect(b.y).toBeCloseTo(0, 0);
    expect(b.width).toBeCloseTo(W * V.k, 0);
    expect(b.x + b.width / 2).toBeCloseTo(V.vw / 2, 0); // число: половина — по центру

    // 2. меню по центру: заполнитель чёрный, картинка — нет; щелчок по заполнителю на строке Prophecy — ничего
    await move(page, cx + 400, 599); await page.waitForTimeout(200); // число: курсор внизу картинки; мс
    expect(await litIn(page, 0, cx)).toBe(0);
    expect(await litIn(page, cx + 800, W)).toBe(0); // число: картинка 800
    expect(await litIn(page, cx, cx + 800)).toBeGreaterThan(1000); // число: картинка меню
    for (const x of [0, cx - 1, cx + 800, W - 1]) await clickAt(page, x, 261); // число: заполнитель; строка Prophecy
    await expect(st).toHaveAttribute('data-screen', 'menu');
    await clickAt(page, 60, 261, { pic: true }); // Prophecy — точка картинки, как в классике
    await expect(st).toHaveAttribute('data-screen', 'intro');
    await clickAt(page, 464, 537, { pic: true }); // Ok заставки
    await expect(st).toHaveAttribute('data-screen', 'game');
    await expect.poll(async () => (await shell(page)).prov?.fw, { timeout: 60_000 }).toBe(W);

    // 3. Realm по центру: Escape; заполнитель чёрный; правый щелчок по заполнителю — ничего; по своей провинции — вход
    await move(page, W >> 1, 300); await page.waitForTimeout(300); // число: середина; мс
    await page.keyboard.press('Escape');
    await expect(st).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
    await move(page, cx + 400, 599); await page.waitForTimeout(300); // число: курсор внизу картинки; мс
    expect(await litIn(page, 0, cx)).toBe(0);
    expect(await litIn(page, cx + 800, W)).toBe(0); // число: картинка 800
    expect(await litIn(page, cx, cx + 800)).toBeGreaterThan(1000); // число: карта Realm
    for (const x of [0, cx - 1, cx + 800, W - 1]) await clickAt(page, x, 352, { button: 'right' }); // число: заполнитель; строка провинции 25
    await page.waitForTimeout(500); // число: мс
    await expect(st).toHaveAttribute('data-screen', 'realm');
    await clickAt(page, 421, 352, { pic: true, button: 'right' }); // число: своя провинция 25 на карте Realm (OWN_PROVINCE_AT)
    await expect(st).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
    await expect.poll(async () => (await shell(page)).prov?.fw, { timeout: 60_000 }).toBe(W);
    expect((await shell(page)).province).toBe(25); // число: провинция 25
    await move(page, W >> 1, 300); await page.waitForTimeout(400); // число: мс

    // 4. рамка выделения и приказ справа от 800: камера влево — люди у храма уезжают в добавленную область
    const v0 = (await prov(page)).view;
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(600); await page.keyboard.up('ArrowLeft'); // число: мс
    await page.waitForTimeout(600); // число: затухание, мс
    expect((await prov(page)).view.x).toBeLessThan(v0.x - 250); // число: пикс.
    const a = await pt(page, 805, 120), c = await pt(page, W - 6, 560); // число: углы рамки — целиком справа от 800
    await page.mouse.move(a.x, a.y); await page.waitForTimeout(100); // число: мс
    await page.mouse.down(); await page.mouse.move((a.x + c.x) / 2, (a.y + c.y) / 2, { steps: 5 }); await page.mouse.move(c.x, c.y, { steps: 5 }); // число: шаги
    await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(400); // число: мс
    const sel = (await prov(page)).selectedMen;
    expect(sel.length).toBeGreaterThan(0);
    const n0 = await commands(page);
    await clickAt(page, 800 + (dx >> 1), 300, { button: 'right' }); // число: приказ — середина добавленной области
    await expect.poll(() => commands(page)).toBeGreaterThan(n0);

    // 5. кнопки полосы: левая часть на месте (дальний / ближний вид), правая — у правого края (sp: боковая панель); панель у
    // правого края (B — постройки; кнопка правого столбца сетки); правый щелчок по карте справа от 800 снимает постройку
    await clickAt(page, 175 + 11, 14); // число: prov-far (175, 3, 23×23)
    await expect.poll(async () => (await prov(page)).viewId).toBe(1);
    await clickAt(page, 150 + 11, 14); // число: prov-near (150, 3, 23×23) — из дальнего: выбор точки ближнего вида (PICK_NEAR)
    await clickAt(page, 800 + (dx >> 1), 300); // число: точка — в добавленной области
    await expect.poll(async () => (await prov(page)).viewId).toBe(0);
    expect((await prov(page)).panel).toBe(false);
    await clickAt(page, 0x26f + dx + 8, 10); // число: кнопка sp (623, 0, 32×29) + dx
    await expect.poll(async () => (await prov(page)).panel).toBe(true);
    await page.keyboard.press('b'); await page.waitForTimeout(1200); // число: выезд, мс
    expect((await prov(page)).panels?.placing ?? null).toBeNull();
    await clickAt(page, 772 + dx, 59); // число: центр кнопки (750, 40, 44×39) + dx
    await expect.poll(async () => (await prov(page)).panels?.placing ?? null).not.toBeNull();
    await clickAt(page, 850, 300, { button: 'right' }); // число: карта справа от 800, левее панели (W − 160)
    await expect.poll(async () => (await prov(page)).panels?.placing ?? null).toBeNull();
    await clickAt(page, 0x26f + dx + 8, 10); // число: sp — панель за край
    await expect.poll(async () => (await prov(page)).panel).toBe(false);
    await page.waitForTimeout(1200); // число: выезд, мс

    // 6. прокрутка у края: 799 — нет, W − 1 — вправо (точка ближнего вида справа — камера у правого края мира: сначала влево)
    await move(page, W >> 1, 300); await page.waitForTimeout(300); // число: середина; мс
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(800); await page.keyboard.up('ArrowLeft'); // число: мс
    await page.waitForTimeout(600); // число: затухание, мс
    let v = (await prov(page)).view;
    await move(page, 799, 300); await page.waitForTimeout(500); // число: бывший край; мс
    expect((await prov(page)).view.x).toBe(v.x);
    // край W − 1 — мышь в последний столбец окна (у 1280×720 кадр 1279,2 пикс.: точка «середина столбца W − 1» = 1278,99, а
    // Chromium отдаёт целый clientX 1278 → столбец 1064); человек упирает мышь в край экрана — тот же столбец vw − 1
    await page.mouse.move(V.vw - 1, (await pt(page, 0, 300)).y); await page.waitForTimeout(500); // число: последний столбец окна; мс
    expect((await theo<{ pointer: Pt }>(page, 'shell')).pointer.x).toBe(W - 1);
    expect((await prov(page)).view.x).toBeGreaterThan(v.x + 50); // число: пикс.
    await move(page, W >> 1, 300); await page.waitForTimeout(700); // число: мс

    // 7. смена размера окна в провинции: центр окна карты держится, выделение и экран те же; обратно — та же камера (камера —
    // подальше от края мира: иначе её поправит граница вида)
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(1000); await page.keyboard.up('ArrowLeft'); // число: мс
    await page.waitForTimeout(600); // число: затухание, мс
    v = (await prov(page)).view;
    await page.setViewportSize({ width: V.to.vw, height: V.to.vh });
    await expect(st).toHaveAttribute('data-frame-w', String(V.to.W));
    await expect.poll(async () => (await prov(page)).fw).toBe(V.to.W);
    expect((await prov(page)).view).toEqual({ x: v.x - (V.to.W - W) / 2, y: v.y }); // число: половина прибавки
    expect((await prov(page)).selectedMen).toEqual(sel);
    expect((await page.locator('#screen').boundingBox())!.height).toBeCloseTo(V.to.vh, 0);
    await page.setViewportSize({ width: V.vw, height: V.vh });
    await expect(st).toHaveAttribute('data-frame-w', String(W));
    await expect.poll(async () => (await prov(page)).view).toEqual(v);
    await expect(st).toHaveAttribute('data-screen', 'game');

    // 8. полный экран Alt+Enter: на #game, захват вместе с ним; обратно — Alt+Enter: всё как было, провинция та же
    await move(page, W >> 1, 300); await page.waitForTimeout(300); // число: мс
    await page.keyboard.press('Alt+Enter');
    await expect.poll(async () => (await lock(page)).fullscreen).toBe('game');
    await expect.poll(async () => (await lock(page)).locked).toBe(true);
    await expect(st).toHaveAttribute('data-frame-w', String(W)); // headless: полноэкранный элемент — размер окна
    expect(await canvasW(page)).toBe(W);
    await page.waitForTimeout(500); // число: мс
    await page.keyboard.press('Alt+Enter');
    await expect.poll(async () => (await lock(page)).fullscreen).toBeNull();
    await expect.poll(async () => (await lock(page)).locked).toBe(false);
    expect((await lock(page)).wanted).toBe(false); // режим захвата от полного экрана снят выходом
    await expect(st).toHaveAttribute('data-screen', 'game');
    await expect(st).toHaveAttribute('data-frame-w', String(W));
    expect((await page.locator('#screen').boundingBox())!.height).toBeCloseTo(V.vh, 0);

    // 9. захват курсора кнопкой: курсор игры упирается в W − 1 — прокрутка вправо; выключить — кнопкой (своя просьба)
    await page.locator('#btn-lock').click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(async () => (await lock(page)).locked).toBe(true);
    await page.waitForTimeout(400); // число: пара движений headless после захвата
    await rel(page, -5000, -5000); await rel(page, Math.ceil((W >> 1) * V.k), Math.ceil(300 * V.k)); // число: упор в угол, затем середина
    expect((await lock(page)).point).toEqual({ x: W >> 1, y: 300 }); // число: середина кадра
    await page.waitForTimeout(600); // число: мс
    v = (await prov(page)).view;
    await rel(page, 5000, 0); // число: упор вправо
    expect((await lock(page)).point).toEqual({ x: W - 1, y: 300 }); // число: край кадра провинции
    await page.waitForTimeout(500); // число: мс
    expect((await prov(page)).view.x).toBeGreaterThan(v.x + 50); // число: пикс.
    await rel(page, -Math.ceil((W >> 1) * V.k), 0); // число: обратно к середине
    await page.locator('#btn-lock').evaluate(e => (e as HTMLButtonElement).click());
    await expect.poll(async () => (await lock(page)).locked).toBe(false);
    await page.waitForTimeout(500); // число: мс
    await expect(st).toHaveAttribute('data-screen', 'game'); // своя просьба — без Escape игре
    expect(errors).toEqual([]);
  });
}
