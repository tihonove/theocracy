// Этап 30, К5: путь человека «до победы и титров» в node — только ввод игрока (мышь, клавиши) и мостик страницы игры
// «свой .tsg в слот» (AppSession.importSave; браузерный двойник — tests/e2e/win-game.spec.ts).
// Сохранение — late/win этапа 28 (before.tsg эталона перед 6-й высадкой испанцев) так, как его отдаёт кнопка лаборатории
// «сохранить .tsg» (saveGame(loadGame(файл)), src/lab/main.ts). Путь: свой .tsg → слот 1 → меню Load → слот 1 → Realm →
// Backspace (пуск) → время → окно YOU WIN (код 2) → Ok → 9 картинок титров (Space) → главное меню.
// Нет work/28-verify-late/scenes/win/before.tsg — пропускается (пересоздать — stages/28-verify-late/out/how-to-run.md).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../../src/app/session.ts';
import { loadGame, saveGame } from '../../src/core/index.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { CREDITS_FILES } from '../../src/view/index.ts';
import { gameFile } from '../lib/data.ts';
import { hasScene, sceneDir } from '../lib/late.ts';
import { click, key } from '../lib/port-saves.ts';

const FRAME_US = 83333; // число: кадр оболочки, мкс (12 кадров/с, stages/1-code-map/out/game/time.md)
const RETURN = 0x48, BACKSPACE = 0x36, SPACE = 0x51; // число: eKeyCode (tests/input.test.ts)
const WIN = 2; // число: код YOU WIN (core GAME_END.win)
const MAX_FRAMES = 2000; // число: предел ожидания (лаборатория: высадка на 7-м такте от загрузки, how-to-run этапа 28)
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const keyUp = (app: AppSession, code: number) => { key(app, code); app.input({ kind: 'keyup', code }); };

describe('importSave: мостик «свой .tsg в слот»', () => {
  it('первый пустой слот, заданный слот; чужой файл — ошибка, слот не тронут', async () => {
    const saves = memoryStore();
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    const bytes = saveGame(loadGame(gameFile('data/campaign/init.dat')));
    expect(await app.importSave(bytes)).toBe(0);
    expect(await app.importSave(bytes)).toBe(1);
    expect(await app.importSave(bytes, 7)).toBe(7); // число: слот 8
    await expect(app.importSave(new Uint8Array([1, 2, 3]))).rejects.toThrow(); // число: не сохранение
    expect(await saves.get(slotPath(2))).toBeUndefined();
    await expect(app.importSave(bytes, 10)).rejects.toThrow(/no slot/); // число: за последним
    for (let i = 0; i < 10; i++) await app.importSave(bytes, i); // число: все слоты
    await expect(app.importSave(bytes)).rejects.toThrow(/are in use/);
  });
});

describe.skipIf(!hasScene('win'))('late/win: свой .tsg → Load → время → YOU WIN → Ok → титры → меню', () => {
  it('только ввод игрока', { timeout: 300_000 }, async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore());
    const lab = saveGame(loadGame(new Uint8Array(readFileSync(join(sceneDir('win'), 'before.tsg'))))); // кнопка «сохранить .tsg»
    expect(await app.importSave(lab)).toBe(0);
    expect(app.shell.screen).toBe('menu');
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    expect(app.shell.screen).toBe('load');
    expect(app.shell.slots[0]).not.toBeNull();
    click(app, center(app.lay.saveLoad.slots[0])); await app.settled();
    expect(app.shell.screen).toBe('realm');
    const day0 = app.game!.state.save.game.realm.day;
    for (let i = 0; i < 24; i++) { app.tick(FRAME_US); await app.settled(); } // число: 2 с — время стоит до пуска
    expect(app.game!.state.save.game.realm.day).toBe(day0);
    expect(app.gameOver).toBeNull();
    keyUp(app, BACKSPACE); await app.settled(); // пуск времени (после загрузки время заперто одним нажатием паузы)
    let frames = 0, windows = 0;
    for (; frames < MAX_FRAMES && !app.gameOver; frames++) {
      if (app.missionWins.modal) { keyUp(app, RETURN); windows++; } // окно миссии по пути — Ok
      app.tick(FRAME_US);
      await app.settled();
    }
    console.log(`late/win: YOU WIN через ${frames} кадров, сутки ${day0} → ${app.game?.state.save.game.realm.day}, окон миссий ${windows}`);
    expect(app.gameOver?.code).toBe(WIN);
    click(app, center(app.gameOver!.layout.buttons.find(b => b.id === 'ok')!.rect)); await app.settled();
    expect(app.credits?.index).toBe(0);
    for (let i = 1; i < CREDITS_FILES.length; i++) { keyUp(app, SPACE); expect(app.credits?.index).toBe(i); }
    keyUp(app, SPACE); await app.settled();
    expect(app.credits).toBeNull();
    expect(app.shell.screen).toBe('menu');
    expect(app.game).toBeNull();
  });
});
