// check:full (THEO_FULL=1, живой эталон через stages/5-core/src/oracle.py → stages/0-oracle/out/run под блокировкой).
// Д-13: сохранение, ЗАПИСАННОЕ ПОРТОМ, оригинал загружает (Loading OK), показывает и сохраняет; байты совпадают с ожидаемыми.
// Чтобы проверка не прошла «случайно» на неизменённом файле, порт меняет казну игрока на 777 — оригинал должен её показать.
// Пересъёмка записей С1–С8 целиком: `python3 -I stages/5-core/src/oracle.py all` (~20 мин) и `node … catalog.ts`.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { formatDay, loadNormalize, readSave, saveTitle, withTitle, writeSave, type SaveData } from '../../src/core/index.ts';
import { repoRoot } from '../../src/platform/node/gamedir.ts';
import { workDir } from '../lib/data.ts';
import { diffFrom, oracleStates, stateFile } from '../lib/oracle.ts';

const SCRIPT = join(repoRoot, 'stages/5-core/src/oracle.py');
const bytes = (p: string) => new Uint8Array(readFileSync(p));

function cycle(tsg: Uint8Array, tag: string): { Q: Uint8Array; log: string; dir: string } {
  const dir = join(workDir(), '5-core/full', tag);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'P.tsg'), tsg);
  execFileSync('python3', ['-I', SCRIPT, 'cycle', '--tag', tag, join(dir, 'P.tsg'), dir], { stdio: 'inherit', timeout: 900_000 });
  return { Q: bytes(join(dir, 'Q.tsg')), log: readFileSync(join(dir, 'game.log'), 'latin1'), dir };
}

describe('эталон: сохранение порта → оригинал загружает и сохраняет (Д-13)', () => {
  it('s3-built: порт пишет P (казна 777) → оригинал: Loading OK, на экране 777 → Q = порт(P) побайтно с 0x40', async () => {
    const st = oracleStates().find(s => s.name === 'oracle/s3-built')!;
    const x = readSave(stateFile(st, 'X'));
    const tribes = x.game.tribes.map((t, i) => (i === 0 ? { ...t, jewel: 777 } : t));
    const p: SaveData = withTitle({ ...x, game: { ...x.game, tribes } }, formatDay(x.game.realm.day));
    const P = writeSave(p);
    const { Q, log, dir } = cycle(P, `d13-${Date.now()}`);
    expect(log).toMatch(/^Loading OK/m);
    const { shown } = await import('../../../stages/5-core/src/catalog.ts');
    const v = shown(join(dir, 'Q-realm.png'), join(dir, 'Q-info.png'), join(dir, 'Q-saved.png'));
    expect(v.treasury).toBe(777);
    expect(v.date).toBe(formatDay(x.game.realm.day));
    const expected = writeSave(withTitle(loadNormalize(readSave(P)), saveTitle(p)));
    expect(diffFrom(Q, expected)).toBe(0);
    expect(readSave(Q).game.tribes[0].jewel).toBe(777);
  }, 1_000_000);

  it.each(['s2-days', 's6-year'])('пересъёмка С1 на живом эталоне: X (%s) → загрузка → сохранение = порт', name => {
    const st = oracleStates().find(s => s.name === `oracle/${name}`)!;
    const X = stateFile(st, 'X');
    const { Q, log } = cycle(X, `c1-${name}-${Date.now()}`);
    expect(log).toMatch(/^Loading OK/m);
    expect(diffFrom(Q, writeSave(loadNormalize(readSave(X))))).toBe(0);
    expect(diffFrom(Q, stateFile(st, 'Y'))).toBe(0);
  }, 1_000_000);
});
