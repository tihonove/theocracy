// Автопрогон (этап 13): воспроизведение известных падений чужих модулей (lib/soak-known.ts). Тест ЗЕЛЁНЫЙ, пока падение есть:
// состояние перед тактом падения снято прогоном (сид 1, такт 13 174 часового прогона; пересоздать — tests/playthrough/
// soak-dump.test.ts: SOAK_DUMP=1:13174), такт с его командами бросает. Починят — тест упадёт: убрать запись из SOAK_KNOWN.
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

describe('известные падения (автопрогон)', () => {
  it('combat-route-minus1: такт провинции 25 падает в manToMapCell(−1, −1) — человек в покое с целью (−1, −1)', async () => {
    const gz = workFile(CRASH);
    expect(manifest).toContain(`${createHash('sha256').update(gz).digest('hex')}  work/${CRASH}`);
    const d = JSON.parse(gunzipSync(gz).toString('utf8')) as { s: GameState; commands: Command[] };
    const s = d.s;
    const sw = await soakWorld(diskFiles(), () => s);
    await sw.prepare(s, 25); // число: провинция 25
    const m = menOf(s.save.game.realm.provinces.items[25].men[0]).find(x => x.index === 839)! as unknown as { combat: { mv: { destX: number; destY: number }; rt: { mode: number } } }; // число: человек 839 (раб)
    expect([m.combat.mv.destX, m.combat.mv.destY, m.combat.rt.mode]).toEqual([-1, -1, 6]); // число: цели нет, mode 6 — rest
    let err: unknown = null;
    try { stepInPlace(s, { dtUs: 83333, commands: d.commands }, resolveModules(PLAY_MODULES, REGISTRY), sw.params, sw.world); } catch (e) { err = e; } // число: кадр провинции
    expect(err, 'падение не воспроизвелось — починено? убрать combat-route-minus1 из SOAK_KNOWN').toBeInstanceOf(TypeError);
    expect((err as Error).stack).toMatch(SOAK_KNOWN.errors[0].match);
    expect(unknownErrors([{ message: String((err as Error).stack) }]).known).toEqual({ 'combat-route-minus1': 1 });
  }, 120_000);
});
