// Этап 42 (кр. 7) — то, что видит играющий, вводом на /play.html (мышь и клавиши; крючки theo / __theo — только чтение).
// Состояния — лаборатория (`?view=play&state=…` → «сохранить .tsg») → Load главного меню → слот 1 → Realm (время стоит).
//  (а) b42/b32 (c1/arr этапа 30: 24 воина у входа в 32): правый щелчок по 32 → бой без приказов до конца → окно итогов в кадре
//      эталона 2358 (`leftProvince.frames`, part-a-battle-end.md П1, П2) → в журнале звуков кадр 2358: громкость петель фона
//      (окно 800) и затем стоп (П3, ✅ b32 этапа 30) → Enter — Realm.
//  (б) провинции, где бой держат миссии: b42b/m11 (2, М11), b42b/m8 (11, М8), built/dragon-m6 (43 при незавершённых миссиях):
//      правый щелчок по городу → рамки края мира нет (`edgeFramed` false — камера ходит по всей карте), бой с кадра 1 (событие
//      battleBegin и нажатие кнопки вида в кадре 1 — FUN_081e0460(0x2c), part-b-rng-m11.md); в m11 патрульные (29) после входа
//      — в патруле (mode 8) и стоят на своём пути (между точками A и B, Man_PlaceOnMap при входе).
// Запуск: cd port && npx playwright test -c playwright.b42.config.ts (дев-сервер на 5192).
import { expect, test, type Page, type TestInfo } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const screen = (page: Page) => page.locator('#state');
const soundLog = (page: Page) => page.evaluate(() => (window as never as { __theo: { soundLog(): string[] } }).__theo.soundLog());

async function at(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 }; // число: экран игры 800×600
}
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await at(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

/** Лаборатория → .tsg → /play.html → Load → слот 1 → Realm. */
async function loadState(page: Page, info: TestInfo, state: string) {
  await page.goto(`/?view=play&state=${state}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: ${state}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  await page.goto('/play.html');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  await page.waitForTimeout(500);
}

type Ev = { type: string; province?: number; frames?: number };
type Theo = { theo: { log: Ev[]; shell: { screen: string; province: number; prov: unknown; windows?: { battleStat?: unknown } };
  game: { state: { edgeFramed?: boolean; screen: { kind: string; frames?: number }; save: { game: { day?: number; realm: { day: number;
    crosses: { items: { province: number; fields: number[] }[] } } } } } } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as Theo).theo;
  return { screen: t.shell.screen, province: t.shell.province, prov: !!t.shell.prov, stat: !!t.shell.windows?.battleStat,
    edgeFramed: t.game.state.edgeFramed, frames: t.game.state.screen.kind === 'province' ? t.game.state.screen.frames! : -1,
    day: t.game.state.save.game.realm.day };
});
const events = (page: Page) => page.evaluate(() => (window as never as Theo).theo.log.filter(e => typeof e === 'object' && e && 'type' in e)
  .map(e => ({ type: e.type, province: e.province, frames: e.frames })));

/** Правый щелчок по городу провинции (точка креста + верх карты Realm 23) — вход: ближний вид этой провинции. */
async function enter(page: Page, prov: number): Promise<void> {
  const day0 = (await look(page)).day;
  await page.waitForTimeout(1000);
  expect((await look(page)).day).toBe(day0); // время после Load стоит — вход с того же состояния, что у эталона
  const town = await page.evaluate(p => (window as never as Theo).theo.game.state.save.game.realm.crosses.items.find(c => c.province === p)!.fields, prov);
  await clickAt(page, town[0], town[1] + 23, 'right'); // число: верх карты Realm
  await page.waitForFunction(p => { const t = (window as never as Theo).theo; return !!t.shell.prov && t.shell.province === p; }, prov, { timeout: 90_000 });
}

test('(а) b32: бой без приказов кончается в кадре эталона 2358 — окно итогов; фон кадра конца — громкость по окну 800, затем стоп', async ({ page }, info) => {
  test.setTimeout(900_000); // число: бой 2358 кадров по 83 мс ≈ 200 с
  const errors = watchErrors(page);
  await loadState(page, info, 'b42/b32');
  await enter(page, 32); // число: провинция 32 (Axocopan)
  expect((await look(page)).edgeFramed).toBe(false); // враги — рамки края нет
  await info.attach('b32-enter', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  await expect.poll(async () => { const l = await look(page); return l.stat || l.screen === 'realm'; }, { timeout: 720_000, intervals: [1000] }).toBe(true);
  await page.waitForTimeout(500);
  await info.attach('b32-battle-stat', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
  expect((await look(page)).stat).toBe(true); // окно итогов (cVOBattleStat) открыто
  const ev = await events(page);
  const left = ev.find(e => e.type === 'leftProvince' && e.province === 32);
  expect(ev.some(e => e.type === 'battleEnd' && e.province === 32)).toBe(true);
  expect(left?.frames).toBe(2358); // число: ✅ кадр конца боя эталона b32 (этап 30; part-a-battle-end.md)
  // журнал звуков: кадр конца боя — громкость петель фона (FUN_081d5310 по окну 800), затем стоп (cProvince::vslot2) ✅ b32 pf 2358
  const all = await soundLog(page);
  await info.attach('b32-sound-tail', { body: Buffer.from(all.filter(l => /^pf=(235[5-9]|236\d) /.test(l)).join('\n')), contentType: 'text/plain' });
  const tail = all.filter(l => /^pf=2358 /.test(l) && /ambient\//.test(l)).map(l => / ev=(\w+)/.exec(l)![1]);
  info.annotations.push({ type: 'sound', description: tail.join(' ') });
  expect(tail.filter(e => e === 'stop').length).toBeGreaterThan(0);
  expect(tail.indexOf('vol')).toBeGreaterThanOrEqual(0);
  expect(tail.lastIndexOf('vol')).toBeLessThan(tail.indexOf('stop')); // громкость — до стопа
  await page.keyboard.press('Enter');
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  expect(errors).toEqual([]);
});

for (const [state, prov, what] of [['b42b/m11', 2, 'М11 (Finish при входе)'], ['b42b/m8', 11, 'М8; в 11 и испанцы — флаг 1 и без слота 15'], ['built/dragon-m6', 43, 'М6 не завершена']] as const) {
  test(`(б) ${state}: вход в ${prov} — бой держат миссии (${what}): рамки края нет, бой с кадра 1`, async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors = watchErrors(page);
    await loadState(page, info, state);
    const n0 = (await events(page)).length;
    await enter(page, prov);
    const l = await look(page);
    await info.attach(`${state.replace('/', '-')}-enter`, { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    expect(l.edgeFramed).toBe(false); // FUN_081d7e40(this, 1) с миссиями: hostilesPresent 1 — edgeMargin без рамки
    const ev = (await events(page)).slice(n0);
    expect(ev.some(e => e.type === 'battleBegin' && e.province === prov)).toBe(true);
    // «Battle situation begin» в кадре 1 (такт входа): FUN_081e0460(0x2c) — нажатие кнопки вида в кадре 1 (сервер интерфейса)
    expect((await soundLog(page)).some(x => /^pf=1 ev=play srv=0 /.test(x))).toBe(true);
    if (prov === 2) { // число: m11 — патрульные Man_PlaceOnMap при входе
      const pat = await page.evaluate(p => {
        type M = { patrol: number[]; cur: number[]; x: number; y: number; combat?: { rt: { mode: number } } };
        type Lst = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
        const t = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: Lst[] }[] } } } } } } } }).theo;
        const i32 = (b: number[], o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24); // число: байты LE
        return t.game.state.save.game.realm.provinces.items[p].men.flatMap(l => (l ? [...l.groups.flatMap(g => [g.leader, ...g.members]), ...l.singles] : []))
          .filter(m => m.patrol[0] && m.cur[0] > 0).map(m => {
            const ax = i32(m.patrol, 2), ay = i32(m.patrol, 6), bx = i32(m.patrol, 10), by = i32(m.patrol, 14); // число: точки A, B (+0x18b)
            const r = 6; // число: запас — FUN_08151160 ищет свободное место у клетки пути, за кадры патрульный мог сделать шаг
            return { mode: m.combat?.rt.mode ?? -1, onPath: m.x >= Math.min(ax, bx) - r && m.x <= Math.max(ax, bx) + r && m.y >= Math.min(ay, by) - r && m.y <= Math.max(ay, by) + r };
          });
      }, prov);
      expect(pat.length).toBe(29); // число: ✅ 29 патрульных m11
      expect(pat.every(x => x.mode === 8)).toBe(true); // число: mode 8 — патруль
      expect(pat.every(x => x.onPath)).toBe(true);
    }
    expect(errors).toEqual([]);
  });
}
