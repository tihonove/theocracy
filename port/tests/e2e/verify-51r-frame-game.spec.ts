// Этап 51, кусок Р, критерий 9 — вводом на /play.html (мышь, как играет человек): вход в провинцию миссии, держащей бой, —
// без рамки края мира (FUN_081d7e40: MissionList_AnyKeepsBattle → hostilesPresent → edgeMargin = 0), люди стоят в бывшей рамке.
// Состояния — r51/<сцена>-frame (before.tsg эталона сцен этапа 41). Крючок theo — только чтение. node-двойник — tests/r51-frame.test.ts.
//  1) r51/b-m8-frame: правый щелчок по 11 → окно s0 (Ok) → внутри: misi008 — 60 из 60 живы и на карте, из них в левой/верхней
//     полосе «рамки» 16 (x < 51 или y < 102) — как у эталона (38 из 60 в снимке кадра 17); край мира без рамки.
//  2) r51/b-m7-frame: правый щелчок по 5 → внутри: свои №32 в (41,192) и №149 в (201,80) — клетки эталона (у порта до
//     этапа 51 — сдвинуты из рамки, (50,184)).
import { expect, test, type Page } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const OK = [463, 537] as const; // кнопка Ok окна миссии
const TOWN11 = [226, 253] as const, TOWN5 = [318, 200] as const; // число: города 11 и 5 на карте Realm (поля креста + (0, 23))
const FRAME_X = 51, FRAME_Y = 102; // число: рамка FUN_08077f70(16, 16) — 17 клеток карты = 51 клетка людей по x, 34 строки = 102 по y

async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const b = (await page.locator('#screen').boundingBox())!;
  await page.mouse.move(b.x + (x + 0.5) * b.width / 800, b.y + (y + 0.5) * b.height / 600); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
type M = { index: number; tribe: number; caste: number; x: number; y: number; cur: number[]; doing: number };
type L = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
type T = { theo: { missionWins: { modal: boolean; info: { text: string } | null }; shell: { screen: string };
  game: { state: { edgeFramed?: boolean; screen: { kind: string; province?: number; frames?: number }; save: { game: { realm: { provinces: { items: { men: L[] }[] } } } } } } } };
const look = (page: Page, i: number) => page.evaluate(i => {
  const t = (window as never as T).theo, p = t.game.state.save.game.realm.provinces.items[i];
  const men = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : []));
  const live = (m: M) => m.cur[0] > 0 && m.doing !== 10 && m.doing !== 2; // число: призрак, мёртв
  const sc = t.game.state.screen;
  return { inside: sc.kind === 'province' && sc.province === i, frames: sc.frames ?? 0, screen: t.shell.screen, modal: t.missionWins.modal, text: t.missionWins.info?.text ?? null, framed: t.game.state.edgeFramed,
    men: men.filter(live).map(m => [m.index, m.tribe, m.caste, m.x, m.y]) };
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
/** Правый щелчок по городу → провинция; окна миссии — Ok, пока не экран игры без окна. */
async function enter(page: Page, prov: number, town: readonly [number, number]) {
  await clickAt(page, town[0], town[1], 'right');
  for (let k = 0; k < 400; k++) { // число: ≈ 2 мин опроса
    const l = await look(page, prov);
    if (l.inside && !l.modal) return l; // ядро уже в провинции (окно s0 показывается ещё на Realm)
    if (l.modal && l.text) await clickAt(page, OK[0], OK[1]); else await page.waitForTimeout(300);
  }
  throw new Error('не вошли');
}

test('кр. 9, b-m8: вход в 11 при М8 — без рамки, misi008 60 из 60, в клетках рамки', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'r51/b-m8-frame', info.outputPath('b-m8.tsg'));
  const l = await enter(page, 11, TOWN11); // число: провинция 11
  await info.attach('b-m8-inside', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect.soft(l.framed, 'edgeMargin = 0').toBe(false);
  const t7 = l.men.filter(m => m[1] === 7); // число: племя 7 — misi008
  expect(t7).toHaveLength(60); // число: все 60 (до этапа 51 — 25, «Failed to place man»)
  expect(t7.filter(m => m[3] < FRAME_X || m[4] < FRAME_Y).length).toBeGreaterThanOrEqual(36); // число: эталон — 38 в левой/верхней полосе рамки (кадр 17)
  expect(errors).toEqual([]);
});

test('кр. 9, b-m7: вход в 5 при М7 — свои люди в бывшей рамке на клетках эталона', async ({ page }, info) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await loadState(page, 'r51/b-m7-frame', info.outputPath('b-m7.tsg'));
  const l = await enter(page, 5, TOWN5); // число: провинция 5
  await info.attach('b-m7-inside', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect.soft(l.framed, 'edgeMargin = 0').toBe(false);
  const at = (i: number) => l.men.find(m => m[0] === i)?.slice(3, 5);
  expect(at(32)).toEqual([41, 192]); // число: №32 — клетка эталона (до этапа 51 у порта — (50,184))
  expect(at(149)).toEqual([201, 80]); // число: №149 — клетка эталона
  expect(errors).toEqual([]);
});
