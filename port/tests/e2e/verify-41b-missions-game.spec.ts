// Этап 41, кусок Б, критерий 11 — вводом на /play.html (мышь, как играет человек): успех миссий с наградами и стена М11.
// Состояния — b41/<сцена> (before.tsg эталона, port/states/battles/b41-*.json; снимает stages/41-verify-tails/src/b_oracle.py).
// Крючок theo — только чтение (экран, окно миссии, люди провинции, обработчик). node-двойник — tests/b41-missions.test.ts.
//  1) b41/b-m7: 5 у игрока после брифинга М7 → правый щелчок по 5 → окно s0 (Ok) → внутри здания-цели уже игрока → окно
//     успеха mission07_text_e0 (Ok) → Armoury открыта (globalTable[6] = 1) ✅ b-m7 эталона.
//  2) b41/b-m2: 26 → окно s0 (Ok) → окно успеха mission02_text_e0 → в 26 герой Garkuna (мечник-герой) с надетым Axe of Nature
//     (bonus 100, 2000, 45, 0), на земле Jaguar Killer в (205,253), Jaguar Lair открыт ✅ b-m2 эталона.
//  3) b41/b-m11w: копейщик с Symbol of Power у стены → вход в 2 → стена разрушена: М12 +0x3c = 1 ✅ b-m11w эталона (тайлы
//     стены на экране и проходимость после сноса меняются с куска Д — правки карты открытой провинции; их проверяет
//     verify-41d-wall-game.spec.ts, part-d-wall.md).
import { expect, test, type Page } from '@playwright/test';
import { measureLog, provinceFrame, settled, WALL_GUARD_MS } from './helpers/wait.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const OK = [463, 537] as const; // кнопка Ok окна миссии
// Этап 54: пределы исхода — кадр провинции с входа: прежние 400 опросов ≈ 2 мин × 12 кадров/с (тот же предел, что без нагрузки).
// Замер под нагрузкой (S54_FRAMES=1; stages/54-e2e-stable/out/part-b.md): исход на кадрах 27, 27, 14.
const F_M7 = 1440, F_M2 = 1440, F_M11W = 1440; // число: кадров провинции

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
type M = { index: number; tribe: number; caste: number; x: number; y: number; cur: number[]; doing: number; bonus: number[]; items: { type: number; flag: number }[]; mitem?: { item: { type: number } | null } };
type L = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
type T = { theo: { missionWins: { modal: boolean; info: { text: string } | null }; shell: { screen: string };
  game: { state: { save: { game: { missions: { missions: { flags: number[]; extra: number[] }[] }; realm: { provinces: { items: { owner: number; globalTable: number[]; men: L[] }[] } } } } } } } };
/** Экран, окно миссии, провинция i: владелец, таблица построек, герои и предметы на земле. */
const look = (page: Page, i: number) => page.evaluate(i => {
  const t = (window as never as T).theo, g = t.game.state.save.game, p = g.realm.provinces.items[i];
  const men = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : []));
  const live = (m: M) => m.cur[0] > 0 && m.doing !== 10 && m.doing !== 2; // число: призрак, мёртв
  return {
    screen: t.shell.screen, modal: t.missionWins.modal, text: t.missionWins.info?.text ?? null, owner: p.owner, unlock: p.globalTable.slice(0, 16), // число: байт таблицы
    heroes: men.filter(m => live(m) && m.tribe === 0 && m.caste >= 33 && m.caste <= 35).map(m => [m.caste, m.x, m.y, m.bonus, m.items.map(x => [x.type, x.flag])]), // число: касты героев
    ground: men.filter(m => live(m) && m.tribe === 9).map(m => [m.x, m.y, m.mitem?.item?.type ?? -1]), // число: племя предметов
    m12: g.missions.missions[11].extra[0] ?? 0, // число: М12
  };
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
  await settled(page); // этап 54: подписи слотов читаются из IndexedDB в очереди страницы — щелчок по пустому слоту пропадает
  await clickAt(page, 400, 156); // слот 1
  await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
}

type Look = Awaited<ReturnType<typeof look>>;
/** Правый щелчок по городу prov → провинция; окна миссии (s0 перед входом и внутри) — Ok, пока не `until` (окно итога
 *  не закрывается — его ждёт вызывающий). Возврат — ключи окон по порядку. Этап 54: исход миссии в провинции (бой, ходьба
 *  копейщика к стене) идёт кадрами провинции, поэтому предел — `frames` кадров провинции (было 400 опросов ≈ 2 мин настенных:
 *  под нагрузкой кадров в секунду меньше); вход (загрузка файлов, окна) кадров не тратит — его ограничивает страховка. */
async function enterUntil(page: Page, prov: number, town: readonly [number, number], until: (l: Look) => boolean, frames: number): Promise<string[]> {
  const seen: string[] = [];
  await clickAt(page, town[0], town[1], 'right');
  for (const t0 = Date.now(); Date.now() - t0 < WALL_GUARD_MS;) {
    const l = await look(page, prov), f = await provinceFrame(page);
    if (l.text && seen.at(-1) !== l.text) seen.push(l.text);
    if (l.screen === 'game' && until(l)) { measureLog(`вход в ${prov}: исход на кадре ${f} из ${frames}, ${((Date.now() - t0) / 1000).toFixed(1)} с`); return seen; }
    if (f > frames) break;
    if (l.modal && l.text) await clickAt(page, OK[0], OK[1]); else await page.waitForTimeout(300);
  }
  throw new Error(`не дождались: окна ${seen.join(', ')}`);
}
/** Окно итога открыто — кадр, Ok. */
async function closeOutcome(page: Page, prov: number, info: { attach: (n: string, o: { body: Buffer; contentType: string }) => Promise<void> }, name: string) {
  await page.waitForTimeout(1500);
  await info.attach(name, { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  for (let k = 0; k < 10 && (await look(page, prov)).modal; k++) await clickAt(page, OK[0], OK[1]);
}

test('кр. 11, b-m7: вход в 5 — успех М7, окно mission07_text_e0, Armoury открыта', async ({ page }, info) => {
  test.setTimeout(2 * WALL_GUARD_MS); // этап 54: страховка (исход — в кадрах провинции)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'b41/b-m7', info.outputPath('b-m7.tsg'));
  expect((await look(page, 5)).unlock[6]).toBe(0); // число: Armoury — таблица[6]
  const seen = await enterUntil(page, 5, [318, 200], l => /^mission07_text_e/.test(l.text ?? ''), F_M7); // число: город 5
  expect(seen[0]).toMatch(/^mission07_text_s/);
  await closeOutcome(page, 5, info, 'm7-outcome');
  const l = await look(page, 5);
  expect(l.unlock[6]).toBe(1); // ✅ b-m7: Armoury
  expect(l.owner).toBe(0);
  expect(errors).toEqual([]);
});

test('кр. 11, b-m2: вход в 26 — успех М2, герой Garkuna с надетым Axe of Nature, Jaguar Killer на земле', async ({ page }, info) => {
  test.setTimeout(2 * WALL_GUARD_MS); // этап 54: страховка (исход — в кадрах провинции)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'b41/b-m2', info.outputPath('b-m2.tsg'));
  await enterUntil(page, 26, [499, 357], l => /^mission02_text_e/.test(l.text ?? ''), F_M2); // число: город 26
  await closeOutcome(page, 26, info, 'm2-outcome');
  const l = await look(page, 26);
  expect(l.heroes).toEqual([[33, 194, 273, [100, 2000, 45, 0], [[15, 1]]]]); // число: ✅ b-m2 эталона (Axe of Nature 15 — надет)
  expect(l.ground).toContainEqual([205, 253, 30]); // число: Jaguar Killer ✅
  expect(l.unlock[8]).toBe(1); // число: Jaguar Lair ✅
  await page.waitForTimeout(800);
  await info.attach('m2-hero', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

test('кр. 11, b-m11w: копейщик с Symbol of Power у стены — вход в 2, стена разрушена (М12 +0x3c = 1)', async ({ page }, info) => {
  test.setTimeout(2 * WALL_GUARD_MS); // этап 54: страховка (исход — в кадрах провинции)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'b41/b-m11w', info.outputPath('b-m11w.tsg'));
  expect((await look(page, 2)).m12).toBe(0); // число: провинция 2
  const seen = await enterUntil(page, 2, [196, 139], l => l.m12 === 1, F_M11W); // число: город 2; ✅ b-m11w эталона — стена разрушена
  expect(seen[0]).toMatch(/^mission11_text_s/);
  await info.attach('m11-wall', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});
