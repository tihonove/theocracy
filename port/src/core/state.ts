// Состояние игры для порта: сохранение (init.dat / .tsg) + настройки (.gamesettings, Д-20).
// Простые данные: сериализуется structuredClone / JSON, без методов.

import { readSave, writeSave, type SaveData } from './save/index.ts';
import { applyGameSettings, readGameSettings, type GameSettings } from './save/gamesettings.ts';

export interface GameState {
  save: SaveData;
  /** Настройки игрока; null — файла нет (игра берёт свои умолчания ❓). */
  settings: GameSettings | null;
}

/** Загрузка партии как в игре: разбор сохранения, затем поле +0x51 из настроек (📖 Д-20).
 *  Шаг «загрузка меняет 4266 байт» (Д-1) сюда добавится отдельной функцией после сверки с эталоном. */
export function loadGame(saveBytes: Uint8Array, settingsBytes?: Uint8Array | null): GameState {
  const settings = settingsBytes ? readGameSettings(settingsBytes) : null;
  return { save: applyGameSettings(readSave(saveBytes), settings), settings };
}

/** Запись партии в родной формат .tsg. */
export function saveGame(s: GameState): Uint8Array { return writeSave(s.save); }
