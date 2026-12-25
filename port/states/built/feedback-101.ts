// Состояния каталога этапа 101, замечание 61 (stages/101-artifact-drop/out/research.md): предметы на земле рядом со своим лучником —
// как после боя (у эталона — консоль `mitem <тип>`: тот же cMitemObj prov vslot52, что выпадает из убитого). Собраны из новой партии
// прогоном ядра со всеми модулями игры (env.play) и правкой полей (предмет на земле), выход в Realm. Подбор и бросок — ввод игрока
// (правый щелчок по предмету, кнопка предмета панели одного) — e2e tests/e2e/drop-101-game.spec.ts.
// Модуль `states` — слой sim: знает только ядро.
import { addManToList, createManObject, createRunner, manIndexAllocator, menOf, readSave, saveGame, startNewGame, type GameState } from '../../src/core/index.ts';
import type { BuildEnv, BuiltState } from './index.ts';

const HOME = 25; // число: Halls of Freedom — своя на старте Prophecy
const ITEMS = 9, CASTE_MITEM = 5; // число: племя и каста cMitemObj
export const FB101_ARCHER = 791; // число: лучник новой партии в 25
export const FB101_LOOT: readonly (readonly [number, number, number])[] = [[35, 4, 0], [15, 0, 6]]; // число: Vulture Bow и Axe of Nature (как сеансы e101 эталона); сдвиг клетки от лучника
const ALL = 'economy=original,combat=original,magic=original,realm=original,ai=original,missions=original,sound=original';

function loot(start: GameState, env: BuildEnv | undefined): GameState {
  if (!env?.play) throw new Error('состояние этапа 101: нужен env.play (модули игры; каталог лаборатории даёт его сам)');
  const s = startNewGame(start);
  const r = createRunner(s, env.play, env.params, undefined, env.world);
  r.send({ type: 'enterProvince', province: HOME }); r.stepBy(0);
  const p = s.save.game.realm.provinces.items[HOME]!;
  const ar = menOf(p.men[0]!).find(m => m.index === FB101_ARCHER)!;
  const next = manIndexAllocator(s.save);
  for (const [type, dx, dy] of FB101_LOOT) {
    const o = createManObject(CASTE_MITEM, ITEMS, next(), s.save.game.tribes[ITEMS]?.unkRect ?? [], env.params, s.rng.main);
    o.mitem = { unk: 0, item: { type, flag: 0, handle: 0 } };
    o.x = ar.x + dx; o.y = ar.y + dy; o.voidPosReason = 3; // число: +0xfc 3 «стоит»
    addManToList((p.men[ITEMS] ??= { groups: [], singles: [] }), o);
  }
  r.send({ type: 'leaveProvince' });
  const bad = r.stepBy(0).filter(e => e.type === 'unhandled');
  if (bad.length) throw new Error(`сборка состояния: ${JSON.stringify(bad)}`);
  s.save = readSave(saveGame(s));
  return s;
}

export const FB101_STATES: readonly BuiltState[] = [
  { id: 'fb101-archer-loot', title: 'Замечание 61: у своего лучника на земле лук и топор (как после боя), Realm',
    description: `Новая партия, 25: рядом с лучником ${FB101_ARCHER} — Vulture Bow (35) и Axe of Nature (15) на земле (cMitemObj племени 9; у эталона — ` +
      '`mitem 35`, `mitem 15`, сеансы e101), выход в Realm. Войти в 25, выделить лучника, правый щелчок по предметам — подобрал (лук надет, топор ' +
      'несёт: не по касте); кнопки предметов панели одного — бросить (cVOMagicItemPanel::Notify → FUN_080a83b0) 📖 ✅. ' +
      `Смотреть: view=play&state=built/fb101-archer-loot&modules=${ALL}; e2e — tests/e2e/drop-101-game.spec.ts.`,
    build: loot },
];
