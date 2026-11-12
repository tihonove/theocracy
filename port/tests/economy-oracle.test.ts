// Сценарии экономики против эталона (этап 7, критерий 3; stages/7-economy/out/scenarios.md): сохранение «до» из записей
// эталона → порт (economy=original, остальное — заглушки) исполняет команды и сутки Realm → сравнение с сохранением
// «после» по полям экономики (tests/lib/economy-oracle.ts). Записи — work/7-economy/scenarios/ (снимает
// stages/7-economy/src/economy_oracle.py; манифест stages/7-economy/out/manifest-scenarios.sha256), а также пары X→W
// этапа 5 (work/5-core/saves/<s>/: X загружен, 3 с времени Realm, сохранён W).
// Ожидаемое = эталон. Не исправленное расхождение — `it.fails` с идентификатором и причиной (scenarios.md).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { BUILDING_TYPES, formatDay, loadGame, readSave, type Command, type GameState, type Params, type SaveData } from '../src/core/index.ts';
const typeIndex = (n: string): number => BUILDING_TYPES.indexOf(n);
import { workFile } from './lib/data.ts';
import {
  applyCommands, compareEconomy, stepFrame, newbornsSeen, provinceMen, runDays, runDaysWithBirths, scenFile, scenMeta, scenSave, selapParams, showDiff,
  storedWithCargo,
} from './lib/economy-oracle.ts';

describe('манифест записей (stages/7-economy/out/manifest-scenarios.sha256)', () => {
  it('каждый файл на месте в work/ и с тем sha256 (иначе пересоздать: python3 -I stages/7-economy/src/economy_oracle.py all)', () => {
    const m = parseManifest(readFileSync(join(repoRoot, 'stages/7-economy/out/manifest-scenarios.sha256'), 'utf8'));
    expect(m.length).toBeGreaterThan(30); // число: записей сценариев (сохранения, кадры, meta.json)
    const bad = m.filter(e => createHash('sha256').update(workFile(e.path)).digest('hex') !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});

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
const WALK: RegExp[] = [/\.(dir|doing|unk100|reason|inside)$/];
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
  it('К3 buyGovernor: казна 450 → 300; наместник №280 (каста 7, HP 240, ST 12000; характеристики касты — castes.gen.ts)', () => {
    const s = loadGame(chain(2)), after = readSave(chain(3));
    applyCommands(s, inProvince(cmd({ type: 'buyGovernor', building: PALACE })));
    const d = compareEconomy(s.save, after, [...WALK, /\.m280\.(food|dir)$/]);
    expect(d['.jewel']).toBeUndefined();
    expect(showDiff(d)).toBe('');
  });
});

// ------------------------------------------------------------------ время Realm (e7-*: Load «до» → вехи)
interface Step { file: string; day: string; diff: Record<string, [unknown, unknown]>; births: number }
/** Порт идёт от «до» по вехам эталона (t1, t2 …) посуточно (у эталона шкала партии 1000 мс/сутки — сутки за кадр);
 *  на каждой — сравнение полей экономики. Новорождённым — направление и начальная сытость эталона (ГСЧ, runDaysWithBirths). */
function timedRun(id: string, opts: { params?: Params; ignore?: RegExp[]; prepare?: (s: GameState) => void; before?: Uint8Array } = {}): Step[] {
  const meta = scenMeta(id);
  const s = loadGame(opts.before ?? scenFile(id, 'before.tsg'));
  opts.prepare?.(s);
  const afters = meta.saves.map(sv => scenSave(id, sv.file));
  const seen = newbornsSeen(readSave(scenFile(id, 'before.tsg')), afters);
  const at = new Map(afters.map(a => [a.game.realm.day, a]));
  return afters.map((after, k) => {
    const log: string[] = [];
    const b = runDaysWithBirths(s, after.game.realm.day, seen, opts.params ?? selapParams(), log, at);
    const diff = compareEconomy(s.save, after, opts.ignore ?? []);
    for (const l of log) diff[`!${l}`] = ['', ''];
    return { file: meta.saves[k].file, day: formatDay(after.game.realm.day), diff, births: b.length };
  });
}
const report = (id: string, r: Step[]): string =>
  r.map(o => `${id} ${o.file} ${o.day}: рождений ${o.births}, разница ${Object.keys(o.diff).length}` +
    (Object.keys(o.diff).length ? '\n' + showDiff(o.diff, 12) : '')).join('\n');
const clean = (r: Step[]): string[] => r.flatMap(o => Object.keys(o.diff).length ? [`${o.file}: ${showDiff(o.diff, 5)}`] : []);
const lastDiff = (r: Step[]) => r[r.length - 1].diff;
/** Поле здания/человека в сохранении эталона (для печати: что именно сверено). */
const bld = (s: SaveData, index: number) => s.game.realm.provinces.items[HOME].buildings.find(b => b.index === index)!;

describe('Э: время Realm в закрытой провинции (Province::Emulate, EatHealBirth) — вехи эталона', () => {
  it('Э1 e7-food: новая партия без действий, 30/60/90/150 суток — склады, сытость каждого, HP, рождения (момент, номер, каста)', () => {
    const r = timedRun('e7-food');
    console.log(report('Э1', r));
    expect(clean(r)).toEqual([]);
    const t4 = scenSave('e7-food', 't4.tsg');
    expect(provinceMen(t4.game.realm.provinces.items[HOME]).length).toBe(112); // число: 110 + 2 рождения у эталона
  });
  it('Э2 e7-work: лесопилка 8 рабов, ферма 4 раба (назначены мышью), 20/40/60 суток — выработка, progress, склады', () => {
    const r = timedRun('e7-work');
    console.log(report('Э2', r));
    expect(clean(r)).toEqual([]);
    const t3 = scenSave('e7-work', 't3.tsg'), b0 = readSave(scenFile('e7-work', 'before.tsg'));
    console.log('Э2 эталон: лесопилка progress', bld(b0, HUT).progress, '→', bld(t3, HUT).progress, '; дерево (Stored)',
      storedWithCargo(b0.game.realm.provinces.items[HOME])[2], '→', storedWithCargo(t3.game.realm.provinces.items[HOME])[2]);
  });
  it('Э3 e7-build: две стройки по 8 рабов, ферма 4+2, казарма 1 раб; 40/100/160/250 суток — Need, готовность, вместимость, ' +
    'мечник (номер старого, характеристики, сытость, направление, причина места)', () => {
    const r = timedRun('e7-build');
    console.log(report('Э3', r));
    expect(clean(r)).toEqual([]);
    const b0 = readSave(scenFile('e7-build', 'before.tsg')), t2 = scenSave('e7-build', 't2.tsg'), t4 = scenSave('e7-build', 't4.tsg');
    console.log('Э3 эталон: лесопилка 629 needLeft', bld(b0, 629).needLeft[2], '→', bld(t2, 629).needLeft[2], 'стройка', bld(t2, 629).underConstruction,
      '; Small Store 714 needLeft', bld(t2, 714).needLeft.slice(2, 4), '→', bld(t4, 714).needLeft.slice(2, 4), 'стройка', bld(t4, 714).underConstruction,
      '; казарма Days left', bld(b0, BARRACK).school?.learnTimer, '→', bld(t4, BARRACK).school?.learnTimer);
  });
  it('Э4 e7-gov: наместник куплен (казна 300), 10/30/90 суток — Governor_Run, стройки, школа, рождение №281', () => {
    const r = timedRun('e7-gov');
    console.log(report('Э4', r));
    expect(clean(r)).toEqual([]);
    const b0 = readSave(scenFile('e7-gov', 'before.tsg')), t3 = scenSave('e7-gov', 't3.tsg');
    const asg = (s: SaveData) => s.game.realm.provinces.items[HOME].buildings.map(b => b.assignedMen.join(',')).join(';');
    console.log('Э4 эталон: назначения за 90 суток', asg(b0) === asg(t3) ? 'не изменились' : 'изменились',
      '; governorOn', b0.game.realm.provinces.items[HOME].governorOn, '; казна', t3.game.tribes[0].jewel);
  });
  it('Э5 e7-births: 200 взрослых (man slave 0 90), 60…300 суток — 8 рождений: сутки, номера (600, 604…), каста, HP; ' +
    'начальные сытость и направление совместимы с round(Rnd·121 + 130) и round(8·Rnd)', () => {
    const r = timedRun('e7-births');
    console.log(report('Э5', r));
    expect(clean(r)).toEqual([]);
    expect(r.reduce((n, o) => n + o.births, 0)).toBe(8); // число: рождений у эталона за 300 суток
    const meta = scenMeta('e7-births');
    const seen = newbornsSeen(readSave(scenFile('e7-births', 'before.tsg')), meta.saves.map(sv => scenSave('e7-births', sv.file)));
    for (const o of [...seen.values()].flat()) expect(o.dir).toBeLessThan(8); // число: направлений
  });
  it('Э6 e7-famine: 244 человека (консоль, больше не создаёт), ферма 4 раба, 100…480 суток — еда кончается, голод, ' +
    '−6 HP в сутки, смерть, призраки, работник фермы не умирает, рождения', () => {
    const r = timedRun('e7-famine');
    console.log(report('Э6', r));
    expect(clean(r)).toEqual([]);
  });
  it('Э7 e7-selap: изменённый selap.txt (SLAVE_WOOD_HOURS 540, SLAVE_CORN_HOURS 240, FUCK_PER_BIRTH 3560, CORNSTRENGTH 90, ' +
    'MEATSTRENGTH 150, STARVINGHPPERDAY 12), лесопилка 8, ферма 4; 30/60/120 суток', () => {
    const meta = scenMeta('e7-selap');
    const params = { ...selapParams(), ...meta.selap } as Params;
    const r = timedRun('e7-selap', { params });
    console.log(report('Э7', r));
    expect(clean(r)).toEqual([]);
  });
  it('Э8 e7-empty: killtribe 0 — пустая провинция, 5/12 суток: emptyDays, владелец (нейтралы после 10 суток)', () => {
    const r = timedRun('e7-empty');
    console.log(report('Э8', r));
    expect(clean(r)).toEqual([]);
  });
  it.each(['e7-govon', 'e7-govjobs'])('Э9 %s: наместник включён (Province Info), 0/1/10 суток — раздача работ Governor_Run ' +
    '(e7-govjobs — повтор: щелчки по дорожкам ползунков веса не сдвинули)', id => {
    const r = timedRun(id, { prepare: s => { applyCommands(s, [cmd({ type: 'governor', on: true })]); } });
    console.log(report('Э9', r));
    expect(clean(r)).toEqual([]);
  });
  it('К4 e7-work от «до» без назначений: порт назначает сам (assignWorkers) и идёт 60 суток — то же, что эталон', () => {
    const r = timedRun('e7-work', {
      before: chain(0), ignore: WALK,
      prepare: s => { applyCommands(s, inProvince(cmd({ type: 'assignWorkers', building: HUT, caste: SLAVE, count: 8 }),
        cmd({ type: 'assignWorkers', building: FARM, caste: SLAVE, count: 4 }))); },
    });
    console.log(report('К4', r));
    expect(clean(r)).toEqual([]);
  });
});

// ------------------------------------------------------------------ Province Info эталона против полей
// «Stored» = Σ stock всех построек + груз людей (Province_RecountResources) 📖; числа сняты с кадра Province Info перед
// каждым сохранением (шрифт игры, точное совпадение пикселей). Груз в записях 0: по коду груз (cargo) носят только ламы.
describe('П: Province Info эталона (Stored ×6) = Σ склада построек + груз людей — все вехи', () => {
  const ids = ['e7-food', 'e7-work', 'e7-build', 'e7-gov', 'e7-births', 'e7-famine', 'e7-selap', 'open-work', 'open-build'];
  it.each(ids)('%s', id => {
    const meta = scenMeta(id);
    let n = 0;
    for (const sv of meta.saves) {
      const key = sv.file.replace('.tsg', '');
      const shown = meta.info?.[key];
      if (!shown || shown.stored.some(v => v === null)) continue;
      const s = scenSave(id, sv.file);
      expect(storedWithCargo(s.game.realm.provinces.items[HOME]), `${id} ${sv.file}`).toEqual(shown.stored);
      n++;
    }
    console.log(`П ${id}: вех с числами ${n} из ${meta.saves.length}`);
    expect(n).toBeGreaterThan(0);
  });
});

// ------------------------------------------------------------------ открытая провинция (open-*: Load → провинция 90 с → Realm)
// По коду (кусок В1) в кадре открытой провинции выработки, стройки и обучения нет (время Realm заперто); при входе провинция
// догоняет время (provinceEnter → Emulate(сегодня)); в кадре — только носильщики (место, картинка груза unkB1).
describe('О: открытая провинция 90 с (эталон) — запасы, progress, назначения, дата не меняются', () => {
  it.each(['open-work', 'open-build'])('%s', id => {
    const s = loadGame(scenFile(id, 'before.tsg'));
    const after = scenSave(id, 't1.tsg');
    const mods = { dt: 83333 }; // число: мкс кадра провинции (PROVINCE_FRAME_US)
    applyCommands(s, [{ type: 'enterProvince', province: HOME }]);
    const frames = 90 * 12; // число: 90 с по 12 кадров
    for (let i = 0; i < frames; i++) stepFrame(s, mods.dt);
    applyCommands(s, [{ type: 'leaveProvince' }]);
    const d = compareEconomy(s.save, after, [...WALK, /\.unkB1$/]);
    console.log(`О ${id}: разница ${Object.keys(d).length}\n${showDiff(d, 20)}`);
    expect(showDiff(d)).toBe('');
  });
});
