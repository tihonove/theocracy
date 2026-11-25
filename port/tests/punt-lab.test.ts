// Лаборатория лодки испанцев (этап 23): состояния punt-* (states/built/punt.ts) — лодка у берега в 25, 15, 32, высадка в 5 без
// лодки, канун первой высадки; вид `punt` (src/app/punt-lab.ts): таблица провинций высадки, лодки, журнал и кадр провинции —
// на настоящих миссиях (остальные модули — заглушки) и на заглушке миссий (лодки нет); снимки.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { saveGame } from '../src/core/index.ts';
import { buildCatalog, ORIGIN_TITLE, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { PUNT_STATES } from '../states/built/punt.ts';
import { puntLabFrame, puntProvince, puntTablesHtml, puntView } from '../src/app/punt-lab.ts';
import { PUNT_POINTS } from '../src/missions/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Вход в `p` и t кадров; миссии — оригинала, остальное — заглушки. */
const real = (id: string, p: number, t = 2) => open(`view=punt&state=built/${id}&modules=missions=original&cmd=enterProvince:province=${p}&t=${t}`);
const stub = (id: string, p: number) => open(`view=punt&state=built/${id}&cmd=enterProvince:province=${p}&t=2`);
const prov = (s: Session, p: number) => s.state.save.game.realm.provinces.items[p];
const IDS = PUNT_STATES.map(b => b.id);
const ENTER: Record<string, number> = { 'punt-25': 25, 'punt-15': 15, 'punt-32': 32, 'punt-5': 5, 'punt-landing-eve': 25 }; // число: провинции входа
const LANDED = 'view=punt&state=built/punt-landing-eve&modules=missions=original&t=24&cmd=20@enterProvince:province=25'; // число: такты (сутки — 12)
/** Снимок состояния: вход и 2 кадра; канун высадки — сутки на Realm (высадка), затем вход. */
const shotOf = (id: string) => (id === 'punt-landing-eve' ? open(LANDED) : real(id, ENTER[id]));

describe('состояния этапа 23 (punt-*)', () => {
  it('не меньше 3, в каталоге, «собрано кодом», с описанием и пометками; детерминированы', async () => {
    expect(IDS.length).toBeGreaterThanOrEqual(3);
    for (const b of PUNT_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    const a = await stub('punt-25', 25), b = await stub('punt-25', 25);
    expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state)))).toBe(true);
  });
  it('лодка у берега в 25, 15, 32 (точка таблицы); в 5 — флаг без лодки; на заглушке миссий — лодки нет', async () => {
    for (const p of [25, 15, 32]) {
      const s = await real(`punt-${p}`, p);
      expect(prov(s, p).punts, `${p}`).toEqual([{ ...PUNT_POINTS[p], frame: 0 }]);
    }
    const s5 = await real('punt-5', 5);
    expect(prov(s5, 5).puntChecked).toBe(1);
    expect(prov(s5, 5).punts).toBeUndefined();
    expect(prov(await stub('punt-25', 25), 25).punts).toBeUndefined();
  });
  it('канун высадки: сутки → высадка в 25, puntChecked[25] = 1 (на Realm лодки нет); вход → лодка', async () => {
    const eve = await open('view=punt&state=built/punt-landing-eve&modules=missions=original&t=18'); // число: тактов (сутки — 12)
    expect(eve.log.some(r => r.events.some(e => e.type === 'spainLanding' && e.province === 25))).toBe(true); // число: провинция
    expect(prov(eve, 25).puntChecked).toBe(1);
    expect(prov(eve, 25).punts).toBeUndefined();
    const s = await open(LANDED);
    expect(prov(s, 25).punts).toHaveLength(1);
    expect(puntTablesHtml(s, 25)).toMatch(/такт \d+: puntAdded province=25 x=3556 y=712/);
  });
});

describe('вид punt', () => {
  it('зарегистрирован; таблицы: провинции высадки, лодки, журнал; не открыта; нет провинции — ошибка', async () => {
    expect(findView('punt')?.title).toMatch(/лодка/);
    const s = await real('punt-25', 25);
    const html = puntTablesHtml(s, 25);
    expect(html).toContain('id="pt-provs"');
    expect(html).toContain('id="pt-punts"');
    expect(html).toMatch(/такт \d+: puntAdded province=25/);
    const closed = await open('view=punt&state=built/punt-25&modules=missions=original');
    expect(puntTablesHtml(closed, 25)).toContain('pt-closed');
    expect(puntTablesHtml(closed, 25)).toContain('pt-none');
    expect(puntTablesHtml(s, 999)).toContain('pt-error'); // число: нет такой провинции
    expect(puntProvince(closed.state, {})).toBe(25); // число: по умолчанию — 25
    expect(puntProvince(s.state, { prov: 15 })).toBe(15); // число: адрес prov
  });
  it('кадр и рендер вида в DOM-заглушку', async () => {
    const s = await real('punt-15', 15);
    const f = await puntLabFrame(s.files, s.state, 15);
    expect(f.width).toBe(800);
    const side = { innerHTML: '' }, frame = { innerHTML: '' }, wrap = { innerHTML: '' };
    const el = { ...wrap, querySelector: (q: string) => (q === '#pt-wrap' ? (wrap.innerHTML ? {} : null) : q === '#pt-side' ? side : frame) } as unknown as HTMLElement;
    let called = 0;
    puntView(async (_e, fr) => { called++; await fr(); }).render(el, s);
    expect(side.innerHTML).toContain('pt-punts');
    expect(called).toBe(1);
  });
});

describe('снимки (регрессия)', () => {
  it('кадры вида punt (sha256 пикселей) по состояниям', async () => {
    const out: Record<string, string> = {};
    for (const id of IDS) {
      const s = await shotOf(id);
      const f = await puntLabFrame(s.files, s.state, ENTER[id]);
      out[id] = createHash('sha256').update(f.px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/punt-lab/frames.json');
  });
  it('таблицы вида punt по состояниям', async () => {
    for (const id of IDS) await expect(puntTablesHtml(await shotOf(id), ENTER[id])).toMatchFileSnapshot(`./__snapshots__/punt-lab/${id}.html`);
  });
});
