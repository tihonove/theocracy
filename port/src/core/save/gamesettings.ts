// .gamesettings — настройки игры между запусками (Д-20, stages/3-cross-check/out/discrepancies.md#d-20).
// Раскладка 📖 FUN_0817b230 (чтение) / FUN_0817b410 (запись): u8 мышь, u32 → cGameInfo+0x51, u16 Soundfx, u16 Ambient,
// 17 × u32 (DAT_0859b984, шаг 0x44), u8 — 78 байт = файлу, записанному игрой ✅.
// Игра читает его при старте и после загрузки партии перезаписывает gameInfo.settings51 значением value51.

import { ReadIo, SaveFormatError, WriteIo, nums, u32, type Io } from './io.ts';
import type { SaveData } from './types.ts';

export const GAMESETTINGS_SIZE = 78;
const SLOTS = 17;

export interface GameSettings {
  mouse: number;        // u8 ❓ настройка мыши
  value51: number;      // u32 → cGameInfo+0x51 📖 (✅ 80 в файлах эталона и в .tsg)
  volume: number;       // u16 📖 Soundfx 0…255 — мастер-громкость микшера (cOptionsPanel::Notify 0x816a990 case 2)
  ambient: number;      // u16 📖 Ambient 0…500 — громкость фона DAT_084c9754 (Notify case 3; этап 21: бывш. unk2)
  slots: number[];      // 17 × u32 ❓ (DAT_0859b984) — в эталоне все 0xffffffff, кроме первого
  unkLast: number;      // u8 ❓
}

function codec(io: Io, v?: GameSettings): GameSettings {
  return {
    mouse: io.u8(v?.mouse, 'unknown'),
    value51: io.u32(v?.value51),
    volume: io.u16(v?.volume),
    ambient: io.u16(v?.ambient),
    slots: nums(io, SLOTS, v?.slots, u32('unknown')),
    unkLast: io.u8(v?.unkLast, 'unknown'),
  };
}

export function readGameSettings(bytes: Uint8Array): GameSettings {
  if (bytes.length !== GAMESETTINGS_SIZE) throw new SaveFormatError(`.gamesettings: ${bytes.length} byte${bytes.length === 1 ? '' : 's'}, expected ${GAMESETTINGS_SIZE}`, 0);
  return codec(new ReadIo(bytes));
}

export function writeGameSettings(s: GameSettings): Uint8Array {
  const io = new WriteIo();
  codec(io, s);
  return io.result();
}

/** Что делает игра после загрузки партии (📖 Д-20): поле +0x51 берётся из настроек. Новое состояние, вход не меняется. */
export function applyGameSettings(save: SaveData, s: GameSettings | null): SaveData {
  if (!s || save.game.settings51 === s.value51) return save;
  return { ...save, game: { ...save.game, settings51: s.value51 } };
}
