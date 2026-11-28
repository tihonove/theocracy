// Этап 35, замечание человека 13 — вводом на /play.html (мышь, как играет человек): М1 «Mystery of Nine Hills» — после захвата
// 5 Lamal Finish зовёт Province_ChangeOwner(19, игрок, 1): воины и погонщики Pueblo — рабы игрока (✅ e35-capture эталона).
// Только то, что доступно человеку: кнопки страниц, мышь, выбор файла; крючок theo — только чтение (экран, окна, жители 19).
// 1) Лаборатория: built/fb35-m1-won (новая партия, поход 24 бойцов 25 → 19 командами, 5 Lamal у игрока) → «сохранить .tsg».
// 2) /play.html: свой .tsg → Load → слот 1 → Realm; правый щелчок по 19 → окно миссии (Ok) → провинция.
// 3) «You are captured a mission building» ×5 → «Mission complete» → окно итога (Ok) → жители Pueblo — рабы; конец боя →
//    окно Victory (Ok) → Realm. Точки — как у эталона (stages/35-feedback-5/src/oracle/capture.txt). node-двойник —
//    tests/feedback-35a.test.ts.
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
type T = { theo: { missionWins: { modal: boolean }; shell: { screen: string; windows?: { battleStat?: { victory: boolean; cols: number[][] } } | null };
  game: { state: { save: { game: { realm: { provinces: { items: { owner: number; men: L[] }[] } } } } } } } };
const CASTES = { Spearman: 1, Archer: 6, LamaDriver: 30, Lama: 28, Slave: 25 }; // число: касты (CASTES)
/** Жители 19: owner и живые по племенам и кастам. */
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as T).theo, p = t.game.state.save.game.realm.provinces.items[19];
  const by: Record<number, Record<number, number>> = {};
  p.men.forEach((l, k) => {
    if (!l) return;
    for (const m of [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles]) {
      if (!(m.cur[0] > 0 && m.doing !== 10)) continue; // число: призрак
      (by[k] ??= {})[m.caste] = (by[k][m.caste] ?? 0) + 1;
    }
  });
  return { owner: p.owner, by, screen: t.shell.screen, stat: t.shell.windows?.battleStat ?? null, modal: t.missionWins.modal };
});

test('строка 13: Load у ворот 19 → правый щелчок по 19 → Ok окон → «Mission complete» → жители Pueblo — рабы (118), Victory', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  // 1) лаборатория — состояние в файл
  await page.goto(`/?view=play&state=built/fb35-m1-won&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb35-m1-won', { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);

  // 2) страница игры: файл в слот, Load, вход в 19
  await page.goto('/play.html?mute');
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  const before = await look(page);
  expect(before.owner).toBe(7); // число: Pueblo
  expect(before.by[7]).toEqual({ [CASTES.Spearman]: 23, [CASTES.Archer]: 56, [CASTES.LamaDriver]: 4, [CASTES.Lama]: 16, [CASTES.Slave]: 35 }); // число: ✅ e35-capture
  await clickAt(page, 400, 327, 'right'); // город 19 — вход
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await page.waitForTimeout(1500);
  await info.attach('enter-info-19', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });

  // 3) Ok окон миссии (вход, итог) по мере появления; окно Victory — Ok; до Realm
  let shotOutcome = false, stat: { victory: boolean; cols: number[][] } | null = null;
  for (let k = 0; k < 120; k++) { // число: предел шагов по 0,5 с
    const l = await look(page);
    if (l.stat) {
      stat = l.stat;
      await info.attach('battlestat', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
      await clickAt(page, 400, 424); // Ok окна Victory
      continue;
    }
    if (l.screen === 'realm' && stat) break;
    if (l.owner === 0 && !shotOutcome) {
      shotOutcome = true;
      await info.attach('outcome', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
      expect(l.by[7]).toBeUndefined();
      expect(l.by[0][CASTES.Slave]).toBe(118); // число: 35 + 23 + 56 + 4 ✅ e35-capture (до правки — 35, воины оставались воинами)
      expect(l.by[0][CASTES.Lama]).toBe(16); // число: ламы — ламы
      expect(l.by[0][CASTES.LamaDriver]).toBeUndefined();
    }
    if (l.modal) await clickAt(page, 463, 537); // Ok окна миссии (входа, итога)
    else await page.waitForTimeout(500);
  }
  expect(shotOutcome).toBe(true);
  expect(stat?.victory).toBe(true);
  expect(stat?.cols[1][4]).toBe(118); // число: «Your People after» — Slave ✅ battlestat.png эталона
  expect(stat?.cols[3]).toEqual([0, 0, 0, 0, 0, 0, 0]); // число: врагов после — 0
  const after = await look(page);
  expect(after).toMatchObject({ owner: 0, screen: 'realm' });
  expect(after.by[0][CASTES.Slave]).toBe(118); // число: ✅ e35-capture save01.tsg
  expect(errors).toEqual([]);
});
