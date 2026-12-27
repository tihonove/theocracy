// Этап 106: обязательные файлы Prophecy — всё, без чего порт не дойдёт от меню до конца партии (запас спринта 8: «импорт „только
// обязательные“ падает» на data/realm/caravanbabu/nepesegp.raw). Список — src/platform/required.gen.ts (`npm run gen:required`).
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { AppSession, slotPath } from '../src/app/session.ts';
import type { GameFiles } from '../src/platform/files.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { buildGameManifest, flaggedPaths, requiredPaths } from '../src/platform/node/game-manifest.ts';
import { parseGameManifest } from '../src/platform/upload.ts';
import { PORT_REQUIRED } from '../src/platform/required.gen.ts';
import { newGame, saveVia, toRealm } from './lib/port-saves.ts';
import { portRequired } from './lib/port-required.ts';

const files = diskFiles();
const only = (keep: ReadonlySet<string>): GameFiles => ({ ...files, list: () => files.list().filter(p => keep.has(p)), has: p => keep.has(p) && files.has(p),
  read: p => (keep.has(p) ? files.read(p) : Promise.reject(new Error(`нет файла ${p}`))) });

describe('обязательные файлы Prophecy', () => {
  it('required.gen.ts — то, что читает порт сверх списка этапа 0', async () => {
    const flagged = flaggedPaths(), extra = (await portRequired(files)).filter(f => !flagged.has(f));
    if (process.env.REQUIRED === 'gen') writeFileSync(new URL('../src/platform/required.gen.ts', import.meta.url),
      '// Сгенерировано: npm run gen:required (tests/required-106.test.ts). Файлы, без которых порт не дойдёт от меню до конца Prophecy, —\n' +
      '// сверх флагов «обязательный» в game-manifest.json. Отдельно от манифеста: его sha256 — версия хранилища игрока (upload.ts,\n' +
      '// parseGameManifest), новые флаги в нём заставили бы всех загружать копию игры заново.\n' +
      `export const PORT_REQUIRED: readonly string[] = \`\n${extra.join('\n')}\n\`.trim().split('\\n');\n`);
    else expect([...PORT_REQUIRED]).toEqual(extra);
  });

  it.each(['classic', 'web'] as const)('только обязательные файлы: меню → Prophecy → Realm → вход в провинцию → сохранение → загрузка (%s)', async mode => {
    const app = await AppSession.open(only(requiredPaths()), {}, {}, undefined, undefined, { mode });
    await newGame(app); app.render(); await app.settled();
    expect(app.shell).toMatchObject({ screen: 'game', province: 25 });
    await toRealm(app); app.render(); await app.settled();
    expect(app.shell.screen).toBe('realm');
    if (mode === 'web') return;
    await saveVia(app, 0);
    expect(await app.saves.get(slotPath(0))).toBeDefined();
    app.openGameOver(1); await app.settled();
    expect(app.gameOver?.code).toBe(1);
  });

  it('флаги манифеста (его sha256 — версия хранилища игрока) прежние; обязательные в порту — флаги + добавка', async () => {
    const j = buildGameManifest(), m = await parseGameManifest(JSON.stringify(j));
    expect(j.files.filter(f => f[2]).length).toBe(601); // число: обязательных до этапа 106
    expect(m.required).toEqual(requiredPaths());
    expect(m.required.size).toBe(601 + PORT_REQUIRED.length);
  });

  it('без прежде пропущенного файла (nepesegp.raw) порт не открывается — он в списке обязательных', async () => {
    const f = 'data/realm/caravanbabu/nepesegp.raw', keep = new Set(requiredPaths());
    expect(keep.delete(f)).toBe(true);
    await expect(AppSession.open(only(keep))).rejects.toThrow(f);
  });
});
