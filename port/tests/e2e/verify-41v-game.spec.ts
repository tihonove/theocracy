// Этап 41, кусок В (критерии 12а, 13) — вводом на /play.html (мышь и клавиши, как играет человек). Крючок theo — только чтение.
// Сохранения — start.tsg сцен эталона куска (work/41-verify-tails/v/spells, v_oracle.py; нет — пропуск), правки — кодеком
// порта в node (подмостки, не правка порта):
//  1) v41-jag-follow: Load → 25 → щелчок по верховному жрецу Природы, PageDown (Nature6) → 12 ягуаров; правый щелчок по
//     земле на 16+ клеток выше — жрец уходит, ягуары идут следом (FollowMaster), племя 0.
//  2) v41-jag-wild + жрец Солнца врага (испанцы, племя 6), hp нашего жреца 110, врага 300: Nature6 на кадре провинции ≥ 115 →
//     ягуары; ИИ ведёт жреца врага, его третий Sun1 (кадр ~340) убивает нашего — ягуары дичают (племя 8). Почему так — ниже.
//  3) v41-squad-sun4 + жрец Солнца (из старта sun этапа 9) у отряда этапа 8: щелчок по жрецу, End (Sun4), правый щелчок по
//     подчинённому — цель → командир №280, ATT +25 всему отряду (как у эталона).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { loadGame, saveGame } from '../../src/core/index.ts';
import { pollFrames, settled, slid, untilFrame, untilFrames, WALL_GUARD_MS } from './helpers/wait.ts';

const WORK = process.env.THEO_WORK ?? join(homedir(), 'workspace/theocracy/work');
const SPELLS = join(WORK, '41-verify-tails/v/spells');
const SUN9 = join(WORK, '9-magic/spells/setup/sun/start.tsg');
const W = 'window';
/** Тайм-аут теста — страховка от зависания (ожидания — в кадрах провинции, helpers/wait.ts). */
const TEST_MS = 2 * WALL_GUARD_MS;
const WIN_Y = 30; // число: окно карты провинции — с y = 30
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(80);
  await page.mouse.down({ button }); await page.waitForTimeout(60);
  await page.mouse.up({ button }); await page.waitForTimeout(150);
}
type M = { index: number; tribe: number; caste: number; x: number; y: number; cur: number[]; doing: number; bonus: number[] };
/** Люди 25 (живые, на карте), вид, выделенные, заклинания провинции. */
const look = (page: Page) => ev<{ men: M[]; view: { x: number; y: number }; sel: number[]; spells: { no: number; caster: number; target: number }[] }>(page,
  `(() => { const t = (${W}).theo, p = t.game.state.save.game.realm.provinces.items[25];
    const men = p.men.flatMap(l => l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : [])
      .filter(m => m.cur[0] > 0 && m.doing !== 10 && m.doing !== 2 && m.building === 0)
      .map(m => ({ index: m.index, tribe: m.tribe, caste: m.casteField, x: m.x, y: m.y, cur: m.cur, doing: m.doing, bonus: m.bonus }));
    return { men, view: t.shell.prov ? t.shell.prov.view : { x: 0, y: 0 }, sel: t.shell.prov ? t.shell.prov.selectedMen : [],
      spells: (p.magic?.spells ?? []).map(s => ({ no: s.no, caster: s.caster, target: s.target })) }; })()`);
/** Экран у ступней человека (ближний вид) и центр клетки. */
const manPt = (m: { x: number; y: number }, v: { x: number; y: number }) => ({ x: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - v.x, y: m.y * 10 - v.y + WIN_Y - 12 });
const cellPt = (x: number, y: number, v: { x: number; y: number }) => ({ x: x * 32 - (y & 1 ? 16 : 0) + 16 - v.x, y: y * 10 - v.y + WIN_Y });
const JAGUAR = 2, PRIEST = 280, WILD = 8; // число: каста ягуара, номер жреца стартов этапа 9, племя диких
// Этап 54: пределы ожиданий — в кадрах провинции (исход сцен — функция кадров, не часов): прежний предел в секундах × 12 кадров/с
// (PROVINCE_FRAME_US — 83 333 мкс), то есть тот же, что был без нагрузки. Замер под нагрузкой (S54_FRAMES=1; part-b.md) — в скобках.
const F_PRIEST_GONE = 360, F_JAG_FOLLOW = 1080; // число: 30 с, 90 с (замер 112, 90 кадров)
const F_DEATH = 1800, F_WILD = 240; // число: 150 с, 20 с (замер 29 и 2 кадра; гибель — кадр ~338 сцены)
const F_SUN4_TARGET = 240, F_SUN4_ATT = 720; // число: 20 с, 60 с (замер 0 и 74 кадра)

async function loadAndEnter(page: Page, info: TestInfo, name: string, bytes: Uint8Array) {
  const file = info.outputPath(`${name}.tsg`);
  writeFileSync(file, bytes);
  // прогрев: vite дособирает зависимости и перезагружает страницу — ждём, пока 5 с подряд без перезагрузки
  let navs = 0;
  page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
  for (let k = 0; k < 6; k++) {
    await page.goto('/play.html?mute');
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await page.evaluate(async () => { for (const u of ['/src/view/province/index.ts', '/src/combat/index.ts', '/src/magic/index.ts']) await import(/* @vite-ignore */ u); });
    const n = navs;
    await page.waitForTimeout(5000);
    if (navs === n) break;
  }
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов читаются из IndexedDB в очереди страницы — щелчок по пустому слоту пропадает
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await clickAt(page, 421, 352, 'right'); // 25 на карте Realm
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'game', { timeout: 90_000 });
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov`), { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(1500);
}
/** Боковая панель (пробел — как у этапа 8): горячие клавиши заклинаний — у кнопок её панели жреца. */
async function sidePanel(page: Page) {
  if (await ev<boolean>(page, `!!(${W}).theo.shell.prov.panels.side.open`)) return;
  await page.keyboard.press('Space');
  await slid(page); // этап 54: выезд — 11 кадров провинции (src/app/side-slide.ts), а не 1500 мс
}
async function selectMan(page: Page, idx: number) {
  for (const [dx, dy] of [[0, 0], [0, -8], [0, 4], [-4, -14]]) {
    const l = await look(page);
    const m = l.men.find(x => x.index === idx)!;
    const p = manPt(m, l.view);
    await clickAt(page, p.x + dx, p.y + dy);
    if ((await look(page)).sel.includes(idx)) return;
  }
  throw new Error(`не выделился ${idx}`);
}
/** Кадр провинции (cProvince::Do с входа), вне провинции — −1. */
const frameOf = (page: Page) => ev<number>(page, `(() => { const s = (${W}).theo.game.state.screen; return s.kind === 'province' ? s.frames : -1; })()`);
/** Nature6 жрецом №280. `atFrame` — не раньше этого кадра провинции (исход сцены jag-wild зависит от кадра каста, не от часов);
 *  возвращает и кадр нажатия. */
async function castNature6(page: Page, atFrame = 0): Promise<M[] & { pressedAt?: number }> {
  await selectMan(page, PRIEST);
  await sidePanel(page);
  // этап 54: ожидания — в кадрах провинции (часы страницы — rAF, под нагрузкой кадров в секунду меньше; helpers/wait.ts)
  if (atFrame) expect(await untilFrame(page, atFrame)).toBeGreaterThanOrEqual(atFrame);
  let pressedAt: number | undefined;
  for (let k = 0; k < 5 && !(await look(page)).spells.some(x => x.no === 24); k++) { // число: Nature6
    pressedAt ??= await frameOf(page);
    await page.keyboard.press('PageDown'); // кнопка 5 жреца — Nature6 (верховный)
    await untilFrames(page, 18); // число: прежние 1500 мс = 18 кадров провинции при 12 к/с (каст — в начале следующего кадра, труба)
  }
  // ягуары — через 163 кадра после каста (stages/51-verify-tails-2/out/part-fix-e2e.md, «Доводка 2»)
  expect(await pollFrames(page, async () => (await look(page)).men.filter(m => m.caste === JAGUAR && m.tribe === 0).length, n => n > 6,
    { what: 'ягуары Nature6 (> 6)', frames: 720 })).toBeGreaterThan(6); // число: 60 с × 12 (замер 164 кадра)
  await page.waitForTimeout(1000);
  return Object.assign((await look(page)).men.filter(m => m.caste === JAGUAR), { pressedAt });
}
const pageErrors = (page: Page) => {
  const e: string[] = [];
  page.on('pageerror', x => e.push(String(x)));
  return e;
};
const scene = (n: string) => join(SPELLS, n, 'start.tsg');

test.skip(!existsSync(scene('v41-jag-follow')), 'нет записей куска В (work/41-verify-tails/v)');

test('кр. 12а: жрец уходит — ягуары Nature6 идут следом (племя 0)', async ({ page }, info) => {
  test.setTimeout(TEST_MS);
  const errors = pageErrors(page);
  await loadAndEnter(page, info, 'jag-follow', new Uint8Array(readFileSync(scene('v41-jag-follow'))));
  const j0 = await castNature6(page);
  const y0 = j0.reduce((a, m) => a + m.y, 0) / j0.length;
  const l = await look(page);
  const pr = l.men.find(m => m.index === PRIEST)!;
  const to = cellPt(pr.x, pr.y - 36, l.view); // число: 36 строк = 18 клеток (FUN_080add00) > JAGUARMAXDISTANCE
  expect(to.y).toBeGreaterThan(WIN_Y + 10);
  await selectMan(page, PRIEST);
  await clickAt(page, to.x, to.y, 'right');
  expect(await pollFrames(page, async () => (await look(page)).men.find(m => m.index === PRIEST)!.y, y => y < pr.y - 20,
    { what: 'жрец ушёл на 20 строк', frames: F_PRIEST_GONE })).toBeLessThan(pr.y - 20);
  const meanY = async () => { const j = (await look(page)).men.filter(m => m.caste === JAGUAR); return j.reduce((a, m) => a + m.y, 0) / j.length; };
  expect(await pollFrames(page, meanY, y => y < y0 - 10, { what: 'ягуары за жрецом', frames: F_JAG_FOLLOW })).toBeLessThan(y0 - 10); // ягуары сместились вслед за жрецом
  const j1 = (await look(page)).men.filter(m => m.caste === JAGUAR);
  expect(j1.every(m => m.tribe === 0)).toBe(true);
  await page.locator('#screen').screenshot({ path: info.outputPath('jag-follow.png') });
  expect(errors).toEqual([]);
});

test('кр. 12а: жрец погиб — ягуары дичают (племя 8)', async ({ page }, info) => {
  test.setTimeout(TEST_MS);
  test.skip(!existsSync(SUN9), 'нет старта sun этапа 9');
  const errors = pageErrors(page);
  const s = loadGame(new Uint8Array(readFileSync(scene('v41-jag-wild'))));
  const sun = loadGame(new Uint8Array(readFileSync(SUN9)));
  const FOE = 1999, SPAIN = 6; // число: свободный номер; племя испанцев
  // Подмостки. Исход — функция кадра провинции, на котором пришёл каст (тот же ввод в тот же кадр — тот же бой; кадр ввода от
  // настенных часов не зависит только так), разбор — stages/51-verify-tails-2/out/part-fix-e2e.md, «Доводка 2»:
  //  • враг — испанцы: одинокий жрец племени 1 сдавался (cProvince::Do шаг 16, combat/battle.ts surrenderLoser: 12 ягуаров —
  //    перевес R ≥ 20 у «сильного» врага), как только ягуары появлялись раньше гибели нашего жреца; испанцы не сдаются;
  //  • Sun1 жреца ИИ (45 hp за удар) идёт по своему таймеру с кадра входа: ~162, ~246, ~338; hp 110 — гибель от третьего;
  //  • ягуары появляются через 163 кадра после каста и убивают врага (hp 300 — STAT_CAP) за ~80…100 кадров: каст на кадре
  //    101…177 — ягуары есть до гибели жреца, враг жив, все 12 дичают (сеанс порта в node, каждый кадр каста 100…180); нажатие
  //    не раньше кадра 115 (каст — в следующем кадре), не позже 170.
  const CAST_AT = 115, CAST_MAX = 170; // число: окно кадра нажатия (см. выше)
  {
    const p = s.save.game.realm.provinces.items[25]; // число: провинция 25
    const pr = p.men[0].singles.find(m => m.index === PRIEST)!;
    pr.cur[0] = 110; // число: hp — гибель от третьего Sun1
    const e = Object.assign(structuredClone(sun.save.game.realm.provinces.items[25].men[0].singles.find(m => m.index === PRIEST)!),
      { index: FOE, tribe: SPAIN, x: pr.x, y: pr.y - 72 }); // число: 72 строки — 36 клеток (ИИ при входе ставит его сам)
    e.unk1a0 = ((e.unk1a0 & 0xffff0000) | (1 << SPAIN)) >>> 0; // бит племени
    e.bonus[0] = e.cur[0] = e.max[0] = 300; // число: hp 300 (STAT_CAP; max пересчитывается при входе — без прибавки было бы 90)
    (p.men[SPAIN] ??= { groups: [], singles: [] }).singles.push(e);
  }
  await loadAndEnter(page, info, 'jag-wild', saveGame(s));
  const { pressedAt } = await castNature6(page, CAST_AT);
  console.log(`pressedAt ${pressedAt}`);
  expect(pressedAt, 'кадр каста Nature6 вне окна сцены').toBeLessThanOrEqual(CAST_MAX);
  expect(await pollFrames(page, async () => (await look(page)).men.some(m => m.index === PRIEST), v => v === false,
    { what: 'жрец погиб', frames: F_DEATH })).toBe(false); // жрец погиб: ИИ ведёт своего жреца, его Sun1 бьёт нашего
  expect((await look(page)).men.some(m => m.index === FOE && m.tribe !== SPAIN)).toBe(false); // враг не сдался (не перешёл к игроку)
  expect(await pollFrames(page, async () => (await look(page)).men.filter(m => m.caste === JAGUAR && m.tribe === WILD).length, n => n > 0,
    { what: 'первый дикий ягуар', frames: F_WILD })).toBeGreaterThan(0);
  // каждый дичает на конце своего цикла анимации (FollowMaster — после анимации), не разом ✅ v41-jag-wild (кадры 478…481)
  expect(await pollFrames(page, async () => (await look(page)).men.filter(m => m.caste === JAGUAR && m.tribe !== WILD).length, n => n === 0,
    { what: 'все ягуары дикие', frames: F_WILD })).toBe(0);
  await page.locator('#screen').screenshot({ path: info.outputPath('jag-wild.png') });
  expect(errors).toEqual([]);
});

test('кр. 13: Sun4 на подчинённого отряда — цель командир, ATT +25 всему отряду', async ({ page }, info) => {
  test.setTimeout(TEST_MS);
  test.skip(!existsSync(SUN9) || !existsSync(scene('v41-squad-sun4')), 'нет старта sun этапа 9');
  const errors = pageErrors(page);
  const s = loadGame(new Uint8Array(readFileSync(scene('v41-squad-sun4'))));
  const sun = loadGame(new Uint8Array(readFileSync(SUN9)));
  const PR = 298; // число: номер жреца (как у консоли эталона в сцене)
  { // подмостки: жрец Солнца №280 старта sun этапа 9 → №298 у отряда (клетка жреца консоли сцены эталона: (122, 238))
    const pr = sun.save.game.realm.provinces.items[25].men[0].singles.find(m => m.index === PRIEST)!;
    const l0 = s.save.game.realm.provinces.items[25].men[0];
    const used = l0.singles.findIndex(m => m.index === PR);
    if (used >= 0) l0.singles.splice(used, 1);
    l0.singles.push(Object.assign(structuredClone(pr), { index: PR, x: 122, y: 238 })); // число: клетка
  }
  await loadAndEnter(page, info, 'squad-sun4', saveGame(s));
  const before = await look(page);
  const squad = before.men.filter(m => m.tribe === 0 && [280, 281, 284, 285, 286, 287].includes(m.index)); // число: командир и 5 мечников этапа 8
  expect(squad.length).toBe(6);
  await selectMan(page, PR);
  await sidePanel(page);
  await page.keyboard.press('End'); // кнопка 3 — Sun4
  const tgt = squad.find(m => m.index === 281)!;
  for (const [dx, dy] of [[0, 0], [0, -8], [0, 4]]) {
    const l = await look(page);
    const p = manPt(l.men.find(m => m.index === tgt.index)!, l.view);
    await clickAt(page, p.x + dx, p.y + dy, 'right');
    if ((await look(page)).spells.some(x => x.no === 4)) break; // число: Sun4
    await untilFrames(page, 6); // число: прежние 500 мс = 6 кадров провинции (приказ — трубой, в начале следующего кадра)
    if ((await look(page)).spells.some(x => x.no === 4)) break;
    await page.keyboard.press('End');
  }
  expect(await pollFrames(page, async () => (await look(page)).spells.find(x => x.no === 4)?.target, t => t === 280,
    { what: 'цель Sun4', frames: F_SUN4_TARGET })).toBe(280); // ✅ эталон: цель → командир
  expect(await pollFrames(page, async () => (await look(page)).men.filter(m => squad.some(q => q.index === m.index) && m.bonus[2] === 25).length, n => n === 6,
    { what: 'ATT +25 отряду', frames: F_SUN4_ATT })).toBe(6); // число: ATT +25 (Sun4_ModifyAttack)
  await page.locator('#screen').screenshot({ path: info.outputPath('squad-sun4.png') });
  expect(errors).toEqual([]);
});
