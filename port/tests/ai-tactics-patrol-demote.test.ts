// Этап 17, кусок Г (по пути): «понизить» — труба 0x24 FUN_081c60a0 (cProvince.c 17846) 📖: каждому выделенному, у кого каста
// понижения (vtable +0xe0) ≠ 42, — DemoteMan FUN_081bf000 → Man_CloneAsCaste (combat/capture.ts, ✅ этап 8: капитуляция).
// Сценарий — старт S1 капитуляции (мечник игрока №280 в провинции 25; work/17-ai-tactics, без него — пропуск).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadGame, menOf, resolveModules, stepInPlace, PROVINCE_FRAME_US, type GameEvent, type World } from '../src/core/index.ts';
import { REGISTRY } from '../src/registry.ts';
import { provinceTerrain } from '../src/app/terrain.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { demoteOf } from '../src/combat/capture.ts';
import { selapParams } from './lib/economy-oracle.ts';
import { provRes } from './lib/province-frames.ts';
import { workDir } from './lib/data.ts';

const START = join(workDir(), '17-ai-tactics/surrender/starts/S1/start.tsg');
const HOME = 25; // число: провинция 25
const SWORDSMAN = 26, SLAVE = 25; // число: касты

describe.skipIf(!existsSync(START))('понизить (menOrder demote, труба 0x24)', () => {
  it('мечник №280 → раб (каста 25) с тем же номером; повтор — раба понижать некуда (42), без изменений', async () => {
    const s = loadGame(new Uint8Array(readFileSync(START)));
    const { res } = await provRes();
    await res.load(screenFiles(screenFromState(s, HOME).province));
    const world: World = { terrain: i => provinceTerrain(res, s.save.game.realm.provinces.items[i]) };
    const mods = resolveModules({ economy: 'original', combat: 'original' }, REGISTRY);
    const P = selapParams();
    const ev: GameEvent[] = [...stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: HOME }] }, mods, P, world)];
    const man = () => [...s.save.game.realm.provinces.items[HOME].men[0]!.singles].find(m => m.index === 280 && m.doing !== 10)!; // число: 10 — призрак
    const all = () => s.save.game.realm.provinces.items[HOME].men.flatMap(l => (l ? [...menOf(l)] : []));
    expect(man().caste).toBe(SWORDSMAN);
    expect(demoteOf(man())).toBe(SLAVE); // vtable +0xe0 мечника
    const cmd = { type: 'menOrder', tribe: 0, province: HOME, men: [280], order: 'demote', code: 0x24 } as const; // число: труба 0x24
    ev.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [cmd as never] }, mods, P, world));
    expect(ev.some(e => e.type === 'unhandled')).toBe(false);
    expect({ caste: man().caste, tribe: man().tribe }).toEqual({ caste: SLAVE, tribe: 0 });
    expect(man().max[0]).toBeLessThan(120); // число: максимумы — раба (Man_RecalcStats новой касты), мечника было 120
    const n = all().length;
    ev.push(...stepInPlace(s, { dtUs: PROVINCE_FRAME_US, commands: [cmd as never] }, mods, P, world));
    expect({ caste: man().caste, n: all().length }).toEqual({ caste: SLAVE, n }); // раб: понижения нет (42)
  }, 120_000);
});
