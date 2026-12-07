// Этап 49, К3а (просьба валидатора этапа 47, stages/47-feedback-9/out/validation.md, «Режимы»): логово лам в ВЕБ-режиме
// (/play.html?web, окно 1920×1080 → кадр 1066×600; меню — картинка 800×600 по центру, провинция — во всю ширину; Realm — широкий
// (этап 57): точки Realm — через helpers/realm.ts, Pause верхней полосы — у левого края, карта — по центру).
// Тот же путь, что в классическом спеке feedback-47-game.spec.ts (без щелчков по карте провинции — её раскладка в веб-режиме
// другая): состояние built/fb47-* → .tsg → Load → Realm → пуск/пауза → вход правым щелчком по 25.
// 1) fb47-lair-driver9: десятая лама — снаружи, в отряде погонщика; полный погонщик в Realm сидит в логове, при входе игрока —
//    выходит отрядом с ламами, снят с работы (как ✅ эталон b1, классический спек, тест 3).
// 2) fb47-lair-slaves10: рабы в логове учатся — через LAMADRIVER_LEARN_IN_DAYS суток погонщик снаружи, назначен логову;
//    вход — погонщик идёт в логово (how-to-run этапа 47, п. 5).
// Ожидания — по состоянию игры (сутки Realm, место людей, кадры провинции — tests/e2e/helpers/wait.ts), настенные пределы —
// страховка. Состояние читается крючком theo (только чтение); ввод — мышь и клавиши. Проект `dev` playwright.config.ts
// (сервер с VITE_PLAY_MODE=classic — веб-режим задан адресом явно, как scroll-web-game.spec.ts).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, pollFrames, ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25, LAIR = 629; // число: Halls of Freedom; логово (как у эталона x21a)
const SLAVE = 25, LAMA = 28, DRIVER = 30; // число: касты
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm (картинка 800×600)
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const WINDOW = { width: 1920, height: 1080 }, FRAME_W = 1066; // число: окно и ширина кадра веб-режима (этап 53, design.md §1)
const GUARD = 300_000; // число: страховка по настенным часам, мс (ждём сутки Realm и кадры провинции)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
/** Точка картинки 800×600 (меню, Realm — по центру кадра W×600) → точка страницы. */
async function pt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + (w - 800) / 2 + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: картинка 800, высота 600
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  await clickPage(page, await pt(page, x, y), button);
}
/** Точка картинки Realm 800×600 — в текущем режиме Realm (широкий: полосы разрезаны, этап 57). */
async function clickRealm(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  await clickPage(page, await framePoint(page, await realmPoint(page, x, y)), button);
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
type Look = {
  screen: string; day: number; inside: number; birthTimer: number; as: Record<number, number>;
  men: { index: number; caste: number; building: number; leader: number; work: number }[];
};
/** Логово и его люди (касты 25/28/30 и все, кто при логове): только чтение. */
const look = (page: Page): Promise<Look> => page.evaluate(([home, lair, keep]) => {
  const t = (window as never as { theo: { shell: { screen: string }; game: { state: { save: { game: { realm: { day: number; provinces: { items: never[] } } } } } } } }).theo;
  const p = t.game.state.save.game.realm.provinces.items[home] as { buildings: { index: number; menInside: number; assignedMen: number[]; birthTimer: number }[];
    men: { groups: { leader: Record<string, number>; members: Record<string, number>[] }[]; singles: Record<string, number>[] }[] };
  const b = p.buildings.find(x => x.index === lair)!;
  const as: Record<number, number> = {};
  b.assignedMen.forEach((v, c) => { if (v) as[c] = v; });
  const men: Look['men'] = [];
  const put = (m: Record<string, number>, leader: number) => {
    if (!(keep as readonly number[]).includes(m.caste) && m.workBuilding !== lair && m.building !== lair) return;
    men.push({ index: m.index, caste: m.caste, building: m.building, leader, work: m.workBuilding ?? 0 });
  };
  const l = p.men[0];
  for (const m of l.singles) put(m, 0);
  for (const g of l.groups) { put(g.leader, 0); for (const m of g.members) put(m, g.leader.index); }
  return { screen: t.shell.screen, day: t.game.state.save.game.realm.day, inside: b.menInside, birthTimer: b.birthTimer, as, men };
}, [HOME, LAIR, [SLAVE, LAMA, DRIVER]] as const);

async function loadToRealm(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=built/${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.setViewportSize(WINDOW);
  await page.goto('/play.html?web&mute');
  await ready(page, 'menu');
  await expect(page.locator('#state')).toHaveAttribute('data-mode', 'web');
  await expect(page.locator('#state')).toHaveAttribute('data-frame-w', String(FRAME_W));
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await ready(page, 'load', 30_000);
  await clickAt(page, 400, 156); // слот 1
  await ready(page, 'realm', 30_000);
  await settled(page);
}
async function enter(page: Page) {
  await clickRealm(page, PROV_AT.x, PROV_AT.y, 'right');
  await ready(page, 'game', GUARD);
  await entered(page, HOME, GUARD);
  // провинция веб-режима — во всю ширину кадра
  await expect.poll(() => page.evaluate(() => (window as never as { theo: { shell: { prov: { fw?: number } | null } } }).theo.shell.prov?.fw)).toBe(FRAME_W);
}
async function toRealm(page: Page) {
  await page.keyboard.press('Escape');
  await ready(page, 'realm', 30_000);
}
const locked = (page: Page) => page.evaluate(() => (window as never as { theo: { game: { state: { timer: { locks: number } } } } }).theo.game.state.timer.locks !== 0);
/** Пуск времени Realm клавишей m, до условия по состоянию; затем пауза кнопкой Pause. */
async function runUntil(page: Page, ok: (l: Look) => boolean): Promise<Look> {
  const p = await pt(page, 760, 300); await page.mouse.move(p.x, p.y); // число: курсор в сторону
  await page.keyboard.press('m'); // шкала 100 (FUN_081f9390: снимает паузу)
  await expect.poll(() => locked(page)).toBe(false);
  await expect.poll(async () => ok(await look(page)), { timeout: GUARD, intervals: [100] }).toBe(true);
  await clickRealm(page, PAUSE.x, PAUSE.y); // пауза
  await expect.poll(() => locked(page)).toBe(true);
  return look(page);
}
const errorsOf = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

test('веб-режим, логово: 10 из 10 — десятая лама снаружи; полный погонщик при входе выходит с отрядом', async ({ page }, info) => {
  test.setTimeout(900_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb47-lair-driver9');
  const a0 = await look(page);
  const drv = a0.men.find(m => m.caste === DRIVER)!;
  expect([a0.inside, a0.men.filter(m => m.caste === LAMA && m.building === LAIR).length]).toEqual([10, 9]); // число: мест логова, лам
  const a = await runUntil(page, l => l.men.filter(m => m.caste === LAMA).length === 10); // число: LAMADRIVER_INFERIORS
  expect(a.men.filter(m => m.caste === LAMA && m.building !== LAIR).map(m => m.leader)).toEqual([drv.index]); // десятая — снаружи, в его отряде
  const until = a.day + Math.ceil(a.birthTimer / 86_400) + 1; // число: секунд в сутках
  const b = await runUntil(page, l => l.day >= until);
  expect(b.men.filter(m => m.caste === LAMA).length).toBe(10); // число: LAMADRIVER_INFERIORS — полный, лам не прибавилось
  expect(b.men.find(m => m.index === drv.index)!.building).toBe(LAIR); // в Realm он внутри
  await enter(page);
  // первый кадр: приказ «выйти» исполнен — вышел, снят с работы; ламы — за ним (✅ эталон b1, фаза 4)
  const out = await pollFrames(page, async () => { const l = await look(page); const d = l.men.find(m => m.index === drv.index);
    return [d?.building ?? -1, d?.work ?? -1, l.men.filter(m => m.caste === LAMA && m.building === LAIR).length]; },
  v => v[0] === 0 && v[1] === 0 && v[2] === 0, { what: 'полный погонщик вышел с ламами', frames: 24, wallMs: GUARD }); // число: кадров (2 с игры)
  expect(out).toEqual([0, 0, 0]);
  const squad = (await look(page)).men.filter(m => m.caste === LAMA);
  expect(squad.length).toBe(10); // число: LAMADRIVER_INFERIORS
  expect(squad.every(m => m.leader === drv.index)).toBe(true); // отряд с ламами на карте
  await info.attach('web-full-squad-out', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('веб-режим, логово: рабы внутри учатся — погонщик снаружи, назначен; вход — идёт в логово', async ({ page }, info) => {
  test.setTimeout(900_000);
  const errors = errorsOf(page);
  await loadToRealm(page, info, 'fb47-lair-slaves10');
  const a0 = await look(page);
  expect([a0.inside, a0.men.filter(m => m.caste === SLAVE && m.building === LAIR).length, a0.as[SLAVE]]).toEqual([10, 10, 10]); // число: рабов в логове
  const a = await runUntil(page, l => l.men.some(m => m.caste === DRIVER));
  expect(a.day - a0.day).toBeGreaterThanOrEqual(120); // число: LAMADRIVER_LEARN_IN_DAYS (selap)
  const drv = a.men.filter(m => m.caste === DRIVER);
  expect(drv.map(m => [m.building, m.work])).toEqual(drv.map(() => [0, LAIR])); // снаружи, назначен логову (✅ x21a)
  expect(a.as[DRIVER]).toBe(drv.length);
  await enter(page);
  const ids = drv.map(m => m.index);
  const inside = await pollFrames(page, async () => (await look(page)).men.filter(m => ids.includes(m.index) && m.building === LAIR).length,
    n => n === ids.length, { what: 'погонщики дошли до логова', frames: 1200, wallMs: GUARD }); // число: кадров (100 с игры)
  expect(inside).toBe(ids.length);
  await info.attach('web-driver-in', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
