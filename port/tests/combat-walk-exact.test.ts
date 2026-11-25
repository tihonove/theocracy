// Этап 26, заход 3: поход войска в лагерь (кусок c0 этапа 13) против эталона кадр в кадр — запись W0
// (stages/26-battle-exact/src/rng_oracle.py `run W0`: новая партия → 25 → клавиша L, щелчок (250, 450) → рамка → правый клик
// по лагерю; rndshim + люди по кадрам; после похода — Realm и after.tsg). Кадры действий — из записи: лагерь поставлен
// после кадра 183 (Place палатки — FUN_081b0410 из cBld_Tent::vslot10, 28 Rnd в pf 183, rnd.jsonl), приказ — после 305
// (meta.json fClickAfter; люди в режиме 1 с кадра 306). Клетка лагеря — placeCellUnder (сдвиг рамки при mouseState 5).
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, stepInPlace } from '../src/core/index.ts';
import { mapWindow, placeCellUnder, screenFromState } from '../src/view/province/index.ts';
import { workDir } from './lib/data.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { start } from './lib/economy.ts';
import { countAfter, loadBattle, portEnter, portFrame, portFrameNo } from './lib/rng-battles.ts';
import { c0Actions, CAMP_AT, TENT } from './playthrough/lib/c0.ts';
import { playWorld } from './playthrough/lib/play.ts';

const D = join(workDir(), '26-battle-exact/rng/W0');
const TENT_F = 183, CMD_F = 305; // число: кадры действий записи W0 (см. шапку)
const have = ['rnd.jsonl', 'trace.jsonl', 'after.tsg'].every(f => existsSync(join(D, f)));
const unitOrder = (g: ReturnType<typeof loadGame>['save']['game']): number[][] => {
  const u = g.realm.realmUnits.items[0].men;
  return [u.groups.map(x => x.leader.index), u.singles.map(m => m.index)];
};

describe.skipIf(!have)('поход в лагерь (W0): ГСЧ кадр в кадр и порядок входа = эталону', () => {
  it('ГСЧ RandomServer после каждого кадра 0…700 = эталону (вход, Place палатки, поход, вход в палатку)', async () => {
    const tmp = join(D, 'start.tsg');
    writeFileSync(tmp, saveGame(start())); // новая партия порта (init.dat) — у эталона новая партия из меню (ГСЧ входа тот же)
    const b = loadBattle(D, 25);
    const p = await portEnter(b).finally(() => rmSync(tmp));
    const ca = countAfter(b.calls);
    const cmd = (c: object) => stepInPlace(p.s, { dtUs: 0, commands: [c as never] }, p.mods, selapParams(), p.world);
    let camp = 0, bad = '';
    for (;;) {
      const f = portFrameNo(p.s);
      if (f > b.trace.at(-1)!.f - 1) break;
      if (f === TENT_F) {
        const sc = screenFromState(p.s, 25), win = mapWindow(sc.panel), at = placeCellUnder(CAMP_AT, sc.view, win, 2, 2); // число: Tent 2×2
        cmd({ type: 'build', tribe: 0, province: 25, building: TENT, x: at.x, y: at.y });
        camp = p.s.save.game.realm.provinces.items[25].buildings.at(-1)!.index;
      }
      if (f === CMD_F) cmd({ type: 'manToBuilding', tribe: 0, province: 25, men: unitOrder(loadGame(new Uint8Array(readFileSync(join(D, 'after.tsg')))).save.game).flat(), building: camp });
      const o = ca.get(f);
      if (!bad && o !== undefined && o !== p.s.rng.main.count + 1) bad = `@${f}: ${p.s.rng.main.count + 1} ≠ ${o}`;
      portFrame(p);
    }
    expect(bad).toBe('');
  }, 600000);

  it('c0Actions с кадрами W0 → отряд Realm: командиры и одиночки в порядке after.tsg (порядок входа в лагерь)', async () => {
    const s = start();
    const w = await playWorld(s, [25]);
    c0Actions(s, w, 0, { tent: TENT_F, cmd: CMD_F });
    expect(unitOrder(s.save.game)).toEqual(unitOrder(loadGame(new Uint8Array(readFileSync(join(D, 'after.tsg')))).save.game));
  }, 600000);
});
