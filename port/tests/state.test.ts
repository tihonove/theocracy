// Состояние = сохранение + .gamesettings (Д-20): загрузка применяет +0x51 из настроек.
import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { applyGameSettings, loadGame, loadNormalize, readGameSettings, readSave, saveGame, summary, writeGameSettings, writeSave, GAMESETTINGS_SIZE } from '../src/core/index.ts';
import { gameFile, readAbs, workDir } from './lib/data.ts';

function settingsFile(): Uint8Array {
  const runs = join(workDir(), '0-oracle/runs');
  for (const r of readdirSync(runs)) {
    try { return readAbs(join(runs, r, '.gamesettings')); } catch { /* нет в этом прогоне */ }
  }
  throw new Error(`нет .gamesettings в ${runs}`);
}

describe('.gamesettings (Д-20)', () => {
  const b = settingsFile();
  it('78 байт; запись(чтение) ≡ байты; +0x51 = 80', () => {
    expect(b.length).toBe(GAMESETTINGS_SIZE);
    const s = readGameSettings(b);
    expect(s.value51).toBe(80);
    expect([...writeGameSettings(s)]).toEqual([...b]);
  });
  it('не та длина — ошибка', () => { expect(() => readGameSettings(b.subarray(1))).toThrow(/77 bytes/); });

  it('загрузка init.dat с настройками: settings51 50 → 80; без настроек — как в файле', () => {
    const init = gameFile('data/campaign/init.dat');
    expect(readSave(init).game.settings51).toBe(50);
    const g = loadGame(init, b);
    expect(g.save.game.settings51).toBe(80);
    expect(g.settings?.value51).toBe(80);
    expect(loadGame(init).save.game.settings51).toBe(50);
    const bytes = saveGame(g);
    expect(bytes.length).toBe(init.length);
    // относительно init.dat после шага загрузки Д-1 (члены отрядов в обратном порядке) — только младший байт u32 +0x51
    const norm = writeSave(loadNormalize(readSave(init)));
    expect([...bytes].filter((x, i) => x !== norm[i]).length).toBe(1);
    const s = readSave(init);
    expect(applyGameSettings(s, null)).toBe(s);
    expect(applyGameSettings(s, { ...readGameSettings(b), value51: 50 })).toBe(s);
  });

  it('состояние — простые данные (JSON)', () => {
    const g = loadGame(gameFile('data/campaign/init.dat'), b);
    expect(JSON.parse(JSON.stringify(g))).toEqual(g);
    expect(summary(g.save, 0).date).toBe('1419/07/04');
  });
});
