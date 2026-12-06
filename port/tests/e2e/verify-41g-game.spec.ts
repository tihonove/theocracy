// Этап 41, кусок Г (критерии 14, 15) — вводом на /play.html (мышь и клавиши, как играет человек). Крючок theo — только чтение.
//  1) Новая партия → 25: туман вокруг построек как у эталона (все 20 построек светлые, видимых клеток ≈ 5088 — снимок start-0
//     эталона, g_oracle.py start); Building Panel → Lumberyard → (320, 500): стройка светлая (21). Щелчок по стройке — её
//     панель; по рабу — панель людей; правый по земле и по стройке — панель людей остаётся (0x2a шлёт только левая), раб
//     назначен на стройку (0x1a — «в здание», сетка эталона rclick.json).
//  2) g41/g-m3 (before.tsg эталона; подмостки — 10 мечников кольцом вокруг начала пути вора): время → брифинг М3 (Ok) → автовход в 28 → F2,
//     рамка вокруг своих мечников → правый щелчок по
//     вору (повторно, пока жив) → успех М3: Teotitlan, которых игрок не видит (туман ядра, засада), гибнут, видимые живы — как
//     у эталона (34 / 4 при его расстановке; здесь места свои — проверяем, что погибли только невидимые в кадре успеха).
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { loadGame, saveGame } from '../../src/core/index.ts';
import { entered, measureLog, pollFrames, provinceFrame, settled, slid, WALL_GUARD_MS } from './helpers/wait.ts';

const W = 'window';
const ev = <T>(page: Page, js: string): Promise<T> => page.evaluate(js) as Promise<T>;
const WIN_Y = 30; // число: окно карты провинции — с y = 30
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const OK = [463, 537] as const; // число: кнопка Ok окна миссии
const PAUSE = { x: 277, y: 13 }; // число: кнопка Pause Realm
const GROUND = { x: 343, y: 362 }; // число: земля без построек (этап 36: у эталона «мимо»)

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
async function dragAt(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const a = await pt(page, x0, y0), b = await pt(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(100);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.move(b.x, b.y, { steps: 4 }); await page.waitForTimeout(100);
  await page.mouse.up(); await page.waitForTimeout(300);
}
const screen = (page: Page) => page.locator('#state');
const prov = (page: Page) => ev<{ view: { x: number; y: number }; viewId: number; sel: number | null; men: number[]; child: string }>(page,
  `(() => { const c = (${W}).theo.shell.prov; return { view: c.view, viewId: c.viewId, sel: c.selectedBuilding, men: c.selectedMen, child: c.panels.side.child }; })()`);
/** Туман страницы — тем же кодом вида, что рисует кадр (модуль с дев-сервера). */
const fog = (page: Page) => page.evaluate(async () => {
  const url: string = '/src/view/province/index.ts';
  const v = await import(/* @vite-ignore */ url) as typeof import('../../src/view/province/index.ts');
  const t = (window as never as { theo: { res: never; provinceScreen(): never } }).theo;
  const vis = v.screenVisibility(t.res, t.provinceScreen())!;
  return { visible: Array.from(vis.count).filter(c => c !== 0).length, lit: Array.from(vis.litBuilding).filter(Boolean).length, n: vis.litBuilding.length };
});

/** Модуль вида с дев-сервера — заранее (первый импорт может перезагрузить страницу: vite дособирает зависимости). */
async function warm(page: Page) {
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.evaluate(async () => { const url: string = '/src/view/province/index.ts'; await import(/* @vite-ignore */ url); });
  await page.waitForTimeout(2000);
}

test('кр. 14–15, 25: туман вокруг построек как у эталона; правый щелчок по стройке — «в здание», панель не меняется', async ({ page }, info) => {
  test.setTimeout(2 * WALL_GUARD_MS); // этап 54: страховка (ожидания — в кадрах провинции)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await warm(page);
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await clickAt(page, 60, 261); // Prophecy
  await expect(screen(page)).toHaveAttribute('data-screen', 'intro');
  await clickAt(page, 464, 537); // Ok → провинция 25
  await expect(screen(page)).toHaveAttribute('data-screen', 'game', { timeout: 60_000 });
  await expect.poll(() => ev(page, `!!(${W}).theo.shell.prov`), { timeout: 60_000 }).toBe(true);
  await page.waitForTimeout(800);
  const f0 = await fog(page);
  expect(f0).toMatchObject({ lit: 20, n: 20 }); // ✅ start-0 эталона: 20 построек, все засвечены
  expect(Math.abs(f0.visible - 5088)).toBeLessThan(150); // число: видимых клеток у эталона 5088 (люди страницы уже идут)
  await clickAt(page, 371, 13); // Building Panel
  await expect.poll(async () => (await prov(page)).child).toBe('build');
  await slid(page); // этап 54: выезд панели — 11 кадров провинции (было expect.poll 5 с)
  expect(await ev(page, `!!(${W}).theo.shell.prov.slide?.anim`)).toBe(false);
  await page.waitForTimeout(500);
  await clickAt(page, 672, 58); // Lumberyard
  await expect.poll(() => ev(page, `(${W}).theo.shell.prov.panels.placing`)).toBe(17); // число: тип Hut
  const g = await pt(page, 320, 500);
  await page.mouse.move(g.x, g.y); await page.waitForTimeout(300);
  await clickAt(page, 320, 500);
  expect(await pollFrames(page, async () => (await fog(page)).n, n => n === 21, { what: 'стройка поставлена', frames: 120 })).toBe(21); // число: стройка поставлена; 10 с × 12 кадров/с
  expect((await fog(page)).lit).toBe(21); // ✅ placed эталона: 21 засвечена
  const site = await ev<{ index: number; x: number; y: number }>(page,
    `(() => { const b = (${W}).theo.game.state.save.game.realm.provinces.items[25].buildings.at(-1); return { index: b.index, x: b.x, y: b.y }; })()`);
  const v = (await prov(page)).view;
  const c1 = { x: site.x * 96 - ((site.y + 1) & 1 ? 48 : 0) + 48 - v.x, y: (site.y + 1) * 30 - v.y + WIN_Y }; // число: центр клетки (x, y + 1) следа
  await clickAt(page, c1.x, c1.y);
  expect(await prov(page)).toMatchObject({ sel: site.index, child: 'bld' });
  const cands = await ev<{ i: number; x: number; y: number }[]>(page, `(() => { const t = (${W}).theo, c = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[25];
    const out = [];
    for (const m of p.men[0].singles) { if (m.building !== 0 || m.cur[0] <= 0 || m.x === 0xffff || m.workBuilding !== 0) continue;
      const x = m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - c.view.x, y = m.y * 10 - c.view.y + ${WIN_Y} - 12;
      if (x > 20 && x < 600 && y > 60 && y < 540 && Math.abs(x - 320) > 100) out.push({ i: m.index, x, y }); }
    return out.slice(0, 12); })()`);
  let slave = -1;
  for (const m of cands) {
    await clickAt(page, m.x, m.y);
    const men = (await prov(page)).men;
    if (men.length === 1 && men[0] === m.i) { slave = m.i; break; }
  }
  expect(slave).toBeGreaterThan(0);
  expect((await prov(page)).child).toBe('men');
  await clickAt(page, GROUND.x, GROUND.y, 'right'); // правый по земле — «идти», панель людей
  expect(await prov(page)).toMatchObject({ child: 'men', men: [slave], sel: site.index });
  await clickAt(page, c1.x, c1.y, 'right'); // правый по стройке — «в здание», панель людей
  expect(await prov(page)).toMatchObject({ child: 'men', men: [slave], sel: site.index });
  const work = () => ev<number>(page, `(() => { const p = (${W}).theo.game.state.save.game.realm.provinces.items[25];
    const m = [...p.men[0].groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0].singles].find(m => m.index === ${slave}); return m ? m.workBuilding : -1; })()`);
  expect(await pollFrames(page, work, w => w === site.index, { what: 'раб назначен на стройку', frames: 120 })).toBe(site.index); // число: 10 с × 12 кадров/с
  await page.locator('#screen').screenshot({ path: info.outputPath('25-rclick.png') });
  expect(errors).toEqual([]);
});

type M = { index: number; tribe: number; caste: number; x: number; y: number; cur: number[]; doing: number; building: number };
const m3look = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { shell: { screen: string; prov: { view: { x: number; y: number } } | null }; missionWins: { modal: boolean; info: { text: string } | null };
    game: { state: { timer: { locks: number }; screen: { kind: string; province?: number }; save: { game: { missions: { missions: { flags: number[] }[] }; realm: { day: number; provinces: { items: { men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } } } }).theo;
  const g = t.game.state.save.game, p = g.realm.provinces.items[28]; // число: провинция М3
  const men = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : []));
  const live = (m: M) => m.cur[0] > 0 && m.doing !== 10 && m.doing !== 2; // число: призрак, умирает
  return { screen: t.shell.screen, modal: t.missionWins.modal, locks: t.game.state.timer.locks, text: t.missionWins.info?.text ?? null, day: g.realm.day,
    where: t.game.state.screen.kind === 'province' ? t.game.state.screen.province : -1, view: t.shell.prov?.view ?? null,
    complete: g.missions.missions[2].flags[0],
    own: men.filter(m => live(m) && m.tribe === 0 && m.building === 0).map(m => [m.index, m.x, m.y]),
    thief: men.filter(m => live(m) && m.tribe === 5 && m.caste === 31).map(m => [m.index, m.x, m.y]), // число: вор — разведчик (31) племени 5
    foes: men.filter(m => live(m) && m.tribe === 5 && m.caste !== 31).map(m => m.index) };
});
/** Видит ли игрок людей (Man_IsVisibleToPlayer страницы — view screenPeople.sight; 2 — нет). */
const sightOf = (page: Page, idx: number[]) => page.evaluate(async idx => {
  const url: string = '/src/view/province/index.ts';
  const v = await import(/* @vite-ignore */ url) as typeof import('../../src/view/province/index.ts');
  const t = (window as never as { theo: { res: never; provinceScreen(): never; game: { state: { save: { game: { realm: { provinces: { items: { men: ({ groups: { leader: M; members: M[] }[]; singles: M[] } | null)[] }[] } } } } } } } }).theo;
  const pe = v.screenPeople(t.res, t.provinceScreen())!;
  const p = t.game.state.save.game.realm.provinces.items[28]; // число: провинция М3
  const men = p.men.flatMap(l => (l ? [...l.groups.flatMap(x => [x.leader, ...x.members]), ...l.singles] : []));
  return idx.map(i => pe.sight!(men.find(m => m.index === i) as never));
}, idx);

test('кр. 14, g41/g-m3: М3 — вор убит, невидимые Teotitlan гибнут, видимые живы', async ({ page }, info) => {
  test.setTimeout(3 * WALL_GUARD_MS); // этап 54: страховка (ожидания — в сутках Realm и кадрах провинции)
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  await warm(page);
  await page.goto(`/?view=play&state=g41/g-m3&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: g41/g-m3', { timeout: 120_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = info.outputPath('g-m3.tsg');
  await dl.saveAs(file);
  { // подмостки входа (не правка порта): 10 мечников игрока в 28 — кольцом вокруг начала пути вора (158, 248): 8 соседних клеток
    // (DIRS чётной строки) и 2 рядом. Вор появляется в кольце, шагнуть некуда — мечники бьют сразу. Этап 41 ставил их рядами
    // ниже (154…162, 250…252): вор уходил в лес (155, 256) и прятался, мечники гнались за ним, не догоняя (одна скорость), и убивали
    // лишь у конца пути — в одном кадре с «дошёл» (провал М3): исход решала гонка. С этапа 51 (шаг в лес — hideTime := 1 в том же
    // кадре, cProvince::vslot34 Step ✅ ya-m2) вор прячется на кадр раньше, и ранний удар у начала пути стал редок (провал 6 из 6;
    // до правки — 2 зелёных из 3, третий — провал при сдвиге времени отладочным опросом).
    // Места в сохранении расстановка при входе не меняет
    const s = loadGame(new Uint8Array(readFileSync(file)));
    const p = s.save.game.realm.provinces.items[28]; // число: провинция М3
    const sw = p.men[0].singles.filter(m => m.caste === 26).slice(-10); // число: мечники, добавленные `man swordsman 0 10` (в конце)
    const ring = [[158, 246], [159, 247], [159, 248], [159, 249], [158, 250], [158, 249], [157, 248], [158, 247], [157, 250], [159, 250]]; // число: соседи (158, 248) и 2 рядом
    sw.forEach((m, i) => { m.x = ring[i][0]; m.y = ring[i][1]; m.building = 0; });
    writeFileSync(file, saveGame(s));
  }
  await page.goto('/play.html?mute');
  await expect(screen(page)).toHaveAttribute('data-screen', 'menu', { timeout: 60_000 });
  await page.locator('#open-tsg').setInputFiles(file);
  await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  await clickAt(page, 43, 291); // Load
  await settled(page); // этап 54: подписи слотов читаются из IndexedDB в очереди страницы — щелчок по пустому слоту пропадает
  await clickAt(page, 400, 156); // слот 1
  await expect(screen(page)).toHaveAttribute('data-screen', 'realm', { timeout: 30_000 });
  // время до брифинга М3 (окна — Ok; время стоит без окна — Pause). Этап 54: «стоит» — по состоянию (таймер партии заперт,
  // timer.locks — кнопка Pause / окна, src/core/time.ts), а не «≈ 4 с без хода суток» по часам: под нагрузкой сутки идут
  // реже, и тест сам ставил паузу. Предел — по суткам Realm (брифинг М3 — через D3_DAYS суток), страховка — часы.
  const D3_DAYS = 120; // число: суток Realm до входа в 28 (замер — 41 сутки: брифинг М3 по дате, part-b.md) с запасом ~3×
  const day0 = (await m3look(page)).day;
  for (const t0 = Date.now(); Date.now() - t0 < WALL_GUARD_MS;) {
    const l = await m3look(page);
    if (l.screen === 'game' && l.where === 28 && !l.modal && l.thief.length) break; // число: провинция М3
    if (l.day - day0 > D3_DAYS) break; // предел — сутки игры
    if (l.modal) { await clickAt(page, OK[0], OK[1]); continue; }
    if (l.screen === 'realm' && l.locks > 0) {
      await settled(page); // вход в провинцию и Load — в очереди страницы
      const x = await m3look(page);
      if (x.screen === 'realm' && !x.modal && x.locks > 0) { // время заперто без окна — Pause (пуск); ждать, пока исполнится
        await clickAt(page, PAUSE.x, PAUSE.y);
        await expect.poll(async () => { const y = await m3look(page); return y.locks === 0 || y.modal || y.screen !== 'realm'; }).toBe(true);
      }
    }
    await page.waitForTimeout(400);
  }
  measureLog(`М3: вход в 28 через ${(await m3look(page)).day - day0} суток`);
  await entered(page, 28); // число: провинция М3 (вход — до опроса людей и камеры)
  let l = await m3look(page);
  expect(l.where).toBe(28);
  const foes0 = l.foes.length;
  expect(foes0).toBe(38); // ✅ misi003: 38 воинов Teotitlan (С2 этапа 12)
  // дальний вид (видно и мечников у входа, и вора): рамка вокруг своих мечников, правый щелчок по вору — пока жив
  { const c = await pt(page, 300, 300); await page.mouse.move(c.x, c.y); }
  await page.keyboard.press('F2');
  await expect.poll(async () => ev<number>(page, `(${W}).theo.shell.prov.viewId`)).toBe(1);
  const far = (x: number, y: number, v: { x: number; y: number }) => ({ // число: клетка людей → мир ближнего (32 × 10) → дальнего (× 18/96, × 12/60)
    x: Math.trunc(((x * 32 - 16 * (y & 1) + 16) * 18) / 96) - v.x, y: Math.trunc((y * 10 * 12) / 60) - v.y + WIN_Y });
  let picked = false;
  // этап 54: погоня — кадры провинции: шаг цикла — 30 кадров (было 2500 мс ≈ 30 кадров при 12 к/с), предел — F_CHASE кадров
  // число: погоня — прежние 90 шагов × 30 кадров; Finish — прежние 2500 + 500 мс = 36 кадров (замер: 25 и 15 кадров, part-b.md)
  const F_CHASE = 2700, F_FINISH = 36;
  const chase0 = await provinceFrame(page);
  for (let k = 0; l.complete === 0 && (await provinceFrame(page)) - chase0 <= F_CHASE; k++) {
    // вышли из провинции (кадр −1) — кадров погони больше не будет: падать сразу, а не по тайм-ауту теста (замечание валидатора №1)
    expect(await provinceFrame(page), 'М3: погоня — страница вышла из провинции').toBeGreaterThanOrEqual(0);
    l = await m3look(page);
    const v = (await prov(page)).view;
    if (!picked) {
      const sw0 = await page.evaluate(() => { const t = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: { men: { singles: M[]; groups: { leader: M; members: M[] }[] }[] }[] } } } } } } } }).theo;
        const p = t.game.state.save.game.realm.provinces.items[28]; // число: провинция М3
        return [...p.men[0].singles, ...p.men[0].groups.flatMap(g => [g.leader, ...g.members])].filter(m => m.caste === 26 && m.cur[0] > 0 && m.building === 0).map(m => [m.x, m.y]); }); // число: мечники игрока
      const on = sw0.map(([x, y]) => far(x, y, v));
      const x0 = Math.max(5, Math.min(...on.map(o => o.x)) - 6), x1 = Math.min(625, Math.max(...on.map(o => o.x)) + 6); // число: запас рамки
      const y0 = Math.max(45, Math.min(...on.map(o => o.y)) - 8), y1 = Math.min(565, Math.max(...on.map(o => o.y)) + 4); // число: запас рамки
      await dragAt(page, x0, y0, x1, y1);
      picked = (await prov(page)).men.length > 0;
    }
    const th = l.thief[0];
    if (th && picked) {
      const q = far(th[1], th[2], v);
      if (q.x > 4 && q.x < 625 && q.y > 40 && q.y < 565) await clickAt(page, q.x, q.y - 1, 'right');
    }
    // число: прежние 2500 мс = 30 кадров; раньше — если исход (окно итога запирает время: кадров больше не будет)
    l = await pollFrames(page, () => m3look(page), x => x.complete !== 0 || x.modal, { what: 'М3: шаг погони', frames: 30 });
  }
  measureLog(`М3: погоня ${(await provinceFrame(page)) - chase0} кадров (кадр ${await provinceFrame(page)}), complete ${l.complete}`);
  expect(l.complete).toBe(1); // успех М3
  // этап 54: гибель невидимых — в Finish М3 (src/missions/descr/m03.ts finish), он же открывает окно итога; было «500 мс после
  // успеха» — под нагрузкой Finish мог ещё не пройти. Ждать окна итога М3 (предел — кадры провинции)
  l = await pollFrames(page, () => m3look(page), x => x.modal && /^mission03_text_e/.test(x.text ?? ''), { what: 'М3: окно итога (Finish)', frames: F_FINISH });
  expect(l.text).toMatch(/^mission03_text_e/);
  const alive = l.foes;
  expect(alive.length).toBeGreaterThan(0); // видимые остались
  expect(alive.length).toBeLessThan(foes0); // невидимые погибли
  const sight = await sightOf(page, alive);
  expect(sight.filter(x => x === 2).length).toBe(0); // все выжившие — видны игроку (Man_IsVisibleToPlayer ≠ 2)
  await page.locator('#screen').screenshot({ path: info.outputPath('m3-success.png') });
  expect(errors).toEqual([]);
});
