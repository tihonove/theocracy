// Этап 75, критерий 4: шаг страницы (app/realm-pace.ts — такты по границам суток) не меняет симуляцию: новая партия
// (init.dat), N суток Realm — состояние (JSON без счётчика тактов) и .tsg те же, что при одном такте ядра на сутки
// (dt = мс_на_сутки). Нужны файлы игры (init.dat, selap.txt); в CI-набор не входит.
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createRunner, newGame, resolveModules, saveGame, type GameState, type Runner } from '../src/core/index.ts';
import { paceRealm } from '../src/app/realm-pace.ts';
import { INIT_DAT } from '../src/app/session.ts';
import { loadParams } from '../src/lab/session.ts';
import { labWorld } from '../src/lab/world.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';

const files = diskFiles();
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const hash = (s: GameState) => ({ state: sha(JSON.stringify({ ...s, tick: 0 })), tsg: sha(saveGame(s)) });

async function game(scale: number): Promise<{ state: GameState; runner: Runner }> {
  const state = newGame(await files.read(INIT_DAT));
  const params = await loadParams({ files, async work() { return null; } });
  const world = labWorld(files, state); await world.ready;
  const runner = createRunner(state, resolveModules(PLAY_MODULES, REGISTRY), params, undefined, world);
  runner.send({ type: 'resume' });
  runner.send({ type: 'speedKey', value: scale });
  runner.stepBy(0);
  return { state, runner };
}

const DAYS = 40; // число: суток Realm — новая партия, ≈ 2 с на прогон

describe('этап 75: шаг Realm страницы — то же состояние, что такт на сутки', () => {
  for (const [scale, frameUs] of [[100, 16667], [37, 6900], [50, 33333]] as const) {
    it(`шкала ${scale}, кадр монитора ${frameUs} мкс: ${DAYS} суток`, async () => {
      const a = await game(scale), b = await game(scale);
      const d0 = a.state.save.game.realm.day;
      for (let k = 0; k < DAYS; k++) a.runner.stepBy(a.state.save.game.realm.msPerDay * 1000);
      expect(a.state.save.game.realm.day - d0).toBe(DAYS);
      const st = b.state, r = st.save.game.realm;
      while (r.day - d0 < DAYS) {
        const left = DAYS - (r.day - d0);
        // последний кадр — ровно до DAYS суток (кадр длиннее дал бы лишние сутки)
        const dt = Math.min(frameUs, (left - 1) * r.msPerDay * 1000 + (r.msPerDay * 1000 - st.timer.elapsedUs));
        paceRealm(dt, { step: d => b.runner.stepBy(d), timer: () => ({ elapsedUs: st.timer.elapsedUs, msPerDay: r.msPerDay }),
          going: () => st.screen.kind === 'realm' && st.flow === 'playing' && !st.timer.locks, now: () => 0 });
      }
      expect(r.day - d0).toBe(DAYS);
      expect(st.tick).toBeGreaterThan(a.state.tick); // тактов больше, чем суток: между сутками — такты без суток (остаток кадра)
      expect(hash(st)).toEqual(hash(a.state));
    }, 120_000);
  }
});
