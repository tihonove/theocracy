// Этап 78, замечание 48: наместник включён, поставлена стройка — в Province Info нет ползунка строителей (работа 7), пока не
// выйти из провинции и войти. Причина: строки окна работ — включённые работы (Job.unk10), их пересчитывает только Governor_Run
// (cJobHandler::UpdateEnabled), а открытие Province Info в порте его не звало. У оригинала построитель Province Info
// FUN_0807b7e0 зовёт Governor_Run при открытии (стр. 2995–2998: Province_HasGovernor → Governor_Run) и ещё раз в FUN_08085480
// (таблица работ; она же шлёт 0x803 — подключить/снять ползунок k по cJob +0x10), при закрытии — снова (стр. 4227–4231) 📖.
import { describe, expect, it } from 'vitest';
import { resolveModules, stepInPlace, type Command, type GameState } from '../src/core/index.ts';
import { C, R, canDemolish, isBuildingForJob } from '../src/economy/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { panelCommand } from '../src/app/economy-panels.ts';
import { first, hall, hallIndex, selap, start, typeId } from './lib/economy.ts';

const mods = () => resolveModules('economy=original', REGISTRY);
const run = (s: GameState, ...commands: Command[]) => stepInPlace(s, { dtUs: 0, commands }, mods(), selap());
const JOB_BUILD = 7; // число: работа 7 — стройка (cJob::GetResource / GetWorker → строитель)
const enabled = (s: GameState) => hall(s).jobs.filter(j => j.unk10).map(j => j.type);

/** Новая партия: наместник куплен; `order` — что раньше: включить наместника или поставить стройку. */
function scene(order: 'governor-first' | 'build-first'): { s: GameState; i: number } {
  const s = start(), i = hallIndex(s), p = hall(s);
  run(s, { type: 'buyGovernor', tribe: 0, province: i, building: first(p, 'Bossbld').index });
  const gov: Command = { type: 'governor', tribe: 0, province: i, on: true };
  const build: Command = { type: 'build', tribe: 0, province: i, building: typeId('Hut'), x: 10, y: 20 };
  if (order === 'governor-first') run(s, gov, build); else run(s, build, gov);
  return { s, i };
}

describe('замечание 48: ползунок строителей в Province Info', () => {
  it('стартовая провинция без стройки: работы 7 нет (ползунка строителей нет)', () => {
    const { s } = scene('governor-first');
    expect(hall(s).buildings.some(b => b.underConstruction)).toBe(true);
    // до открытия Province Info Job.unk10 работы 7 ещё прежний (0) — его пересчитывает Governor_Run
    expect(enabled(s)).not.toContain(JOB_BUILD);
  });
  it('губернатор → стройка → открыть Province Info: работа 7 включена сразу (Governor_Run при открытии)', () => {
    const { s, i } = scene('governor-first');
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    expect(enabled(s)).toContain(JOB_BUILD);
  });
  it('стройка → губернатор: Governor_Enable уже раздаёт (работа 7 включена), открытие не снимает', () => {
    const { s, i } = scene('build-first');
    expect(enabled(s)).toContain(JOB_BUILD);
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    expect(enabled(s)).toContain(JOB_BUILD);
  });
  it('стройка закончена: при открытии Province Info работы 7 нет', () => {
    const { s, i } = scene('governor-first');
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    for (const b of hall(s).buildings) if (b.underConstruction) { b.underConstruction = 0; b.needLeft.fill(0); }
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    expect(enabled(s)).not.toContain(JOB_BUILD);
  });
  it('снос всех построек работы (дерево, 2) в провинции: при открытии Province Info строки работы 2 нет — та же причина и починка', () => {
    const { s, i } = scene('governor-first');
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    expect(enabled(s)).toContain(R.wood);
    const wood = hall(s).buildings.filter(b => isBuildingForJob(R.wood, b));
    expect(wood.length).toBeGreaterThan(0);
    expect(wood.every(canDemolish)).toBe(true);
    run(s, ...wood.map(b => ({ type: 'demolish', tribe: 0, province: i, building: b.index }) as Command));
    expect(enabled(s)).toContain(R.wood); // до открытия — прежнее
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    expect(enabled(s)).not.toContain(R.wood);
  });
  it('без наместника открытие Province Info Job не трогает', () => {
    const s = start(), i = hallIndex(s);
    run(s, { type: 'build', tribe: 0, province: i, building: typeId('Hut'), x: 10, y: 20 });
    const before = JSON.stringify(hall(s).jobs);
    run(s, { type: 'provinceInfo', tribe: 0, province: i });
    expect(JSON.stringify(hall(s).jobs)).toBe(before);
  });
  it('закрытие Province Info: closeProvinceInfo → она же + provinceInfoClose (Governor_Run закрытия, стр. 4227–4231)', () => {
    const { s, i } = scene('governor-first');
    const close: Command = { type: 'closeProvinceInfo', tribe: 0, province: i };
    const cmds = panelCommand(close, s, mods());
    expect(cmds.map(c => c.type)).toEqual(['closeProvinceInfo', 'provinceInfoClose']);
    expect(panelCommand({ type: 'openProvinceInfo', tribe: 0, province: i }, s, mods()).map(c => c.type)).toEqual(['provinceInfo']);
    run(s, ...cmds);
    expect(enabled(s)).toContain(JOB_BUILD);
    expect(R.wood).toBe(2);
  });
});
