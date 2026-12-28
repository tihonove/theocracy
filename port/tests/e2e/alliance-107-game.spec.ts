// Этап 107, замечание человека 76 (stages/107-alliance-random/out/research.md §7): путь человека на /play.html — .tsg → Load →
// слот 1 → Realm → скорость клавишей или ползунком. Одна скорость дважды — один ход; 1 → 100 (клавиша m, ползунок мышью) — другой:
// до 10 суток одним кадром (Realm_AdvanceTime 0x81f97e0). Состояние — built/ally-annex из лаборатории (файлов человека не нужно);
// Классика — война союзника, как у оригинала; веб-режим — вариант А (research.md §5): ход тот же, но войны нет и перешли все.
// save09.tsg человека против записей эталона tests/data/alliance-107.json — если файл есть.
// Часы страницы — свои: requestAnimationFrame и performance.now подменены, кадры по 16 667 мкс даёт тест, поэтому ход не
// зависит от загрузки машины. Ввод — настоящие клавиши и мышь.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ready, settled } from './helpers/wait.ts';
import { framePoint, realmPoint } from './helpers/realm.ts';
import { SLIDER } from '../../src/view/index.ts';

const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';
const WEB = { width: 1920, height: 1080 }; // число: окно веб-режима (этап 53)
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves/save09.tsg`;
type Rec = { order: number[]; war: { day: number } | null };
const REC = (JSON.parse(readFileSync(fileURLToPath(new URL('../data/alliance-107.json', import.meta.url)), 'utf8')) as { runs: Record<string, Rec> }).runs;
const FRAMES_600MS = 36; // число: кадров по 16 667 мкс в 0,6 с — как --switch b:D:0.6 эталона

/** Часы теста: пока не взяты (manual) — идут сами раз в 16 мс; дальше кадр — только window.__clock.frame(). */
const clock = () => {
  let t = 1000, cbs: FrameRequestCallback[] = [], id = 0; // число: мс — начало
  performance.now = () => t;
  window.requestAnimationFrame = cb => { cbs.push(cb); return ++id; };
  const c = { manual: false, frame() { const q = cbs; cbs = []; t += 16.667; for (const f of q) f(t); } }; // число: мс — 60 Гц
  setInterval(() => { if (!c.manual) c.frame(); }, 16);
  (window as never as { __clock: typeof c }).__clock = c;
};
type W = { __clock: { manual: boolean; frame(): void }; __out: { d0: number; from: number; order: number[]; war: number | null; multi: string[] };
  theo: { settled(): Promise<void>; log: { type: string; from?: number; to?: number; province?: number; tribe?: number; count?: number }[]; shell: { sliderDrag?: number | null };
    realmView(): { scale: number } | null; res: { image(p: string): { width: number } };
    game: { state: { rng: { main: { count: number; x: number } }; timer: { locks: number }; save: { game: { realm: { day: number; msPerDay: number; provinces: { items: { owner: number }[] } } } } } } } };

/** Кадры: до суток day от загрузки (или до войны союзника, или пока его провинции не кончились) либо n штук. */
const frames = (page: Page, o: { day?: number; n?: number }) => page.evaluate(async ({ day, n }) => {
  const w = window as never as W, ALLY = 4, o = w.__out; // число: Iztahuacan
  for (let i = 0; i < (n ?? 60 * 300); i++) { // число: предел — 300 с игры
    const r = w.theo.game.state.save.game.realm;
    if (day !== undefined && (r.day - o.d0 >= day || o.war !== null || !r.provinces.items.some(p => p.owner === ALLY))) return true;
    w.__clock.frame(); await w.theo.settled();
    for (const e of w.theo.log.slice(o.from)) {
      if (e.type === 'provinceOwner' && e.from === ALLY && e.to === 0) o.order.push(e.province!);
      if (e.type === 'days' && e.count! > 1) o.multi.push(`${r.day - o.d0 - e.count!}×${e.count}`);
      if (e.type === 'diplomacyLetter' && e.tribe === ALLY) o.war ??= r.day - o.d0;
    }
    o.from = w.theo.log.length;
    if (day !== undefined && o.war === null && w.theo.game.state.timer.locks) return false; // окно миссии — закроет тест
  }
  return day === undefined;
}, o);
async function until(page: Page, day: number, key: string) {
  for (let i = 0; i < 6; i++) { // число: окон миссий на пути
    if (await frames(page, { day })) return;
    await page.keyboard.press('Enter'); await frames(page, { n: 2 }); await page.keyboard.press(key); await frames(page, { n: 1 });
  }
  throw new Error(`сутки ${day} не настали`);
}

/** Состояние каталога → .tsg («сохранить .tsg» лаборатории). */
async function labSave(page: Page, ti: TestInfo, id: string): Promise<string> {
  await page.goto(`/?view=play&state=built/${id}&modules=${ALL}`);
  await expect(page.locator('#status')).toContainText(`открыто: built/${id}`, { timeout: 180_000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  const file = ti.outputPath(dl.suggestedFilename());
  await dl.saveAs(file);
  return file;
}
async function click(page: Page, x: number, y: number) { // точка картинки 800 (меню, окно Load)
  const w = await page.locator('#screen').evaluate(c => (c as HTMLCanvasElement).width), p = await framePoint(page, { x: x + (w - 800) / 2, y }); // число: картинка 800
  await page.mouse.move(p.x, p.y); await page.waitForTimeout(150); await page.mouse.down(); await page.waitForTimeout(100); await page.mouse.up(); await page.waitForTimeout(250); // число: мс
}
type Act = { key: string } | { day: number } | { drag: number } | { pause: true };
/** Одна партия: страница заново, загрузка, действия, до суток end; часы — теста. */
async function play(page: Page, web: boolean, file: string | null, acts: Act[], end: number) {
  await page.goto(`/play.html?mute&${web ? 'web' : 'classic'}`);
  await ready(page, 'menu');
  if (file) { // сначала — в слот 1; дальше та же позиция из хранилища, как у человека
    await page.locator('#open-tsg').setInputFiles(file);
    await expect(page.locator('#open-status')).toContainText('→ слот 1', { timeout: 10_000 });
  }
  await click(page, 43, 291); await ready(page, 'load', 30_000); // число: Load
  await click(page, 400, 156); await ready(page, 'realm', 30_000); // число: слот 1
  await settled(page); await settled(page);
  await realmPoint(page, 0, 0); // широкий Realm собран — точки больше не сдвинутся
  await page.evaluate(() => { const w = window as never as W; w.__clock.manual = true;
    w.__out = { d0: w.theo.game.state.save.game.realm.day, from: w.theo.log.length, order: [], war: null, multi: [] }; });
  expect(await page.evaluate(() => (window as never as W).theo.game.state.rng.main)).toEqual({ count: 0, x: 0x2a }); // Load Game 0x8144a0a
  let last = 'm';
  for (const a of acts) {
    if ('key' in a) { last = a.key; await page.keyboard.press(a.key); await frames(page, { n: 1 }); }
    else if ('day' in a) { await until(page, a.day, last); await frames(page, { n: FRAMES_600MS }); }
    else if ('pause' in a) {
      const p = await framePoint(page, await realmPoint(page, 279, 13)); // число: кнопка Pause Realm
      await page.mouse.move(p.x, p.y); await frames(page, { n: 1 }); await page.mouse.down(); await frames(page, { n: 1 }); await page.mouse.up(); await frames(page, { n: 1 });
    } else { // бегунок мышью одним движением, без кадров между — весь накопленный остаток идёт на новую шкалу
      const g = await page.evaluate(([track, knob]) => { const t = (window as never as W).theo; return { v: t.realmView()!.scale, t: t.res.image(track!).width - t.res.image(knob!).width }; }, [SLIDER.img, SLIDER.knob]);
      const at = async (v: number) => framePoint(page, await realmPoint(page, SLIDER.x + Math.ceil(((v - 1) * g.t) / 99) + 8, SLIDER.y + 15)); // число: шкала 1…100, точка взятия
      const p = await at(g.v), q = await at(a.drag);
      await page.mouse.move(p.x, p.y); await page.mouse.down();
      expect(await page.evaluate(() => (window as never as W).theo.shell.sliderDrag ?? null)).not.toBeNull();
      await page.mouse.move(q.x, q.y); await page.mouse.up(); await frames(page, { n: 1 });
      expect(await page.evaluate(() => (window as never as W).theo.game.state.save.game.realm.msPerDay)).toBe(1000 / a.drag); // число: мс_на_сутки
      last = 'm';
    }
  }
  await until(page, end, last);
  return page.evaluate(() => { const w = window as never as W, { order, war, multi } = w.__out; return { order, war, multi, state: JSON.stringify({ ...w.theo.game.state, tick: 0 }) }; }); // tick — такты с загрузки: сколько страница простояла на паузе
}
const SLOW_FAST = (change: Act): Act[] => [{ key: 'b' }, { day: 3 }, change];

for (const web of [true, false]) {
  test(`${web ? 'веб' : 'классика'}: загрузка дважды с одной скоростью — один ход; 1 → 100 клавишей и ползунком — другой`, async ({ page }, ti) => {
    test.setTimeout(400_000);
    const file = await labSave(page, ti, 'ally-annex');
    await page.addInitScript(clock);
    if (web) await page.setViewportSize(WEB);
    const a = await play(page, web, file, [{ key: 'm' }], 45), b = await play(page, web, null, [{ key: 'm' }], 45);
    expect(b.state === a.state, 'состояние партии — то же до байта').toBe(true);
    expect({ ...b, state: '' }).toEqual({ ...a, state: '' });
    expect({ ...a, state: '' }).toEqual({ order: [20, 21, 34, 17, 14], war: null, multi: [], state: '' });
    const key = await play(page, web, null, SLOW_FAST({ key: 'm' }), 45), slide = await play(page, web, null, SLOW_FAST({ drag: 100 }), 45);
    expect({ ...key, order: key.order.slice(0, 3), state: '' }).toEqual({ order: [20, 17, 14], war: web ? null : 18, multi: ['3×10'], state: '' });
    expect([...key.order].sort()).toEqual(web ? [14, 17, 20, 21, 34] : [14, 17, 20]); // число: веб — все провинции союзника
    expect({ ...slide, state: '' }).toEqual({ ...key, state: '' });
    expect(key.state === a.state).toBe(false);
  });

  test(`${web ? 'веб' : 'классика'}: save09 человека — ${web ? 'ход эталона, но без войны: перешли все семь' : 'исходы эталона'}`, async ({ page }) => {
    test.skip(!existsSync(HUMAN), 'нет сохранения человека');
    test.setTimeout(400_000);
    await page.addInitScript(clock);
    if (web) await page.setViewportSize(WEB);
    const cases: [string, Act[]][] = [['r1', [{ key: 'm' }]], ['drag22', [{ pause: true }, { drag: 100 }]], ['sw8', [{ key: 'b' }, { day: 8 }, { key: 'm' }]], ['flick15', [{ key: 'b' }, { day: 15 }, { drag: 100 }]]];
    for (const [i, [name, acts]] of cases.entries()) {
      const r = await play(page, web, i ? null : HUMAN, acts, 60), want = REC[name]!; // число: суток — все передачи save09
      if (!web) { expect({ order: r.order, war: r.war }, name).toEqual({ order: want.order, war: want.war?.day ?? null }); continue; }
      expect({ order: r.order.slice(0, want.order.length), war: r.war }, name).toEqual({ order: want.order, war: null });
      expect([...r.order].sort(), name).toEqual([14, 17, 20, 21, 30, 34, 38]); // число: все провинции Iztahuacan save09
    }
  });
}
