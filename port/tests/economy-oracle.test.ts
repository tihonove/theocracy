// Сценарии экономики против эталона (этап 7, критерий 3; stages/7-economy/out/scenarios.md): сохранение «до» из записей
// эталона → порт (economy=original, остальное — заглушки) исполняет команды и сутки Realm → сравнение с сохранением
// «после» по полям экономики (tests/lib/economy-oracle.ts). Записи — work/7-economy/scenarios/ (снимает
// stages/7-economy/src/economy_oracle.py; манифест stages/7-economy/out/manifest-scenarios.sha256), а также пары X→W
// этапа 5 (work/5-core/saves/<s>/: X загружен, 3 с времени Realm, сохранён W).
// Ожидаемое = эталон. Не исправленное расхождение — `it.fails` с идентификатором и причиной (scenarios.md).
import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, formatDay, loadGame, readSave, type Command, type GameState, type Params, type SaveData } from '../src/core/index.ts';
const typeIndex = (n: string): number => BUILDING_TYPES.indexOf(n);
import { workFile } from './lib/data.ts';
import {
  applyCommands, compareEconomy, provinceMen, runDays, scenFile, scenMeta, scenSave, selapParams, showDiff, storedWithCargo,
} from './lib/economy-oracle.ts';

const STAGE5 = ['s0-start', 's1-orders', 's2-days', 's3-built', 's4-console', 's5-days', 's6-year', 's7-days'];
const HOME = 25; // число: Halls of Freedom — провинция игрока

describe('Э0: пары X→W этапа 5 (3 с времени Realm, шкала партии) — склады, люди, сытость, HP, смерть от голода', () => {
  it.each(STAGE5)('%s', n => {
    const s = loadGame(workFile(`5-core/saves/${n}/X.tsg`));
    const W = readSave(workFile(`5-core/saves/${n}/W.tsg`));
    const d0 = s.save.game.realm.day;
    runDays(s, W.game.realm.day);
    const d = compareEconomy(s.save, W);
    console.log(`Э0 ${n}: ${formatDay(d0)} → ${formatDay(W.game.realm.day)}, разница ${Object.keys(d).length}`);
    expect(showDiff(d)).toBe('');
  });
});

// ------------------------------------------------------------------ команды (setup-chain: сохранения 0…3)
// Эталон: новая партия, мышью в провинции (вид 2) — стрелки панелей, постройка, кнопка дворца; выход в Realm; сохранение.
// Порт: то же командами ядра/экономики из предыдущего сохранения. Поля ходьбы (dir, doing, unk100 — здание, откуда вышел,
// voidPosReason) — открытая провинция (люди шли к работе ~10–30 с), модуль людей (этап 8): не сравниваются.
const WALK: RegExp[] = [/\.(dir|doing|unk100|reason)$/];
const chain = (k: number) => scenFile('_setup/chain', `${k}.tsg`);
const cmd = (x: Record<string, unknown>) => ({ tribe: 0, province: HOME, ...x }) as unknown as Command;
const inProvince = (...cs: Command[]): Command[] => [{ type: 'enterProvince', province: HOME }, ...cs, { type: 'leaveProvince' }];
const HUT = 464, FARM = 474, BARRACK = 475, PALACE = 477; // число: хэндлы зданий init.dat (лесопилка, ферма, казарма, дворец)
const SLAVE = 25, FARMER = 15; // число: касты (CASTES)

describe('К: команды порта против действий мышью в эталоне (0 суток)', () => {
  it('К1 assignWorkers: лесопилка 8 рабов, ферма 4 раба — назначенные, кто именно (номера), AssignedMen', () => {
    const s = loadGame(chain(0));
    const ev = applyCommands(s, inProvince(cmd({ type: 'assignWorkers', building: HUT, caste: SLAVE, count: 8 }),
      cmd({ type: 'assignWorkers', building: FARM, caste: SLAVE, count: 4 })));
    expect(ev.filter(e => e.type === 'unhandled')).toEqual([]);
    expect(showDiff(compareEconomy(s.save, readSave(chain(1)), WALK))).toBe('');
  });
  it('К2 build ×2 + assignWorkers (стройки 8 рабов, ферма +2 крестьянина, казарма 1 раб): хэндлы 629/714, Need, школа', () => {
    const s = loadGame(chain(1)), after = readSave(chain(2));
    // «man farmer 0 2» консоли — два человека из сохранения эталона, без работы (подмостки, не логика порта)
    const fresh = provinceMen(after.game.realm.provinces.items[HOME]).filter(m => m.index === 275 || m.index === 276); // число: номера из консоли
    for (const m of fresh) s.save.game.realm.provinces.items[HOME].men[0].singles.push({ ...structuredClone(m), workBuilding: 0, building: 0 });
    applyCommands(s, inProvince(cmd({ type: 'assignWorkers', building: FARM, caste: FARMER, count: 2 }),
      cmd({ type: 'assignWorkers', building: BARRACK, caste: SLAVE, count: 1 }),
      cmd({ type: 'build', building: typeIndex('Hut'), x: 24, y: 75 }), cmd({ type: 'build', building: typeIndex('Store1'), x: 33, y: 103 })));
    const nb = s.save.game.realm.provinces.items[HOME].buildings.slice(-2).map(b => b.index);
    expect(nb).toEqual([629, 714]); // число: хэндлы новых построек у эталона
    applyCommands(s, inProvince(...nb.map(b => cmd({ type: 'assignWorkers', building: b, caste: SLAVE, count: 8 }))));
    expect(showDiff(compareEconomy(s.save, after, WALK))).toBe('');
  });
  it.fails('К3 buyGovernor: казна 450 → 300 ✅; наместник №280 (каста 7, HP 240, ST 12000, сытость 220) — порт не создаёт ' +
    '(нет образца касты 7; характеристики касты — кусок В1) [Р-К3]', () => {
    const s = loadGame(chain(2)), after = readSave(chain(3));
    applyCommands(s, inProvince(cmd({ type: 'buyGovernor', building: PALACE })));
    const d = compareEconomy(s.save, after, [...WALK, /\.m280\.(food|dir)$/]);
    expect(d['.jewel']).toBeUndefined();
    expect(showDiff(d)).toBe('');
  });
});
