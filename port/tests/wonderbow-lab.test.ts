// Лаборатория Wonderbow (этап 23): состояния wb-armoury-* (states/built/wonderbow.ts) — оружейная в начале цикла, в середине,
// изделие готово, нет дерева, рабов меньше рецепта; вид `armoury` (src/app/armoury-lab.ts): таблица цикла и панель
// оружейной (panel-bld) на заглушках остальных модулей; снимки таблиц и кадра панели (регрессия).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homeProvince, menOf, saveGame } from '../src/core/index.ts';
import { ARM, C } from '../src/economy/index.ts';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { WONDERBOW_STATES } from '../states/built/wonderbow.ts';
import { armouriesOf, armouryPanelFrame, armouryRows, armouryTablesHtml, armouryView } from '../src/app/armoury-lab.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Вид armoury по состоянию: экономика оригинала (real) или все заглушки (stub). */
const real = (id: string, game = 'pause') => open(`view=armoury&state=built/${id}&modules=economy=original&game=${game}`);
const stub = (id: string) => open(`view=armoury&state=built/${id}&game=pause`);
const IDS = WONDERBOW_STATES.map(b => b.id);
const arm = (s: Session) => armouriesOf(homeProvince(s.state.save))[0];
const wonderbows = (s: Session) => homeProvince(s.state.save).men.flatMap(menOf).filter(m => m.caste === C.Dragonkiller && m.cur[0] > 0);

describe('состояния этапа 23 (wb-armoury-*)', () => {
  it('не меньше 3, в каталоге, «собрано кодом», с описанием и пометками; без BuildEnv — понятная ошибка', async () => {
    expect(IDS.length).toBeGreaterThanOrEqual(3);
    for (const b of WONDERBOW_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    const init = await cat.find(e => e.id === 'init')!.load(src);
    expect(() => WONDERBOW_STATES[0].build(init)).toThrow(/BuildEnv/);
  });

  it('что сказано в описании: woodUsed, рабы, Wonderbow, Days left', async () => {
    const start = await stub('wb-armoury-start');
    expect(arm(start).armoury).toEqual([0, 0, 1, 86400]);
    expect(armouryRows(start)[0]).toMatchObject({ slaves: 10, daysLeft: 100, working: true, step: 172800, nextWoodDays: 1 });
    const mid = await stub('wb-armoury-middle');
    expect(arm(mid).armoury![ARM.woodUsed]).toBe(25);
    expect(armouryRows(mid)[0].daysLeft).toBe(50);
    const done = await stub('wb-armoury-done');
    expect(wonderbows(done).length).toBe(1);
    expect(arm(done).assignedMen[C.Slave]).toBe(5);
    expect(armouryRows(done)[0]).toMatchObject({ wood: '0/50', slavesUsed: '0/5', daysLeft: 200 });
    const nowood = await stub('wb-armoury-nowood');
    expect(arm(nowood).armoury![ARM.woodUsed]).toBe(0);
    expect(armouryRows(nowood)[0]).toMatchObject({ daysLeft: -1, working: false });
    const short = await stub('wb-armoury-short');
    expect(arm(short).armoury!.slice(0, 2)).toEqual([3, 50]);
    expect(armouryRows(short)[0]).toMatchObject({ slaves: 0, daysLeft: -1, short: 2 });
    expect(wonderbows(short).length).toBe(0);
  });

  it('детерминированы: две сборки — одни и те же байты', async () => {
    const a = await stub('wb-armoury-middle'), b = await stub('wb-armoury-middle');
    expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state)))).toBe(true);
  });
});

describe('вид armoury', () => {
  it('зарегистрирован; таблица цикла и журнал; на заглушке — пометка; провинции нет — ошибка', async () => {
    expect(findView('armoury')?.title).toMatch(/Wonderbow/);
    const s = await stub('wb-armoury-start');
    const html = armouryTablesHtml(s);
    expect(html).toContain('id="arm-rows"');
    expect(html).toContain('заглушка');
    expect(armouryTablesHtml(s, 999)).toContain('arm-error'); // число: нет такой провинции
    expect(armouryRows(s, 999)).toEqual([]); // число: нет такой провинции
    const none = await stub('wb-armoury-start');
    homeProvince(none.state.save).buildings = homeProvince(none.state.save).buildings.filter(b => !b.armoury);
    expect(armouryTablesHtml(none)).toContain('arm-none');
  });

  it('с экономикой оригинала время двигает цикл: шаг суток — единица дерева раз в 2 суток; изделие — журнал', async () => {
    const s = await real('wb-armoury-start', 'run');
    s.stepDay(); s.stepDay();
    expect(arm(s).armoury![ARM.woodUsed]).toBe(1);
    const d = await real('wb-armoury-middle', 'run');
    for (let k = 0; k < 52 && wonderbows(d).length === 0; k++) d.stepDay(); // число: суток до изделия (50 + запас)
    expect(wonderbows(d).length).toBe(1);
    const html = armouryTablesHtml(d);
    expect(html).toMatch(/Wonderbow №\d+/);
    expect(html).toMatch(/раб №\d+ погиб/);
    expect(html).toContain('original');
  });

  it('кадр панели оружейной (panel-bld): Days left и числа — из экономики; рендер вида в DOM-заглушку', async () => {
    const s = await real('wb-armoury-middle');
    const f = await armouryPanelFrame(s, new URLSearchParams(''));
    expect(f.width).toBe(800);
    const html: { innerHTML: string } & Record<string, unknown> = { innerHTML: '' };
    const side = { innerHTML: '' }, frame = { innerHTML: '' };
    const el = { ...html, querySelector: (q: string) => (q === '#arm-wrap' ? (html.innerHTML ? {} : null) : q === '#arm-side' ? side : frame) } as unknown as HTMLElement;
    let called = 0;
    armouryView(async (_e, fr) => { called++; await fr(); }).render(el, s);
    expect(side.innerHTML).toContain('arm-rows');
    expect(called).toBe(1);
  });
});

describe('снимки (регрессия)', () => {
  it('таблицы вида armoury по состояниям (экономика — заглушка, числа — функции модуля)', async () => {
    for (const id of IDS) await expect(armouryTablesHtml(await stub(id))).toMatchFileSnapshot(`./__snapshots__/wonderbow-lab/${id}.html`);
  });
  it('кадр панели оружейной (sha256 пикселей) по состояниям, economy=original', async () => {
    const out: Record<string, string> = {};
    for (const id of IDS) {
      const f = await armouryPanelFrame(await real(id), new URLSearchParams(''));
      out[id] = createHash('sha256').update(f.px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/wonderbow-lab/panel-frames.json');
  });
});
