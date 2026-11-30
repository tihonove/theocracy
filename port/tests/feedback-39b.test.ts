// Этап 39, реализатор Б (stages/39-province-enter/out/feedback-b.md): пункты 15 (здания при смене владельца), 13 (снятие с
// работы и «+» касты), 14 («зажат ли»). Записи эталона — work/0-oracle/runs/b39-* (сценарии stages/39-province-enter/src/oracle-b/,
// манифест out/manifest-oracle-b.sha256); нет записи — сверка с ней пропускается.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../src/app/session.ts';
import { BUILDING_TYPES, readSave, type Building, type GameState, type Province, type SaveData } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { changeOwner, setBuildingTribe, transferTribe } from '../src/realm/province.ts';
import { click } from './lib/port-saves.ts';
import { workDir } from './lib/data.ts';
import { ctxOf, hallIndex, start, typeId } from './lib/economy.ts';

const files = diskFiles();
const NEUTRAL_BLD = 10; // число: племя Tent/RoadStone после FUN_081b0680
const RUNS = join(workDir(), '0-oracle/runs');

/** Здание типа `name` в провинции (копия первого здания с новым типом и номером — только для проверки племени). */
function addBuilding(p: Province, name: string, tribe: number): Building {
  const b: Building = { ...p.buildings[0], type: typeId(name), index: 0x1f00 + p.buildings.length, tribe, workers: [] }; // число: свободный хэндл
  p.buildings.push(b);
  return b;
}

/** .tsg → слот 0 → Load → Realm (как человек). */
async function loaded(bytes: Uint8Array): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); // число: внутри кнопки
  await app.settled();
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); // число: внутри слота
  await app.settled(); app.tick(0);
  expect(app.shell.screen).toBe('realm');
  return app;
}
const bldTribes = (p: Province) => p.buildings.map(b => `${BUILDING_TYPES[b.type]}#${b.index}=${b.tribe}`);
const menCount = (p: Province) => p.men.map(l => l.singles.length + l.groups.reduce((n, g) => n + 1 + g.members.length, 0));

describe('пункт 15: здания при смене владельца (FUN_081b0680)', () => {
  it('setBuildingTribe: Tent и RoadStone_N/S/W/E — всегда 10, прочие — новое племя', () => {
    const s = start(), p = s.save.game.realm.provinces.items[hallIndex(s)];
    for (const n of ['Tent', 'RoadStone_N', 'RoadStone_S', 'RoadStone_W', 'RoadStone_E']) {
      const b = addBuilding(p, n, 0);
      setBuildingTribe(b, 3); // число: любое другое племя
      expect(b.tribe, n).toBe(NEUTRAL_BLD);
    }
    const store = addBuilding(p, 'Store1', 0);
    setBuildingTribe(store, 3); // число: любое другое племя
    expect(store.tribe).toBe(3);
  });

  it('changeOwner закрытой провинции: палатка и дорожный камень — 10, остальные — новому владельцу', () => {
    const s = start(), i = hallIndex(s), p = s.save.game.realm.provinces.items[i];
    const tent = addBuilding(p, 'Tent', 0), road = addBuilding(p, 'RoadStone_E', 0);
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, i, 1, ctxOf(s), () => {}); // число: новый владелец — племя 1
    expect(tent.tribe).toBe(NEUTRAL_BLD);
    expect(road.tribe).toBe(NEUTRAL_BLD);
    expect(p.buildings.filter(b => b !== tent && b !== road).every(b => b.tribe === 1)).toBe(true);
  });

  it('changeOwner с флагом (понижение «до упора»): палатка — 10', () => {
    const s = start(), i = hallIndex(s), p = s.save.game.realm.provinces.items[i];
    const tent = addBuilding(p, 'Tent', 0);
    s.screen = { kind: 'realm' } as never;
    changeOwner(s, i, 1, ctxOf(s), () => {}, true);
    expect(tent.tribe).toBe(NEUTRAL_BLD);
  });

  it('transferTribe (Province_TransferTribe): палатка племени from — 10, чужая — не трогается', () => {
    const s = start(), p = s.save.game.realm.provinces.items[hallIndex(s)];
    const mine = addBuilding(p, 'Tent', 0), other = addBuilding(p, 'Tent', 2); // число: племя 2 — не from
    transferTribe(p, 0, 1);
    expect(mine.tribe).toBe(NEUTRAL_BLD);
    expect(other.tribe).toBe(2);
  });

  // Эталон b39-owner-tent (src/oracle-b/owner-tent.txt): before.tsg b35-tent-own2 (палатка 714 племени 0 в своей 25, 110 человек
  // племени 0) → консоль Realm `owner 0` над 19, `owner 1` над 25 → save01: палатка — 10, остальные 20 построек — 1, люди — 1.
  const OWN = join(RUNS, 'b39-owner-tent/save');
  it.skipIf(!existsSync(join(OWN, 'save01.tsg')))('сценарий против эталона b39-owner-tent: Province_ChangeOwner(25, 1) — постройки и люди как у эталона', async () => {
    const before = new Uint8Array(readFileSync(join(OWN, 'save00.tsg')));
    const after: SaveData = readSave(new Uint8Array(readFileSync(join(OWN, 'save01.tsg'))));
    const app = await loaded(before);
    const st = (): GameState => app.game!.state;
    const p = () => st().save.game.realm.provinces.items[25]; // число: Halls of Freedom
    expect(p().buildings.find(b => b.type === typeId('Tent'))?.tribe).toBe(0); // до: палатка племени 0 (конструктор)
    app.game!.runner.send({ type: 'provinceChangeOwner', province: 19, tribe: 0 }); // число: консоль `owner 0` над 19
    app.game!.runner.send({ type: 'provinceChangeOwner', province: 25, tribe: 1 }); // число: консоль `owner 1` над 25
    app.tick(0);
    const ref = after.game.realm.provinces.items[25];
    expect(p().owner).toBe(ref.owner);
    expect(bldTribes(p())).toEqual(bldTribes(ref)); // 21 постройка: Tent=10, прочие 1 ✅
    expect(menCount(p())).toEqual(menCount(ref)); // 110 человек — у племени 1
    expect(st().save.game.realm.provinces.items[19].owner).toBe(after.game.realm.provinces.items[19].owner);
  }, 120_000);
});
