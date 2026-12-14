// Этап 62, замечание 30 (stages/62-feedback-12/out/research-30.md): снимки для глаза — веб-режим, окна 1920×1080 и 2560×1080:
// меню, заставка Prophecy, Realm, Save, Load, брифинг М1; вырезки стыка картинки 800 с боками на Save и Realm (слева и справа,
// ×4 ближайшим соседом); мера стыка (seam.json). Не проверка — пересоздание снимков: запускается только с SHOTS62=<каталог>
// (относительно THEO_WORK/62-feedback-12/), иначе пропускается. Есть <каталог>/../before/crop-* — рядом кладётся пара «до | после».
//   SHOTS62=after E2E_PORT=5188 npx playwright test tests/e2e/feedback-62-30-shots-game.spec.ts --project=dev
import { expect as expect0, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { entered, fillShown, ready, settled } from './helpers/wait.ts';

const expect = expect0.configure({ timeout: 30_000 }); // число: мс
const ROOT = join(process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work'), '62-feedback-12');
const DIR = process.env.SHOTS62 ? join(ROOT, process.env.SHOTS62) : '';
const BEFORE = join(ROOT, 'before');
const BTN = { exit: 0x53, save: 0x6c }; // число: x кнопок верхней полосы Realm (view/realm/realm.ts REALM_BUTTONS)
type Theo = { theo: Record<string, unknown> & { files: { read(p: string): Promise<Uint8Array> } } };

async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function move(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); }
async function clickAt(page: Page, x: number, y: number) { await move(page, x, y); await page.mouse.down(); await page.mouse.up(); }

/** Мера стыка на canvas (как seamStep, view/realm/wide.ts): по строкам [y0, y1) — |средняя яркость k столбцов левее x − k правее|,
 *  среднее по строкам; rgb — то же по каналам. */
const seam = (page: Page, x: number, y0: number, y1: number, k = 8) => page.locator('#screen').evaluate((c, [x, y0, y1, k]) => { // число: столбцов
  const cv = c as HTMLCanvasElement, d = cv.getContext('2d')!.getImageData(0, 0, cv.width, 600).data; // число: высота кадра
  const at = (xx: number, y: number, ch: number) => d[(y * cv.width + xx) * 4 + ch]; // число: RGBA
  let lum = 0; const rgb = [0, 0, 0];
  for (let y = y0; y < y1; y++) {
    const m = [0, 1, 2].map(ch => { let a = 0, b = 0; for (let i = 0; i < k; i++) { a += at(x - 1 - i, y, ch); b += at(x + i, y, ch); } return [a / k, b / k]; });
    m.forEach(([a, b], ch) => { rgb[ch] += Math.abs(a - b); });
    const la = 0.299 * m[0][0] + 0.587 * m[1][0] + 0.114 * m[2][0], lb = 0.299 * m[0][1] + 0.587 * m[1][1] + 0.114 * m[2][1]; // число: яркость BT.601
    lum += Math.abs(la - lb);
  }
  const n = y1 - y0;
  return { lum: +(lum / n).toFixed(2), rgb: rgb.map(v => +(v / n).toFixed(2)) };
}, [x, y0, y1, k]);

/** Вырезка canvas [x, x+w)×[y, y+h) ×z ближайшим соседом — PNG (data URL → байты). */
const crop = async (page: Page, x: number, y: number, w: number, h: number, z = 4): Promise<Buffer> => { // число: увеличение
  const u = await page.locator('#screen').evaluate((c, [x, y, w, h, z]) => {
    const o = document.createElement('canvas'); o.width = w * z; o.height = h * z;
    const g = o.getContext('2d')!; g.imageSmoothingEnabled = false; g.drawImage(c as HTMLCanvasElement, x, y, w, h, 0, 0, w * z, h * z);
    return o.toDataURL('image/png');
  }, [x, y, w, h, z]);
  return Buffer.from(u.split(',')[1], 'base64');
};
/** Пара «до | после» рядом (полоса 8 пикс. между ними) — в странице. */
const pair = async (page: Page, a: Buffer, b: Buffer): Promise<Buffer> => {
  const u = await page.evaluate(async ([a, b]) => {
    const im = await Promise.all([a, b].map(s => new Promise<HTMLImageElement>(r => { const i = new Image(); i.onload = () => r(i); i.src = `data:image/png;base64,${s}`; })));
    const o = document.createElement('canvas'); o.width = im[0].width + 8 + im[1].width; o.height = Math.max(im[0].height, im[1].height); // число: полоса
    const g = o.getContext('2d')!; g.fillStyle = '#f0f'; g.fillRect(0, 0, o.width, o.height);
    g.drawImage(im[0], 0, 0); g.drawImage(im[1], im[0].width + 8, 0); // число: полоса
    return o.toDataURL('image/png');
  }, [a.toString('base64'), b.toString('base64')]);
  return Buffer.from(u.split(',')[1], 'base64');
};

test.skip(!process.env.SHOTS62, 'снимки — только с SHOTS62=<каталог>');

for (const [vw, vh] of [[1920, 1080], [2560, 1080]] as const) { // число: окна
  test(`снимки ${vw}×${vh}`, async ({ page }) => {
    test.setTimeout(300_000);
    mkdirSync(DIR, { recursive: true });
    const tag = `${vw}x${vh}`, out: Record<string, unknown> = {};
    const shot = (n: string) => page.screenshot({ path: join(DIR, `${tag}-${n}.png`) });
    const crops = async (n: string, cx: number) => {
      for (const [side, x] of [['left', cx - 48], ['right', cx + 800 - 48]] as const) { // число: 48 пикс. по обе стороны стыка
        const c = await crop(page, x, 150, 96, 150), f = `crop-${tag}-${n}-${side}.png`; // число: строки 150…300
        writeFileSync(join(DIR, f), c);
        const b = join(BEFORE, f);
        if (DIR !== BEFORE && existsSync(b)) writeFileSync(join(DIR, `pair-${tag}-${n}-${side}.png`), await pair(page, readFileSync(b), c));
      }
      out[n] = {
        left: await seam(page, cx, 0, 600), right: await seam(page, cx + 800, 0, 600), // число: картинка 800, высота кадра
        leftStone: await seam(page, cx, 120, 515), rightStone: await seam(page, cx + 800, 120, 515), // число: строки без полос и углов рамки Realm
      };
    };
    await page.setViewportSize({ width: vw, height: vh });
    await page.goto('/play.html?mute&web');
    await ready(page, 'menu');
    const W = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width), cx = (W - 800) / 2; // число: картинка 800
    out.W = W;
    await fillShown(page);
    await move(page, cx + 600, 580); // число: курсор в картинке, в стороне от пунктов
    await fillShown(page);
    await shot('menu'); await crops('menu', cx);

    await clickAt(page, cx + 60, 261); await ready(page, 'intro'); // число: Prophecy
    await move(page, cx + 600, 300); await fillShown(page); // число: курсор в картинке
    await shot('intro'); await crops('intro', cx);

    await clickAt(page, cx + 464, 537); await ready(page, 'game'); // число: Ok заставки
    await entered(page, 25); // число: провинция 25
    await move(page, W >> 1, 300);
    await page.keyboard.press('Escape');
    await ready(page, 'realm', 60_000);
    await settled(page);
    await move(page, cx + 400, 300); await fillShown(page); // число: середина карты
    await shot('realm'); await crops('realm', cx);

    await clickAt(page, BTN.save + 10, 14); await ready(page, 'save'); // число: кнопка Save
    await move(page, cx + 400, 560); await fillShown(page); // число: курсор в картинке
    await shot('save'); await crops('save', cx);
    await page.keyboard.press('Escape'); await ready(page, 'realm');

    await clickAt(page, BTN.exit + 10, 14); // число: кнопка Exit
    await expect.poll(() => page.evaluate(() => !!((window as never as Theo).theo.shell as { realmPanels?: { exit?: unknown } }).realmPanels?.exit)).toBe(true);
    await page.keyboard.press('Enter'); await ready(page, 'menu');
    await clickAt(page, cx + 60, 291); await ready(page, 'load'); // число: Load
    await move(page, cx + 400, 560); await fillShown(page); // число: курсор в картинке
    await shot('load'); await crops('load', cx);
    await page.keyboard.press('Escape'); await ready(page, 'menu');

    // брифинг М1: состояние каталога mw-m1-eve (канун брифинга) — сутки пущены, окно миссии во весь экран
    await page.evaluate(async () => {
      const t = (window as never as Theo).theo as never as { files: { read(p: string): Promise<Uint8Array> }; startGame(b: Uint8Array): void; settled(): Promise<void>; shell: Record<string, unknown>; game: { runner: { send(c: unknown): void } } };
      const imp = (p: string) => import(/* @vite-ignore */ p);
      const { MISSION_WINDOW_STATES } = await imp('/states/built/mission-windows.ts'), core = await imp('/src/core/index.ts');
      const st = MISSION_WINDOW_STATES.find((x: { id: string }) => x.id === 'mw-m1-eve').build(core.loadGame(await t.files.read('data/campaign/init.dat')));
      t.startGame(core.saveGame(st)); await t.settled();
      t.shell = { ...t.shell, screen: 'realm' }; t.game.runner.send({ type: 'resume' });
    });
    await page.waitForFunction(() => !!((window as never as Theo).theo.missionWins as { info?: unknown }).info, null, { timeout: 120_000 });
    await move(page, cx + 400, 590); await fillShown(page); // число: курсор внизу картинки
    await shot('briefing'); await crops('briefing', cx);
    writeFileSync(join(DIR, `seam-${tag}.json`), JSON.stringify(out, null, 1));
  });
}
