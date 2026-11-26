// Лаборатория окна еды (этап 24, кусок А): состояния food-* (states/built/food-window.ts) — красная и зелёная полоса, люди +
// ламы + ягуары, только животные, оружейная с Days left; вид `food` (src/app/food-lab.ts): окно еды Province Info отдельно и
// таблица расчёта FoodWindow_RecalcBalance на заглушках остальных модулей; снимки таблиц и кадров (регрессия).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homeProvince, saveGame } from '../src/core/index.ts';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { FOOD_WINDOW } from '../src/view/panels/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FOOD_WINDOW_STATES } from '../states/built/food-window.ts';
import { foodRows, foodTablesHtml, foodView, foodWindowFrame } from '../src/app/food-lab.ts';
import { armouriesOf, armouryRows } from '../src/app/armoury-lab.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
const real = (id: string) => open(`view=food&state=built/${id}&modules=economy=original&game=pause`);
const stub = (id: string) => open(`view=food&state=built/${id}&game=pause`);
const IDS = FOOD_WINDOW_STATES.map(b => b.id);
const vals = async (id: string) => foodRows(await real(id))!.rows.map(r => r.value);

describe('состояния куска А этапа 24 (food-*)', () => {
  it('не меньше 4, в каталоге, «собрано кодом», с описанием и пометками; без BuildEnv — понятная ошибка', async () => {
    expect(IDS.length).toBeGreaterThanOrEqual(4);
    for (const b of FOOD_WINDOW_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    const init = await cat.find(e => e.id === 'init')!.load(src);
    expect(() => FOOD_WINDOW_STATES[0].build(init)).toThrow(/BuildEnv/);
  });

  it('что сказано в описании: красная, зелёная, три строки, без людей, Days left 200', async () => {
    const [red] = await vals('food-red');
    expect(red).toBeGreaterThan(0);
    expect(red).toBeLessThan(1);
    const [green] = await vals('food-green');
    expect(green).toBeGreaterThanOrEqual(1);
    const an = await vals('food-animals');
    expect(an[0]).toBeGreaterThan(0);
    expect(an[1]).toBeGreaterThan(0);
    expect(an[2]).toBe(0);
    expect((await vals('food-animals-only'))).toEqual([null, 0, 0]);
    // этап 31: мясо — людям больше, чем без ранчо; с ламами и ягуарами — у ягуаров > 0
    const [meat] = await vals('food-meat');
    expect(meat).toBeGreaterThan(red!);
    const ma = await vals('food-meat-animals');
    expect(ma.every(v => typeof v === 'number' && v > 0), JSON.stringify(ma)).toBe(true);
    const arm = await real('food-armoury-days');
    expect(armouriesOf(homeProvince(arm.state.save))).toHaveLength(1);
    expect(armouryRows(arm)[0]).toMatchObject({ slaves: 5, daysLeft: 200 });
  });

  it('детерминированы: две сборки — одни и те же байты', async () => {
    const a = await stub('food-animals'), b = await stub('food-animals');
    expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state)))).toBe(true);
  });
});

describe('вид food', () => {
  it('зарегистрирован; таблица расчёта; на заглушке — пометка; провинции нет — ошибка', async () => {
    expect(findView('food')?.title).toMatch(/Окно еды/);
    const s = await stub('food-red');
    const html = foodTablesHtml(s);
    expect(html).toContain('id="food-rows"');
    expect(html).toContain('заглушка');
    expect(foodTablesHtml(s, 999)).toContain('food-error'); // число: нет такой провинции
    expect(foodRows(s, 999)).toBeNull(); // число: то же
  });

  it('кадр: только окно еды (вне — чёрное), полоса есть; рендер вида в DOM-заглушку', async () => {
    const s = await real('food-green');
    const f = await foodWindowFrame(s, new URLSearchParams(''));
    expect(f.width).toBe(800);
    const w = FOOD_WINDOW;
    let outside = 0, inside = 0;
    for (let y = 0; y < f.height; y++) for (let x = 0; x < f.width; x++) {
      const inW = x >= w.x && y >= w.y && x < w.x + w.w && y < w.y + w.h;
      if (f.px[y * f.width + x]) { if (inW) inside++; else outside++; }
    }
    expect(inside).toBeGreaterThan(0);
    expect(outside).toBeLessThan(64 * 64); // число: курсор лаборатории может лечь вне окна
    const html: { innerHTML: string } & Record<string, unknown> = { innerHTML: '' };
    const side = { innerHTML: '' }, frame = { innerHTML: '' };
    const el = { ...html, querySelector: (q: string) => (q === '#food-wrap' ? (html.innerHTML ? {} : null) : q === '#food-side' ? side : frame) } as unknown as HTMLElement;
    let called = 0;
    foodView(async (_e, fr) => { called++; await fr(); }).render(el, s);
    expect(side.innerHTML).toContain('food-rows');
    expect(side.innerHTML).toContain('зелёная');
    expect(called).toBe(1);
  });
});

describe('снимки (регрессия)', () => {
  it('таблицы вида food по состояниям, economy=original', async () => {
    for (const id of IDS) await expect(foodTablesHtml(await real(id))).toMatchFileSnapshot(`./__snapshots__/food-window-lab/${id}.html`);
  });
  it('кадр окна еды (sha256 пикселей) по состояниям, economy=original', async () => {
    const out: Record<string, string> = {};
    for (const id of IDS) out[id] = createHash('sha256').update((await foodWindowFrame(await real(id), new URLSearchParams(''))).px).digest('hex');
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/food-window-lab/frames.json');
  });
});
