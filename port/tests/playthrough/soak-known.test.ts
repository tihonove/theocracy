// Автопрогон (этап 13): бывшие падения чужих модулей — такт из состояния перед падением больше не бросает (lib/soak-known.ts
// пуст). Состояние снято прогоном до правки (сид 1, такт 13 174 часового прогона; пересоздать — tests/playthrough/
// soak-dump.test.ts: SOAK_DUMP=1:13174). combat-route-minus1 исправлено этапом 20 (stages/20-fixes/out/fixes-a.md).
// Файл — общий work/ (манифест stages/13-playthrough/out/manifest-soak.sha256); нет файла — понятная ошибка.
import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { menOf, resolveModules, stepInPlace, type Command, type GameState } from '../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { workFile } from '../lib/data.ts';
import { soakWorld } from './lib/soak-world.ts';
import { SOAK_KNOWN, unknownErrors } from './lib/soak-known.ts';

const CRASH = '13-playthrough/soak/crash1-13174.json.gz';
const manifest = readFileSync(new URL('../../../stages/13-playthrough/out/manifest-soak.sha256', import.meta.url), 'utf8');

describe('бывшие падения (автопрогон)', () => {
  it('combat-route-minus1 исправлено: человек 839 в покое с целью (−1, −1) и ключом цели работы — такт не падает, приказ такта исполнен', async () => {
    expect(SOAK_KNOWN.errors).toEqual([]);
    const gz = workFile(CRASH);
    expect(manifest).toContain(`${createHash('sha256').update(gz).digest('hex')}  work/${CRASH}`);
    const d = JSON.parse(gunzipSync(gz).toString('utf8')) as { s: GameState; commands: Command[] };
    const s = d.s;
    const sw = await soakWorld(diskFiles(), () => s);
    await sw.prepare(s, 25); // число: провинция 25
    type Live = { combat: { mv: { destX: number; destY: number; rsToX: number; goalKey: string }; rt: { mode: number } } };
    const m = menOf(s.save.game.realm.provinces.items[25].men[0]).find(x => x.index === 839)! as unknown as Live; // число: человек 839 (раб)
    expect([m.combat.mv.destX, m.combat.mv.destY, m.combat.rt.mode, m.combat.mv.goalKey]).toEqual([-1, -1, 6, 'b464']); // число: цели нет, mode 6 — rest
    const mods = resolveModules(PLAY_MODULES, REGISTRY);
    stepInPlace(s, { dtUs: 83333, commands: d.commands }, mods, sw.params, sw.world); // число: кадр провинции
    // команда такта — manMove 839 к (115, 217): приказ исполнен (бой ведёт работника с приказом), цель работы снята
    expect([m.combat.rt.mode, m.combat.mv.goalKey, m.combat.mv.destX, m.combat.mv.destY]).toEqual([0, '', 115, 217]); // число: mode 0 — move
    for (let k = 1; k < 240; k++) stepInPlace(s, { dtUs: 83333 }, mods, sw.params, sw.world); // число: остаток пакета автопрогона
    expect(unknownErrors([{ message: 'TypeError at manToMapCell' }]).unknown).toHaveLength(1);
  }, 120_000);
});
