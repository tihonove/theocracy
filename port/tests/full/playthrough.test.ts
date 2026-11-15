// check:full (THEO_FULL=1, живой эталон), этап 13, критерий 7: пересъёмка куска c1 сквозной партии (Load c0 → Attack 32 →
// 49 суток до входа) скриптом stages/13-playthrough/src/play_oracle.py в свежий каталог work/13-playthrough/full/<метка>/
// (PLAY_OUT) и сверка: (1) новая съёмка = срезу в git (records/play.json: ГСЧ, владельцы, казна, ИИ каждые сутки — Load
// ставит ГСЧ (0, 42), Realm детерминирован); (2) порт = новой съёмке на всех вехах. ~2 мин.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readSave } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from '../lib/data.ts';
import { control, diffPaths } from '../playthrough/lib/control.ts';
import { chunkRecord, compact, lineOf, playDir, playState, runChunk, type DayLine } from '../playthrough/lib/play.ts';

describe('эталон: кусок c1 партии снят заново и сошёлся с записью и портом', () => {
  it('c1: сутки и вехи новой съёмки = срез; порт = новой съёмке', () => {
    const out = join(workDir(), '13-playthrough/full', `full-${Date.now()}`);
    cpSync(playDir('c0'), join(out, 'c0'), { recursive: true });
    execFileSync('python3', ['-I', join(repoRoot, 'stages/13-playthrough/src/play_oracle.py'), 'c1'], { stdio: 'inherit', timeout: 1_800_000, env: { ...process.env, PLAY_OUT: out } });
    const d = join(out, 'c1');
    const meta = JSON.parse(readFileSync(join(d, 'meta.json'), 'utf8'));
    expect(meta.err).toBeNull();
    const lines = readFileSync(join(d, 'day.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as DayLine).map(l => compact(l.day, lineOf(l)));
    const rec = new Map(chunkRecord('c1').daily.map(l => [l.day, l]));
    const bad = lines.filter(l => rec.has(l.day) && diffPaths(l, rec.get(l.day)).length);
    expect(bad.map(l => l.day)).toEqual([]);
    expect(lines.length).toBeGreaterThan(40); // число: суток трассы
    // порт от того же «до» до последней вехи новой съёмки
    const s = playState('c1', 'before.tsg');
    const last = meta.saves.at(-1);
    runChunk('c1', s, last.day, { from: 'before.tsg', cmds: { [s.save.game.realm.day]: [{ type: 'unitEnter', tribe: 0, unit: 0, province: 32 }] } }); // число: отряд 0 → 32
    expect(diffPaths(control(s.save), control(readSave(new Uint8Array(readFileSync(join(d, last.file))))))).toEqual([]);
  }, 2_000_000);
});
