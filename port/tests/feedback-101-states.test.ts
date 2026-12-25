// Этап 101, замечание 61: состояние лаборатории built/fb101-archer-loot (states/built/feedback-101.ts) — путь человека ядром со
// всеми модулями игры: войти в 25, лучник подбирает лук и топор (manPickUp), бросает оба командой кнопок панели (dropItem).
// Мышью то же — e2e tests/e2e/drop-101-game.spec.ts. Нужны файлы игры (init.dat).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadGame, menOf, saveGame, type Command, type GameState, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { openSession } from '../src/lab/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES } from '../src/registry.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB101_ARCHER, FB101_STATES } from '../states/built/feedback-101.ts';

const HOME = 25, ITEMS = 9, CASTE_MITEM = 5, GHOST = 10, BOW = 35, AXE = 15; // число: провинция, племя и каста cMitemObj, призрак, предметы
const src: StateSource = {
  files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const ground = (s: GameState) => (s.save.game.realm.provinces.items[HOME]!.men[ITEMS]?.singles ?? []).filter(o => o.caste === CASTE_MITEM && o.doing !== GHOST && o.mitem?.item);
const archer = (s: GameState) => menOf(s.save.game.realm.provinces.items[HOME]!.men[0]!).find(m => m.index === FB101_ARCHER) as Man;

describe('состояние built/fb101-archer-loot', () => {
  it('в каталоге; .tsg туда-обратно цел; войти, подобрать оба, бросить оба кнопками панели (dropItem)', async () => {
    expect(BUILT_STATES).toContain(FB101_STATES[0]);
    const cat = buildCatalog(readOracleDescs());
    const sess = await openSession(cat, src, parseAddress(`view=play&state=built/fb101-archer-loot&modules=${PLAY_MODULES}&cmd=enterProvince:province=${HOME}`));
    const s = sess.state, r = sess.runner; // карта 25 готова (world.prepare по cmd адреса)
    r.halted = false;
    expect(loadGame(saveGame(s)).save.game.realm.provinces.items[HOME]!.men[ITEMS]).toEqual(s.save.game.realm.provinces.items[HOME]!.men[ITEMS]);
    expect(ground(s).map(o => o.mitem!.item!.type).sort((a, b) => a - b)).toEqual([AXE, BOW]);
    const ev: string[] = [];
    const send = (c: Command, n = 1) => { r.send(c); for (let i = 0; i < n; i++) ev.push(...r.stepBy().filter(e => e.type === 'unhandled').map(e => JSON.stringify(e))); };
    send({ type: 'enterProvince', province: HOME });
    const ar = archer(s);
    expect(ar.items).toEqual([]);
    for (const type of [BOW, AXE]) {
      const o = ground(s).find(g => g.mitem!.item!.type === type)!;
      send({ type: 'manPickUp', tribe: 0, province: HOME, men: [ar.index], item: o.index });
      for (let i = 0; i < 400 && !archer(s).items.some(it => it.type === type); i++) r.stepBy(); // число: кадров на подход
    }
    expect(archer(s).items.map(i => [i.type, i.flag])).toEqual([[BOW, 1], [AXE, 0]]); // лук надет, топор лучнику не по касте
    send({ type: 'dropItem', tribe: 0, province: HOME, man: ar.index, slot: 1 });
    expect(archer(s).items.map(i => i.type)).toEqual([BOW]);
    send({ type: 'dropItem', tribe: 0, province: HOME, man: ar.index, slot: 0 });
    expect(archer(s).items).toEqual([]);
    expect(ground(s).map(o => [o.mitem!.item!.type, o.mitem!.item!.flag]).sort((a, b) => a[0]! - b[0]!)).toEqual([[AXE, 0], [BOW, 0]]);
    expect(ev).toEqual([]);
  }, 300_000);
});
