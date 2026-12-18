// Этап 69, замечание человека 37 (stages/69-hotkeys/out/research-circles.md) — вводом на /play.html (мышь, как играет человек),
// классика и веб-режим: «когда выделяешь командира отряда, более тусклым кругляшком подсвечиваются члены его отряда».
// Лаборатория: built/fb69-squad (отряд A как у эталона: командир 1612 и члены — после G и сбора) → «сохранить .tsg» →
// /play.html: Load → слот 1 → Realm → правый щелчок по 25 → провинция; левый щелчок по командиру. Проверка — пикселями кадра
// приложения (theo.frame, RGB565): в рамке select.raw под каждым членом (центр − (12, 24)) кадр = (до + цвет select.raw) >> 1
// (cGD +0x20 PutBitmapAlfa_I, cMan::Paint 0x8099c00), под командиром — сам цвет; у не-членов рядом — ни того, ни другого.
// Крючок theo — только чтение (кадр, камера, люди, select.raw из Resources).
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { entered, ready, settled, untilFrames } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const HOME = 25, LEADER = 1612; // число: Halls of Freedom; командир отряда A (Comm1, запись эталона x69-circles)
const PROV_AT = { x: 421, y: 352 }; // число: 25 на карте Realm (OWN_PROVINCE_AT)
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)

const canvasW = (page: Page) => page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width);
/** Точка кадра (x, y) — кадр шириной canvas.width × 600 — в точку страницы. */
async function framePt(page: Page, x: number, y: number) {
  const b = (await page.locator('#screen').boundingBox())!, w = await canvasW(page);
  return { x: b.x + (x + 0.5) * b.width / w, y: b.y + (y + 0.5) * b.height / 600 }; // число: высота кадра
}
async function clickPage(page: Page, p: { x: number; y: number }, button: 'left' | 'right' = 'left') {
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); // число: мс
  await page.mouse.down({ button }); await page.waitForTimeout(100); // число: мс
  await page.mouse.up({ button }); await page.waitForTimeout(250); // число: мс
}
/** Точка картинки 800×600 по центру кадра (меню, загрузка). */
async function clickPic(page: Page, x: number, y: number) {
  const w = await canvasW(page);
  await clickPage(page, await framePt(page, x + (w - 800) / 2, y)); // число: картинка 800
}

type Look = { fw: number; view: { x: number; y: number }; selected: number[]; leader: { index: number; sx: number; sy: number };
  members: { index: number; sx: number; sy: number }[]; others: { index: number; sx: number; sy: number }[] };
/** Камера, выделенные, командир, члены и прочие свои — точки на кадре (центр клетки, окно карты с y = 30): только чтение. */
const look = (page: Page): Promise<Look> => page.evaluate(([home, leader]) => {
  type M = { index: number; tribe: number; x: number; y: number; building: number };
  const t = (window as never as { theo: { shell: { prov: { view: { x: number; y: number }; selectedMen: number[]; fw?: number } };
    game: { state: { save: { game: { realm: { provinces: { items: { men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } }).theo;
  const pr = t.shell.prov, p = t.game.state.save.game.realm.provinces.items[home];
  const at = (m: M) => ({ index: m.index, sx: m.x * 32 - (m.y & 1 ? 16 : 0) + 16 - pr.view.x, sy: m.y * 10 + 30 - pr.view.y }); // число: клетка людей 32 × 20 (центр), окно карты с y = 30
  const g = p.men[0].groups.find(x => x.leader.index === leader)!;
  const mem = new Set(g.members.map(m => m.index));
  const own = [...p.men[0].groups.flatMap(x => [x.leader, ...x.members]), ...p.men[0].singles].filter(m => m.building === 0);
  return { fw: pr.fw ?? 800, view: pr.view, selected: [...pr.selectedMen], leader: at(g.leader), members: g.members.map(at), // число: кадр классики
    others: own.filter(m => m.index !== leader && !mem.has(m.index)).map(at) };
}, [HOME, LEADER] as const);

/** Кадр приложения (RGB565; theo.render() — тот же кадр, что на экране: в веб-режиме широкий) и select.raw (индексы, палитра 565)
 *  — крючок theo, только чтение (render рисует текущее состояние, его не меняя). */
const grab = (page: Page) => page.evaluate(() => {
  const t = (window as never as { theo: { render(): { width: number; height: number; px: Uint16Array };
    res: { image(p: string): { width: number; height: number; pixels: Uint8Array; pal: Uint16Array } } } }).theo;
  const f = t.render(), s = t.res.image('data/8/select.raw');
  return { w: f.width, px: Array.from(f.px), sel: { w: s.width, h: s.height, k: Array.from(s.pixels), pal: Array.from(s.pal) } };
});
type Grab = Awaited<ReturnType<typeof grab>>;
type Still = Grab & { ok: Uint8Array };
/** Самый длинный цикл анимации на карте провинции, кадров: у людей шаг +0x120 идёт 0…endFrame по кадру провинции (Man.combat.mv),
 *  у предмета на земле (cMitemObj, каста 5) — счётчик +0x210 по модулю 20 (people.ts MITEM_FRAMES). Только чтение. */
const animPeriod = (page: Page): Promise<number> => page.evaluate(home => {
  type M = { building: number; caste: number; combat?: { mv?: { endFrame: number } } };
  const t = (window as never as { theo: { game: { state: { save: { game: { realm: { provinces: { items: {
    men: { groups: { leader: M; members: M[] }[]; singles: M[] }[] }[] } } } } } } } }).theo;
  let p = 20; // число: cMitemObj — кадр предмета +0x210 % 20
  for (const tr of t.game.state.save.game.realm.provinces.items[home].men)
    for (const m of [...tr.groups.flatMap(g => [g.leader, ...g.members]), ...tr.singles])
      if (!m.building) p = Math.max(p, (m.combat?.mv?.endFrame ?? 0) + 1); // число: шаги 0…endFrame включительно
  return p;
}, HOME);
/** Пиксели, не менявшиеся ни в одном кадре провинции подряд за `k` кадров (k не меньше самого длинного цикла анимации на карте:
 *  стоящие люди листают кадры каждый кадр провинции с периодом 8…21, Д-39; предметы на земле — 20): такой пиксель постоянен
 *  при любой фазе анимации, и разница «до/после» по нему — только от щелчка. Раньше было два снимка через 6 кадров: фигура
 *  соседа, держащая картинку ≥ 6 шагов в обоих окнах, но другую, проходила как «неподвижная» — тест падал время от времени
 *  (замер этапа 71: 1 из 8 на b2397f92, 3 из 5 на ветке этапа). Кадр снимается в странице на каждом новом кадре провинции (theo.render — только чтение); пропущенный
 *  кадр рвёт серию, ждём, пока не наберётся k подряд. Возвращается последний кадр и маска. */
async function still(page: Page, k: number): Promise<Still> {
  const r = await page.evaluate(async k => {
    const t = (window as never as { theo: { render(): { width: number; px: Uint16Array };
      game: { state: { screen: { frames?: number } } };
      res: { image(p: string): { width: number; height: number; pixels: Uint8Array; pal: Uint16Array } } } }).theo;
    const frame = () => t.game.state.screen.frames!;
    const first = t.render(), a = first.px.slice(), ok = new Uint8Array(a.length).fill(1);
    let last = frame(), run = 1, px: Uint16Array = a, guard = 0;
    while (run < k) {
      await new Promise(res => requestAnimationFrame(res));
      const f = frame();
      if (f === last) { if (++guard > 20_000) throw new Error('still: кадры провинции стоят'); continue; } // число: ~5 мин при 60 Гц
      run = f === last + 1 ? run + 1 : 1; last = f;
      px = t.render().px;
      for (let i = 0; i < ok.length; i++) if (px[i] !== a[i]) ok[i] = 0;
    }
    const s = t.res.image('data/8/select.raw');
    return { w: first.width, px: Array.from(px), ok: Array.from(ok), sel: { w: s.width, h: s.height, k: Array.from(s.pixels), pal: Array.from(s.pal) } };
  }, k);
  return { ...r, ok: Uint8Array.from(r.ok) };
}
const SEL_OFF = { x: 12, y: 24 }; // число: cMan::Paint — select.raw в центр − (0xc, 0x18)
const alfa = (d: number, s: number) => ((((d >> 11) + (s >> 11)) >> 1) << 11) | (((((d >> 5) & 63) + ((s >> 5) & 63)) >> 1) << 5) | (((d & 31) + (s & 31)) >> 1); // число: 565, (экран + источник) >> 1
/** Пиксели select.raw под точкой, неподвижные и до, и после: n — сколько, changed — изменились, dim — кадр после = blend(до, цвет)
 *  ≠ до, full — = цвету. Люди стоят тесно: кольцо члена большей частью закрыто фигурами соседей, рисуемых позже (обход матрицы). */
function ring(before: Still, after: Still, sx: number, sy: number): { n: number; changed: number; dim: number; full: number } {
  let n = 0, changed = 0, dim = 0, full = 0;
  const { sel } = after;
  for (let y = 0; y < sel.h; y++) for (let x = 0; x < sel.w; x++) {
    const k = sel.k[y * sel.w + x]; if (!k) continue;
    const X = sx - SEL_OFF.x + x, Y = sy - SEL_OFF.y + y;
    if (X < 0 || X >= after.w || Y < 30 || Y >= 576) continue; // число: окно карты y 30…575
    const i = Y * after.w + X, c = sel.pal[k];
    if (!before.ok[i] || !after.ok[i]) continue;
    n++;
    if (after.px[i] !== before.px[i]) changed++;
    if (after.px[i] === alfa(before.px[i], c) && after.px[i] !== before.px[i]) dim++;
    if (after.px[i] === c) full++;
  }
  return { n, changed, dim, full };
}

async function loadAndEnter(page: Page, info: TestInfo, web: boolean) {
  await page.goto(`/?view=play&state=built/fb69-squad&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText('открыто: built/fb69-squad', { timeout: 180_000 });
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
  test(`строка 37 (${web ? 'веб-режим' : 'классика'}): щелчок по командиру — у членов отряда тусклые кружки, у прочих нет`, async ({ page }, info) => {
    test.setTimeout(420_000);
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await loadAndEnter(page, info, web);
    const l0 = await look(page);
    expect(l0.selected).toEqual([]);
    const inWin = (o: { sx: number; sy: number }) => o.sx >= SEL_OFF.x && o.sx < l0.fw - SEL_OFF.x && o.sy >= 30 + SEL_OFF.y && o.sy < 560; // число: кружок целиком в окне карты
    const members = l0.members.filter(inWin);
    expect(members.length, 'члены отряда на экране').toBeGreaterThanOrEqual(3); // число: отряд A — 11 членов у командира
    const k = await animPeriod(page); // окно неподвижности — весь самый длинный цикл анимации на карте (у fb69-squad 22)
    const before = await still(page, k);
    await page.locator('#screen').screenshot({ path: info.outputPath('before.png') });
    await clickPage(page, await framePt(page, l0.leader.sx, l0.leader.sy - 10)); // число: щелчок по фигуре (центр − 10, frames.py SELECT_MAN)
    await expect.poll(async () => (await look(page)).selected).toEqual([LEADER]);
    const after = await still(page, k);
    await page.locator('#screen').screenshot({ path: info.outputPath('leader.png') });
    const l1 = await look(page);
    console.log(`до: ${JSON.stringify(l0.members)} после: ${JSON.stringify(l1.members)} камера ${JSON.stringify(l0.view)} → ${JSON.stringify(l1.view)} fw ${l1.fw} кадр ${after.w} окно ${k}`);
    const lead = ring(before, after, l0.leader.sx, l0.leader.sy);
    console.log(`командир ${LEADER}: ${JSON.stringify(lead)}`);
    expect(lead.full / lead.n).toBeGreaterThan(0.5); // свой кружок — сам цвет (кроме пикселей под фигурой)
    let dimAll = 0, changedAll = 0;
    for (const m of members) {
      const r = ring(before, after, m.sx, m.sy);
      console.log(`член ${m.index}: ${JSON.stringify(r)}`);
      expect(r.dim, `член ${m.index}: тусклый кружок виден`).toBeGreaterThan(0);
      expect(r.full, `член ${m.index}: не яркий`).toBe(0);
      dimAll += r.dim; changedAll += r.changed;
    }
    expect(dimAll, 'тусклых пикселей у членов отряда всего').toBeGreaterThan(40); // число: кольца членов — по 3…40 видимых пикс. (люди стоят тесно; node-двойник — tests/feedback-69-circles.test.ts)
    expect(dimAll / changedAll, 'изменившееся в кольцах членов — полупрозрачно').toBeGreaterThan(0.85); // число: доля с запасом; неподвижны за весь цикл — фигуры соседей отсеяны (still)
    // не-члены (свои одиночки и другие командиры) — ни тусклого, ни яркого кружка
    const marked = [l0.leader, ...l0.members];
    const apart = (o: { sx: number; sy: number }) => marked.every(m => Math.abs(m.sx - o.sx) >= 2 * SEL_OFF.x || Math.abs(m.sy - o.sy) >= 32); // число: рамки select.raw 24 × 32 не пересекаются
    const near = l0.others.filter(o => inWin(o) && apart(o));
    expect(near.length).toBeGreaterThan(5); // число: армия 25 рядом
    for (const o of near) {
      const r = ring(before, after, o.sx, o.sy);
      expect(r.dim, `не член ${o.index}: тусклого нет`).toBe(0);
      expect(r.full, `не член ${o.index}: яркого нет`).toBe(0);
    }
    expect(errors).toEqual([]);
  });
}
