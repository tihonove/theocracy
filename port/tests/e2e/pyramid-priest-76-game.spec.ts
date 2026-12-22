// Этап 76, замечание человека 45 (stages/76-pyramid-priest/out/research.md) — вводом на /play.html (мышь и клавиши, как играет
// человек), классика и веб-режим: «в построенную малую пирамиду не может зайти жрец её школы». Лаборатория: built/pp76-small-c
// (готовая Pyramc1, свободный жрец Солнца) → «сохранить .tsg» → /play.html: Load → слот 1 → Realm → правый щелчок по 25 →
// провинция; пирамида правее окна — стрелкой вправо; щелчок по пирамиде → «+» касты жреца в MIB → жрец назначен, дошёл и вошёл;
// «−» → вышел и снят. До правки этапа 76 «+» ничего не делал. Крючок theo — только чтение.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, focused, pointerSeen, pollFrames, ready, settled, slid, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25, SUN_PRIEST = 0; // число: Halls of Freedom; каста JudasPriest (Солнце)
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
/** «+» / «−» первого слота cVOBldMIB панели постройки в кадре 800 (боковая панель справа; классика — tests/pyramid-priest-76-game.test.ts:
 *  прямоугольники mib-198 (692, 269, 11 × 9) и mib-199 (692, 279)). */
const MIB_ADD = { x: 697, y: 273 }, MIB_SUB = { x: 697, y: 283 }; // число: центры кнопок
/** Точка следа пирамиды Pyramc1 от «центра клетки (x + 1, y + 1)» ближнего вида — середина основания её картинки (по кадру). */
const IN_FOOT = { x: -80, y: 150 }; // число: пиксели

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left', id?: string) {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  if (id) await focused(page, id); else await pointerSeen(page); // этап 91: нажатие берёт фокус, найденный в кадре
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
async function clickPic(page: Page, x: number, y: number) {
  const w = await canvasW(page);
  await clickPage(page, await framePt(page, x + (w - 800) / 2, y)); // число: картинка 800
}
/** Кнопка боковой панели (она у правого края кадра). */
async function clickPanel(page: Page, p: { x: number; y: number }, id: string) {
  const w = await canvasW(page);
  await clickPage(page, await framePt(page, p.x + w - 800, p.y), 'left', id); // число: кадр классики 800
}

type Look = { view: { x: number; y: number }; sel: number | null; pyr: { index: number; x: number; y: number; assigned: number };
  priest: { index: number; building: number; workBuilding: number } };
const look = (page: Page): Promise<Look> => page.evaluate(([home, caste]) => {
  type M = { index: number; caste: number; building: number; workBuilding?: number };
  type B = { index: number; x: number; y: number; pyramid?: unknown; assignedMen: number[] };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedBuilding: number | null } };
    game: { state: { save: { game: { realm: { provinces: { items: { buildings: B[]; men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[home], l = p.men[0];
  const b = p.buildings.find(x => x.pyramid)!;
  const m = [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles].find(x => x.caste === caste)!;
  return { view: { ...t.shell.prov.view }, sel: t.shell.prov.selectedBuilding, pyr: { index: b.index, x: b.x, y: b.y, assigned: b.assignedMen[caste] ?? 0 },
    priest: { index: m.index, building: m.building, workBuilding: m.workBuilding ?? -1 } };
}, [HOME, SUN_PRIEST] as const);
/** Точка кадра следа пирамиды: центр клетки (x + 1, y + 1) ближнего вида (окно карты с y = 30) + IN_FOOT. */
const pyrPoint = (s: Look) => ({ x: s.pyr.x * 96 + 48 - (s.pyr.y & 1 ? 48 : 0) + 96 - s.view.x + IN_FOOT.x, y: (s.pyr.y + 1) * 30 - s.view.y + 30 + IN_FOOT.y }); // число: клетка 96 × 30

/** Камера стоит: стрелки отпущены, скорости и остаток скольжения — ноль (классика — input.kv/mv, веб — ещё input.smooth). */
const still = (page: Page): Promise<boolean> => page.evaluate(() => {
  type V = { x: number; y: number }; type In = { arrows: boolean[]; kv: V; mv: V; smooth?: { kv: V; mv: V; glide: V } };
  const i = (window as never as { theo: { shell: { prov: { input?: In } | null } } }).theo.shell.prov?.input;
  return !i || (!i.arrows.some(Boolean) && [i.kv, i.mv, i.smooth?.kv, i.smooth?.mv, i.smooth?.glide].every(v => !v || (v.x === 0 && v.y === 0)));
});

async function loadAndEnter(page: Page, info: TestInfo, id: string, web: boolean) {
  await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  if (web) await page.setViewportSize(WEB);
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', web ? 'web' : 'classic');
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickPic(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickPic(page, 400, 156); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
  await clickPage(page, await framePoint(page, await realmPoint(page, PROV_AT.x, PROV_AT.y)), 'right');
  await ready(page, 'game', 90_000);
  await entered(page, HOME);
  await untilFrames(page, 12);
}

for (const web of [false, true]) {
  test(`замечание 45 (${web ? 'веб-режим' : 'классика'}): малая пирамида Солнца — «+» жреца: назначен и вошёл; «−» — вышел`, async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await loadAndEnter(page, info, 'pp76-small-c', web);
    const limit = (await canvasW(page)) - 300; // число: окно карты без боковой панели (≈ 224 px) с запасом
    // пирамида правее и ниже окна — стрелками, как человек
    for (const [key, axis, max] of [['ArrowRight', 'x', limit], ['ArrowDown', 'y', 480]] as const) { // число: низ окна карты с запасом
      if (pyrPoint(await look(page))[axis] <= max) continue;
      await page.keyboard.down(key);
      // этап 91: предел — кадры провинции, не секунды (камера идёт не быстрее вызовов rAF: под нагрузкой — медленнее часов)
      expect(await pollFrames(page, async () => pyrPoint(await look(page))[axis] < max - 100, v => v, { what: `пирамида в окне (${axis})`, frames: 720, interval: 50 }), `пирамида в окне (${axis})`).toBe(true); // число: в окне; 60 с при 12 к/с
      await page.keyboard.up(key);
      await untilFrames(page, 6);
    }
    let s = await look(page);
    // камера и страница встали: у камеры все скорости — ноль (не «два одинаковых чтения»: редкий rAF даёт их и на ходу), место
    // canvas на странице не меняется (стрелки прокручивают и документ — плавно)
    let last = '';
    await expect.poll(async () => { const v = JSON.stringify([(await look(page)).view, await page.locator('#screen').boundingBox()]); const same = v === last; last = v; return same && await still(page); }, { timeout: 60_000, intervals: [400] }).toBe(true); // число: мс
    s = await look(page);
    await clickPage(page, await framePt(page, pyrPoint(s).x, pyrPoint(s).y));
    // этап 86: ждём условий, а не фиксированного числа кадров. Щелчок по пирамиде выдвигает боковую панель (выезд 15 пикс. за
    // кадр провинции, ~11 кадров); прежние «3 кадра» успевали только за счёт настенных пауз clickPage (~0,5 с ≈ 6 кадров при
    // 12 к/с) — под нагрузкой «+» попадал в едущую панель и терялся (этап 84: 1 из 9). Теперь: выделена → панель доехала
    // (slid) → «+» → назначение опросом.
    await expect.poll(async () => (await look(page)).sel, { message: 'пирамида выделена', timeout: 60_000, intervals: [200] }).toBe(s.pyr.index);
    await slid(page);
    s = await look(page);
    expect([s.pyr.assigned, s.priest.workBuilding, s.priest.building]).toEqual([0, 0, 0]);
    await info.attach('1-panel', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    await clickPanel(page, MIB_ADD, 'mib-198');
    await expect.poll(async () => { const q = await look(page); return [q.pyr.assigned, q.priest.workBuilding]; }, { timeout: 60_000, intervals: [200] }).toEqual([1, s.pyr.index]); // до правки этапа 76: [0, -1]
    await expect.poll(async () => (await look(page)).priest.building, { timeout: 120_000, intervals: [500] }).toBe(s.pyr.index); // дошёл и вошёл
    await info.attach('2-inside', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    await clickPanel(page, MIB_SUB, 'mib-199');
    await expect.poll(async () => { const q = await look(page); return [q.pyr.assigned, q.priest.workBuilding, q.priest.building]; }, { timeout: 60_000, intervals: [500] }).toEqual([0, 0, 0]);
    expect(errors).toEqual([]);
  });
}
