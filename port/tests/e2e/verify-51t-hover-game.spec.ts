// Этап 51, кусок Т, критерий 13 — вводом на /play.html (мышь, как играет человек; классический режим 800×600). Крючок theo —
// только чтение. Сохранение — start.tsg сцены t-hover эталона (work/51-verify-tails-2/t/spells, t_oracle.py; нет — пропуск):
// провинция 25 «чужая» (постройки и люди — племени 3), глаз игрока — один жрец №280 в лесу (обзор 3). Чужих живых на карте в
// нём нет (у эталона — отряды мечников из консоли), поэтому шестеро убитых мечников племени 3 подняты правкой кодеком порта на
// клетки отрядов сцены; ИИ — заглушка (?modules=ai=stub), чтобы они стояли. Видимость вышла та же, что у эталона: 3 на виду, 3 нет.
//  Load → 25 → курсор на чужого в тумане: человека под курсором нет (cProvince +0x40e44 — FUN_081dd510 только при
//  Man_IsVisibleToPlayer ≠ 2): подсказка полосы — не имя человека, charinfo пуст, щелчок его не выделяет. Курсор на чужого
//  на виду — подсказка = имя его касты (как у эталона: +0x40e44 = он). То же в дальнем виде (F2, FUN_081dd990).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readSave, writeSave } from '../../src/core/save/index.ts';

const WORK = process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
const START = join(WORK, '51-verify-tails-2/t/spells/t-hover/start.tsg');
const W = 'window';
const CELLS = [[103, 245], [97, 243], [97, 245], [100, 257], [101, 257], [94, 237]]; // число: клетки людей отрядов t-hover (311, 320, 321 — на виду; 322, 323, 285 — в тумане/засаде)
const WIN_Y = 30; // число: окно карты провинции — с y = 30
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function moveTo(page: Page, x: number, y: number) {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(400);
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(80);
  await page.mouse.down({ button }); await page.waitForTimeout(60);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}

/** Чужие живые стоящие на карте (видимость — тем же кодом вида, что рисует кадр; 2 — не видит) и камера. */
const look = (page: Page) => page.evaluate(async () => {
  const url: string = '/src/view/province/index.ts';
  const v = await import(/* @vite-ignore */ url) as typeof import('../../src/view/province/index.ts');
  const pu: string = '/src/view/panels/index.ts';
  const pn = await import(/* @vite-ignore */ pu) as typeof import('../../src/view/panels/index.ts');
  type M = { index: number; tribe: number; caste: number; x: number; y: number; cur: number[]; doing: number; building: number };
  const t = (window as never as { theo: { res: never; provinceScreen(): never; shell: { prov: { view: { x: number; y: number }; viewId: number; selectedMen: number[] } };
    hoverHelp(): { id: string; text: string } | null | undefined;
    game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } } } }).theo;
  const pe = v.screenPeople(t.res, t.provinceScreen())!;
  const p = t.game.state.save.game.realm.provinces.items[25]; // число: провинция сцены
  const men = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : []))
    .filter(m => m.tribe === 3 && m.cur[0] > 0 && m.building === 0 && (m.doing === 0 || m.doing === 3)) // число: племя 3, стоит
    .map(m => ({ index: m.index, caste: m.caste, x: m.x, y: m.y, sight: pe.sight!(m as never), key: pn.manClass(m as never).name as string | null }));
  const priest = p.men[0]?.singles.find(m => m.cur[0] > 0 && m.building === 0) ?? null; // число: племя игрока 0 — жрец, единственный на карте
  const c = t.shell.prov;
  return { men, priest: priest && { x: priest.x, y: priest.y }, view: c.view, viewId: c.viewId, sel: c.selectedMen, help: t.hoverHelp() ?? null };
});
const near = (m: { x: number; y: number }, v: { x: number; y: number }) => ({ x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, y: m.y * 10 - v.y + WIN_Y - 14 }); // число: ступни − 14 (фигура)
const far = (m: { x: number; y: number }, v: { x: number; y: number }) => ({ x: 6 * m.x - (m.y & 1 ? 3 : 0) + 3 - v.x, y: 2 * m.y - 1 - v.y + WIN_Y }); // число: середина рамки 4×4 (FUN_080992d0)
const onMap = (p: { x: number; y: number }) => p.x > 40 && p.x < 600 && p.y > 80 && p.y < 540;

async function loadAndEnter(page: Page, info: TestInfo) {
  const file = info.outputPath('t-hover.tsg');
  // В start.tsg живых чужих на карте нет (у эталона t-hover они — отряды мечников из консоли после старта): правкой кодеком порта
  // поднимаем шестерых убитых одиночек племени 3 на места отрядов сцены — у жреца в лесу на траве (на виду) и в 5 клетках (туман).
  type SM = { cur: number[]; max: number[]; doing: number; building: number; x: number; y: number };
  const d = readSave(new Uint8Array(readFileSync(START))) as never as { game: { realm: { provinces: { items: { men: ({ singles: SM[] } | null)[] }[] } } } };
  const dead = d.game.realm.provinces.items[25].men[3]!.singles.filter(m => m.building === 0); // число: провинция сцены, племя 3
  CELLS.forEach(([x, y], k) => { Object.assign(dead[k], { x, y, doing: 0 }); dead[k].cur[0] = dead[k].max[0]; });
  writeFileSync(file, writeSave(d as never));
  let navs = 0;
  page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
  for (let k = 0; k < 6; k++) { // прогрев: vite дособирает зависимости и перезагружает страницу
    await page.goto('/play.html?mute&modules=ai=stub'); // ИИ — заглушка: поднятые мечники племени 3 стоят, как отряды консоли у эталона (там ИИ их не трогал)
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await page.evaluate(async () => { for (const u of ['/src/view/province/index.ts', '/src/combat/index.ts', '/src/magic/index.ts']) await import(/* @vite-ignore */ u); });
    const n = navs;
    await page.waitForTimeout(5000);
    if (navs === n) break;
  }
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await clickAt(page, 421, 352, 'right'); // 25 на карте Realm
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov`), { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(1500);
}

test.skip(!existsSync(START), 'нет записи сцены t-hover (work/51-verify-tails-2/t)');

type Look = Awaited<ReturnType<typeof look>>;
type Pos = (m: { x: number; y: number }, v: { x: number; y: number }) => { x: number; y: number };

/** Курсор на каждого из `ms` (место — свежее, перед движением мыши): подсказка; в тумане — не его имя и щелчок не выделяет,
 *  на виду — имя его касты. Человек сдвинулся за время проверки — проверка не в счёт. Возвращает число засчитанных. */
async function probe(page: Page, ms: Look['men'], pos: Pos, view: string, rows: string[]): Promise<number> {
  let n = 0;
  for (const m0 of ms) {
    const l0 = await look(page), m = l0.men.find(x => x.index === m0.index);
    if (!m) continue;
    const p = pos(m, l0.view);
    if (!onMap(p)) continue;
    await moveTo(page, p.x, p.y);
    const l = await look(page), now = l.men.find(x => x.index === m.index);
    if (!now || now.x !== m.x || now.y !== m.y || now.sight !== m.sight) continue;
    const name = l.help?.id ?? 'null';
    rows.push(`${view} ${m.index} (${m.x},${m.y}) sight ${m.sight}: подсказка ${name}`);
    if (m.sight === 2) {
      expect(name, rows.at(-1)).not.toBe(m.key);
      await clickAt(page, p.x, p.y);
      expect((await look(page)).sel, rows.at(-1)).not.toContain(m.index);
    } else if (m.key) expect(name, rows.at(-1)).toBe(m.key);
    n++;
  }
  return n;
}


test('кр. 13: человек в тумане под курсором — не выбирается (подсказка, щелчок), на виду — подсказка его имени; ближний и дальний вид', async ({ page }, info) => {
  test.setTimeout(420_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadAndEnter(page, info);
  const rows: string[] = [];
  const fogged = (l: Look, pos: Pos) => l.men.filter(m => m.sight === 2 && onMap(pos(m, l.view)));
  const seen = (l: Look, pos: Pos) => l.men.filter(m => m.sight !== 2 && onMap(pos(m, l.view)));
  // жрец в лесу (обзор 3): часть чужих на виду, часть в тумане (как у эталона t-hover); ближний вид, затем дальний (F2)
  for (const [view, pos] of [['near', near], ['far', far]] as const) {
    if (view === 'far') { await page.keyboard.press('F2'); await page.waitForTimeout(1500); }
    const l = await look(page);
    expect(await probe(page, fogged(l, pos), pos, view, rows), `${view}: проверено в тумане`).toBeGreaterThan(0);
    expect(await probe(page, seen(l, pos), pos, view, rows), `${view}: проверено на виду`).toBeGreaterThan(0);
  }
  await page.locator('#screen').screenshot({ path: info.outputPath('hover-far.png') });
  console.log(rows.join('\n'));
  expect(errors).toEqual([]);
});
