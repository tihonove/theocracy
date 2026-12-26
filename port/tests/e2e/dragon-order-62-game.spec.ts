// Этап 103, замечание человека 62 (stages/103-dragon/out/research-62.md): что видит человек в миссии дракона на /play.html, классика
// и веб-режим. Его партия (save09, снятая эталоном за 2 суток до Dragon1 — work/103-dragon/scenes/human/before.tsg) → Load → время идёт:
// «You have lost the Forbidden Valley» и 43 у нейтралов → через 30 суток ролик dragon → окно «Rise of the Beast». Как у оригинала ✅.
// Ролик — синтетика этапа 61 (fixtures/video61/clip608.webm) через крючок __theoVideoLibrary; письма держав — Enter.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint, type Pt } from './helpers/realm.ts';

const SCENE = `${process.env.HOME}/workspace/theocracy/work/103-dragon/scenes/human/before.tsg`;
const CLIP = join(dirname(fileURLToPath(import.meta.url)), 'fixtures/video61/clip608.webm');
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const GAP = 30; // число: 1 месяц 10 суток между потерей 43 и роликом

type Hooks = { theo: { videoNow(): string | null; missionWins: { info: { text: string } | null };
  game: { state: { timer: { locks: number }; dayRest?: { letter?: unknown }; save: { game: { missions: { day: number }; realm: { msgBar: { lists: { text: string }[][] }; provinces: { items: { owner: number }[] } } } } } } | null } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as Hooks).theo, st = t.game!.state, r = st.save.game.realm;
  return { day: st.save.game.missions.day, owner: r.provinces.items[43].owner, video: t.videoNow(), window: t.missionWins.info?.text ?? null, // число: провинция М6
    lost: r.msgBar.lists[0].some(m => m.text === 'You have lost the Forbidden Valley'), letter: !!st.dayRest?.letter, locked: st.timer.locks > 0 };
});
async function pic(page: Page, x: number, y: number) {
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
  await click(page, await framePoint(page, { x: x + (w - 800) / 2, y })); // число: картинка 800
}
/** Кнопка Pause: в широком Realm верхняя полоса разрезана (helpers/realm.ts). */
const pause = async (page: Page) => click(page, await framePoint(page, await realmPoint(page, 279, 13))); // число: кнопка Pause
async function click(page: Page, p: Pt) {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down(); await page.waitForTimeout(100); // число: мс
  await page.mouse.up(); await page.waitForTimeout(400); // число: мс
}

async function humanPath(page: Page, info: TestInfo, web: boolean) {
  const shot = (n: string) => page.screenshot({ path: info.outputPath(`${web ? 'web' : 'classic'}-${n}.png`) });
  if (web) await page.setViewportSize(WEB);
  await page.route('**/__v62/dragon.webm', r => r.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync(CLIP) }));
  await page.addInitScript(() => {
    (window as never as { __theoVideoLibrary: unknown }).__theoVideoLibrary = {
      get: async (name: string) => name === 'dragon' ? (await fetch('/__v62/dragon.webm')).blob() : undefined,
    };
  });
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await page.locator('#open-tsg').setInputFiles(SCENE);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await pic(page, 43, 291); // число: Load
  await ready(page, 'load', 30_000);
  await pic(page, 400, 156); // число: слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  expect((await look(page)).owner).toBe(0); // 43 у игрока
  const seen: Record<string, number> = {}, order: string[] = [];
  const note = async (what: string, day: number) => { if (what in seen) return; seen[what] = day; order.push(what); await shot(`${order.length}-${what}`); };
  await expect.poll(async () => {
    const v = await look(page);
    if (v.owner === 7) await note('lost', v.day); // число: 7 — нейтралы
    if (v.lost) await note('message', v.day);
    if (v.video !== null) await note(`video-${v.video}`, v.day);
    if (v.window) await note('window', v.day);
    if (v.letter) { await page.keyboard.press('Enter'); await page.waitForTimeout(300); } // число: мс; письмо державы
    else if (v.locked && !v.window && v.video === null) await pause(page); // пустить время
    return v.window;
  }, { timeout: 240_000, intervals: [50] }).toBe('mission06_text_s0');
  expect([...order].sort()).toEqual(['lost', 'message', 'video-dragon', 'window']);
  expect(order.slice(2)).toEqual(['video-dragon', 'window']); // ролик — после потери и сообщения, окно — после ролика
  expect(seen['video-dragon'] - seen.lost).toBeGreaterThanOrEqual(GAP - 2); // число: опрос отстаёт от суток на 1–2
  expect(seen['video-dragon'] - seen.lost).toBeLessThanOrEqual(GAP);
}

test.skip(!existsSync(SCENE), `нет ${SCENE} — stages/103-dragon/src/oracle62.py human`);
test('классика: 43 потеряна с сообщением → 30 суток → ролик dragon → окно М6', async ({ page }, info) => { await humanPath(page, info, false); });
test('веб-режим: то же', async ({ page }, info) => { await humanPath(page, info, true); });
