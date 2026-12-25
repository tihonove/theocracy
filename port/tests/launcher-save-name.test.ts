// Этап 102: имя сохранения в «Продолжить» лаунчера. Лаунчер читает имя позиции из слота (view slotTitle → route.ts cleanTitle);
// сохранение, сделанное в игре с именем (окно имени Save → AppSession saveSlot: saveGame(withTitle(…))), показывается этим именем;
// сохранения человека (work/human-saves) — своими именами; сохранение без имени (служебные байты) — «без имени».
// Нужны файлы игры и work/ (не CI-набор). Путь в браузере — tests/e2e/launcher-102-game.spec.ts («Продолжить» с именем).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanTitle, continueSlot } from '../src/app/launcher/route.ts';
import { readSave, withTitle, writeSave } from '../src/core/index.ts';
import { slotTitle } from '../src/view/index.ts';
import { gameFile, workDir, workFile } from './lib/data.ts';

const launcherTitle = (b: Uint8Array | null) => { const tt = slotTitle(b); return tt === null ? null : cleanTitle(tt); };

describe('имя сохранения на лаунчере', () => {
  it('сохранение с именем, записанное как в игре (withTitle + writeSave), — это имя', () => {
    const init = readSave(gameFile('data/campaign/init.dat'));
    for (const name of ['Before the war', '1419/07/04', 'x'.repeat(63)])
      expect(launcherTitle(writeSave(withTitle(init, name)))).toBe(name);
  });
  it.skipIf(!existsSync(join(workDir(), 'human-saves/save00.tsg')))('сохранения человека — своими именами', () => {
    expect(launcherTitle(workFile('human-saves/save00.tsg'))).toBe('--== Main line ==--');
    expect(launcherTitle(workFile('human-saves/save01.tsg'))).toBe('1477/16/03');
  });
  it.skipIf(!existsSync(join(workDir(), '77-commanders-stuck/c77-riders.tsg')))('без имени (в первых 64 байтах не текст) — пусто, страница пишет «без имени»', () => {
    expect(launcherTitle(workFile('77-commanders-stuck/c77-riders.tsg'))).toBe('');
  });
  it('«Продолжить» — последний записанный слот, иначе последний непустой', () => {
    expect(continueSlot([null, 'a', null, 'b'], 1)).toBe(1);
    expect(continueSlot([null, 'a', null, 'b'], 2)).toBe(3);
  });
});
