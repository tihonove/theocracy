// Лаборатория этапа 13 (критерий 4): «полная игра без заглушек» — вид `play` (src/app/playthrough-lab.ts) на состояниях
// сквозной партии (states/built/playthrough.ts, собраны командами всеми модулями игры). Каждое «вид × состояние» этапа
// открывается и с модулями игры (PLAY_MODULES — все настоящие), и на заглушках; кадр не пуст; «перед боем» + вход — бой идёт.
// Снимки (регрессия): сводка вида на заглушках и sha256 кадров — tests/__snapshots__/playthrough-lab/.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { BUILDING_TYPES, newGame } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView, VIEWS } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { PLAYTHROUGH_STATES } from '../states/built/playthrough.ts';
import { fullGame, playLabFrame, playTablesHtml, playView, SIM_ASPECTS } from '../src/app/playthrough-lab.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { INIT_DAT } from '../src/app/session.ts';
import { mapFlags, placeError } from '../src/economy/place.ts';
import { soakWorld } from './playthrough/lib/soak-world.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const IDS = PLAYTHROUGH_STATES.map(b => b.id);
const open = (q: string): Promise<Session> => openSession(cat, src, parseAddress(q));
const play = (id: string, extra = '') => open(`view=play&state=built/${id}&modules=${PLAY_MODULES}${extra}`);
const stub = (id: string) => open(`view=play&state=built/${id}&game=pause`);
const nonBlack = (px: Uint16Array) => px.reduce((a, v) => a + (v ? 1 : 0), 0);

describe('лаборатория «полная игра» (вид play) — состояния этапа 13', () => {
  it('состояний этапа не меньше 10, все в каталоге; вид play есть; адреса — в how-to-run.md', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(10);
    for (const b of PLAYTHROUGH_STATES) expect(BUILT_STATES).toContain(b);
    expect(findView('play')?.title).toMatch(/полная игра/);
    expect(VIEWS.filter(v => v.id === 'play')).toHaveLength(1);
    const doc = readFileSync(new URL('../../stages/13-playthrough/out/how-to-run.md', import.meta.url), 'utf8');
    expect(IDS.filter(id => !doc.includes(`built/${id}`))).toEqual([]);
  });

  it.each(IDS)('%s: открывается с модулями игры (все настоящие) и на заглушках; кадр не пуст', async id => {
    const s = await play(id, '&t=2');
    expect(fullGame(s)).toBe(true);
    for (const a of SIM_ASPECTS) expect(s.modules[a].impl, a).not.toBe('stub');
    const h = playTablesHtml(s);
    expect(h).toContain('id="pt-full">полная игра');
    expect(h).toContain(`id="pt-flow">${s.state.flow}`);
    const f = await playLabFrame(s.files, s.state);
    expect(nonBlack(f.px)).toBeGreaterThan(800 * 300); // число: кадр в основном не чёрный
    const z = await stub(id);
    expect(fullGame(z)).toBe(false);
    for (const a of SIM_ASPECTS) expect(z.modules[a].impl, a).toBe('stub');
    expect(playTablesHtml(z)).toContain('есть заглушки');
    expect(nonBlack((await playLabFrame(z.files, z.state)).px)).toBeGreaterThan(800 * 300); // число: кадр
  }, 120_000);

  it('pt-gates + вход в 31 (команда адреса): провинция, бой идёт — удары в журнале, кадр — провинция', async () => {
    const s = await play('pt-gates', '&cmd=enterProvince:province=31&t=1');
    expect(s.state.screen).toMatchObject({ kind: 'province', province: 31 });
    const ev: string[] = [];
    for (let i = 0; i < 700 && !ev.includes('manHit'); i++) ev.push(...s.step().map(e => e.type)); // число: тактов — первые удары около 400-го кадра
    expect(ev).toContain('manHit');
    expect(playTablesHtml(s)).toContain('id="pt-screen">провинция 31');
    expect(nonBlack((await playLabFrame(s.files, s.state)).px)).toBeGreaterThan(800 * 300); // число: кадр
    for (let i = 0; i < 600 && s.state.screen.kind === 'province'; i++) ev.push(...s.step().map(e => e.type)); // число: тактов — до конца боя
    expect(ev).toContain('battleEnd'); // 24 бойца против армии 178 — бой кончается, партия выходит в Realm
    expect(s.state.screen.kind).toBe('realm');
  }, 300_000);

  it('состояния — те точки партии, что обещают описания', async () => {
    const st = async (id: string) => (await stub(id)).state;
    const units = (s: Awaited<ReturnType<typeof st>>) => s.save.game.realm.realmUnits.items.filter(u => u.fields[4] === 0).length; // число: поле 4 — племя отряда
    expect(units(await st('pt-march'))).toBe(1);
    const gates = await st('pt-gates');
    expect(gates.save.game.tribes[0].relation[1]).toBe(1); // число: война с Axocopan (relation 1)
    expect(gates.save.game.realm.provinces.items[31].enterPositions.some(e => e.men.singles.length + e.men.groups.length > 0)).toBe(true); // число: 31
    const bar = (await st('pt-training')).save.game.realm.provinces.items[25].buildings.find(b => BUILDING_TYPES[b.type] === 'Barrack1')!; // число: 25
    expect(bar.school?.educatedCaste).toBe(26); // число: Swordsman
    expect(bar.assignedMen[25]).toBeGreaterThan(0); // число: каста Slave
    expect((await st('pt-built')).save.game.realm.provinces.items[25].buildings.find(b => BUILDING_TYPES[b.type] === 'Hut' && b.x === 49)?.underConstruction).toBe(0); // число: 25, лесопилка (49, 36)
    expect((await st('pt-year')).save.game.realm.day - (await st('pt-month')).save.game.realm.day).toBeGreaterThan(300); // число: год
    expect((await st('pt-famine')).flow).toBe('playing');
  }, 300_000);

  it('клетки построек состояний свободны на карте 25 (проверка места экономики, поставленные подряд)', async () => {
    const files = diskFiles(), s = newGame(await files.read(INIT_DAT));
    const sw = await soakWorld(files, () => s);
    await sw.prepare(s, 25); // число: провинция 25
    const t = sw.world.terrain(25)!, p = s.save.game.realm.provinces.items[25]; // число: 25
    const at = [['Hut', 49, 36], ['School1', 34, 54], ['Store1', 52, 50]] as const; // число: клетки states/built/playthrough.ts AT
    for (const [name, x, y] of at) {
      const type = BUILDING_TYPES.indexOf(name);
      expect(placeError(s, p, { type, x, y, tribe: 0 }, t, mapFlags(t, p), sw.params), name).toBe(0);
      p.buildings.push({ ...structuredClone(p.buildings[0]), type, x, y, index: 60000 + p.buildings.length }); // число: свободный номер
    }
  });

  it('вид play рисует в контейнер (DOM-заглушка): обёртка, сводка, кадр', async () => {
    const s = await stub('pt-month');
    const tables = { innerHTML: '' }, frame = {};
    const el = { innerHTML: '', querySelector: (q: string) => (q === '#pt-wrap' ? (el.innerHTML ? {} : null) : q === '#pt-tables' ? tables : q === 'canvas' ? null : frame) };
    let painted: Promise<{ screen: string }> | null = null;
    playView((_e, f) => { painted = f(); return painted.then(() => undefined); }).render(el as never, s);
    expect(el.innerHTML).toContain('pt-wrap');
    expect(tables.innerHTML).toContain('pt-modules');
    expect((await painted!).screen).toBe('realm');
  });
});

describe('снимки (регрессия): сводка вида play и кадр', () => {
  it('сводка на заглушках', async () => {
    for (const id of IDS) await expect(playTablesHtml(await stub(id))).toMatchFileSnapshot(`./__snapshots__/playthrough-lab/${id}.html`);
  }, 300_000);
  it('кадр (sha256 пикселей) на заглушках', async () => {
    const out: Record<string, string> = {};
    for (const id of IDS) {
      const s = await stub(id);
      out[id] = createHash('sha256').update((await playLabFrame(s.files, s.state)).px).digest('hex');
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot('./__snapshots__/playthrough-lab/frames.json');
  }, 300_000);
});
