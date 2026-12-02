// Этап 41, кусок А, критерий 9 — вводом на /play.html (мышь и клавиши, как играет человек): мирное присоединение — люди
// переходят как есть (Province_ChangeOwner с флагом 0). Замечание 13 человека: «иногда после захвата остаются рабочие».
// Крючок theo — только чтение (экран, жители провинции). node-двойник — tests/verify-41a-annex.test.ts.
//  1) a41/a-annex: союзник Axocopan (≥ 10 лет союза, правка .tsg эталона) → Load → пуск времени (Backspace) → провинция 33
//     переходит игроку (Province_Annex) → правый щелчок по 33 → внутри: 18 копейщиков, 14 мечников, 8 лучников, 6 Farmer,
//     2 Woodc, 8 рабов — все игрока ✅ a-annex эталона (воины — воины, работники — работники).
//  2) a41/a-m9: 38 игрока, люди 38 — нейтралы → правый щелчок по 38 → окно М9 (Ok) → внутри все люди 38 — игрока без
//     понижения: 26 мечников, 12 лучников, 5 копейщиков, 3 жреца, 5 Comm1, 16 рабов ✅ a-m9 эталона.
import { expect, test, type Page } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
type M = { caste: number; cur: number[]; doing: number };
type L = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
type T = { theo: { missionWins: { modal: boolean }; shell: { screen: string };
  game: { state: { save: { game: { realm: { provinces: { items: { owner: number; men: L[] }[] } } } } } } } };
/** Провинция i: владелец и живые «племя:каста» → число. */
const look = (page: Page, i: number) => page.evaluate(i => {
  const t = (window as never as T).theo, p = t.game.state.save.game.realm.provinces.items[i];
  const by: Record<string, number> = {};
  p.men.forEach((l, k) => {
    if (!l) return;
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) {
      if (!(m.cur[0] > 0 && m.doing !== 10 && m.doing !== 2)) continue; // число: призрак, мёртв
      by[`${k}:${m.caste}`] = (by[`${k}:${m.caste}`] ?? 0) + 1;
    }
  });
  return { owner: p.owner, by, screen: t.shell.screen, modal: t.missionWins.modal };
}, i);

async function loadState(page: Page, state: string, file: string): Promise<void> {
  await page.goto(`/?view=play&state=${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: ${state}`, { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  await dl.saveAs(file);
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}

test('кр. 9, a-annex: союзник отдаёт провинцию 33 — внутри воины, работники и рабы игрока как были', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'a41/a-annex', info.outputPath('a-annex.tsg'));
  expect((await look(page, 33)).owner).toBe(1); // число: Axocopan
  await page.keyboard.press('Backspace'); // пуск времени
  await expect.poll(async () => (await look(page, 33)).owner, { timeout: 120_000 }).toBe(0);
  await page.keyboard.press('Backspace'); // пауза
  await page.waitForTimeout(500);
  await clickAt(page, 514, 383, 'right'); // город 33 — вход
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForTimeout(1500);
  await info.attach('inside-33', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect((await look(page, 33)).by).toEqual({ '0:1': 18, '0:26': 14, '0:6': 8, '0:15': 6, '0:19': 2, '0:25': 8 }); // ✅ a-annex
  expect(errors).toEqual([]);
});

test('кр. 9, a-m9: вход в 38 с нейтралами — развязка М9, все люди 38 игрока без понижения', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'a41/a-m9', info.outputPath('a-m9.tsg'));
  expect((await look(page, 38)).by['7:26']).toBeGreaterThan(0); // число: нейтралы 38 — до входа
  await clickAt(page, 220, 405, 'right'); // город 38 — вход (окно миссии)
  for (let k = 0; k < 60 && (await look(page, 38)).screen !== 'game'; k++) {
    if ((await look(page, 38)).modal) await clickAt(page, 463, 537); else await page.waitForTimeout(500); // Ok окна М9
  }
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  for (let k = 0; k < 10 && (await look(page, 38)).modal; k++) await clickAt(page, 463, 537);
  await page.waitForTimeout(1000);
  await info.attach('inside-38', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  const l = await look(page, 38);
  expect(l.owner).toBe(0);
  expect(l.by).toEqual({ '0:26': 26, '0:6': 12, '0:1': 5, '0:24': 3, '0:10': 5, '0:25': 16 }); // ✅ a-m9 (воины — воины)
  expect(errors).toEqual([]);
});
