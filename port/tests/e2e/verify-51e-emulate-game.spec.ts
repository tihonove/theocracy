// Этап 51, кусок Э (кр. 11) — вводом на /play.html в классическом режиме (800×600; мышь и клавиши, как играет человек):
// автобой Emulate из окна выхода с выжившими не-бойцами побеждённого. Состояния e51/e-win, e51/e-lose (pre.tsg: K0 этапа 10 +
// люди кадра эталона перед Emulate в провинции 25). Крючок theo — только чтение. node-двойник — tests/verify-51e-emulate.test.ts.
//  1) Load → правый щелчок по городу 25 → вход (бой: чужие в провинции);
//  2) Escape → окно выхода → Emulate → Yes подтверждения → автобой, выход в Realm;
//  3) люди 25: e-win — 25 игрока, не-бойцы племени 1 — его рабы (9), лама — лама ✅ e-win;
//     e-lose — 25 племени 1, не-бойцы игрока — рабы племени 1 (7), лама — лама ✅ e-lose.
// Модули — все настоящие (как /play.html); ГСЧ — не эталона, поэтому сверяются не-бойцы и владелец (бойцы — тест node). Бойцы
// (мечники 26, Comm1 10) не сверяются: люди сцены у порта есть уже при входе — тактический ИИ племени 1 повышает лучшего мечника
// в Comm1 (cAITeam::Refresh); у эталона их создала консоль внутри провинции, в команды ИИ они не попали.
import { expect, test, type Page } from '@playwright/test';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const TOWN25 = [421, 352] as const; // Halls of Freedom на карте Realm (rlib этапа 10 PROV_RCLICK)
const EMULATE = [433, 332] as const; // кнопка Emulate окна выхода (cVOProvExit, этап 14)
const YES = [300 + 0x48 + 27, 315 + 0x4e + 12] as const; // число: Yes подтверждения (300, 315) + (0x48, 0x4e) + полкнопки
const STAT_OK = [400, 424] as const; // окно итогов боя (если показано) — кнопка Ok
const WANT: Record<string, { owner: number; castes: Record<string, number> }> = { // after.tsg эталона без бойцов (касты 26, 10)
  'e-win': { owner: 0, castes: { '0:25': 9, '0:28': 1, '9:5': 2 } }, // число: 9 рабов, лама, 2 предмета на земле
  'e-lose': { owner: 1, castes: { '1:25': 7, '1:28': 1, '9:5': 2 } }, // число: 7 рабов, лама
};

const pt = async (page: Page, x: number, y: number) => {
  const b = (await page.locator('#screen').boundingBox())!;
  return { x: b.x + (x + 0.5) * b.width / 800, y: b.y + (y + 0.5) * b.height / 600 };
};
async function clickAt(page: Page, x: number, y: number, button: 'left' | 'right' = 'left') {
  const p = await pt(page, x, y);
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150);
  await page.mouse.down({ button }); await page.waitForTimeout(100);
  await page.mouse.up({ button }); await page.waitForTimeout(250);
}
type M = { index: number; tribe: number; caste: number; doing: number; cur: number[] };
type L = { groups: { leader: M; members: M[] }[]; singles: M[] } | null;
type T = { theo: { shell: { screen: string; windows?: { provExit?: { confirm: string | null } | null } | null };
  game: { state: { screen: { kind: string }; save: { game: { realm: { provinces: { items: { owner: number; men: L[] }[] } } } } } } } };
const look = (page: Page) => page.evaluate(() => {
  const t = (window as never as T).theo, p = t.game.state.save.game.realm.provinces.items[25];
  const c: Record<string, number> = {};
  for (const l of p.men) for (const m of l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : [])
    if (m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 && m.caste !== 26 && m.caste !== 10) c[`${m.tribe}:${m.caste}`] = (c[`${m.tribe}:${m.caste}`] ?? 0) + 1; // число: мёртв, призрак; мечник, Comm1
  return { screen: t.shell.screen, kind: t.game.state.screen.kind, exit: t.shell.windows?.provExit ?? null, owner: p.owner,
    castes: Object.fromEntries(Object.entries(c).sort()) };
});

for (const id of ['e-win', 'e-lose']) {
  test(`кр. 11, ${id}: вход в 25 → Escape → Emulate → Yes — не-бойцы побеждённого стали рабами`, async ({ page }, info) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    // лаборатория → .tsg → /play.html → Load
    await page.goto(`/?view=play&state=e51/${id}&modules=${ALL}`);
    await expect(page.locator('#status')).toContainText(`открыто: e51/${id}`, { timeout: 120_000 });
    const file = info.outputPath(`${id}.tsg`);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
    await dl.saveAs(file);
    await page.goto('/play.html?mute');
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
    await page.locator('#open-tsg').setInputFiles(file);
    await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
    await clickAt(page, 43, 291); // Load
    await clickAt(page, 400, 156); // слот 1
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
    // 1) вход в 25
    await clickAt(page, TOWN25[0], TOWN25[1], 'right');
    await expect.poll(async () => (await look(page)).kind, { timeout: 30_000 }).toBe('province');
    const before = await look(page);
    expect(before.owner).toBe(0);
    await info.attach('1-inside', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    // 2) Escape → окно выхода → Emulate → Yes
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    expect((await look(page)).exit).toEqual(expect.objectContaining({ confirm: null }));
    await clickAt(page, EMULATE[0], EMULATE[1]);
    expect((await look(page)).exit?.confirm).toBe('emulate');
    await info.attach('2-confirm', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    // провинция под окном выхода живёт (cVOProvExit не запирает время ✅ этап 14): пока тест жмёт Escape → Emulate → Yes, бойцы
    // племени 1 могут убить не-бойца (e-lose: раба №286 — «6 вместо 7»), у эталона Emulate нажат раньше. Поэтому не-бойцы снимаются
    // в момент, когда команда provinceEmulate уходит ядру (обёртка runner.send — только чтение состояния), и сверяются поимённо
    await page.evaluate(() => {
      type R = { send(c: { type: string }): void };
      const w = window as never as { __emu: Record<string, [number, number]> | null; theo: { game: { runner: R; state: { save: { game: { realm: { provinces: { items: { men: L[] }[] } } } } } } } };
      const r = w.theo.game.runner, send = r.send.bind(r);
      w.__emu = null;
      r.send = c => {
        if (c.type === 'provinceEmulate' && !w.__emu) {
          const o: Record<string, [number, number]> = {};
          for (const l of w.theo.game.state.save.game.realm.provinces.items[25].men) for (const m of l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : [])
            if (m.tribe !== 9 && m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10 && m.caste !== 26 && m.caste !== 10) o[m.index] = [m.tribe, m.caste]; // число: предметы, мёртв, призрак; мечник, Comm1
          w.__emu = o;
        }
        send(c);
      };
    });
    await clickAt(page, YES[0], YES[1]);
    for (let k = 0; k < 100 && (await look(page)).kind === 'province'; k++) { // число: ≈ 30 с
      await page.waitForTimeout(300);
      if ((await look(page)).kind === 'province' && k % 10 === 9) await clickAt(page, STAT_OK[0], STAT_OK[1]); // окно итогов
    }
    await expect(page.locator('#state')).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
    await info.attach('3-realm', { body: await page.locator('#screen').screenshot(), contentType: 'image/png' });
    // 3) люди 25
    const after = await look(page);
    const emu = (await page.evaluate(() => (window as never as { __emu: Record<string, [number, number]> | null }).__emu))!;
    expect(emu, 'команда provinceEmulate ушла ядру').not.toBeNull();
    const now = await page.evaluate(ix => {
      const t = (window as never as T).theo, p = t.game.state.save.game.realm.provinces.items[25];
      const all = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : []));
      return ix.map(i => { const m = all.find(x => x.index === Number(i) && x.doing !== 10); return m ? [m.tribe, m.caste, m.cur[0] > 0 && m.doing !== 2 ? 1 : 0] : null; }); // число: призрак; умирает
    }, Object.keys(emu));
    // поимённо: каждый не-боец кадра Emulate (Man_CloneAsCaste — номер прежний) — раб победителя, лама — лама ✅ e-win / e-lose
    expect(now.map(x => x && x.slice(0, 2))).toEqual(Object.values(emu).map(([, c]) => [WANT[id].owner, c === 28 ? 28 : 25])); // число: лама, раб
    // После Emulate у оригинала ещё один кадр cProvince::Do (флаг +0x40aad проверяется после него): удар, начатый до кнопки,
    // доходит (cMan::Process: анимация удара — раньше приказа Stop от ChangeOwner) — раба могут добить в этом кадре. Число живых —
    // по номерам; у эталона враги стояли далеко — 7 рабов (WANT)
    const lost = now.filter(x => x && x[2] === 0).length, slaves = now.filter(x => x && x[2] === 1 && x[1] === 25).length; // число: раб
    if (Object.keys(emu).length - 1 < WANT[id].castes[`${WANT[id].owner}:25`] || lost) console.log(`${id}: не-бойцов в кадре Emulate ${Object.keys(emu).length} (у эталона ${WANT[id].castes[`${WANT[id].owner}:25`] + 1}), добиты в кадре после — ${lost}`);
    expect(slaves).toBeLessThanOrEqual(WANT[id].castes[`${WANT[id].owner}:25`]);
    expect({ owner: after.owner, castes: after.castes }).toEqual({ ...WANT[id], castes: { ...WANT[id].castes, [`${WANT[id].owner}:25`]: slaves } });
    expect(errors).toEqual([]);
  });
}
