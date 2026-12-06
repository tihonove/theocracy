// Этап 33, кусок Б — замечания человека 11 (правый щелчок по врагу: атака по всему спрайту, а не только по клетке ног) и 12
// (приказы в дальнем виде, F2). Только то, что доступно человеку: кнопки страниц, мышь, клавиши, выбор файла; крючок theo —
// только чтение (журнал команд, выделение, люди). node-двойник — tests/feedback-hit.test.ts.
// 1) Лаборатория: built/hit-foe → «сохранить .tsg». 2) /play.html (без ИИ — враг стоит): свой .tsg → Load → слот 1 → Realm →
// правый щелчок по городу 25 → провинция. 3) Щелчок по своему; правый по телу врага (15 пикс. выше ног) — manAttack; правый
// мимо рамки — manMove. 4) F2; правый по точке врага — manAttack; по земле — manMove; люди идут.
import { expect, test, type Page } from '@playwright/test';
import { entered, settled, untilFrames } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const PLAY = 'economy=original,combat=original,magic=original,realm=original,missions=original'; // без ИИ: враг стоит
const W = { x: 0, y: 30 }; // число: окно карты провинции (0, 0x1e)

async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(100);
  await page.mouse.down({ button }); await page.waitForTimeout(50);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
async function hover(page: Page, x: number, y: number) { const p = await pt(page, x, y); await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); }
const pointer = (page: Page) => page.evaluate(() => (window as never as { theo: { shell: { provPointer?: string | null } } }).theo.shell.provPointer ?? null);
type M = { index: number; tribe: number; caste: number; x: number; y: number; cur: number[] };
type T = { theo: { log: { type: string; command?: { type: string } }[]; shell: { prov: { view: { x: number; y: number }; viewId: number; selectedMen: number[] } | null };
  game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as T).theo, c = t.shell.prov!, p = t.game.state.save.game.realm.provinces.items[25];
  const men = p.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []).filter(m => m.cur[0] > 0);
  return { view: c.view, viewId: c.viewId, sel: c.selectedMen, n: t.log.length, men: men.map(m => ({ index: m.index, tribe: m.tribe, caste: m.caste, x: m.x, y: m.y })) };
});
const cmdsSince = (page: Page, n: number) => page.evaluate(k => (window as never as T).theo.log.slice(k).filter(e => e.type === 'command').map(e => e.command!.type), n);
/** Центр клетки людей на экране: ближний (x·32 − (y нечётная ? 16 : 0) + 16, y·10), дальний (x·6 − (y нечётная ? 3 : 0) + 3, y·2). */
const scr = (m: { x: number; y: number }, v: { x: number; y: number }, far: boolean) => far
  ? { x: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x + W.x, y: m.y * 2 - v.y + W.y } // число: FUN_080992d0 — mw 6, mh/2 = 2
  : { x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x + W.x, y: m.y * 10 - v.y + W.y }; // число: FUN_080991d0 — 32 × 20

test('замечания 11, 12: правый щелчок по телу врага — атака; F2 — приказы в дальнем виде', async ({ page }, info) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/?view=play&state=built/hit-foe&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/hit-foe', { timeout: 90_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);

  await page.goto(`/play.html?mute&modules=${PLAY}`);
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов прочитаны из IndexedDB (иначе щелчок по пустому слоту молча пропадает, app/shell.ts)
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await settled(page); // этап 54: партия из слота загружена (theo.game) — до этого правый щелчок по карте Realm некуда слать
  await clickAt(page, 421, 358, 'right'); // город 25 — вход
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await entered(page, 25); // этап 54: ядро в провинции и у оболочки её вид (было: только shell.prov)
  await untilFrames(page, 6); // прежние 500 мс

  let s = await look(page);
  expect(s.viewId).toBe(0);
  const own = s.men.find(m => m.tribe === 0 && m.caste === 26)!, foe = s.men.find(m => m.tribe === 1 && m.x === 117 && m.y === 206)!; // число: каста мечника 26; клетка врага built/hit-foe
  const o = scr(own, s.view, false);
  await clickAt(page, o.x, o.y - 15); // число: тело своего — выделить
  expect((await look(page)).sel).toEqual([own.index]);

  // 11: правый по телу врага — атака (до этапа 33 — «идти»: атака только по клетке ног)
  s = await look(page);
  const f = scr(s.men.find(m => m.index === foe.index)!, s.view, false);
  // курсор над телом и головой врага — «атака» (FUN_081e76e0: человек под курсором +0x40e44)
  for (const dy of [-15, -25]) { await hover(page, f.x, f.y + dy); expect(await pointer(page)).toBe('attack'); } // число: тело, голова
  await clickAt(page, f.x, f.y - 15, 'right'); // число: 15 пикс. выше ног
  expect(await cmdsSince(page, s.n)).toEqual(['manAttack']);
  await page.locator('#screen').screenshot({ path: info.outputPath('11-attack.png') });
  s = await look(page);
  await clickAt(page, f.x - 16, f.y - 15, 'right'); // число: мимо рамки мечника (20 пикс. шириной) — «идти»
  expect(await cmdsSince(page, s.n)).toEqual(['manMove']);

  // 12: F2 — дальний вид; выделение то же
  await page.keyboard.press('F2'); await page.waitForTimeout(300);
  s = await look(page);
  expect(s.viewId).toBe(1);
  expect(s.sel).toEqual([own.index]);
  const ff = scr(s.men.find(m => m.index === foe.index)!, s.view, true);
  await hover(page, ff.x, ff.y - 1); // число: точка врага
  expect(await pointer(page)).toBe('attack'); // курсор дальнего вида над врагом — «атака» (до этапа 33 — «идти»)
  s = await look(page);
  await clickAt(page, ff.x, ff.y - 1, 'right'); // число: рамка 4×4 точки врага (FUN_080992d0: от (−2, −3))
  expect(await cmdsSince(page, s.n)).toEqual(['manAttack']);
  s = await look(page);
  await clickAt(page, 400, 10, 'right'); // число: верхняя полоса — не карта (FUN_081e76a0): приказа нет
  await clickAt(page, 300, 590, 'right'); // число: нижняя полоса
  expect(await cmdsSince(page, s.n)).toEqual([]);
  s = await look(page);
  const og = scr(s.men.find(m => m.index === own.index)!, s.view, true);
  await clickAt(page, og.x - 40, og.y, 'right'); // число: земля левее своего
  expect(await cmdsSince(page, s.n)).toEqual(['manMove']);
  await page.waitForTimeout(1500);
  const moved = (await look(page)).men.find(m => m.index === own.index)!;
  expect(moved.x !== own.x || moved.y !== own.y).toBe(true); // пошёл
  await page.locator('#screen').screenshot({ path: info.outputPath('12-far.png') });
  expect(errors).toEqual([]);
});
