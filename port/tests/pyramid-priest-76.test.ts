// Этап 76, замечание человека 45: жрец не заходит в построенную пирамиду (stages/76-pyramid-priest/out/research.md).
// Причина в порте: жрецы (касты 0, 21–24, cMan_JudasPriest*) у оригинала — наследники cWorker (vslot59 «работник» = 1,
// место работы +0x20c), но сохранение места работы не пишет (cMan_JudasPriest::vslot37 зовёт cMan::vslot37, не cWorker);
// порт выводит «работник» из формата сохранения (Man.workBuilding !== undefined — src/economy/men.ts isWorker), и у жреца его
// нет → cProvince::vslot60 (assign) отказывает: стрелка «+» MIB, приказ «в здание» и выпуск жреца пирамидой его не назначают.
// Тесты «it.fails» — воспроизведение (красные до правки); после правки этапа 76 их переводят в обычные it.
import { describe, expect, it } from 'vitest';
import { createManObject, addManToList, manIndexAllocator, resolveModules, stepInPlace, type Command, type GameEvent, type GameState, type Man } from '../src/core/index.ts';
import { C } from '../src/economy/index.ts';
import { emulateProvince } from '../src/economy/pass.ts';
import { panelCommand } from '../src/app/economy-panels.ts';
import { REGISTRY } from '../src/registry.ts';
import { ctxOf, hall, hallIndex, selap, start, typeId } from './lib/economy.ts';

const mods = () => resolveModules('economy=original', REGISTRY);
const run = (s: GameState, ...commands: Command[]): GameEvent[] => stepInPlace(s, { dtUs: 0, commands }, mods(), selap());
const unhandled = (ev: GameEvent[]) => ev.filter(e => e.type === 'unhandled');

/** Сцена: своя провинция 25, готовая малая пирамида Солнца (Pyramc1, учит жреца касты 0) и свободный жрец Солнца
 *  («консольный» — createManObject ядра, как `man 0 0 1` эталона). */
function scene(pyramid = 'Pyramc1', caste: number = C.JudasPriest) {
  const s = start(), i = hallIndex(s), p = hall(s);
  expect(unhandled(run(s, { type: 'build', tribe: 0, province: i, building: typeId(pyramid), x: 1, y: 1 }))).toEqual([]);
  const pyr = p.buildings.at(-1)!;
  pyr.underConstruction = 0; pyr.stage = 2; pyr.needLeft = pyr.needLeft.map(() => 0); // готова (как Shift консоли эталона)
  const priest: Man = createManObject(caste, 0, manIndexAllocator(s.save)(), s.save.game.tribes[0].unkRect, selap(), s.rng.main);
  addManToList(p.men[0], priest);
  return { s, i, p, pyr, priest };
}

describe('этап 76: жрец и пирамида — воспроизведение замечания 45', () => {
  it('жрец в модели порта — не «работник» (нет workBuilding), хотя у оригинала cMan_JudasPriest — cWorker', () => {
    const { priest } = scene();
    expect(priest.workBuilding).toBeUndefined(); // корень беды: isWorker(m) = m.workBuilding !== undefined
  });

  it('MIB пирамиды показывает касту жреца её школы (стрелки есть): [0, —, раб] у Pyramc1', async () => {
    const { pyr } = scene();
    const { mibCastes } = await import('../src/view/panels/province/palace.ts');
    expect(mibCastes(hall(start()), pyr, new Map())).toEqual([C.JudasPriest, 0x2a, C.Slave]);
  });

  it('стрелка «+» MIB жреца: команда уходит, ничего не меняется (как в замечании)', () => {
    const { s, i, pyr, priest } = scene();
    const cmds = panelCommand({ type: 'assignMen', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, add: true }, s, mods());
    expect(cmds).toEqual([{ type: 'assignWorkers', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, count: 1, stop: true }]);
    expect(unhandled(run(s, ...cmds))).toEqual([]);
    expect(pyr.assignedMen[C.JudasPriest]).toBe(0); // фиксирует поломку; после правки — 1
    expect(priest.workBuilding).toBeUndefined();
  });

  it.fails('[после правки] стрелка «+» MIB назначает жреца пирамиде его школы (AssignedMen[каста] = 1, место работы)', () => {
    const { s, i, pyr, priest } = scene();
    run(s, ...panelCommand({ type: 'assignMen', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, add: true }, s, mods()));
    expect(pyr.assignedMen[C.JudasPriest]).toBe(1);
    expect(priest.workBuilding).toBe(pyr.index);
  });

  it.fails('[после правки] все 10 пирамид: «+» назначает жреца своей сферы', () => {
    const kinds: [string, number][] = [['PyramidA1', C.JudasPriest5], ['Pyrama2', C.JudasPriest5], ['Pyramb1', C.JudasPriest4], ['Pyramb2', C.JudasPriest4],
      ['Pyramc1', C.JudasPriest], ['Pyramc2', C.JudasPriest], ['Pyramd1', C.JudasPriest2], ['Pyramd2', C.JudasPriest2], ['Pyrame1', C.JudasPriest3], ['Pyrame2', C.JudasPriest3]];
    for (const [t, caste] of kinds) {
      const { s, i, pyr } = scene(t, caste);
      run(s, ...panelCommand({ type: 'assignMen', tribe: 0, province: i, building: pyr.index, caste, add: true }, s, mods()));
      expect(pyr.assignedMen[caste], t).toBe(1);
    }
  });

  it.fails('[после правки] пирамида выпустила жреца — он назначен ей (School_EducationEmulation → cProvince::vslot60)', () => {
    const { s, i, p, pyr } = scene();
    run(s, { type: 'assignWorkers', tribe: 0, province: i, building: pyr.index, caste: C.Slave, count: 1 },
      { type: 'educate', tribe: 0, province: i, building: pyr.index, caste: C.JudasPriest, count: 1 });
    pyr.school!.learnTimer = 1; // подмостки: срок почти истёк (450 суток не ждём)
    const day = s.save.game.realm.day;
    p.lastEmulateDay = day - 1;
    const ctx = ctxOf(s);
    emulateProvince(s, i, day, ctx);
    const ev = ctx.events.find(e => e.type === 'educated');
    expect(ev).toBeDefined();
    expect(pyr.assignedMen[C.JudasPriest]).toBe(1);
  });
});
