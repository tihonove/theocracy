// Сценарии против записей эталона (stages/5-core/out/scenarios.md, С4–С7). С1–С3 — save-oracle.test.ts, С8 — oracle-fields.test.ts.
// Записи сняты stages/5-core/src/oracle.py, лежат в work/5-core/saves (манифест — stages/5-core/out/manifest-saves.sha256).
import { describe, expect, it } from 'vitest';
import {
  formatDay, loadGame, loadNormalize, readGameSettings, readSave, saveGame, saveTitle, writeGameSettings, writeSave,
} from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';
import { diffFrom, oracleStates, stateFile } from './lib/oracle.ts';

const states = oracleStates();
const byName = (n: string) => {
  const s = states.find(s => s.name === `oracle/${n}`);
  if (!s) throw new Error(`нет состояния oracle/${n} в port/states/oracle`);
  return s;
};

/** Пути полей, где две модели различаются (индексы → []). */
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

describe('С4: «загрузка + время» — дата и поля ядра (W: X загружен, 3 с времени Realm, сохранён)', () => {
  const withW = states.filter(s => s.files.W);
  it('записей не меньше 5', () => expect(withW.length).toBeGreaterThanOrEqual(5));

  it.each(withW.map(s => [s.name, s] as const))('%s', (_n, st) => {
    const Y = readSave(stateFile(st, 'Y')), W = readSave(stateFile(st, 'W'));
    // время шло: дата позже; число суток — по настенным часам эталона, не сравниваем
    expect(W.game.realm.day).toBeGreaterThan(Y.game.realm.day);
    // имя позиции по умолчанию = дата в календаре порта (formatDay) ✅
    expect(saveTitle(W)).toBe(formatDay(W.game.realm.day));
    // экран эталона после сохранения W показывает ту же дату
    if (st.shown.W?.date) expect(st.shown.W.date).toBe(formatDay(W.game.realm.day));
    // часы обработчиков миссий: 0, пока время Realm ни разу не шло (s0, s1 — Y), потом день Realm − 1 (по записям ✅, смысл ❓)
    for (const s of [Y, W]) for (const d of [s.game.missions.day, s.game.realm.missions2.day])
      expect([0, s.game.realm.day - 1]).toContain(d);
    expect(W.game.missions.day).toBe(W.game.realm.day - 1);
    expect(W.game.realm.missions2.day).toBe(W.game.realm.day - 1);
    // неизменное за 3 с времени: каталоги, карты провинций, число провинций и племён, msPerDay
    expect(W.game.realm.campaignDir).toBe(Y.game.realm.campaignDir);
    expect(W.game.realm.provinces.items.map(p => p.mapFile)).toEqual(Y.game.realm.provinces.items.map(p => p.mapFile));
    expect(W.game.realm.msPerDay).toBe(Y.game.realm.msPerDay);
    expect(W.game.settings51).toBe(Y.game.settings51);
  });

  it('что меняет ход времени — только поля за швами (экономика, люди, ИИ, Realm-отряды, миссии) и дата', () => {
    const all = new Set<string>();
    for (const st of withW) for (const p of changedPaths(readSave(stateFile(st, 'Y')), readSave(stateFile(st, 'W')))) all.add(p);
    const roots = [...all].map(p => p.split('.').slice(0, 4).join('.'));
    const allowed = [
      '.title', '.game.tribes', '.game.missions', '.game.empireAI', '.game.realm.day', '.game.realm.provinces',
      '.game.realm.realmUnits', '.game.realm.roads', '.game.realm.crosses', '.game.realm.missions2', '.game.realm.msgBar',
      '.game.realm.spellStat', '.game.realm.unk', '.game.scenarioFlag',
    ];
    const outside = [...new Set(roots)].filter(r => !allowed.some(a => r.startsWith(a)));
    expect(outside).toEqual([]);
  });
});

describe('С5: .gamesettings (Д-20) — файл, записанный оригиналом', () => {
  const st = byName('settings');
  const gsBytes = stateFile(st, 'gamesettings');

  it('порт читает и пишет те же 78 байт', () => {
    expect(writeGameSettings(readGameSettings(gsBytes))).toEqual(gsBytes);
  });

  it('загрузка X с этим файлом: поле +0x51 из настроек; сохранение порта = Y оригинала с 0x40', () => {
    const X = stateFile(st, 'X'), Y = readSave(stateFile(st, 'Y'));
    const gs = readGameSettings(gsBytes);
    expect(Y.game.settings51).toBe(gs.value51);
    expect(diffFrom(saveGame(loadGame(X, gsBytes)), stateFile(st, 'Y'))).toBe(0);
    console.log(`.gamesettings value51 = ${gs.value51}; X.settings51 = ${readSave(X).game.settings51}; Y.settings51 = ${Y.game.settings51}`);
  });

  it('загрузка ПОСЛЕ смены настройки берёт +0x51 из настроек (Y2: X со старым значением загружен заново → сохранён) ✅ Д-20', () => {
    const X = readSave(stateFile(st, 'X')), Y2 = readSave(stateFile(st, 'Y2'));
    const gs = readGameSettings(gsBytes);
    expect(X.game.settings51).not.toBe(gs.value51);
    expect(Y2.game.settings51).toBe(gs.value51);
    expect(loadGame(stateFile(st, 'X'), gsBytes).save.game.settings51).toBe(gs.value51);
    // Повторная загрузка в том же процессе оригинала удваивает точки входа провинций (enterPositions 4 → 8) — ошибка
    // оригинала, которую порт не повторяет (порт грузит с чистого листа); остальное — как Y.
    const Y = readSave(stateFile(st, 'Y'));
    const fix = { ...Y2, game: { ...Y2.game, realm: { ...Y2.game.realm, provinces: { ...Y2.game.realm.provinces,
      items: Y2.game.realm.provinces.items.map((p, i) => ({ ...p, enterPositions: p.enterPositions.slice(0, Y.game.realm.provinces.items[i].enterPositions.length) })) } } } };
    expect(Y2.game.realm.provinces.items.every((p, i) => p.enterPositions.length === 2 * Y.game.realm.provinces.items[i].enterPositions.length)).toBe(true);
    expect(diffFrom(writeSave(fix), writeSave(Y))).toBe(0);
  });
});

describe('С6: init.dat → новая партия → сохранение без хода времени', () => {
  const st = byName('init');
  it('чем Y оригинала отличается от init.dat (по полям модели) — список фиксирован и объяснён в scenarios.md', () => {
    const X = readSave(gameFile('data/campaign/init.dat')), Y = readSave(stateFile(st, 'Y'));
    expect(stateFile(st, 'X')).toEqual(gameFile('data/campaign/init.dat'));
    const paths = [...changedPaths(loadNormalize(X), Y)].sort();
    console.log('init.dat → Y:', paths.join(', '));
    expect(paths).toEqual(INIT_DIFF);
  });
});

/** Поля, которые старт новой партии меняет в init.dat (заполняется по записи; объяснение — scenarios.md С6). */
const INIT_DIFF: string[] = [
  '.game.playerTribe',                                                // 7 (редактор) → 0: игрок Prophecy — племя 0
  '.game.realm.provinces.items[].men[].groups[].leader.unk1a0',       // ❓ состояние людей провинции игрока: 2 с в провинции
  '.game.realm.provinces.items[].men[].singles[].dir',                //   (рабы ходят — x, y, dir, unkF8, unk1a0)
  '.game.realm.provinces.items[].men[].singles[].unk1a0',
  '.game.realm.provinces.items[].men[].singles[].unkF8',
  '.game.realm.provinces.items[].men[].singles[].x',
  '.game.realm.provinces.items[].men[].singles[].y',
  '.game.realm.provinces.items[].unk40a30',                           // ❓ 1 → 0 у 31 провинции
  '.game.scenarioFlag',                                               // ❓ 1 → 0
  '.game.settings51',                                                 // 50 → 80: .gamesettings (Д-20)
  '.game.tribes[].mana[]',                                            // ❓ 0 → 70000 у племён ИИ
  '.title[]',                                                         // мусор редактора → дата «1419/07/04»
];

describe('С7: API порта — saveGame(loadGame(X)) = Y оригинала и saveGame(loadGame(Y)) = Z с 0x40 (loadGame включает Д-1)', () => {
  it.each(states.filter(s => s.files.Y && s.files.Z).map(s => [s.name, s] as const))('%s', (_n, st) => {
    for (const [a, b] of [['X', 'Y'], ['Y', 'Z']] as const) {
      const g = loadGame(stateFile(st, a));
      expect(diffFrom(saveGame(g), stateFile(st, b))).toBe(0);
      expect(saveTitle(g.save)).toBe(saveTitle(readSave(stateFile(st, b))));
    }
  });
});
