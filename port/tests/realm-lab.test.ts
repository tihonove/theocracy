// Виды лаборатории куска Б (критерии 4, 13): «Realm», «экран сохранения», «экран загрузки» — кадр по состоянию каталога
// считается в node (src/app/lab-views.ts stateLabFrame); свои состояния каталога (port/states/built, realm-*).
import { describe, expect, it } from 'vitest';
import { stateLabFrame } from '../src/app/lab-views.ts';
import { loadGame } from '../src/core/index.ts';
import { findView, VIEWS } from '../src/lab/views.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { compareRgba, jugLevel, realmViewOf } from '../src/view/index.ts';
import { BUILT_STATES, PLAYER_TRIBE } from '../states/built/index.ts';
import { gameFile } from './lib/data.ts';
import { oracleFrame } from './lib/shell-frames.ts';
import { catalogState } from './lib/realm-data.ts';

const files = diskFiles();
const init = () => loadGame(gameFile('data/campaign/init.dat'));
const built = (id: string) => BUILT_STATES.find(b => b.id === id)!.build(init());
const copy = (f: { px: Uint16Array }) => Uint16Array.from(f.px);

describe('виды лаборатории Realm / Save / Load', () => {
  it('в реестре VIEWS: realm, save, load', () => {
    for (const id of ['realm', 'save', 'load']) expect(findView(id)?.title).toBeTruthy();
    expect(VIEWS.length).toBeGreaterThanOrEqual(6);
  });
  it('Realm по состоянию каталога oracle/s2-days@X = кадр эталона целиком (кадр считается в node)', async () => {
    const f = await stateLabFrame(files, 'realm', catalogState('s2-days'));
    expect(compareRgba(f, oracleFrame('realm-s2-days', 'realm')).matched).toBe(480000);
    const run = await stateLabFrame(files, 'realm', catalogState('s0-start'), 'run');
    expect(compareRgba(run, oracleFrame('realm-s0-start', 'realm-run')).matched).toBe(480000);
  });
  it('Save/Load: слот 1 — имя позиции состояния; Save с окном имени (mode=name)', async () => {
    const a = copy(await stateLabFrame(files, 'load', catalogState('s0-start')));
    const b = copy(await stateLabFrame(files, 'save', catalogState('s0-start')));
    const c = copy(await stateLabFrame(files, 'save', catalogState('s0-start'), 'name'));
    expect(a).not.toEqual(b);
    expect(b).not.toEqual(c);
  });
  it('init.dat: Realm рисуется (казна и мана — племени 0 в Prophecy)', async () => {
    const s = init();
    const v = realmViewOf(s, { manaGradient: 1000, msAtScale1: 1000 });
    expect(v.jewels).toBe(s.save.game.tribes[PLAYER_TRIBE].jewel);
    expect(v.date).toBe('1419/07/04');
    expect((await stateLabFrame(files, 'realm', s)).px.some(x => x !== 0)).toBe(true);
  });
});

describe('свои состояния каталога (built/realm-*) — каждое меняет кадр Realm', () => {
  const ids = ['realm-owners', 'realm-siege', 'realm-mana-full', 'realm-rich', 'realm-unit'];
  it('их пять, и они есть в BUILT_STATES', () => {
    expect(ids.every(id => BUILT_STATES.some(b => b.id === id))).toBe(true);
  });
  for (const id of ids) {
    it(`built/${id}: кадр отличается от init`, async () => {
      const base = copy(await stateLabFrame(files, 'realm', init()));
      const f = copy(await stateLabFrame(files, 'realm', built(id)));
      let diff = 0;
      for (let i = 0; i < f.length; i++) if (f[i] !== base[i]) diff++;
      expect(diff).toBeGreaterThan(20);
    });
  }
  it('realm-mana-full: кувшины полны (уровень 10); realm-rich: ползунок на 100', () => {
    const m = realmViewOf(built('realm-mana-full'), { manaGradient: 1000, msAtScale1: 1000 });
    expect(m.jugs).toEqual(new Array(5).fill(jugLevel(70000, 1000)));
    expect(realmViewOf(built('realm-rich'), { manaGradient: 1000, msAtScale1: 1000 }).scale).toBe(100);
  });
});
