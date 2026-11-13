// Сквозной путь в node (критерий 10; браузерный двойник — tests/e2e/flow.spec.ts): старт → Prophecy → Ok (провинция 25)
// → Escape → Realm → вход в свою провинцию → выход → Save → Exit в меню → Load → то же состояние.
// «То же» — байты saveGame: слот = saveGame(партия до сохранения, с именем позиции); после загрузки saveGame даёт слот
// с обращённым порядком членов отрядов (Д-1: загрузка оригинала переворачивает их, loadNormalize ядра — так же), поэтому
// сравнение — после обратного переворота (loadNormalize — инволюция); кадр Realm до и после — попиксельно.
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { formatDay, loadGame, loadNormalize, readSave, saveGame, saveTitle, withTitle, writeSave } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { buildPortSaves, click, newGame, OWN_PROVINCE_AT, toRealm } from './lib/port-saves.ts';

const files = diskFiles();
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

describe('сквозной путь: старт → Prophecy → провинция → Realm → провинция → Save → меню → Load', () => {
  it('после загрузки — то же состояние (saveGame с учётом Д-1) и тот же кадр Realm', async () => {
    const app = await AppSession.open(files);
    await newGame(app);
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
    await toRealm(app);
    click(app, OWN_PROVINCE_AT, 2); // правый клик — вход
    await app.settled();
    expect(app.shell.screen).toBe('game');
    const entered = app.shell.province!;
    await toRealm(app);
    expect(app.shell.screen).toBe('realm');
    const park = { x: 760, y: 300 };
    app.input({ kind: 'move', ...park }); app.tick(0); app.tick(0); app.tick(0); app.tick(0);
    const frameBefore = Uint16Array.from(app.render().px);
    const date = formatDay(app.game!.state.save.game.realm.day);
    const before = saveGame({ ...app.game!.state, save: withTitle(app.game!.state.save, date) });
    // Save → слот 4 → имя по умолчанию (дата) → Ok
    click(app, center(app.lay.realm.find(b => b.id === 'save')!.rect)); await app.settled();
    click(app, center(app.lay.saveLoad.slots[3]));
    expect(app.shell.saveName).toBe(date);
    click(app, center(app.lay.saveLoad.nameOk)); await app.settled();
    const slot = (await app.saves.get(slotPath(3)))!;
    expect(Buffer.from(slot).equals(Buffer.from(before))).toBe(true);
    // Exit → меню → Load → слот 4 → Realm
    click(app, center(app.lay.realm.find(b => b.id === 'exit')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); await app.settled(); // число: Return — Yes окна выхода cVOExit
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    expect(app.shell.slots[3]).toBe(date);
    click(app, center(app.lay.saveLoad.slots[3])); await app.settled();
    expect(app.shell.screen).toBe('realm');
    const after = saveGame(app.game!.state);
    // загрузка переворачивает членов отрядов (Д-1): после обратного переворота — байт-в-байт слот
    expect(Buffer.from(writeSave(loadNormalize(readSave(after)))).equals(Buffer.from(slot))).toBe(true);
    // и это ровно то, что даёт загрузка ядра: saveGame(loadGame(слот))
    expect(Buffer.from(after).equals(Buffer.from(saveGame(loadGame(slot))))).toBe(true);
    const differs = !Buffer.from(after).equals(Buffer.from(slot));
    expect(differs).toBe(readSave(slot).game.realm.provinces.items.some(p => p.men.some(l => l.groups.some(g => g.members.length > 1))));
    app.input({ kind: 'move', ...park }); app.tick(0); app.tick(0); app.tick(0); app.tick(0);
    expect(Buffer.from(app.render().px.buffer).equals(Buffer.from(frameBefore.buffer))).toBe(true);
    expect(entered).toBeGreaterThanOrEqual(0);
  });
});

describe('сохранения порта для эталона (критерий 12): tests/lib/port-saves.ts', () => {
  it('четыре разных сохранения: новая партия, s2-days + 5 суток с набранным именем, s0-start с ползунком/n, s6-year', async () => {
    const ps = await buildPortSaves();
    expect(ps.map(p => p.name)).toEqual(['new-province', 's2-days-run', 's0-slider', 's6-year-enter']);
    const [a, b, c, d] = ps.map(p => readSave(p.bytes));
    expect(saveTitle(d)).toBe('Year Six');
    expect(saveTitle(a)).toBe('1419/07/04');
    expect(saveTitle(b)).toBe('PORT B 5');
    expect(c.game.realm.msPerDay).toBe(20);
    expect(a.game.realm.msPerDay).toBe(1000);
    expect(a.game.scenarioFlag).toBe(0); // новая партия: старт кампании оригинала (С6) — core/newgame.ts (этап 7)
    expect(a.game.playerTribe).toBe(0);
    // одно и то же при повторе (порт детерминирован) — записи для npm run check сверяются по sha256
    const again = await buildPortSaves();
    for (let i = 0; i < ps.length; i++) expect(Buffer.from(again[i].bytes).equals(Buffer.from(ps[i].bytes))).toBe(true);
  });
});
