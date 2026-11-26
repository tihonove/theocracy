// Этап 24, кусок Е: вид лаборатории far-orders (src/app/far-orders-lab.ts) и состояния каталога built/far-select,
// built/guard-priest, built/guard-priest-selected — открываются адресом лаборатории, кадр считается в node.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { loadGame, menOf, type GameEvent } from '../src/core/index.ts';
import { farOrdersFrame, farOrdersOpts } from '../src/app/far-orders-lab.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FAR_SELECT_STATES } from '../states/built/far-select.ts';
import { gameFile } from './lib/data.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const q = (s: string) => farOrdersOpts(new URLSearchParams(s));

describe('вид far-orders и состояния этапа 24 (кусок Е)', () => {
  it('состояния в каталоге (≥ 3), с пометками; вид в реестре лаборатории', () => {
    expect(FAR_SELECT_STATES.length).toBeGreaterThanOrEqual(3);
    for (const b of FAR_SELECT_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('far-orders')).toBeDefined();
  });

  it('адрес: дальний вид по умолчанию; рамка выделяет своих по порядку набора, строка — manSelect и приказ тем же кодом, что ввод', async () => {
    expect(q('')).toMatchObject({ v: 1 });
    expect(q('sel=1,2,3,4&order=5,6&add=1')).toMatchObject({ sel: [1, 2, 3, 4], order: [5, 6], add: true });
    const st = FAR_SELECT_STATES.find(b => b.id === 'far-select')!.build(loadGame(gameFile('data/campaign/init.dat')));
    const r = await farOrdersFrame(files, st, q('sel=200,150,500,400&order=600,500'));
    expect(r.run.sc.viewId).toBe(1);
    expect(r.run.selected.length).toBeGreaterThan(0);
    expect(r.run.select).toEqual({ type: 'manSelect', tribe: 0, province: 25, men: r.run.selected });
    expect(r.run.orders.length).toBeGreaterThan(0);
    expect(r.run.orders.flatMap(c => ('men' in c ? c.men : []))).toEqual(expect.arrayContaining(r.run.selected));
    expect(r.status).toMatch(/^экран: far-orders; вид 1; выделено \d+: /);
    expect(r.f.px.some(v => v !== 0)).toBe(true);
    const none = await farOrdersFrame(files, st, q(''));
    expect(none.status).toContain('выделено никого; manSelect: —; приказ: —');
  });

  it('лаборатория: guard-priest — жрец охраной колдует сам (80 кадров); guard-priest-selected (бит +0xf8 0x80) — нет; снятие выделения командой — колдует', async () => {
    const REAL = 'modules=combat=original,magic=original&cmd=enterProvince:province=25';
    const spells = (log: { events: GameEvent[] }[]) => log.flatMap(l => l.events).filter(e => e.type === 'spellStarted').length;
    const free = await openSession(cat, src, parseAddress(`view=province&state=built/guard-priest&${REAL}&t=80`));
    expect(spells(free.log)).toBeGreaterThan(0);
    const sel = await openSession(cat, src, parseAddress(`view=province&state=built/guard-priest-selected&${REAL}&t=80`));
    const p = sel.state.save.game.realm.provinces.items[25];
    expect(menOf(p.men[0]).filter(m => m.unkF8 & 0x80)).toHaveLength(1); // число: бит «выделен»
    expect(spells(sel.log)).toBe(0);
    const un = await openSession(cat, src, parseAddress(`view=province&state=built/guard-priest-selected&${REAL}&cmd=1@manSelect:tribe=0,province=25,men=0.&t=80`));
    expect(spells(un.log)).toBeGreaterThan(0);
  }, 120_000);
});
