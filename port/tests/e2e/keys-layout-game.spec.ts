// Этап 34, замечания человека 4, 5, 8 («не работают» выбор групп клавишами, группы по цифрам, клавиши Province Info) — на
// /play.html событиями клавиатуры страницы, как их даёт браузер человека:
//   - английская раскладка — page.keyboard (настоящие keydown CDP);
//   - русская раскладка и Option на macOS — KeyboardEvent с тем же code, но другим key («ш» вместо «i», «а» / «ƒ» вместо «f»),
//     Ctrl + Shift + цифра — key «!» (так их отдаёт браузер; до этапа 34 порт брал key — клавиша молчала);
//   - цифра без модификаторов — Clear + набор (FUN_081e2330; до этапа 34 не было).
// Что браузер не отдаёт странице вообще (Ctrl / Alt + 1…8 — вкладки в Chrome / Firefox) Playwright не проверит: события CDP идут
// мимо обработчика вкладок; см. stages/34-feedback-4/out/feedback.md, «Строка 5».
import { expect, test, type Page } from '@playwright/test';

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(150);
}
const screen = (page: Page) => page.locator('#state');
const W = 'window';
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const selected = (page: Page) => ev<number>(page, `(${W}).theo.shell.prov.selectedMen.length`);
const infoOpen = (page: Page) => ev<boolean>(page, `!!(${W}).theo.shell.prov.panels?.info`);

/** Нажатие так, как его даёт браузер с данной раскладкой: keydown/keyup с key (символ раскладки) и code (место клавиши). */
async function press(page: Page, key: string, code: string, mods: { alt?: boolean; ctrl?: boolean; shift?: boolean } = {}) {
  await page.evaluate(([key, code, m]) => {
    const o = { key, code, altKey: !!m.alt, ctrlKey: !!m.ctrl, shiftKey: !!m.shift, bubbles: true, cancelable: true };
    document.body.dispatchEvent(new KeyboardEvent('keydown', o));
    document.body.dispatchEvent(new KeyboardEvent('keyup', o));
  }, [key, code, mods] as const);
  await page.waitForTimeout(250);
}

test('play.html: клавиши провинции при русской раскладке, Option (macOS), Ctrl+Shift+number и цифра без модификаторов', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 30_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await page.waitForFunction(`!!(${W}).theo.shell.prov`, null, { timeout: 90_000 });
  await page.waitForTimeout(500);
  await page.mouse.move((await pt(page, 400, 300)).x, (await pt(page, 400, 300)).y);
  await expect(page.locator('#keys-note')).toContainText('Ctrl+Shift+number'); // подсказка под экраном (своё порта)
  const log: string[] = [];
  const check = async (name: string, got: unknown, want: unknown) => { log.push(`${name}: ${JSON.stringify(got)} (ждём ${JSON.stringify(want)})`); expect.soft(got, name).toEqual(want); };

  // строка 8: Province Info — i (FUN_081e2330 case 0x14); закрыть — Escape
  await page.keyboard.press('i'); await page.waitForTimeout(250);
  await check('i (английская)', await infoOpen(page), true);
  const close = async () => { if (await infoOpen(page)) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } }; // открыто — закрыть (иначе Escape — выход в Realm)
  await close();
  await press(page, 'ш', 'KeyI');
  await check('ш = i (русская)', await infoOpen(page), true);
  await close();

  // строка 4: Alt + f — бойцы-одиночки (набор 7: мечники, копейщики, лучники — 12 + 18 + 12 в 25 на старте);
  // снять выделение — щелчок по пустой земле (250, 450 — место лагеря camp-game.spec.ts)
  const SOLDIERS = 42; // число: Swordsman 12 + Spearman 18 + Archer 12 (init.dat, провинция 25)
  const off = async () => { await clickAt(page, 250, 450); await page.mouse.move((await pt(page, 400, 300)).x, (await pt(page, 400, 300)).y); await page.waitForTimeout(250); }; // число: CAMP_AT
  await check('в начале никто не выделен', await selected(page), 0);
  await page.keyboard.press('Alt+f'); await page.waitForTimeout(250);
  await check('Alt+f (английская)', await selected(page), SOLDIERS);
  await off();
  await check('щелчок по земле — снять', await selected(page), 0);
  await page.keyboard.press('Alt+f'); await page.waitForTimeout(250);
  await page.keyboard.press('Alt+Shift+F'); await page.waitForTimeout(250);
  await check('Alt+f, Alt+Shift+F (английская; Shift — переключить) — сняты', await selected(page), 0);
  await press(page, 'а', 'KeyF', { alt: true });
  await check('Alt+а = Alt+f (русская)', await selected(page), SOLDIERS);
  await off();
  await press(page, 'ƒ', 'KeyF', { alt: true });
  await check('Option+f = ƒ (macOS)', await selected(page), SOLDIERS);
  await off();
  await press(page, 'г', 'KeyU', { alt: true }); // Alt + u — рабы без работы (набор 2)
  const idle = await selected(page);
  await check('Alt+г = Alt+u (русская): рабы без работы', idle > 0, true);
  await press(page, 'Г', 'KeyU', { alt: true, shift: true }); // переключить — снять
  await check('Alt+Shift+Г (русская) — сняты', await selected(page), 0);
  await off();

  // строка 5: Ctrl + 2 / Alt + 2 (английская, настоящие события) — запомнить / добавить группу
  await page.keyboard.press('Alt+f'); await page.waitForTimeout(250);
  await page.keyboard.press('Control+2'); await page.waitForTimeout(250);
  await off();
  await page.keyboard.press('Alt+2'); await page.waitForTimeout(250);
  await check('Ctrl+2, снять, Alt+2 (английская)', await selected(page), SOLDIERS);
  // Ctrl + Shift + 1 (key «!») — запомнить группу 1 (у оригинала Shift при Ctrl не проверяется — то же, что Ctrl + 1);
  // 1 без модификаторов — Clear и группа 1 (FUN_081e2330)
  await off();
  await page.keyboard.press('Alt+u'); await page.waitForTimeout(250);
  await press(page, '!', 'Digit1', { ctrl: true, shift: true });
  await page.keyboard.press('2'); await page.waitForTimeout(250);
  await check('2 без модификаторов — ровно группа 2 (выделение сброшено)', await selected(page), SOLDIERS);
  await page.keyboard.press('1'); await page.waitForTimeout(250);
  await check('1 — группа 1 (запомнена Ctrl+Shift+1)', await selected(page), idle);
  await press(page, '@', 'Digit2', { alt: true, shift: true });
  await check('1, затем Alt+Shift+2 (key «@») — группа 1 + группа 2', await selected(page), SOLDIERS + idle);
  await press(page, '9', 'Digit9');
  await check('9 (пустой набор) — никого', await selected(page), 0);
  await page.screenshot({ path: test.info().outputPath('keys.png') });
  // Realm: i — Province Info (режим «щелчок по провинции», cBigMap 0xa43a); русская «ш» — то же
  await page.keyboard.press('Escape');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm');
  await press(page, 'ш', 'KeyI');
  await check('Realm: ш = i (русская) — режим Province Info', await ev(page, `(${W}).theo.shell.realmPanels?.mode ?? 0`), 2); // число: MODE_INFO
  await page.screenshot({ path: test.info().outputPath('realm-info-mode.png') });
  console.log(log.join('\n'));
  test.info().annotations.push({ type: 'keys', description: log.join('; ') });
  expect(errors).toEqual([]);
});
