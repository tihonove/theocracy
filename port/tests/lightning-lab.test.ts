// Лаборатория молнии (этап 23): состояния lightning-* (states/built/lightning.ts) — бой копейщика с Spears of Lightning;
// вид `lightning` (src/app/lightning-lab.ts): таблица молний, владельцы предмета, журнал и кадр провинции с камерой на молнии —
// на настоящем бое (остальные модули — заглушки) и на заглушках (молний нет); снимки.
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
import { LIGHTNING_STATES } from '../states/built/lightning.ts';
import { lightningBearers, lightningCamera, lightningLabFrame, lightningTablesHtml, lightningUfos, lightningView } from '../src/app/lightning-lab.ts';
import { cellPx, pxToCell } from '../src/combat/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const PROV = 25; // число: провинция боёв
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Вход в 25 и t кадров провинции; бой — оригинала, остальное — заглушки. */
const real = (id: string, t: number) => open(`view=lightning&state=built/${id}&modules=combat=original&cmd=enterProvince:province=25&t=${t}`);
const stub = (id: string) => open(`view=lightning&state=built/${id}&cmd=enterProvince:province=25&t=3`);
const prov = (s: Session) => s.state.save.game.realm.provinces.items[PROV];
const IDS = LIGHTNING_STATES.map(b => b.id);
describe('состояния этапа 23 (lightning-*)', () => {
  it('не меньше 3, в каталоге, «собрано кодом», с описанием и пометками; детерминированы; копейщик с надетым предметом 27', async () => {
    expect(IDS.length).toBeGreaterThanOrEqual(3);
    for (const b of LIGHTNING_STATES) {
      expect(BUILT_STATES).toContain(b);
      expect(ORIGIN_TITLE[cat.find(x => x.id === `built/${b.id}`)!.origin]).toBe('собрано кодом');
      expect(b.description, b.id).toMatch(/📖|✅|❓/);
    }
    const a = await stub('lightning-duel'), b = await stub('lightning-duel');
    expect(Buffer.from(saveGame(a.state)).equals(Buffer.from(saveGame(b.state)))).toBe(true);
    const own = lightningBearers(prov(a));
    expect(own.map(m => [m.x, m.y, m.cur[2], m.bonus[2]])).toEqual([[119, 242, 80, 50]]); // число: ✅ setup L1 (maninfo): клетка, ATT 80, bonus +50
  });
  it('бой на настоящем модуле: молния появляется, живёт 18 кадров, стоит в клетке цели; на заглушках молний нет', async () => {
    for (const id of IDS) {
      const s = await real(id, 120);
      const hits = s.log.flatMap(r => r.events).filter(e => e.type === 'manHit');
      expect(hits.length, id).toBeGreaterThan(0);
    }
    const s = await real('lightning-duel', 35); // число: такт после броска (у эталона — кадр 158 от входа 124 ⇒ t≈34)
    const ls = lightningUfos(prov(s));
    expect(ls.length).toBe(1);
    const c = pxToCell(ls[0].x, ls[0].y);
    expect(cellPx(c.x, c.y)).toEqual([ls[0].x, ls[0].y]);
    expect(lightningUfos(prov(await real('lightning-duel', 35 + 18)))).toEqual([]); // число: 18 кадров жизни
    expect(lightningUfos(prov(await stub('lightning-duel')))).toEqual([]);
  });
});

describe('вид lightning', () => {
  it('зарегистрирован; таблицы молний, владельцев и журнал; камера на молнии; нет провинции — ошибка', async () => {
    expect(findView('lightning')?.title).toMatch(/молни/);
    const s = await real('lightning-duel', 35); // число: такт с молнией
    const html = lightningTablesHtml(s, PROV);
    expect(html).toContain('id="lt-list"');
    expect(html).toContain('id="lt-bearers"');
    expect(html).toMatch(/такт \d+: manHit/);
    expect(lightningCamera(prov(s))).not.toBeNull();
    const st = await stub('lightning-duel');
    expect(lightningTablesHtml(st, PROV)).toContain('lt-none');
    expect(lightningTablesHtml(st, 999)).toContain('lt-error'); // число: нет такой провинции
    expect(lightningCamera(prov(st))).toBeNull();
    const closed = await open('view=lightning&state=built/lightning-duel&t=0');
    expect(lightningTablesHtml(closed, PROV)).toContain('lt-closed');
    expect(lightningTablesHtml(await open('view=lightning&state=init&t=0'), PROV)).toContain('lt-nobody');
  });
  it('кадр с молнией и рендер вида в DOM-заглушку', async () => {
    const s = await real('lightning-duel', 35); // число: такт с молнией
    const f = await lightningLabFrame(s.files, s.state, PROV);
    expect(f.width).toBe(800);
    const f2 = await lightningLabFrame(s.files, s.state, PROV, { x: 3500, y: 2200 }); // число: камера адресом
    expect(f2.width).toBe(800);
    const side = { innerHTML: '' }, frame = { innerHTML: '' }, wrap = { innerHTML: '' };
    const el = { ...wrap, querySelector: (q: string) => (q === '#lt-wrap' ? (wrap.innerHTML ? {} : null) : q === '#lt-side' ? side : frame) } as unknown as HTMLElement;
    let called = 0;
    lightningView(async (_e, fr) => { called++; await fr(); }).render(el, s);
    expect(side.innerHTML).toContain('lt-list');
    expect(called).toBe(1);
  });
});

describe('снимки (регрессия)', () => {
  it('кадры вида lightning (sha256 пикселей): бросок, разгар молнии, конец, ближний бой, толпа', async () => {
    const out: Record<string, string> = {};
    for (const [id, t] of [['lightning-duel', 35], ['lightning-duel', 42], ['lightning-duel', 51], ['lightning-melee', 30], ['lightning-crowd', 40]] as const) { // число: такты
      const s = await real(id, t);
      const f = await lightningLabFrame(s.files, s.state, PROV);
      out[`${id}@${t}`] = createHash('sha256').update(f.px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/lightning-lab/frames.json');
  });
  it('таблицы вида lightning по состояниям', async () => {
    for (const id of IDS) await expect(lightningTablesHtml(await real(id, 40), PROV)).toMatchFileSnapshot(`./__snapshots__/lightning-lab/${id}.html`); // число: тактов
  });
});
