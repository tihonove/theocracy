// Этап 40, кусок Г (критерий 14) — вводом на /play.html: заклинание правой кнопкой в дальнем виде (FUN_081e0510 → обычный приказ
// и за ним 0x21/0x22). Только то, что доступно человеку: кнопки страниц, мышь, клавиши, выбор файла; крючок theo — только чтение
// (журнал команд, выделение, люди, мана). node-двойник — tests/tails3-far-spell.test.ts; эталон — e40-farspell (part-d-magic.md).
// 1) Лаборатория: built/t40-far-moon → «сохранить .tsg». 2) /play.html (без ИИ): Load → слот 1 → Realm → правый щелчок по 25.
// 3) Дальний вид (F2), щелчок по жрецу Луны: End (кнопка 3 — по своему) и правый по земле — только manMove; Home (кнопка 2 —
// White Wind, в клетку) и правый по земле — manMove и cast в ту же клетку. 4) Заново (Load): Insert (кнопка 0 — Anger of the
// Moon, по врагу): курсор над врагом — spellcast; правый щелчок — manMove и cast (цель — враг); заклинание создано и встало в ufoList.
import { expect, test, type Page } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original';
const PLAY = 'economy=original,combat=original,magic=original,realm=original,missions=original'; // без ИИ
const W = { x: 0, y: 30 }; // число: окно карты провинции (0, 0x1e)
const MOON_PRIEST = 21; // число: каста жреца Луны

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
type C = { type: string; caster?: number; spell?: number; target?: number; x?: number; y?: number };
type T = { theo: { log: { type: string; command?: C }[]; shell: { prov: { view: { x: number; y: number }; viewId: number; selectedMen: number[] } | null };
  game: { state: { save: { game: { tribes: { mana: number[] }[]; realm: { provinces: { items: { men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as T).theo, c = t.shell.prov!, p = t.game.state.save.game.realm.provinces.items[25];
  const men = p.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []).filter(m => m.cur[0] > 0);
  return { view: c.view, viewId: c.viewId, sel: c.selectedMen, n: t.log.length, mana: t.game.state.save.game.tribes[0]!.mana,
    men: men.map(m => ({ index: m.index, tribe: m.tribe, caste: m.caste, x: m.x, y: m.y })) };
});
// команды «трубы» после n; кнопка панели заклинаний шлёт cast без заклинателя (выбор кнопки, app/magic-orders.ts panelSpellCommand) — не приказ
const cmdsSince = (page: Page, n: number) => page.evaluate(k => (window as never as T).theo.log.slice(k).filter(e => e.type === 'command' && !(e.command!.type === 'cast' && e.command!.caster === undefined)).map(e => e.command!), n);
/** Точка дальнего вида человека (FUN_080992d0: клетка 6 × 4, строка — 2 пикс.). */
const far = (m: { x: number; y: number }, v: { x: number; y: number }) => ({ x: m.x * 6 - (m.y & 1 ? 3 : 0) + 3 - v.x + W.x, y: m.y * 2 - v.y + W.y - 1 }); // число: −1 — внутри рамки 4×4

test('кусок Г: дальний вид — правый щелчок с выбранным заклинанием колдует (как ближний)', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`/?view=play&state=built/t40-far-moon&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/t40-far-moon', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);

  /** /play.html: свой .tsg → Load → слот 1 → Realm → 25 → дальний вид (F2). */
  const enterFar = async () => {
    await page.goto(`/play.html?mute&modules=${PLAY}`);
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await page.locator('#open-tsg').setInputFiles(file);
    await expect(page.locator('#open-status')).toContainText('→ слот', { timeout: 10_000 }); // второй заход — тот же файл и в слоте 1
    await clickAt(page, 43, 291); // Load
    await clickAt(page, 400, 156); // слот 1
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
    await clickAt(page, 421, 358, 'right'); // город 25 — вход
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
    await page.waitForFunction(() => !!(window as never as Partial<T>).theo?.shell.prov, null, { timeout: 60_000 });
    await hover(page, 300, 300); // число: указатель над картой — клавиши провинции
    await page.keyboard.press('F2'); await page.waitForTimeout(400);
  };
  await enterFar();
  let s = await look(page);
  expect(s.viewId).toBe(1); // дальний вид
  const pr = s.men.find(m => m.caste === MOON_PRIEST)!;
  const p0 = far(pr, s.view);
  await clickAt(page, p0.x, p0.y); // выделить жреца
  expect((await look(page)).sel).toEqual([pr.index]);
  s = await look(page);
  await page.keyboard.press('End'); await page.waitForTimeout(200); // кнопка 3 — Skin of Stone (по своему)
  await clickAt(page, 220, 300, 'right'); // число: земля левее жреца (враги — правее)
  expect((await cmdsSince(page, s.n)).map(c => c.type)).toEqual(['manMove']);

  s = await look(page);
  await page.keyboard.press('Home'); await page.waitForTimeout(200); // кнопка 2 — White Wind (в клетку)
  await clickAt(page, 220, 300, 'right'); // число: земля левее жреца (враги — правее)
  const c3 = await cmdsSince(page, s.n);
  expect(c3.map(c => c.type)).toEqual(['manMove', 'cast']); // 0x12, затем 0x22
  expect(c3[1]).toMatchObject({ caster: pr.index, spell: 9 }); // число: Moon3
  expect([c3[1]!.x, c3[1]!.y]).toEqual([(c3[0] as never as { x: number }).x, (c3[0] as never as { y: number }).y]);
  await page.locator('#screen').screenshot({ path: info.outputPath('2-point.png') });

  // заново (жрец, ушедший колдовать White Wind, может погибнуть от мечников): по врагу — Anger of the Moon
  await enterFar();
  s = await look(page);
  await clickAt(page, far(s.men.find(m => m.index === pr.index)!, s.view).x, far(s.men.find(m => m.index === pr.index)!, s.view).y); // выделить жреца
  expect((await look(page)).sel).toEqual([pr.index]);
  await page.keyboard.press('Insert'); await page.waitForTimeout(200); // кнопка 0 — Anger of the Moon (по врагу)

  s = await look(page);
  const foe = s.men.filter(m => m.tribe === 1).sort((a, b) => a.index - b.index)[0]!;
  // враг может сдвинуться между наведением и щелчком (охрана) — точку берём заново перед щелчком; до 3 попыток (промах — «идти»)
  let c1: C[] = [];
  for (let k = 0; k < 3 && !c1.some(c => c.type === 'cast'); k++) { // число: попыток
    s = await look(page);
    const fp = far(s.men.find(m => m.index === foe.index)!, s.view);
    await hover(page, fp.x, fp.y);
    if (await pointer(page) !== 'spellcast') continue;
    await clickAt(page, fp.x, fp.y, 'right');
    c1 = await cmdsSince(page, s.n);
  }
  expect(c1.map(c => c.type)).toEqual(['manMove', 'cast']); // 0x12, затем 0x21 (до этапа 40 в дальнем виде — только manMove)
  expect(c1[1]).toMatchObject({ caster: pr.index, spell: 7 }); // число: Moon1
  expect(s.men.filter(m => m.tribe === 1).map(m => m.index)).toContain(c1[1]!.target); // цель — враг под курсором (рамки мечников перекрываются)
  await page.locator('#screen').screenshot({ path: info.outputPath('1-cast.png') });
  // жрец начал колдовать: объект Anger of the Moon этого жреца создан и встал в ufoList (spellCreated, spellStarted) — приказ из
  // дальнего вида исполнен (дальше — бой: мечники могут убить жреца раньше Spell_Finish)
  await expect.poll(() => page.evaluate(([k, c]) => ((window as never as { theo?: { log: { type: string; spell?: number; caster?: number }[] } }).theo?.log ?? []).slice(k)
    .filter(e => (e.type === 'spellCreated' || e.type === 'spellStarted') && e.spell === 7 && e.caster === c).map(e => e.type).join(','), [s.n, pr.index] as const), { timeout: 60_000 })
    .toMatch(/spellCreated.*spellStarted/); // число: Moon1
  expect(errors).toEqual([]);
});
