// Этап 101, замечание 61 (stages/101-artifact-drop/out/research.md): «лучники подобрали артефакты после боя и не могут их скинуть» —
// путь человека на /play.html мышью, классика и веб-режим. Лаборатория built/fb101-archer-loot (новая партия, у лучника 791 на земле
// лук 35 и топор 15 — как после боя) → «сохранить .tsg» → /play.html: Load → слот 1 → Realm → правый щелчок по 25; щелчок по
// лучнику — выделен; правый щелчок по луку — подобрал (надет), по топору — подобрал (несёт: лучнику не по касте); щелчок по кнопке
// предмета 1 панели одного — топор на земле; по кнопке 0 — лук на земле, у лучника пусто. Крючок theo — только чтение.
import type { TestInfo } from '@playwright/test';
import { expect, test, type Page } from '@playwright/test';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const HOME = 25, ARCHER = 791; // число: провинция; лучник новой партии
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
// число: кнопки предметов: боковая панель (0x280, 0x1e) + cVOSelectedMan (0, 0x89) + cVOMagicItemPanel (0x16, 0xcf) + рамка (0x46·k, 0) + кнопка (3, 3) 44×39 — середина
const ITEM_BTN = [{ x: 687, y: 396 }, { x: 757, y: 396 }];

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await framePt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
async function clickPic(page: Page, x: number, y: number) { const w = await canvasW(page); await clickAt(page, x + (w - 800) / 2, y); } // число: картинка 800

type Obj = { sx: number; sy: number; type: number };
type Seen = { fw: number; panel: boolean; sel: number[]; man: { sx: number; sy: number; items: [number, number][] } | null; ground: Obj[] };
/** Лучник (место в кадре: клетка 32×20, окно карты с y = 30), его предметы, предметы на земле (cMitemObj: племя 9, каста 5). */
const see = (page: Page): Promise<Seen> => page.evaluate(([home, idx]) => {
  type M = { index: number; x: number; y: number; caste: number; doing: number; building: number; items: { type: number; flag: number }[]; mitem?: { item: { type: number } | null } };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; panel: boolean; selectedMen: number[] } };
    game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } };
    render(): { width: number } } }).theo;
  const pr = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[home];
  const at = (m: M) => ({ sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y }); // число: клетка 32×20, окно с y = 30
  const m = (p.men[0]?.singles ?? []).concat((p.men[0]?.groups ?? []).flatMap(g => [g.leader, ...g.members])).find(x => x.index === idx && x.building === 0);
  const ground = (p.men[9]?.singles ?? []).filter(o => o.caste === 5 && o.doing !== 10 && o.mitem?.item).map(o => ({ ...at(o), type: o.mitem!.item!.type })); // число: племя, каста cMitemObj, призрак
  return { fw: t.render().width, panel: pr.panel, sel: [...pr.selectedMen], man: m ? { ...at(m), items: m.items.map(i => [i.type, i.flag] as [number, number]) } : null, ground };
}, [HOME, ARCHER] as const);

let tsg: string | null = null;
async function lootFile(page: Page, info: TestInfo): Promise<string> {
  if (tsg) return tsg;
  await page.goto(`/?view=play&state=built/fb101-archer-loot&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb101-archer-loot', { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const f = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(f);
  return (tsg = f);
}

for (const web of [false, true]) {
  test(`${web ? 'веб-режим' : 'классика'}: лучник подбирает лук и топор, бросает оба кнопками предметов панели`, async ({ page }, info) => {
    const file = await lootFile(page, info);
    if (web) await page.setViewportSize(WEB);
    await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
    await ready(page, 'menu');
    await page.locator('#open-tsg').setInputFiles(file);
    await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
    await clickPic(page, 43, 291); // Load
    await ready(page, 'load', 30_000);
    await clickPic(page, 400, 156); // слот 1
    await ready(page, 'realm', 30_000);
    await settled(page);
    const r = await framePoint(page, await realmPoint(page, PROV_AT.x, PROV_AT.y));
    await page.mouse.move(r.x, r.y); await page.waitForTimeout(150); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); // число: мс
    await entered(page, HOME);
    await untilFrames(page, 6);
    if (!(await see(page)).panel) { await page.keyboard.press('Space'); await page.waitForTimeout(1500); } // число: мс — выезд панели
    const s0 = await see(page);
    expect(s0.ground.map(o => o.type).sort((a, b) => a - b)).toEqual([15, 35]); // число: топор, лук
    for (let i = 0; i < 6 && (await see(page)).sel.join() !== String(ARCHER); i++) { // число: попыток
      const s = await see(page);
      await clickAt(page, s.man!.sx, s.man!.sy - 15 - i * 2); // число: тело — выше ног
      await page.waitForTimeout(300); // число: мс
    }
    expect((await see(page)).sel).toEqual([ARCHER]);
    for (const type of [35, 15]) { // число: лук, затем топор
      const o = (await see(page)).ground.find(g => g.type === type)!;
      await clickAt(page, o.sx, o.sy - 8, 'right'); // число: предмет — чуть выше клетки
      await expect.poll(async () => (await see(page)).man!.items.map(i => i[0]), { timeout: 30_000 }).toContain(type);
    }
    expect((await see(page)).man!.items).toEqual([[35, 1], [15, 0]]); // лук надет, топор лучнику не по касте — несёт
    const dx = (await see(page)).fw - 800; // число: кадр оригинала — боковая панель у правого края
    await clickAt(page, ITEM_BTN[1]!.x + dx, ITEM_BTN[1]!.y);
    await expect.poll(async () => (await see(page)).man!.items).toEqual([[35, 1]]);
    await clickAt(page, ITEM_BTN[0]!.x + dx, ITEM_BTN[0]!.y);
    await expect.poll(async () => (await see(page)).man!.items).toEqual([]);
    expect((await see(page)).ground.map(o => o.type).sort((a, b) => a - b)).toEqual([15, 35]); // число: снова на земле
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game');
  });
}
