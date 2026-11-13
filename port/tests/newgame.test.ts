// Старт новой партии (этап 7, критерий 10): src/core/newgame.ts против записей эталона.
// С6 этапа 5: init.dat → «Prophecy» в эталоне → заставка Ok (вход в провинцию 25, ≈2 с) → Realm → сохранение Y.tsg
// (work/5-core/saves/init/, stages/5-core/out/scenarios.md). Порт: newGame(init.dat) → enterProvince(25) → leaveProvince →
// saveGame. Разница по полям модели — поимённо (stages/7-economy/out/scenarios.md, Н1–Н3).
import { describe, expect, it } from 'vitest';
import {
  aiManaOnProvinceEnter, isSameSide, loadGame, newGame, paramsFromSelap, readSave, resolveModules, saveGame, SELAP_PATH, startNewGame,
  stepInPlace, updateKnownProvinces, type SaveData,
} from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';
import { oracleStates, stateFile } from './lib/oracle.ts';

const params = paramsFromSelap(gameFile(SELAP_PATH));
const states = oracleStates();
const init = states.find(s => s.name === 'oracle/init')!;

/** Пути полей, где две модели различаются (индексы → []), — как в scenario-oracle.test.ts (С6). */
function changedPaths(a: unknown, b: unknown, path = '', out = new Set<string>()): Set<string> {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    if (a !== b) out.add(path.replace(/\[\d+\]/g, '[]'));
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) out.add(path.replace(/\[\d+\]/g, '[]') + '.length');
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
    changedPaths((a as any)[k], (b as any)[k], Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`, out);
  return out;
}

/** Новая партия порта так же, как в С6: старт → вход в провинцию 25 (Ok заставки) → выход → сохранение. */
export function portNewGameSave(): SaveData {
  const s = newGame(gameFile('data/campaign/init.dat'));
  const mods = resolveModules({});
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 25 }] }, mods, params); // число: Ok заставки → провинция 25 (cScenarioCampaign::vslot1)
  stepInPlace(s, { dtUs: 0, commands: [{ type: 'leaveProvince' }] }, mods, params);
  return readSave(saveGame(s));
}

describe('FUN_081f9ff0: открытые игроку провинции (Province.unk40a30)', () => {
  // Каждое сохранение эталона записано после перерисовки карты Realm — пересчёт по ним ничего не меняет.
  const files = states.flatMap(st => (['X', 'Y', 'Z', 'W'] as const).filter(k => st.files[k] && st.name !== 'oracle/init').map(k => [`${st.name}@${k}`, st, k] as const));
  it('сохранений эталона не меньше 20', () => expect(files.length).toBeGreaterThanOrEqual(20));
  it.each(files)('%s: пересчёт = записанному', (_n, st, k) => {
    const s = readSave(stateFile(st, k));
    const before = s.game.realm.provinces.items.map(p => p.unk40a30);
    updateKnownProvinces(s);
    expect(s.game.realm.provinces.items.map(p => p.unk40a30)).toEqual(before);
    expect(before.some(v => v === 0) && before.some(v => v === 1)).toBe(true);
  });

  it('init.dat с племенем игрока 0 даёт открытые провинции Y.tsg новой партии (31 провинция 1 → 0)', () => {
    const X = loadGame(stateFile(init, 'X')).save, Y = readSave(stateFile(init, 'Y'));
    X.game.playerTribe = 0;
    updateKnownProvinces(X);
    expect(X.game.realm.provinces.items.map(p => p.unk40a30)).toEqual(Y.game.realm.provinces.items.map(p => p.unk40a30));
    const was = loadGame(stateFile(init, 'X')).save.game.realm.provinces.items.map(p => p.unk40a30);
    expect(was.filter((v, i) => v === 1 && Y.game.realm.provinces.items[i].unk40a30 === 0).length).toBe(31); // число: С6 этапа 5
  });

  it('IsSameSide: сам — да; 9 и 10 — ни с кем; иначе только союз (5)', () => {
    const s = loadGame(stateFile(init, 'X')).save;
    expect(isSameSide(s, 3, 3)).toBe(true);
    expect(isSameSide(s, 9, 0)).toBe(false);
    expect(isSameSide(s, 0, 10)).toBe(false);
    s.game.tribes[0].relation[2] = 5;
    expect(isSameSide(s, 0, 2)).toBe(true);
    s.game.tribes[0].relation[2] = 4;
    expect(isSameSide(s, 0, 2)).toBe(false);
  });
});

describe('мана ИИ при входе в провинцию (cProvince::vslot1 0x81c81d0)', () => {
  it('все племена, кроме игрока: < 1000000 → +1000000 с потолком MAX_MANA; игрок не меняется', () => {
    const s = loadGame(stateFile(init, 'X')).save;
    s.game.playerTribe = 0;
    s.game.tribes[0].mana = [5, 5, 5, 5, 5];
    s.game.tribes[3].mana = [0, 69999, 70000, 1234, 0];
    aiManaOnProvinceEnter(s, { MAX_MANA: 70000 });
    expect(s.game.tribes[0].mana).toEqual([5, 5, 5, 5, 5]);
    for (let t = 1; t < 11; t++) expect(s.game.tribes[t].mana).toEqual([70000, 70000, 70000, 70000, 70000]);
    // потолок из параметров (selap.txt), не числом в коде
    s.game.tribes[3].mana = [0, 0, 0, 0, 0];
    aiManaOnProvinceEnter(s, { MAX_MANA: 2000000 });
    expect(s.game.tribes[3].mana).toEqual([1000000, 1000000, 1000000, 1000000, 1000000]);
    s.game.tribes[3].mana = [999999, 1000000, 0, 0, 0];
    aiManaOnProvinceEnter(s, { MAX_MANA: 3000000 });
    expect(s.game.tribes[3].mana.slice(0, 2)).toEqual([1999999, 1000000]);
  });
});

describe('С6 → Н1: новая партия порта против новой партии эталона (Y.tsg)', () => {
  it('playerTribe 0, scenarioFlag 0, ИИ племён 1…7 как в init.dat', () => {
    const s = newGame(gameFile('data/campaign/init.dat'));
    expect(s.save.game.playerTribe).toBe(0);
    expect(s.save.game.scenarioFlag).toBe(0);
    expect(s.save.game.settings51).toBe(80); // число: FUN_0817b410 без .gamesettings — 0x50 (= Y.tsg ✅)
    expect(newGame(gameFile('data/campaign/init.dat'), stateFile(states.find(x => x.name === 'oracle/settings')!, 'gamesettings')).save.game.settings51).toBe(200); // число: value51 .gamesettings состояния settings (С5)
    expect(s.save.game.empireAI.map(e => e?.tribe ?? null)).toEqual(readSave(stateFile(init, 'Y')).game.empireAI.map(e => e?.tribe ?? null));
    // startNewGame над уже загруженным состоянием — то же
    expect(saveGame(startNewGame(loadGame(gameFile('data/campaign/init.dat'))))).toEqual(saveGame(s));
  });

  it('разница по полям с Y.tsg — только люди, походившие 2 с в провинции 25, и заголовок', () => {
    const P = portNewGameSave(), Y = readSave(stateFile(init, 'Y'));
    const paths = [...changedPaths(P, Y)].sort();
    console.log('новая партия порта → Y эталона:', paths.join(', '));
    expect(paths).toEqual(RESIDUAL);
    // те самые люди: 4 одиночки племени 0 в провинции 25 (каста 1), остальное в провинции совпало
    const a = P.game.realm.provinces.items[25].men[0].singles, b = Y.game.realm.provinces.items[25].men[0].singles;
    const moved = a.map((m, i) => i).filter(i => a[i].x !== b[i].x || a[i].y !== b[i].y);
    expect(moved.length).toBe(4); // число: людей, сдвинувшихся за ≈2 с в провинции эталона (С6)
    expect(moved.every(i => a[i].caste === 1)).toBe(true);
    // кроме x, y, dir, unkF8 у этих четырёх отличается только unk1a0 (у всех людей провинции: счётчик ❓ идёт в провинции)
    const rest = (m: object) => JSON.stringify({ ...m, x: 0, y: 0, dir: 0, unkF8: 0, unk1a0: 0 });
    expect(a.every((m, i) => rest(m) === rest(b[i]))).toBe(true);
    console.log(`провинция 25: сдвинулись ${moved.length}, unk1a0 изменён у ${a.filter((m, i) => m.unk1a0 !== b[i].unk1a0).length} из ${a.length} одиночек`);
    // всё вне людей провинции 25 и заголовка — побайтно то же
    const strip = (s: SaveData) => { const c = structuredClone(s); c.title = []; c.game.realm.provinces.items[25].men = []; return JSON.stringify(c); };
    expect(strip(P)).toBe(strip(Y));
  });
});

/** Остаток «новая партия порта → Y эталона»: что не ядро и не старт партии. */
const RESIDUAL: string[] = [
  '.game.realm.provinces.items[].men[].groups[].leader.unk1a0', // ❓ поле без смысла, меняется за время в провинции (тот же отрезок)
  '.game.realm.provinces.items[].men[].singles[].dir',     // ✅ ≈2 с в провинции 25 у эталона: 4 человека касты 1 прошли
  '.game.realm.provinces.items[].men[].singles[].unk1a0',  //    по клетке-две (x, y, dir, unkF8 — подклетка, unk1a0 ❓) —
  '.game.realm.provinces.items[].men[].singles[].unkF8',   //    ходьба людей — бой/движение (этап 8), у порта заглушка
  '.game.realm.provinces.items[].men[].singles[].x',
  '.game.realm.provinces.items[].men[].singles[].y',
  '.title[]',                                              // имя позиции: у эталона дата + мусор памяти, у порта — нули
];
